# Runbook de despliegue — hisraa.com (Vercel + Railway + Neon)

Guía paso a paso para el propietario. Ejecutar **staging primero**, validar, y solo después producción. Los despliegues nuevos usan identificadores Hisraa. Si ya existen recursos con el nombre anterior, aplica la transición de datos antes de cambiar conexiones.

## 0. Topología

| Pieza | Producción | Staging |
| --- | --- | --- |
| Web Next.js 16 | Vercel (proyecto `hisraa-production`, root `apps/web`) | Vercel (proyecto `hisraa-staging`) |
| Dominios web | `hisraa.com`, `www.hisraa.com` (→ apex), `*.hisraa.com` | `staging.hisraa.com`, `*.staging.hisraa.com` |
| Consola plataforma | `admin.hisraa.com` | `admin.staging.hisraa.com` |
| Colegios | `<slug>.hisraa.com` | `<slug>.staging.hisraa.com` |
| API .NET 10 | Railway, entorno `production`, `https://api.hisraa.com` | Railway, entorno `staging`, `https://api.staging.hisraa.com` |
| PostgreSQL 17 | Neon, base `hisraa_production`, endpoint directo | Neon (proyecto o rama aparte), base `hisraa_staging` |
| Redis | Upstash (TLS, `rediss://`) | Upstash, base separada |
| Archivos | Cloudflare R2 `hisraa-production-private-files` | R2 `hisraa-staging-private-files` |
| Correo | Resend | Resend con lista de destinatarios permitidos |

La API es pública pero exige la cabecera `X-Internal-Api-Key` en todas las rutas salvo `/health/live`; solo el BFF de Vercel conoce la clave (`INTERNAL_API_KEY` = `Deployment__InternalApiKey`, ≥32 caracteres, distinta por entorno).

Plantillas (copiar fuera del repo y completar todos los `CHANGE_ME_*`):

- `infrastructure/deploy/staging.api.env.example`, `production.api.env.example` → Railway
- `infrastructure/deploy/staging.web.env.example`, `production.web.env.example` → Vercel

Validar las cuatro antes de cargarlas:

```powershell
node infrastructure/deploy/validate-environments.mjs C:/private/staging.api.env C:/private/staging.web.env C:/private/production.api.env C:/private/production.web.env
```

## 1. Cuentas y planes (costo mensual aproximado)

| Servicio | Plan | Costo aprox. |
| --- | --- | --- |
| Vercel | Pro (necesario para dominio wildcard y uso comercial) | 20 USD/usuario |
| Railway | Hobby (5 USD incluye 5 USD de consumo; dos entornos API suelen quedar en 5–15 USD) | 5–15 USD |
| Neon | Free para staging; Launch para producción (sin autosuspensión agresiva, backups/PITR) | 0–19 USD+ |
| Upstash Redis | Pay-as-you-go (dos bases) | 0–10 USD |
| Cloudflare R2 | 10 GB gratis, sin costo de egreso | 0–5 USD |
| Resend | Free (3 000 correos/mes, 1 dominio) o Pro 20 USD si se necesitan dos dominios verificados | 0–20 USD |
| **Total estimado** | | **~30–90 USD/mes** |

Precios orientativos a dic-2026; confirmar en cada proveedor.

MCP útiles en Claude: Vercel `https://mcp.vercel.com`, Neon `https://mcp.neon.tech/mcp`, Railway (ya configurado; requiere autorizar con `/mcp`). AWS no se usa.

