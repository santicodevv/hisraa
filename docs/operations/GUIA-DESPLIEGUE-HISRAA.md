# Guía de despliegue de Hisraa: staging y producción

Esta guía es la única que necesitas seguir. Se hace **dos veces en el mismo orden: primero STAGING, luego PRODUCCIÓN.** No pases a producción hasta que staging funcione.

| | Staging (pruebas) | Producción (colegios reales) |
|---|---|---|
| Web (Vercel) | proyecto `hisraa-staging` | proyecto `hisraa-production` |
| Dominios web | `staging.hisraa.com`, `*.staging.hisraa.com` | `hisraa.com`, `www.hisraa.com`, `*.hisraa.com` |
| API (Railway) | proyecto `hisraa`, servicio `hisraa-api` | proyecto `hisraa-production`, servicio `hisraa-api` |
| Dominio API | `api.staging.hisraa.com` | `api.hisraa.com` |
| Base de datos (Neon) | proyecto `hisraa-staging` | proyecto `hisraa-production` |
| Redis (Upstash) | `hisraa-staging` | `hisraa-production` |
| Archivos (Cloudflare R2) | bucket `hisraa-staging-private-files` | bucket `hisraa-production-private-files` |
| Correo (Resend) | dominio `staging.hisraa.com` | dominio `hisraa.com` |

> **Actualización 2026-12-11: nueva topología.** Todo corre en **Railway** (web, API, Redis y bucket) y la base sigue en **Neon**. Upstash, Cloudflare R2 y el hosting de Vercel ya no se usan; Vercel solo conserva el DNS de `hisraa.com`. Para staging, sigue la sección **11**. Las secciones 1–6 quedan como referencia histórica y se reescribirán al preparar producción.

---

## 0. Antes de empezar

**Tus archivos ya preparados** (contraseñas y claves generadas; no se suben a Git ni se comparten con nadie):

```
C:\Users\WelinCode\hisraa-secrets\
├── staging\
│   ├── 1-neon-paso1-base-neondb.sql
│   ├── 2-neon-paso2-base-hisraa_staging.sql
│   ├── 3-railway-variables.env
│   └── 4-vercel-variables.env
└── production\
    ├── 1-neon-paso1-base-neondb.sql
    ├── 2-neon-paso2-base-hisraa_production.sql
    ├── 3-railway-variables.env
    └── 4-vercel-variables.env
```

Ábrelos con el Bloc de notas. En los `.env` solo tienes que reemplazar lo que dice `NEON_HOST` y `TU_...`.

**Lo que ya dejé hecho en staging:**
- Railway: proyecto `hisraa` con el servicio `hisraa-api`, configurado (carpeta, Dockerfile, healthcheck, migraciones), con sus variables normales y el dominio `api.staging.hisraa.com`.
- DNS de `api.staging.hisraa.com` creado en Vercel.
- Vercel: proyecto `hisraa-staging` con sus dominios y sus variables normales.

---

## 1. Neon: base de datos (≈5 min)

