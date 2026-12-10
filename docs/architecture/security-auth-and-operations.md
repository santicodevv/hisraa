# Autenticación Propia, BFF, Sesiones, Autorización y Guía Operativa

## 1. Flujo de Autenticación y BFF (Next.js)

KNOROOMS autentica con **credenciales locales (usuario/contraseña)** y el backend emite sus propios **JWT (HS256)** y refresh tokens opacos. **Next.js actúa como Backend for Frontend (BFF)** y custodia todos los tokens en el servidor:

1. El usuario accede a `admin.knorooms.com` o `{colegio}.knorooms.com` y ve el formulario de inicio de sesión.
2. El navegador envía usuario/contraseña por `POST /api/auth/login` al BFF (mismo subdominio), que valida `Origin`.
3. El BFF llama al backend (`POST /api/auth/login`), que verifica el hash PBKDF2 de la contraseña, aplica bloqueo por intentos fallidos y emite `access_token` (JWT HS256) + `refresh_token` (opaco, 256 bits).
4. El BFF cifra los tokens con **AES-256-GCM** (`SESSION_ENCRYPTION_KEY`) y los guarda en Redis bajo un identificador de sesión criptográfico de 256 bits.
5. El navegador recibe únicamente una cookie **host-only** (`__Host-knorooms_session` en HTTPS o `knorooms_session` en HTTP local), `HttpOnly`, `SameSite=Lax`. **Ningún token llega al JavaScript del navegador ni a `localStorage`.**
6. El cierre de sesión (`POST /api/auth/logout`) revoca el refresh token en el backend y elimina la sesión de Redis.

Detalles en `docs/decisions/0004-local-credentials-and-backend-issued-jwt.md`.

### Recuperación y cambio de contraseña (9/12/2026)