## 2. Generar secretos (por entorno, nunca reutilizar)

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # SESSION_ENCRYPTION_KEY, Authentication__Tokens__SigningKey
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"      # Invitations__SigningKey, Deployment__InternalApiKey, contraseñas PostgreSQL
```

Guardar todo en un gestor de contraseñas. **Advertencia:** `Authentication__Tokens__SigningKey` también deriva la clave que cifra los secretos MFA. Rotarla invalida todos los enrolamientos MFA existentes. No rotarla a la ligera; planificar re-enrolamiento si es imprescindible.

## 3. Neon (PostgreSQL 17)

1. Crear proyecto `hisraa-production` (PostgreSQL 17, región cercana a Railway, p. ej. `aws-us-east-1`). Para staging, crear proyecto `hisraa-staging` (recomendado) o una rama separada; nunca ramificar desde datos reales de producción.
2. En cada proyecto copiar la cadena de `neondb_owner` con **Connection pooling desactivado** (host `ep-xxx.REGION.aws.neon.tech`, sin `-pooler`). El contexto RLS por tenant depende de fijar la sesión; PgBouncer en modo transacción lo rompe.
3. Ejecutar como `neondb_owner`:
   ```powershell
   psql "postgresql://neondb_owner:<pwd>@ep-xxx.REGION.aws.neon.tech/neondb?sslmode=verify-full" -v deployment=staging -f infrastructure/deploy/prepare-roles.sql
   ```
   No crear los roles `hisraa_*` desde la consola de Neon (les asigna `neon_superuser`, que tiene BYPASSRLS). La salida final debe mostrar `rolsuper=f`, `rolbypassrls=f`, `in_neon_superuser=f`.
4. Asignar contraseñas y habilitar login (psql interactivo):
   ```sql
   ALTER ROLE hisraa_staging_app LOGIN; \password hisraa_staging_app
   ALTER ROLE hisraa_staging_migrator LOGIN; \password hisraa_staging_migrator
   ```
5. Cadenas (formato Npgsql, endpoint directo):
   `Host=ep-xxx.REGION.aws.neon.tech;Database=hisraa_staging;Username=hisraa_staging_app;Password=...;SSL Mode=VerifyFull`
   y la equivalente con `_migrator` para `MIGRATOR_CONNECTION_STRING`.
6. No hace falta allowlist de IP (Railway no tiene IP fija en Hobby). Repetir con `deployment=production` en el proyecto de producción.

## 4. Upstash Redis

Crear dos bases (`hisraa-staging`, `hisraa-production`), TLS activado, región cercana a Vercel (`iad1` ⇒ us-east-1). Copiar la URL `rediss://default:<token>@<host>.upstash.io:6379` a `REDIS_URL` y el host a `DEPLOYMENT_REDIS_HOST`.

## 5. Cloudflare R2

1. R2 → crear buckets `hisraa-staging-private-files` y `hisraa-production-private-files` (privados, sin dominio público).
2. R2 → *Manage API tokens* → un token **por bucket**, permiso *Object Read & Write*, restringido a ese bucket. Copiar Access Key ID / Secret.
3. `FileStorage__ServiceUrl=https://<accountid>.r2.cloudflarestorage.com`, `FileStorage__Region=auto`, `FileStorage__ForcePathStyle=true`.
4. CORS no es necesario: las subidas y descargas pasan por el servidor.

## 6. Resend

1. Agregar dominios `hisraa.com` (producción) y `staging.hisraa.com` (staging) — o solo `hisraa.com` en plan Free usando otra API key.
2. Resend muestra registros MX/TXT (SPF, `send.<dominio>`) y DKIM (`resend._domainkey.<dominio>`); crearlos tal cual en Vercel DNS (sección 7). Añadir DMARC: TXT `_dmarc` → `v=DMARC1; p=none; rua=mailto:<buzón>`.
3. Una API key por entorno (*Sending access*, limitada al dominio). Staging: `Invitations__RestrictRecipients=true` y `Invitations__AllowedRecipients__0..n` con direcciones de QA.

## 7. DNS en Vercel (dominio hisraa.com)

En Vercel → Domains → `hisraa.com`. Vercel gestiona los nameservers; los registros de dominios asignados a proyectos se crean automáticamente al añadirlos al proyecto.

| Nombre | Tipo | Valor | Destino |
| --- | --- | --- | --- |
| `@` | ALIAS/A (automático) | Vercel | Proyecto web producción |
| `www` | CNAME (automático) | Vercel | Producción, configurar *Redirect to hisraa.com* (308) |
| `*` | (automático al añadir `*.hisraa.com`) | Vercel | Producción |
| `staging` | (automático) | Vercel | Proyecto web staging |
| `*.staging` | (automático al añadir `*.staging.hisraa.com`) | Vercel | Staging |
| `api` | CNAME | `<xxxx>.up.railway.app` (lo muestra Railway) | API producción |
| `api.staging` | CNAME | `<yyyy>.up.railway.app` | API staging |
| `_railway-verify.api` | TXT | valor indicado por Railway | Verificación |
| `_railway-verify.api.staging` | TXT | valor indicado por Railway | Verificación |
| registros Resend | MX/TXT | según Resend | Correo |

