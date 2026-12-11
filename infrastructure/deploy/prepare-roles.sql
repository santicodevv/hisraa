-- Ejecutar con psql 17, conectado como administrador a la instancia del entorno.
-- psql ... -v deployment=staging -f infrastructure/deploy/prepare-roles.sql
-- No contiene contraseñas: asignarlas después por el gestor seguro del proveedor.
--
-- Neon (topología hisraa.com):
--   * Ejecutar como neondb_owner contra la base "neondb" del proyecto/rama del entorno,
--     usando el endpoint DIRECTO (ep-xxx.REGION.aws.neon.tech, nunca el host -pooler):
--     psql "postgresql://neondb_owner:...@ep-xxx.REGION.aws.neon.tech/neondb?sslmode=verify-full" \
--          -v deployment=staging -f infrastructure/deploy/prepare-roles.sql
--   * Roles creados por la consola/API de Neon reciben membresía en neon_superuser (que
--     tiene BYPASSRLS). Por eso los roles se crean AQUÍ por SQL y el script revoca
--     cualquier membresía en neon_superuser. No crear knorooms_*_app desde la consola.
--   * neondb_owner no es superusuario: puede crear roles/bases porque tiene CREATEROLE/CREATEDB.
--     Puede crear la base y luego transferir su propiedad al migrador (hereda el rol).
--   * Contraseñas: ALTER ROLE ... LOGIN PASSWORD en psql interactivo (\password), o
--     resetearlas desde la consola Neon (Roles) solo si el rol no queda en neon_superuser.
--   * Neon no requiere allowlist de IP (opcional en planes pagos); TLS obligatorio.
\set ON_ERROR_STOP on
SELECT :'deployment' IN ('staging', 'production') AS valid_environment \gset
\if :valid_environment
\else
  \echo 'Entorno inválido; usar staging o production.'
  \quit 3
\endif
SELECT 'knorooms_' || :'deployment' AS db_name,
       'knorooms_' || :'deployment' || '_app' AS app_role,
       'knorooms_' || :'deployment' || '_migrator' AS migrator_role \gset
SELECT format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION', role_name)
FROM (VALUES (:'app_role'), (:'migrator_role')) roles(role_name)
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) \gexec
SELECT format('ALTER ROLE %I NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION', role_name)
FROM (VALUES (:'app_role'), (:'migrator_role')) roles(role_name) \gexec
-- neondb_owner debe ser miembro del migrador para poder asignarle la propiedad de la base.
SELECT format('GRANT %I TO current_user', :'migrator_role')
WHERE NOT pg_has_role(current_user, :'migrator_role', 'MEMBER') \gexec
-- Neon: impedir herencia de BYPASSRLS mediante neon_superuser. Si este REVOKE falla por permisos,
-- el rol fue creado desde la consola: eliminarlo allí y volver a ejecutar este script.
SELECT format('REVOKE neon_superuser FROM %I', role_name)
FROM (VALUES (:'app_role'), (:'migrator_role')) roles(role_name)
WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'neon_superuser')
  AND pg_has_role(role_name, 'neon_superuser', 'MEMBER') \gexec
SELECT format('CREATE DATABASE %I OWNER %I', :'db_name', :'migrator_role')
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = :'db_name') \gexec
SELECT format('REVOKE CONNECT ON DATABASE %I FROM PUBLIC', :'db_name') \gexec
SELECT format('GRANT CONNECT ON DATABASE %I TO %I, %I', :'db_name', :'app_role', :'migrator_role') \gexec
SELECT format('REVOKE CONNECT ON DATABASE %I FROM %I', :'db_name', 'knorooms_' || CASE WHEN :'deployment' = 'staging' THEN 'production' ELSE 'staging' END || suffix)
FROM (VALUES ('_app'), ('_migrator')) roles(suffix)
WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'knorooms_' || CASE WHEN :'deployment' = 'staging' THEN 'production' ELSE 'staging' END || suffix) \gexec
\connect :db_name
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
SELECT format('REVOKE CREATE ON SCHEMA public FROM %I', :'app_role') \gexec
SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'app_role') \gexec
SELECT format('GRANT USAGE, CREATE ON SCHEMA public TO %I', :'migrator_role') \gexec
SELECT format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO %I', :'migrator_role', :'app_role') \gexec
SELECT format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT USAGE,SELECT ON SEQUENCES TO %I', :'migrator_role', :'app_role') \gexec
SELECT format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO %I', :'migrator_role', :'app_role') \gexec
SELECT format('GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO %I', :'app_role') \gexec
SELECT format('GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO %I', :'app_role') \gexec
SELECT format('GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO %I', :'app_role') \gexec
-- Roles nuevos quedan NOLOGIN hasta configurar contraseña segura y habilitar LOGIN
-- mediante el proveedor o psql interactivo (\password nombre_del_rol).
-- Revisar membresías preexistentes: este script no revoca roles heredados automáticamente.
-- El rol de aplicación nunca es propietario de objetos (el propietario evade RLS sin FORCE).
-- Verificación: debe devolver 0 filas; si no, reasignar a mano al migrador.
SELECT n.nspname, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relowner = (SELECT oid FROM pg_roles WHERE rolname = :'app_role');
SELECT rolname, rolcanlogin, rolsuper, rolbypassrls,
       EXISTS (SELECT 1 FROM pg_roles s WHERE s.rolname = 'neon_superuser' AND pg_has_role(r.rolname, s.oid, 'MEMBER')) AS in_neon_superuser
FROM pg_roles r
WHERE rolname IN (:'app_role', :'migrator_role');
-- Esperado: rolsuper=false, rolbypassrls=false, in_neon_superuser=false para ambos roles.