La primera entrega de cierre de Identity incorpora recuperación por correo y cambio autenticado. Las rutas y validaciones están en [el contrato HTTP](api-contract.md#recuperación-y-cambio-de-contraseña). TOTP queda pendiente por acuerdo del propietario; esta entrega no desactiva ni sustituye la política MFA existente y no acredita preparación completa para producción.

La recuperación reutiliza `Invitations__SigningKey`, `Invitations__BaseDomain`, `Invitations__Scheme` y el transporte Resend predeterminado o SMTP explícito. Requiere `Database__EnableOutboxWorker=true` para procesar el envío. La firma debe ser Base64 de 32 bytes. Rotarla invalida la regeneración de enlaces pendientes de envío. El enlace usa el dominio base configurado en servidor, nunca un host proporcionado en el formulario. El token de recuperación es distinto de los JWT y refresh tokens de sesión.

Antes de usar el flujo, aplicar la migración `AddPasswordResetTokens` con el rol migrador. La nueva tabla global `password_reset_tokens` tiene RLS habilitada y forzada, limitada al modo interno Platform; no contiene un tenant seleccionable por el cliente. Las cuentas siguen siendo globales y el restablecimiento no concede acceso a colegios.

La respuesta de solicitud no revela si existe una cuenta. Hay un intervalo mínimo entre envíos por cuenta y límites HTTP. Un restablecimiento o cambio exitoso invalida enlaces anteriores, revoca refresh tokens y actualiza la marca de revocación de JWT. Los JWT nuevos preservan la precisión temporal mediante el claim firmado `issued_at_ticks`; los anteriores conservan la comprobación con `iat`. Una sesión Redis que permanezca después del restablecimiento no puede usar sus credenciales anteriores contra la API.

Login, renovación, cambio y restablecimiento serializan la verificación y emisión por cuenta, con una nueva lectura bajo bloqueo. Esto evita aceptar una contraseña o refresh token anterior desde una entidad cargada antes de un cambio concurrente.

El límite HTTP de estas tres acciones permite 20 solicitudes por minuto, separado por host validado, acción e IP remota de la API. No confía en `X-Forwarded-For`. Detrás del BFF, las personas de un mismo host y acción comparten esa IP: falta configurar un límite por IP real en el borde antes de producción. La separación impide que agotar solicitudes de recuperación consuma las de cambio o restablecimiento y que un colegio agote el contador de otro.

La validación automatizada del transporte no equivale a recibir un correo externo. La entrega efectiva depende del remitente/dominio, las credenciales del proveedor y el trabajador Outbox configurados en el entorno.

---

## 2. Políticas de Sesión, Renovación, Lockout y MFA

- **Access token JWT**: 15 minutos (`TokenLifetime.AccessTokenLifetime`).
- **Refresh token opaco**: 14 días (`TokenLifetime.RefreshTokenLifetime`), con **rotación obligatoria** en cada `POST /api/auth/refresh`; el reuso de un token revocado invalida toda la familia de sesiones del usuario.
- **Inactividad de sesión (Idle Timeout)**: 30 minutos (`SESSION_IDLE_TIMEOUT_MINUTES = 30`).
- **Duración máxima absoluta**: 8 horas (`SESSION_ABSOLUTE_TIMEOUT_MINUTES = 480`).
- **Renovación automática**: el BFF renueva silenciosamente el `access_token` usando el `refresh_token` cuando restan menos de 60 segundos de vigencia.
- **Bloqueo por fuerza bruta**: tras `MaxFailedLoginAttempts` intentos fallidos la cuenta se bloquea `LockoutMinutes` minutos (`locked_until_utc`), con auditoría `auth.login.failed` / `auth.login.succeeded`.
- **Revocación**:
  - En el BFF: eliminación inmediata de la sesión en Redis e índice `user-sessions:{sub}`.
  - En el backend: `UserAccount.SessionRevokedBeforeUtc` invalida inmediatamente cualquier JWT emitido antes de la marca de revocación, y `TenantMembership.Revoke` revoca el acceso a un colegio específico en tiempo real.
- **MFA obligatorio para roles privilegiados**:
  - Controlado por `Authentication:Tokens:EnforceMfaForPrivilegedRoles` (`true` por defecto en `appsettings.json` de producción).
  - Exige que el token contenga `amr` o `acr` con evidencia de segundo factor (`mfa`, `otp`, `totp`, `hwk`) para `PlatformAdmin`, `PlatformSupport`, `InstitutionAdmin` y `Principal`.
- **Gestión de roles y miembros desde el portal institucional**:
  - La administración institucional (`InstitutionAdmin` con `institution.roles.manage`) puede crear, renombrar, actualizar permisos y eliminar roles personalizados del colegio (`custom-*`) sin poder modificar el nombre ni eliminar los roles predefinidos del sistema ni borrar roles en uso por membresías activas o invitaciones pendientes.
  - La asignación de roles a miembros (`institution.members.manage`) exige membresía activa, prohíbe asignar `Guardian`, impide la escalada de permisos por actores no administradores, bloquea que un administrador se retire a sí mismo el rol `InstitutionAdmin` y garantiza al menos un `InstitutionAdmin` activo por colegio.
  - La edición de datos básicos del colegio desde el portal (`GET/PUT /api/tenant/settings/profile`) requiere `institution.settings.manage` (asignado por defecto a `InstitutionAdmin`), usa concurrencia optimista por `version` y restringe las escrituras exclusivamente al tenant resuelto por subdominio.

---

## 3. Estrategia de Migraciones y Pruebas

### Migraciones EF Core
- Centralizadas en `Knorooms.Modules/Common/Persistence/Migrations`.
- Nunca se utiliza `EnsureCreated()`.
- Crear nueva migración:
  ```powershell
  cd backend
  dotnet ef migrations add <NombreMigracion> --project src/Knorooms.Modules --startup-project src/Knorooms.Api --output-dir Common/Persistence/Migrations
  ```
- Aplicar migraciones localmente:
  ```powershell
  cd backend
  dotnet ef database update --project src/Knorooms.Modules --startup-project src/Knorooms.Api
  ```

### Estrategia de Pruebas
- `Knorooms.UnitTests`: pruebas de dominio, parser de subdominios y reglas de arquitectura (`NetArchTest`).
- `Knorooms.IntegrationTests`: pruebas de integración sobre **PostgreSQL 17 real** mediante `Testcontainers.PostgreSql`, verificando explícitamente `rolbypassrls = false`, políticas RLS con `.IgnoreQueryFilters()`, bloqueo de escrituras cruzadas (`SQLSTATE 42501`), integridad referencial compuesta y flujos HTTP extremo a extremo.
- `apps/web` (`Vitest`): pruebas unitarias de resolución de host, cifrado AES-256-GCM de sesión, expiración idle/absoluta, validación `returnTo` y protección CSRF.