Los CNAME explícitos `api` y `api.staging` tienen prioridad sobre el wildcard. Los certificados wildcard de Vercel requieren que Vercel sea el DNS del dominio (lo es).

## 8. Railway (API)

1. Nuevo proyecto → *Deploy from GitHub repo* → este repositorio. Servicio `hisraa-api`, **Root Directory `backend`**. Configurar en *Settings* (Railway ya no admite `railway.json` en servicios nuevos): Builder **Dockerfile** (`Dockerfile`), Watch Paths `backend/**`, Healthcheck Path `/health/live` (timeout 120 s), Restart Policy *On Failure* (5 reintentos), 1 réplica.
2. Crear entornos `staging` y `production` (Settings → Environments). Rama: staging puede seguir `main`; producción con despliegue manual o rama `release`.
3. Variables por entorno: pegar el contenido del `*.api.env` validado (Raw Editor). Añadir `PORT=8080` (el contenedor escucha en 8080). `MIGRATOR_CONNECTION_STRING` vive como variable del servicio porque el preDeploy la necesita; queda visible para el proceso en ejecución, por lo que conviene limitar quién accede al proyecto Railway.
4. *Settings → Deploy → Pre-deploy Command* (se ejecuta antes de cada despliegue; si falla, el despliegue no se activa):
   ```sh
   sh -c 'test -n "$MIGRATOR_CONNECTION_STRING" || exit 1; ConnectionStrings__DefaultConnection="$MIGRATOR_CONNECTION_STRING" exec dotnet /app/Hisraa.Api.dll --migrate-and-seed'
   ```
5. Settings → Networking → *Custom Domain*: `api.staging.hisraa.com` (staging) y `api.hisraa.com` (producción), puerto 8080. Crear en Vercel DNS el CNAME y el TXT que muestra Railway.
6. Bootstrap del primer administrador (una sola vez por entorno, instalación vacía): añadir temporalmente `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_ADMIN_NAME` y ejecutar un one-off con la conexión del migrador:
   ```powershell
   railway link   # seleccionar proyecto y entorno
   railway ssh -- sh -c 'ConnectionStrings__DefaultConnection="$MIGRATOR_CONNECTION_STRING" dotnet /app/Hisraa.Api.dll --bootstrap-platform-admin'
   ```
   Después eliminar las variables `BOOTSTRAP_ADMIN_*`.
7. Comprobar `curl https://api.staging.hisraa.com/health/live` (200) y que cualquier otra ruta sin cabecera devuelve 401/403.

## 9. Vercel (web)

1. Proyecto `hisraa-staging`: Import repo, **Root Directory `apps/web`**, framework Next.js, Node 22+. Repetir para `hisraa-production`.
2. Environment Variables → entorno *Production* de cada proyecto: contenido del `*.web.env` correspondiente (`INTERNAL_API_KEY`, `API_BASE_URL`, `DEPLOYMENT_API_HOST`, `REDIS_URL`, `DEPLOYMENT_REDIS_HOST`, `SESSION_ENCRYPTION_KEY`, etc.). Marcar secretos como *Sensitive*.
3. Domains: producción → `hisraa.com`, `www.hisraa.com` (redirect al apex), `*.hisraa.com`. Staging → `staging.hisraa.com`, `*.staging.hisraa.com`.
4. Preview deployments: desactivarlos (Settings → Git → *Ignored Build Step* `exit 0` para ramas que no sean la de producción) o asumir que responden 404/error: no tienen variables ni dominio de tenant válidos. No cargar secretos en el entorno *Preview*.
5. Producción: rama de producción `main` con *promote* manual, o desplegar el mismo commit validado en staging.

## 10. Orden del primer despliegue y smoke test (staging)

1. Neon staging → roles → contraseñas. 2. Upstash, R2, Resend staging. 3. Validar plantillas. 4. Railway staging (pre-deploy migra) → dominio → bootstrap admin. 5. Vercel staging → dominios.

