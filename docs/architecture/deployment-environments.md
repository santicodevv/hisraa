# Staging y producción aislados

Preparación del repositorio: 10/12/2026. No se han aprovisionado ni desplegado recursos en la nube.

Un solo código y dos instalaciones completas, cada una con API, web, base de datos, Redis y bucket propios. Staging usa datos ficticios, nunca una copia identificable de estudiantes. No reutilizar claves ni credenciales entre entornos. Los nombres actuales se mantienen hasta aprobar el nuevo nombre comercial.

## Configuración

Plantillas: `infrastructure/deploy/staging.env.example` y `production.env.example`. Copiarlas a archivos privados fuera del repositorio y completar todos los `CHANGE_ME`, dominios y destinos `.invalid`. El preflight admite la cadena PostgreSQL canónica de la plantilla, sin comillas, claves repetidas ni punto y coma dentro de valores; usar contraseñas hexadecimales evita ambigüedad. Los archivos privados usan valores literales: no usar `$` ni interpolaciones Compose; generar contraseñas PostgreSQL hexadecimales y codificar caracteres reservados en la contraseña de REDIS_URL (por ejemplo `%24`). Ambas webs usan `NODE_ENV=production`; el backend usa `Staging` o `Production` respectivamente. Los indicadores `Deployment__Environment`/`DEPLOYMENT_ENVIRONMENT` deben coincidir. No usar Development para staging.

| Recurso | Staging | Producción |
| --- | --- | --- |
| Prefijo | knorooms-staging | knorooms-production |
| Base PostgreSQL | knorooms_staging | knorooms_production |
| Runtime | knorooms_staging_app | knorooms_production_app |
| Migrador | knorooms_staging_migrator | knorooms_production_migrator |
| Bucket | knorooms-staging-private-files | knorooms-production-private-files |
| Dominio base ilustrativo | staging.example.com | example.com |
| Administración | admin.staging.example.com | admin.example.com |
| Colegio | colegio-a.staging.example.com | colegio-a.example.com |

`APP_BASE_DOMAIN`, `Deployment__BaseDomain`, `Tenancy__BaseDomain` e `Invitations__BaseDomain` deben coincidir dentro del entorno. JWT usa issuer `https://<dominio-base>` y audience `<prefijo>-api`. Las claves de firma JWT, cifrado de sesión y firma de invitaciones deben generarse independientemente y guardarse en el gestor de secretos. El cifrado MFA actual se deriva de la firma JWT: planificar la rotación para no inutilizar enrollments MFA existentes.

Redis debe ser un servicio distinto por entorno con TLS y contraseña. `DEPLOYMENT_REDIS_HOST` es el hostname real del proveedor y debe coincidir con REDIS_URL; no reemplazarlo por un alias que rompa la verificación del certificado ni desactivar TLS. El mismo proveedor S3 puede alojar dos buckets, pero cada credencial IAM solo debe acceder a su bucket. API y PostgreSQL deben ser privados y accesibles solo desde los servicios autorizados del entorno.

Staging requiere `Invitations__RestrictRecipients=true` y una lista exacta `Invitations__AllowedRecipients__0`, `__1`, etc. El Compose incluido pasa un destinatario `__0`; para varios, añadir sus variables explícitamente a environment API o usar el gestor de configuración del proveedor. Utilizar remitente/proyecto de correo de pruebas. No apuntar el Outbox de staging a datos reales. Producción usa sus propias credenciales y destinatarios operativos.

## Verificación antes de desplegar

Desde la raíz:

```powershell
node --test infrastructure/deploy/validate-environments.test.mjs
node infrastructure/deploy/validate-environments.mjs C:/private/staging.env C:/private/production.env
```

El validador falla si se copian identidades, recursos, claves o credenciales entre entornos; rechaza plantillas incompletas y no imprime valores privados. Las pruebas se ejecutan también en CI. No valida conectividad, permisos IAM ni la configuración real de un proveedor: los nombres esperados y la comparación de destinos son barreras contra errores de configuración, no una prueba de aislamiento físico. Confirmar además que credenciales staging no pueden leer la base ni el bucket de producción, y que un JWT/cookie de staging no autentica en producción.