1. En [console.neon.tech](https://console.neon.tech) → **New Project**:
   - Nombre: `hisraa-staging` (en producción: `hisraa-production`).
   - Postgres **17**, región **AWS US East (N. Virginia)**.
2. Menú **SQL Editor**. Arriba, selector de base de datos: **`neondb`**.
   Pega el contenido completo de `1-neon-paso1-base-neondb.sql` → **Run**. Debe terminar sin errores.
3. En el mismo SQL Editor cambia la base de datos a **`hisraa_staging`** (en producción: `hisraa_production`). Si no aparece, recarga la página.
   Pega `2-neon-paso2-...sql` → **Run**. La tabla del final debe salir con **`false` en todas las columnas**.
4. Botón **Connect** → en *Database* elige `hisraa_staging` y **desactiva "Connection pooling"**. Copia solo el **host**: es lo que va entre `@` y `/`, con esta forma: `ep-algo-123456.us-east-2.aws.neon.tech`.
   - ⚠️ El host **no** debe contener `-pooler`. Si lo contiene, la API se niega a arrancar.
5. En `3-railway-variables.env` reemplaza **las dos** apariciones de `NEON_HOST` por ese host.

---

## 2. Upstash: Redis (≈2 min)

1. En [console.upstash.com](https://console.upstash.com) → **Create Database** → nombre `hisraa-staging` (producción: `hisraa-production`), región **US-East-1**, TLS activado.
2. En la base, pestaña **Details**, copia el **Endpoint** (por ejemplo `xxx-12345.upstash.io`) y el **Password**.
3. En `4-vercel-variables.env` reemplaza `TU_UPSTASH_ENDPOINT` (las dos veces) y `TU_UPSTASH_PASSWORD`.

---

## 3. Cloudflare R2: archivos (≈3 min)

1. En [dash.cloudflare.com](https://dash.cloudflare.com) → **R2** → **Create bucket** → nombre exacto `hisraa-staging-private-files` (producción: `hisraa-production-private-files`). No lo hagas público.
2. **R2 → Manage API Tokens → Create API Token**:
   - Permiso: **Object Read & Write**.
   - Alcance: **solo ese bucket**.
3. Copia el **Access Key ID**, el **Secret Access Key** y tu **Account ID** (aparece en la página de R2).
4. En `3-railway-variables.env` reemplaza `TU_R2_ACCOUNT_ID`, `TU_R2_ACCESS_KEY_ID...` y `TU_R2_SECRET_ACCESS_KEY...`.

---

## 4. Resend: correo (≈5 min y esperar verificación)

1. En [resend.com](https://resend.com) → **Domains → Add Domain** → `staging.hisraa.com` (producción: `hisraa.com`).
2. Resend te muestra 3 o 4 registros DNS (MX, TXT de SPF y DKIM). Créalos en **Vercel → Domains → hisraa.com → DNS Records → Add**, copiando el *Name*, el *Type* y el *Value* tal cual. En el *Name* pon solo la parte antes de `.hisraa.com`.
3. Vuelve a Resend y dale **Verify**. Puede tardar unos minutos.
4. **API Keys → Create** → permiso *Sending access* para ese dominio. Cópiala.
5. En `3-railway-variables.env` reemplaza `TU_RESEND_API_KEY...`.
   - **Solo en staging:** reemplaza también `TU_CORREO_DE_PRUEBA` por tu correo. En staging solo se envían correos a esa dirección.

---

## 5. Railway: API

### 5a. Solo en PRODUCCIÓN: crear el proyecto (en staging ya está hecho)

1. En [railway.com](https://railway.com) → **New Project → Empty Project** → renómbralo `hisraa-production`.
2. **+ Create → Empty Service** → nómbralo `hisraa-api`.
3. En el servicio → **Settings**:
   - **Source → Root Directory:** `/backend`
   - **Build → Builder:** Dockerfile; **Dockerfile Path:** `Dockerfile`
   - **Build → Watch Paths:** `backend/**`
   - **Deploy → Healthcheck Path:** `/health/live`; **Healthcheck Timeout:** `120`
   - **Deploy → Restart Policy:** On Failure, 5 reintentos
   - **Deploy → Pre-deploy Command** (copiar tal cual):
     ```
     sh -c 'set -e; test -n "$MIGRATOR_CONNECTION_STRING"; export ConnectionStrings__DefaultConnection="$MIGRATOR_CONNECTION_STRING"; dotnet /app/Hisraa.Api.dll --migrate-and-seed; if [ -n "$BOOTSTRAP_ADMIN_EMAIL" ]; then dotnet /app/Hisraa.Api.dll --bootstrap-platform-admin; fi'
     ```
4. **Settings → Networking → Custom Domain:** `api.hisraa.com`, puerto `8080`. Railway mostrará un **CNAME** y un **TXT**; créalos en Vercel → Domains → hisraa.com → DNS Records.
   - CNAME: Name `api`, Value el que diga Railway.
   - TXT: Name `_railway-verify.api`, Value el que diga Railway.

### 5b. Variables (staging y producción)

1. Servicio `hisraa-api` → **Variables → Raw Editor**.
2. Pega el contenido de `3-railway-variables.env`, ya con tus datos reemplazados.
   - En staging se **añade** a lo que ya hay. En producción es todo.
3. Añade también, **solo para el primer arranque**, el administrador inicial:
   ```
   BOOTSTRAP_ADMIN_EMAIL=tu-correo@dominio.com
   BOOTSTRAP_ADMIN_PASSWORD=una-contraseña-larga-de-12-o-más
   BOOTSTRAP_ADMIN_NAME=Tu Nombre
   ```
4. Guarda. Todavía no despliegues.

### 5c. Conectar el código y desplegar

1. Servicio → **Settings → Source → Connect Repo** → `santicodevv/knorooms.com`, rama `main`.
   - Si no aparece el repo: Railway → *Account Settings → GitHub* → dale acceso a ese repositorio. Si el repo es de otra cuenta, el dueño (`santicodevv`) tiene que instalar la app de Railway o invitarte con permisos de admin.
2. Se lanza el deploy. En **Deployments → View Logs** debes ver:
   - En *Pre-deploy*, las migraciones aplicándose y luego `PlatformAdmin`.
   - En *Deploy*, `Now listening on: http://[::]:8080`.
3. Comprueba en el navegador: `https://api.staging.hisraa.com/health/live` (producción: `https://api.hisraa.com/health/live`) → debe responder **200 / Healthy**.
4. **Borra** las tres variables `BOOTSTRAP_ADMIN_*` (el admin ya quedó creado).

---

## 6. Vercel: web

### 6a. Solo en PRODUCCIÓN: crear el proyecto (en staging ya está hecho)

1. En [vercel.com](https://vercel.com) → **Add New → Project** → importa `santicodevv/knorooms.com`.
   - **Project Name:** `hisraa-production`
   - **Root Directory:** `apps/web` (botón *Edit*)
   - **Framework:** Next.js (lo detecta solo)
   - Todavía no le des a Deploy; primero pon las variables (paso 6b) en la misma pantalla, en *Environment Variables*.
2. **Settings → Domains → Add**: `hisraa.com`, `www.hisraa.com` y `*.hisraa.com`. Como el DNS ya es de Vercel, se configuran solos.

### 6b. Variables (staging y producción)

1. **Settings → Environment Variables**.
2. Pega el contenido de `4-vercel-variables.env`. Vercel acepta pegar varias líneas de golpe en el campo *Key*.
3. Entorno: marca solo **Production**.
4. Guarda.

### 6c. Conectar Git y desplegar (staging)

1. Proyecto `hisraa-staging` → **Settings → Git → Connect Git Repository** → `santicodevv/knorooms.com`.
2. **Settings → Build and Deployment → Root Directory:** `apps/web`.
3. **Deployments → Redeploy** (o haz un push a `main`).
4. Abre `https://staging.hisraa.com`. Debe salir la página pública.

> Las URLs de *preview* de Vercel (`*.vercel.app`) responden 404. Es a propósito: la app solo funciona bajo sus dominios reales.

---

## 7. Prueba de humo (en staging, antes de producción)

- [ ] `https://api.staging.hisraa.com/health/live` → 200.
- [ ] `https://api.staging.hisraa.com/api/...` sin la clave interna → 401 (la API está protegida).
- [ ] `https://admin.staging.hisraa.com` → entrar con el admin inicial → te pide configurar MFA (TOTP) → configurarlo.
- [ ] Crear un colegio de prueba con slug `colegio-a` → abrir `https://colegio-a.staging.hisraa.com`.
- [ ] Invitar a tu correo de prueba → llega el correo → aceptar la invitación.
- [ ] Subir un documento de menos de 4 MB → descargarlo.
- [ ] Generar una boleta en PDF.
- [ ] Crear `colegio-b` y comprobar que no ve nada de `colegio-a`.

Si todo pasa, repite los pasos 1 a 6 para **producción** usando la carpeta `production\`.

---

## 8. Si algo falla

| Síntoma | Causa probable | Solución |
|---|---|---|
| El deploy de Railway falla en *Pre-deploy* | `MIGRATOR_CONNECTION_STRING` mal escrito, host con `-pooler`, o no ejecutaste los SQL | Revisa el host y vuelve a ejecutar los pasos 1.2 y 1.3 |
| La API arranca y se cae con "configuración inválida" | Falta una variable o tiene un `TU_...` / `CHANGE_ME` | El log dice cuál; corrígela en Variables |
| La web da 500 en todas las páginas | Falta `INTERNAL_API_KEY`, `REDIS_URL` o `SESSION_ENCRYPTION_KEY`, o Upstash no es `rediss://` | Vercel → Logs; revisa las variables del paso 6b |
| La web carga pero el login falla con error de servidor | `INTERNAL_API_KEY` (Vercel) ≠ `Deployment__InternalApiKey` (Railway) | Deben ser idénticas; ya lo son en los archivos generados |
| El dominio de la API no tiene certificado | DNS aún propagando | Espera 5–30 minutos; revisa el CNAME y el TXT |
| No llegan correos en staging | El destinatario no es `Invitations__AllowedRecipients__0` o el dominio no está verificado en Resend | Usa tu correo de prueba y verifica el dominio |
| Error al subir archivos grandes | Vercel limita las subidas a 4 MB | Limitación conocida; usa archivos más pequeños por ahora |

## 9. Reglas que no se rompen

- Staging y producción **nunca** comparten base, Redis, bucket ni claves (los archivos ya traen claves distintas).
- No copies datos reales de colegios a staging.
- **No cambies** `Authentication__Tokens__SigningKey` una vez en uso: protege los secretos MFA y todos tendrían que reconfigurar MFA.
- Para rotar la clave interna, cámbiala a la vez en Railway y en Vercel del mismo entorno y redespliega ambos.
- Cada cambio se prueba primero en staging; producción solo recibe lo que ya funcionó allí.

Referencia técnica ampliada: [deploy-runbook-hisraa.md](deploy-runbook-hisraa.md) y [deployment-environments.md](../architecture/deployment-environments.md).

---

## 10. Registro de avance en staging

**2026-12-11. Revisión previa al ensayo de respaldo**
- Railway `hisraa` / `staging` / `hisraa-api`: **0 despliegues**. Nunca se ha conectado el código ni ha arrancado la API.
- `3-railway-variables.env` (staging) aún tiene pendientes: `NEON_HOST`, las 3 claves `TU_R2_*`, `TU_RESEND_API_KEY` y `TU_CORREO_DE_PRUEBA`. Es decir, los pasos 1 (Neon), 3 (R2) y 4 (Resend) no están hechos.
- Los conectores de Neon y Vercel de Claude no están autorizados, así que desde aquí no se puede crear la base ni ver el proyecto web.
- **Consecuencia:** todavía no hay base ni archivos de staging de los que sacar un respaldo. El ensayo del respaldo (pg_dump + copia de archivos → restaurar en Neon/R2 → validar migraciones EF, RLS FORCE, roles, Redis y almacenamiento) necesita saber dónde están hoy la base y los archivos de origen.
- Pendiente para producción: todo (proyectos Railway `hisraa-production` y Vercel `hisraa-production` sin crear).

**2026-12-11. Renombrado completo KNOROOMS → Hisraa**
- Repo: solución `Hisraa.slnx`, proyectos y espacios de nombres `Hisraa.*`, Dockerfile (`Hisraa.Api.dll`), docs, skills y agentes. Docker local unificado en `docker-compose.yml` (base `hisraa`, roles `hisraa_migrator`/`hisraa_app`, volúmenes `hisraa_*`).
- Se conserva a propósito solo: la etiqueta interna `knorooms:mfa:totp-secret:v1` (cambiarla invalidaría los MFA ya configurados) y la URL del repositorio GitHub `santicodevv/knorooms.com` (la renombra su dueño en GitHub).
- Verificado en local: build sin advertencias; 186 pruebas unitarias + 91 de integración (1 omisión histórica) y 672 de frontend aprobadas.
- Railway staging: servicio renombrado a `hisraa-api`, endpoint privado `hisraa-api`, pre-deploy con `Hisraa.Api.dll`, variables `Deployment__ResourcePrefix`/`DEPLOYMENT_RESOURCE_PREFIX=hisraa-staging`, `FileStorage__BucketName=hisraa-staging-private-files`, `Authentication__Tokens__Audience=hisraa-staging-api`.
- Archivos de secretos: nombres cambiados a `hisraa_staging`/`hisraa_production` (base y roles), Redis `hisraa-*`, bucket `hisraa-*-private-files`.
- Pendiente: renombrar proyectos Vercel `knorooms-staging`/`knorooms-production` → `hisraa-*` (conector Vercel sin autorizar) . Repositorio GitHub ya renombrado a `santicodevv/hisraa` (remoto y docs actualizados).


---

## 11. Staging en Railway + Neon (topología vigente)

| Pieza | Recurso | Estado |
|---|---|---|
| Base | Neon `hisraa-staging` → base `hisraa_staging`, roles `hisraa_staging_app` / `hisraa_staging_migrator` (sin SUPERUSER ni BYPASSRLS), endpoint directo `ep-jolly-sky-be79ph2s.c-9.us-east-2.aws.neon.tech` | ✅ creada (vacía) |
| API | Railway `hisraa` / `staging` / `hisraa-api`, red privada `hisraa-staging-api.railway.internal:8080`, dominio `api.staging.hisraa.com` | ⚙️ configurada, sin fuente |
| Web | Railway `hisraa-web`, raíz `/apps/web`, Dockerfile, healthcheck `/api/health`, puerto 3000 | ⚙️ configurada, sin fuente ni dominio |
| Redis | Railway `Redis` (plantilla), red privada `hisraa-staging-redis.railway.internal` | ✅ |
| Archivos | Railway Bucket `hisraa-staging-private-files` (iad), conectado a la API por referencias `${{hisraa-staging-private-files.*}}` | ✅ |
| Correo | Resend, dominio `staging.hisraa.com` | ⏳ pendiente |

Variables que se ponen como **referencias**, sin copiar valores: `INTERNAL_API_KEY` de la web apunta a `${{hisraa-api.Deployment__InternalApiKey}}`, `REDIS_URL` usa `${{Redis.REDISPASSWORD}}` y las credenciales del bucket usan `${{hisraa-staging-private-files.*}}`.

### Lo que haces tú (secretos)
1. **Resend:** sigue el paso 4. Luego, en `C:\Users\WelinCode\hisraa-secrets\staging\5-railway-hisraa-api-PEGAR.env`, reemplaza `TU_RESEND_API_KEY`. Staging envía a cualquier destinatario (`Invitations__RestrictRecipients=false`): no cargar correos de personas reales ajenas a las pruebas.
2. **Railway → `hisraa-api` → Variables → Raw Editor:** pega `5-railway-hisraa-api-PEGAR.env`. Añade también las tres `BOOTSTRAP_ADMIN_*` del paso 5b.3.
3. **Railway → `hisraa-web` → Variables → Raw Editor:** pega `6-railway-hisraa-web-PEGAR.env` (`SESSION_ENCRYPTION_KEY`).
4. **Mergea** el PR del validador de Redis y bucket hacia `develop`.

### Lo que sigue después (Claude)
- Conectar `santicodevv/hisraa`, rama `develop`, a `hisraa-api` y `hisraa-web`. Se lanza el primer deploy y las migraciones en el pre-deploy.
- Validar en Neon: migraciones EF aplicadas, `relforcerowsecurity` en todas las tablas institucionales, y propietario y permisos correctos.
- Mover `staging.hisraa.com` y `*.staging.hisraa.com` del proyecto Vercel a `hisraa-web` (CNAME y TXT en el DNS de Vercel).
- Prueba de humo (sección 7) y ensayo de respaldo: `pg_dump` de Neon → restaurar en una rama aislada de Neon → validar.