Checklist:

- [ ] `GET https://api.staging.hisraa.com/health/live` → 200; sin `X-Internal-Api-Key` otras rutas se rechazan.
- [ ] `https://admin.staging.hisraa.com` login del admin bootstrap.
- [ ] Enrolar MFA y volver a entrar con TOTP.
- [ ] Crear colegio `colegio-a` y `colegio-b`; invitar a una dirección de la allowlist; el correo llega y el enlace abre `colegio-a.staging.hisraa.com`.
- [ ] Una invitación a dirección fuera de la allowlist no se envía.
- [ ] Subir documento < 4 MB y descargarlo.
- [ ] Generar un reporte PDF.
- [ ] Aislamiento: usuario de `colegio-a` no ve datos de `colegio-b` (ni por URL directa ni cambiando subdominio).
- [ ] Una cookie/JWT de staging no autentica en producción (tras desplegarla).

## 11. Promoción a producción

Repetir secciones 3–9 con valores de producción (Neon de pago con backups, claves nuevas). Desplegar el mismo commit aprobado en staging. Antes de cada migración de producción posterior, crear una rama/backup en Neon (*Branches → Create branch* desde `main` = punto de restauración). Repetir el smoke test sin crear datos de prueba visibles.

## 12. Rollback

- **Web:** Vercel → Deployments → despliegue anterior → *Instant Rollback*.
- **API:** Railway → Deployments → *Redeploy* de la versión anterior (el pre-deploy volverá a ejecutar migraciones; solo es seguro si el esquema es compatible hacia atrás).
- **Datos:** Neon *Restore* / PITR a la rama de respaldo creada antes de migrar. Una migración destructiva requiere plan de recuperación explícito.
- No rotar `Authentication__Tokens__SigningKey` como parte de un rollback (invalida MFA).

## 13. Límites conocidos

- Vercel limita el cuerpo de las funciones a **4,5 MB**: subidas mayores fallarán hasta implementar subidas directas a R2 con URL prefirmada.
- Las cookies de sesión son *host-only*: hay que iniciar sesión por subdominio (admin y cada colegio por separado).
- AWS Amplify fue descartado: no soporta Next.js 16.
- Outbox sin coordinación multi-réplica: mantener 1 réplica de la API.

## Rotación de la clave interna

`INTERNAL_API_KEY` / `Deployment__InternalApiKey` es la única barrera entre Internet y la API: si se filtra, un atacante podría llamar a la API directamente y falsificar `X-Forwarded-For`/`X-Forwarded-Host`. Generarla con `openssl rand -base64 48`, distinta por entorno. Para rotarla: actualizar la variable en Railway y en Vercel del mismo entorno y redesplegar ambos casi a la vez (habrá unos segundos de 401 entre el BFF y la API). Tras el primer despliegue de staging, verificar con una petición que lleve un `X-Forwarded-For` inventado que la API solo honra los dos saltos más a la derecha.

## Transición de una instalación existente

- Inventariar la base, roles, bucket, conexiones y secretos activos. Restaurar un respaldo en un destino aislado antes de cambiar el tráfico. Preservar historial de migraciones, identificadores y claves de objetos.
- Si se restauran objetos de PostgreSQL, revisar la propiedad y los privilegios para que el migrador mantenga el esquema y la aplicación opere con su propio rol sin BYPASSRLS. Verificar acceso entre dos colegios con el rol de aplicación.
- Conservar la clave que protege los enrolamientos MFA durante el cambio. El cambio de nombre de cookie y prefijos Redis exige volver a iniciar sesión. Verificar invitaciones y restablecimientos emitidos con el dominio anterior y reemitir los enlaces que no sean válidos.
- El Compose anterior sigue abriendo los volúmenes locales existentes. Para una instalación nueva, usar la guía [Hisraa local y datos existentes](../../infrastructure/docker/local-data-compatibility.md).
- Después de aceptar staging, coordinar una ventana de corte, respaldar la base y el bucket y comprobar un recorrido autenticado. Conservar el origen y registrar las escrituras posteriores a la migración antes de considerar una reversión.
