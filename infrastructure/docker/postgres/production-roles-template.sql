-- =============================================================================
-- HISRAA — Plantilla SQL de roles de PostgreSQL 17 para Producción / Staging
-- Ejecutar UNA VEZ como superusuario de la instancia gestionada antes del
-- primer despliegue. Reemplazar contraseñas antes de ejecutar.
-- =============================================================================

-- 1. Rol de migraciones (propietario de tablas y políticas RLS; solo usado en release job)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hisraa_migrator') THEN
        CREATE ROLE hisraa_migrator LOGIN PASSWORD 'REPLACE_WITH_STRONG_MIGRATOR_PASSWORD'
            NOSUPERUSER NOCREATEDB NOCREATEROLE;
    END IF;
END
$$;

-- 2. Rol de runtime de la API (SIN SUPERUSER, SIN BYPASSRLS, SIN permiso CREATE en public)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'hisraa_app') THEN
        CREATE ROLE hisraa_app LOGIN PASSWORD 'REPLACE_WITH_STRONG_APP_PASSWORD'
            NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
    ELSE
        ALTER ROLE hisraa_app NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
    END IF;
END
$$;

-- 3. Permisos de esquema: migrator crea objetos; app solo consume DML (SELECT/INSERT/UPDATE/DELETE)
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM hisraa_app;

GRANT USAGE, CREATE ON SCHEMA public TO hisraa_migrator;
GRANT USAGE ON SCHEMA public TO hisraa_app;

-- 4. Privilegios por defecto para todas las tablas/secuencias futuras creadas por hisraa_migrator
ALTER DEFAULT PRIVILEGES FOR ROLE hisraa_migrator IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO hisraa_app;

ALTER DEFAULT PRIVILEGES FOR ROLE hisraa_migrator IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO hisraa_app;

ALTER DEFAULT PRIVILEGES FOR ROLE hisraa_migrator IN SCHEMA public
    GRANT EXECUTE ON FUNCTIONS TO hisraa_app;

-- 5. Verificación de seguridad: debe devolver rolsuper = false y rolbypassrls = false
SELECT rolname, rolsuper, rolbypassrls
FROM pg_roles
WHERE rolname IN ('hisraa_migrator', 'hisraa_app');