Provisionar PostgreSQL 17 con roles mínimos. La plantilla nueva es `infrastructure/deploy/prepare-roles.sql`, parametrizada con `-v deployment=staging` o `production`; ejecutarla solo tras revisar la instancia destino. Para bases existentes, revisar además propietario y privilegios heredados antes de usar la plantilla; se recomienda provisionar bases nuevas para estos entornos. Los roles nuevos quedan NOLOGIN hasta asignar contraseñas mediante el gestor seguro del proveedor y habilitar LOGIN. Revisar también membresías heredadas de roles existentes. La plantilla anterior de Docker local no es la plantilla para este despliegue.

## Ejecución de las imágenes

El Compose de despliegue consume PostgreSQL, Redis TLS y S3 externos. Crea una red independiente por proyecto, no publica API ni bases de datos y solo expone la web en loopback para el reverse proxy HTTPS. No es el Compose local de desarrollo. El proxy debe preservar host/proto/IP fiables y los certificados cubrir apex, admin y subdominios de colegios en ambos entornos.

```powershell
$env:DEPLOY_ENV_FILE='C:/private/staging.env'
docker compose --project-name knorooms-staging --env-file $env:DEPLOY_ENV_FILE -f infrastructure/deploy/compose.yml config --quiet
# Solo después de validar ambas configuraciones y aprovisionar recursos:
docker compose --project-name knorooms-staging --env-file $env:DEPLOY_ENV_FILE -f infrastructure/deploy/compose.yml up -d
```

Producción usa archivo privado, puerto y `--project-name knorooms-production` propios. No ejecutar `up` como parte de una mera validación. No usar tags `latest`: `API_IMAGE` y `WEB_IMAGE` deben ser imágenes inmutables `registry/...@sha256:...`. Promover a producción exactamente las imágenes probadas en staging; su configuración se inyecta en runtime.

## Release, migraciones y aceptación

1. Ejecutar pruebas, revisión de cambios y construir imágenes inmutables una sola vez.
2. Confirmar entorno, permisos, bucket privado, TLS y secretos distintos con el validador de pareja.
3. Respaldar y verificar restauración antes de migrar producción. Ensayar primero en staging con datos ficticios.
4. Ejecutar job explícito de la imagen API con `--migrate-and-seed`, usando únicamente el rol `<prefijo_normalizado>_migrator`. No habilitar migración automática ni seed de datos de desarrollo. El job hereda toda la identidad/configuración de su entorno y cambia solo la conexión por la del migrador.
5. Para una instalación vacía, ejecutar `--bootstrap-platform-admin` como job separado con rol migrador y `BOOTSTRAP_ADMIN_*` en secretos temporales; retirar esos secretos después. No crear usuarios de producción como parte del seed de pruebas.
6. Arrancar API con `_app`, comprobar `/health/ready` y web `/api/health`. Mantener una réplica API mientras el Outbox no tenga coordinación multi-réplica.
7. Probar login/MFA, invitación autorizada, carga/descarga privada, dos colegios y aislamiento entre entornos. Registrar versión, fecha y resultados sin secretos.
8. Promover deliberadamente a producción después de la aceptación. Si se usa GitHub Environments, crear `staging` y `production`, separar secretos y restringir ramas/revisores según las capacidades del plan. No hay un workflow que despliegue automáticamente sin proveedor/destino definido.
9. Repetir comprobaciones de salud al terminar. Revertir imágenes solo si son compatibles con el esquema; una migración destructiva requiere un plan de recuperación de datos, no simplemente cambiar el tag.

## Pendientes de infraestructura

Elegir proveedor, dominio definitivo, DNS/TLS, crear recursos independientes, aplicar IAM/redes, aprovisionar secretos, ejecutar roles/migraciones, ensayar respaldos/restauración y configurar alertas. Las plantillas y pruebas locales no equivalen a staging o producción desplegados.
