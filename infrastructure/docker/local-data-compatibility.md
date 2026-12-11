# Hisraa local: datos de la instalación anterior

`docker-compose.yml` crea el proyecto `hisraa-local`, con la base `hisraa`, los roles `hisraa_migrator` y `hisraa_app` (sin SUPERUSER ni BYPASSRLS) y los volúmenes `hisraa-local_hisraa_pgdata` y `hisraa-local_hisraa_minio_data`.

Si ya tenías datos de antes del cambio de marca, siguen en los volúmenes `knorooms-local_knorooms_pgdata` y `knorooms-local_knorooms_minio_data`. Este compose no los usa ni los borra.

Para trasladarlos:

1. Respaldar la base antigua con `pg_dump` y copiar los objetos de MinIO, levantando un contenedor temporal sobre esos volúmenes.
2. Levantar `docker-compose.yml` con volúmenes vacíos.
3. Restaurar con el rol migrador. Después, verificar que se aplicaron las migraciones, que RLS FORCE está activo y que `hisraa_app` es dueño solo de lo necesario.
4. Actualizar `backend/src/Hisraa.Api/appsettings.Local.json` y `apps/web/.env.local` con la base y los roles `hisraa`.

No ejecutes `docker compose down -v` ni borres los volúmenes antiguos hasta haber validado el traslado.
