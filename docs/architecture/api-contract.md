# Contrato HTTP inicial (API ↔ BFF)

Contrato de los endpoints fundacionales. La API es **interna**: solo la consume el BFF de Next.js
(servidor a servidor). El navegador nunca recibe tokens ni llama directamente a la API.

## Convenciones

- Base: `API_BASE_URL` (local: `http://localhost:5080`). Todas las rutas empiezan por `/api`.
- JSON en `camelCase`. Fechas ISO-8601 en UTC. Identificadores UUID.
- Errores: `application/problem+json` (RFC 9457) con `title`, `status`, `detail`, `traceId` y,
  en validaciones, `errors: { campo: [mensajes] }`.
- Autenticación: `Authorization: Bearer <access_token>` (JWT HS256 emitido por el backend de Hisraa).
- Resolución de tenant: el BFF reenvía el host original en `X-Forwarded-Host`
  (p. ej. `colegio-a.localhost:3000`). La API extrae el *slug* del subdominio. El host **no autoriza**:
  la API exige además una membresía activa (o un acceso de soporte aprobado).
- Hosts:
  - `{APP_BASE_DOMAIN}` → sitio público (sin API autenticada).
  - `admin.{APP_BASE_DOMAIN}` → administración global (`/api/platform/*`).
  - `{slug}.{APP_BASE_DOMAIN}` → portal institucional (`/api/tenant/*`).

| Código | Significado |
| --- | --- |
| 401 | Sin token válido. |
| 403 | Autenticado, pero sin membresía/permiso, o MFA requerido (`type` termina en `/mfa-required`). |
| 404 | Tenant inexistente o recurso no visible. |
| 409 | Conflicto (p. ej. slug duplicado). |
| 423 | Institución suspendida. |

## Salud (anónimo)

- `GET /health/live` → 200.
- `GET /health/ready` → 200 si PostgreSQL responde.

## Identidad

### Recuperación y cambio de contraseña

| Ruta | Autenticación | Entrada | Resultado |
| --- | --- | --- | --- |
| `POST /api/auth/password/forgot` | Anónima | `{ email }` | `202` con respuesta genérica, exista o no una cuenta activa con credencial local. |
| `POST /api/auth/password/reset` | Anónima; exige enlace válido | `{ token, newPassword }` | `204`; `400` si el enlace venció, fue usado o es inválido. |
| `POST /api/auth/password/change` | Usuario autenticado; solo su propia cuenta | `{ currentPassword, newPassword }` | `204`; exige verificar la contraseña actual. |

La contraseña nueva admite entre 12 y 128 caracteres, con mayúsculas, minúsculas y números. No se acepta un identificador de usuario o colegio para seleccionar la cuenta que se modifica. El cambio es global para esa cuenta y no modifica sus membresías ni permisos.

El enlace de recuperación vence en 30 minutos y se consume una sola vez, mediante una transacción que serializa los cambios por cuenta. Otra solicitud, fuera del intervalo mínimo de un minuto, invalida los enlaces anteriores. Solo se persiste el hash SHA-256 del código; el Outbox conserva el identificador de recuperación, sin contraseña ni código. La entrega usa el proveedor de correo configurado para invitaciones y el dominio base configurado en servidor. Si el correo o la firma no están configurados, el servicio informa indisponibilidad para cualquier correo, sin consultar su existencia.

El BFF expone las mismas rutas relativas y valida `Origin`; el cambio autenticado exige además sesión del mismo host y `X-CSRF-Token`. Desde el login del colegio o de administración, «Olvidé mi contraseña» abre el formulario y la confirmación en el mismo panel, sin navegación ni cambio de URL; conserva el correo al volver al inicio de sesión. Las rutas `/forgot-password`, `/reset-password` y `/change-password` permanecen disponibles. El código llega en el fragmento `#token=...` del enlace y se retira de la barra al cargar el formulario; no se incluye en query strings ni se entrega un JWT al navegador.

Las tres acciones responden `429` con ProblemDetails al superar 20 solicitudes por minuto por host validado, acción e IP remota de la API. Los usuarios detrás del mismo BFF comparten la IP dentro de ese ámbito; el límite por IP real en el borde sigue siendo un requisito operativo. La contraseña actual admite hasta 256 caracteres para conservar compatibilidad con credenciales anteriores.

Restablecer o cambiar la contraseña revoca los refresh tokens y los JWT anteriores de la cuenta. El cambio autenticado elimina además las sesiones Redis del usuario. Después se requiere iniciar sesión nuevamente. Los JWT nuevos incluyen `issued_at_ticks` firmado para distinguir emisiones anteriores y posteriores a la revocación dentro del mismo segundo; se conserva `iat` para compatibilidad.

Esta entrega no implementa TOTP ni cambia la exigencia configurable de MFA.

### `GET /api/me` (autenticado, cualquier host)

```json
{
  "userId": "uuid",
  "displayName": "Ana Pérez",
  "email": "ana@example.com",
  "platformRoles": ["PlatformAdmin"],
  "memberships": [
    { "membershipId": "uuid", "tenantId": "uuid", "tenantSlug": "colegio-a", "tenantName": "Colegio A", "status": "Active" }
  ]
}
```

## Administración global (host `admin.*`)

| Método y ruta | Permiso | Cuerpo | Respuesta |
| --- | --- | --- | --- |
| `GET /api/platform/institutions` | `platform.institutions.read` | — | `InstitutionDto[]` |
| `GET /api/platform/institutions/{id}` | `platform.institutions.read` | — | `InstitutionDto` |
| `POST /api/platform/institutions` | `platform.institutions.manage` | `{ "slug": "colegio-a", "name": "Colegio A" }` | 201 `InstitutionDto` |
| `POST /api/platform/institutions/{id}/suspend` | `platform.institutions.manage` | — | 204 |
| `POST /api/platform/institutions/{id}/activate` | `platform.institutions.manage` | — | 204 |
| `POST /api/platform/institutions/{id}/administrators` | `platform.institutions.manage` | `{ "email": "director@colegio-a.edu.do" }` | 201 `{ "membershipId": "uuid" }` |
| `POST /api/platform/support-access-requests` | `platform.support.request-access` | `{ "tenantId", "reason", "permissions": ["institution.members.read"], "durationMinutes": 240 }` | 201 `SupportAccessGrantDto` |

`InstitutionDto`: `{ "id", "slug", "name", "status": "Active" | "Suspended", "createdAt" }`.

El usuario indicado en `administrators` debe haber iniciado sesión al menos una vez (aprovisionamiento JIT).

## Portal institucional (host `{slug}.*`)

### `GET /api/tenant/context` (miembro activo o soporte con acceso aprobado)

```json
{
  "tenant": { "id": "uuid", "slug": "colegio-a", "name": "Colegio A", "status": "Active" },
  "accessType": "Member",
  "membershipId": "uuid",
  "roles": [{ "id": "uuid", "code": "InstitutionAdmin", "name": "Administrador institucional" }],
  "permissions": ["institution.members.read", "institution.members.manage"],
  "supportAccessExpiresAt": null
}
```

`accessType`: `Member` | `Support`.

| Método y ruta | Permiso | Respuesta |
| --- | --- | --- |
| `GET /api/tenant/members` | `institution.members.read` | `MemberDto[]` |
| `PUT /api/tenant/members/{membershipId}/roles` | `institution.members.manage` | Body `{ "roleIds": ["uuid"] }` → 204 |
| `POST /api/tenant/members/{membershipId}/revoke` | `institution.members.manage` | 204 |
| `GET /api/tenant/roles` | `institution.roles.read` | `RoleDto[]` |
| `GET /api/tenant/roles/permissions` | `institution.roles.manage` | `[{ "code", "name", "description", "module" }]` |
| `POST /api/tenant/roles` | `institution.roles.manage` | Body `{ "name", "description", "permissions" }` → 201 `RoleDto` |
| `PUT /api/tenant/roles/{roleId}` | `institution.roles.manage` | Body `{ "name", "description" }` → 204 |
| `PUT /api/tenant/roles/{roleId}/permissions` | `institution.roles.manage` | Body `{ "permissions": ["..."] }` → 204 |
| `DELETE /api/tenant/roles/{roleId}` | `institution.roles.manage` | 204 |
| `GET /api/tenant/settings/profile` | `institution.context.read` | `TenantSettingsProfileDto` |
| `PUT /api/tenant/settings/profile` | `institution.settings.manage` | Body `{ "name", "contactEmail", "phone", "address", "version" }` → 200 `TenantSettingsProfileDto` |
| `GET /api/tenant/support-access` | `institution.support-access.read` | `SupportAccessGrantDto[]` |
| `POST /api/tenant/support-access/{id}/approve` | `institution.support-access.manage` | 204 |
| `POST /api/tenant/support-access/{id}/reject` | `institution.support-access.manage` | 204 |
| `POST /api/tenant/support-access/{id}/revoke` | `institution.support-access.manage` | 204 |
| `GET /api/tenant/audit-logs?limit=50` | `institution.audit.read` | `AuditLogEntryDto[]` |

- `MemberDto`: `{ "membershipId", "userId", "displayName", "email", "status": "Active" | "Revoked", "roles": ["InstitutionAdmin"], "roleIds": ["uuid"], "createdAt" }`.
- `RoleDto`: `{ "id", "code", "name", "description", "isSystem", "permissions": ["..."], "memberCount": 0 }`.
- `TenantSettingsProfileDto`: `{ "name", "slug", "contactEmail", "phone", "address", "version" }`.
- `SupportAccessGrantDto`: `{ "id", "tenantId", "requestedByUserId", "reason", "permissions": [], "durationMinutes", "status": "Requested" | "Approved" | "Rejected" | "Revoked", "requestedAt", "approvedAt", "expiresAt", "revokedAt" }`.

La gestión de roles personalizados (`POST/PUT/DELETE /api/tenant/roles`) exige `InstitutionAdmin` y `institution.roles.manage`, genera códigos `custom-<12 hex>` en el servidor, bloquea la edición/eliminación de roles de sistema (`409 Role.SystemRoleLocked`) y la eliminación de roles en uso por membresías activas (`409 Role.InUse`) o invitaciones pendientes (`409 Role.InUseByInvitation`). El reemplazo de roles de miembros (`PUT /api/tenant/members/{membershipId}/roles`) exige membresía activa, bloquea `Guardian`, impide quitarse el propio `InstitutionAdmin` (`409 Membership.CannotRemoveOwnAdmin`), exige conservar al menos un administrador activo (`409 Membership.LastAdmin`) e impide que actores no administradores deleguen permisos que no poseen (`403`). La edición de datos del colegio desde el portal (`PUT /api/tenant/settings/profile`) exige `institution.settings.manage`, opera estrictamente sobre el `TenantId` resuelto por subdominio, aplica concurrencia optimista por `version` (`409 Institution.Modified`) y no permite alterar `slug`, estado ni datos de onboarding o comerciales.

## Estructura Académica Institucional (host `{slug}.*`, `/api/tenant/academic/*`)

| Método y ruta | Permiso | Cuerpo | Respuesta |
| --- | --- | --- | --- |
| `GET /api/tenant/academic/overview` | `institution.academic.read` (`TeacherAssignments` vacío sin `institution.academic.assignments.read`) | — | `AcademicStructureOverviewDto` |
| `GET /api/tenant/academic/years` | `institution.academic.years.read` | — | `AcademicYearDto[]` |
| `GET /api/tenant/academic/years/options` | `institution.context.read` | — | `SchoolYearOptionsDto { currentYearId, nextYearId, years: [{ id, code, startDate, endDate, isClosed }] }`. Año actual: el abierto que contiene la fecha de RD; si no hay, el abierto más reciente que ya empezó; si ninguno empezó, el abierto más próximo; sin abiertos, el más reciente. Año siguiente: el primero que empieza después del actual. Alimenta el selector global del año de trabajo del portal (cookie `hisraa_school_year`, solo preferencia; el servidor la valida contra estos años). |
| `POST /api/tenant/academic/years` | `institution.academic.manage` | `{ "code", "name", "startDate", "endDate" }` | 201 `AcademicYearDto` |
| `POST /api/tenant/academic/years/{id}/prepare-next` | `institution.academic.manage` | `{ "code"?, "name"?, "startDate"?, "endDate"? }` (solo si el año siguiente no existe; lo que falte se deduce del año `{id}` + 1 año, código `2026-2027` → `2027-2028`) | 200 `PrepareNextYearResultDto { nextYearId, nextYearCode, yearCreated, sectionsCreated, sectionsSkipped }`. Crea el año siguiente cerrado si falta y copia los cursos del año `{id}` (grado, sección, tanda, cupo) **sin** estudiantes, tutor ni materias con docente. Idempotente (no duplica cursos). 404 `AcademicYear.NotFound` para años de otro colegio; 409 `AcademicYear.DuplicateCode`; auditoría `academic.year_prepared`. |
| `POST /api/tenant/academic/years/{id}/close` | `institution.academic.manage` | — | 204 |
| `POST /api/tenant/academic/years/{id}/reopen` | `institution.academic.manage` | — | 204 |
| `GET /api/tenant/academic/grade-levels` | `institution.academic.grades.read` | — | `GradeLevelDto[]` |
| `POST /api/tenant/academic/grade-levels` | `institution.academic.manage` | `{ "stage", "officialGradeNumber", "code", "displayName" }` | 201 `GradeLevelDto` |
| `GET /api/tenant/academic/sections` | `institution.academic.grades.read` | — | `SchoolSectionDto[]` |
| `POST /api/tenant/academic/sections` | `institution.academic.manage` | `{ "academicYearId", "gradeLevelId", "code", "shift", "capacity" }` | 201 `SchoolSectionDto` |
| `GET /api/tenant/academic/subjects` | `institution.academic.subjects.read` | — | `SubjectDto[]` |
| `POST /api/tenant/academic/subjects` | `institution.academic.manage` | `{ "code", "name" }` | 201 `SubjectDto` |
| `GET /api/tenant/academic/teacher-assignments` | `institution.academic.assignments.read` | — | `TeacherAssignmentDto[]`, solo asignaciones por sección |
| `GET /api/tenant/academic/teacher-assignments/paged?academicYearId&search&page=1&pageSize=10` | `institution.academic.assignments.read` | — | `TeacherAssignmentPageDto` `{ items: TeacherAssignmentDto[], total, page, pageSize }` · 400 `TeacherAssignment.InvalidPage` |
| `GET /api/tenant/academic/teacher-assignments/by-teacher?academicYearId&search&page=1&pageSize=5` | `institution.academic.assignments.read` | — | `TeacherAssignmentGroupPageDto` `{ items: [{ teacherMembershipId, teacherDisplayName, assignments: TeacherAssignmentDto[] }], total, page, pageSize }`. Este listado y `paged` incluyen las clases técnicas (`sectionId: null`, con `technicalGroupId` y `technicalTrackName`) solo si el colegio tiene el módulo `technical` · 400 `TeacherAssignment.InvalidPage` |
| `POST /api/tenant/academic/teacher-assignments` | `institution.academic.manage` | `{ "sectionId", "subjectId", "teacherMembershipId" }` | 201 `TeacherAssignmentDto` |
| `GET /api/tenant/academic/grade-plans` | `institution.academic.grades.read` | — | `GradePlanDto[]` `{ gradeLevelId, gradeLevelName, sectionsCount, subjectIds[] }`. Plan de materias de cada grado, ordenado por etapa y número oficial. El plan no depende del año: se mantiene al preparar el año siguiente. |
| `PUT /api/tenant/academic/grade-levels/{id}/subjects` | `institution.academic.manage` | `{ "subjectIds": [] }` (máx. 60, sin vacíos) | 200 `GradePlanDto`. Reemplaza el plan del grado. No retira docentes: una materia asignada que sale del plan aparece como «fuera del plan». Errores: `GradeLevel.NotFound` (404, también para otro colegio), `GradePlan.UnknownSubject` / `GradePlan.InvalidSubjects` (400). Si el colegio tiene el módulo `technical`, una materia técnica nueva en el plan responde `GradePlan.TechnicalSubject` (400): se planifica en la técnica; las que ya estaban se conservan. Auditoría `academic.grade_plan_updated`. |
| `GET /api/tenant/academic/teacher-load?academicYearId&search&status=all\|incomplete\|complete&page=1&pageSize=10` | `institution.academic.assignments.read` | — | `TeacherLoadBoardDto { academicYearId, academicYearCode, yearClosed, total, page, pageSize, sectionsCount, completeSections, missingAssignments, gradesWithoutPlan, items[] }`. Sin año usa el año abierto más reciente. Cada curso trae `plannedCount`, `coveredCount` y `slots[]` (`subjectId, subjectName, isTechnical, inPlan, assignmentId, teacherMembershipId, teacherDisplayName`). Los totales del resumen cuentan todos los cursos del año, antes de filtrar. Errores: `TeacherLoad.InvalidQuery` (400), `AcademicYear.NotFound` (404). |
| `DELETE /api/tenant/academic/years/{id}` | `institution.academic.manage` | — | 204 · 409 `AcademicYear.HasDependencies` |
| `DELETE /api/tenant/academic/grade-levels/{id}` | `institution.academic.manage` | — | 204 · 409 `GradeLevel.HasSections` o `GradeLevel.HasTechnicalClasses` (aún hay docentes en sus técnicas) |
| `DELETE /api/tenant/academic/sections/{id}` | `institution.academic.manage` | — | 204 · 409 `Section.HasDependencies` |

La eliminación de estructura académica solo procede sin datos dependientes; el historial nunca se borra en cascada. Un año escolar con secciones, periodos, matrículas, asignaciones docentes o políticas de evaluación responde `409 application/problem+json` con `title: AcademicYear.HasDependencies` y un `detail` en español que enumera lo que impide borrarlo y sugiere cerrar el año. Un grado con secciones responde `409` con `GradeLevel.HasSections`. Una sección con matrículas, asignaciones docentes, asistencia (diaria o por curso) o calificaciones (publicaciones o revisión final) responde `409` con `Section.HasDependencies`; su tutor, al ser configuración de la propia sección, se retira junto con ella. Un identificador de otro colegio responde `404`. Cada eliminación queda en auditoría (`academic.year_deleted`, `academic.grade_level_deleted`, `academic.section_deleted`). El portal muestra la acción «Eliminar» solo con `institution.academic.manage`, pide confirmación y presenta el `detail` del conflicto dentro del diálogo.

Solo puede haber un año escolar abierto por colegio. Crear o reabrir otro requiere cerrar primero el abierto, aunque las fechas no se solapen. Si existe otro abierto, ambos endpoints responden `409 application/problem+json` con `title: AcademicYear.OpenYearExists` y un mensaje que identifica el año que debe cerrarse. Las operaciones de creación, cierre y reapertura se serializan por colegio dentro de una transacción, reutilizando el bloqueo de escrituras institucionales, para proteger también las solicitudes concurrentes. El cierre es explícito; la fecha de fin no cierra automáticamente el año. Los registros históricos existentes se conservan.

La asignación de carga docente exige una membresía activa del colegio con el rol institucional `Teacher` y una cuenta de usuario activa. Un miembro con varios roles es elegible si incluye `Teacher`; ser administrador por sí solo no habilita la asignación. El backend responde `400 application/problem+json` con `title: TeacherAssignment.NotTeacher` para miembros sin ese rol y `title: TeacherAssignment.InactiveOrMissingMember` para una membresía inexistente, ajena o inactiva, o una cuenta desactivada.

Crear un grado equivalente en el mismo nivel educativo del colegio responde `409 application/problem+json` con `title: GradeLevel.DuplicateGrade`: se compara el número oficial o el nombre normalizado (mayúsculas y espacios). Un código de grado repetido conserva `GradeLevel.DuplicateCode`. Crear una sección con el mismo código y año escolar en grados equivalentes responde `409` con `title: Section.DuplicateCode`, aunque los grados históricos tengan identificadores distintos. La tanda no permite repetir esa sección. Ambas creaciones se serializan por colegio dentro de una transacción para impedir duplicados concurrentes. El portal presenta el mensaje del conflicto en el toaster y conserva el formulario para corregirlo.

## Técnicas del politécnico (host `{slug}.*`, `/api/tenant/technical-tracks`)

Solo existe con el módulo `technical` (`[RequiresModule("technical")]`): sin él, todas las rutas responden 404 `Entitlement.ModuleDisabled`. Las escrituras exigen el módulo en `Enabled` (`ReadOnly` responde 403). Nunca se recibe `TenantId`; todo identificador de otro colegio responde como inexistente. Tablas `technical_tracks` y `technical_track_subjects` con RLS `ENABLE` + `FORCE` y claves foráneas compuestas `(tenant_id, id)`.

| Endpoint | Permiso | Cuerpo | Respuesta y errores |
|---|---|---|---|
| `GET /api/tenant/technical-tracks?search&academicYearId&page=1&pageSize=10` | `institution.academic.grades.read` | — | `TechnicalTrackPageDto { totalCount, page, pageSize, items[] }`. Cada técnica: `id, code, name, capacity` (`null` = sin límite), `isActive, plans[]` con `gradeLevelId, gradeLevelName, subjectIds[], enrolledCount` por cada grado Técnico-Profesional. `enrolledCount` es la ocupación del `academicYearId` indicado (0 sin año). Activas primero, luego por nombre. Error `TechnicalTrack.InvalidQuery` (400: página < 1, tamaño > 50, búsqueda > 100). |
| `GET /api/tenant/technical-tracks/options` | `institution.academic.grades.read` | — | `TechnicalTrackOptionsDto { grades[], subjects[] }`: grados de modalidad Técnico-Profesional y materias técnicas. |
| `POST /api/tenant/technical-tracks` | `institution.academic.manage` | `{ code, name, capacity?, isActive? }` | 201 `TechnicalTrackDto`. Código ≤ 20 en mayúsculas, único por colegio (409 `TechnicalTrack.DuplicateCode`); nombre ≤ 120; cupo vacío o 1–1000 (400 `TechnicalTrack.InvalidCapacity`). Auditoría `technical.track_created`. |
| `PUT /api/tenant/technical-tracks/{id}` | `institution.academic.manage` | igual | 200 `TechnicalTrackDto`. 404 `TechnicalTrack.NotFound`. Auditoría `technical.track_updated`. |
| `PUT /api/tenant/technical-tracks/{id}/grade-levels/{gradeLevelId}/subjects` | `institution.academic.manage` | `{ "subjectIds": [] }` (máx. 30, sin vacíos) | 200 `TechnicalTrackDto`. Reemplaza los módulos de la técnica en ese grado. Errores: `GradeLevel.NotFound` (404), `TechnicalPlan.GradeNotTechnical` (400, grado sin modalidad Técnico-Profesional), `TechnicalPlan.UnknownSubject` / `TechnicalPlan.SubjectNotTechnical` (400). Auditoría `technical.plan_updated`. |

| `GET /api/tenant/technical-tracks/availability?academicYearId&gradeLevelId` | `institution.enrollments.read` | — | `TechnicalTrackAvailabilityDto[] { id, code, name, capacity, enrolledCount, remainingSeats, hasPlan }`: solo técnicas activas, con el cupo que les queda en ese grado y año (`remainingSeats` `null` = sin límite). |
| `GET /api/tenant/technical-tracks/students-without-track?academicYearId&page=1&pageSize=10` | `institution.enrollments.read` | — | `StudentsWithoutTechnicalTrackPageDto { totalCount, page, pageSize, items[] }` con `enrollmentId, studentId, studentCode, studentFullName, gradeLevelId, gradeLevelName, sectionCode, status`. Matrículas del año en grados Técnico-Profesional sin técnica, sin contar retiros ni traslados. Error `TechnicalEnrollment.InvalidQuery` (400: página < 1 o tamaño > 50). |
| `PUT /api/tenant/technical-tracks/enrollments/{enrollmentId}` | `institution.enrollments.manage` | `{ "technicalTrackId": "guid" \| null }` | 200 `EnrollmentTechnicalTrackDto { enrollmentId, technicalTrackId, technicalTrackName }`. `null` quita la técnica. Errores: `Enrollment.NotFound` (404), `TechnicalTrack.NotFound` (404), `AcademicYear.Closed` (409), `TechnicalEnrollment.EnrollmentInactive` (409, matrícula retirada o trasladada), `TechnicalEnrollment.GradeNotTechnical` (400), `TechnicalEnrollment.TrackInactive` (400), `TechnicalEnrollment.CapacityExceeded` (409), `Enrollment.SameTechnicalTrack` (409). Auditoría `technical.enrollment_track_changed`. |
| `GET /api/tenant/technical-tracks/teacher-load?academicYearId&search&status=all\|incomplete\|complete&page=1&pageSize=10` | `institution.academic.assignments.read` | — | `TechnicalLoadBoardDto { academicYearId, academicYearCode, yearClosed, total, page, pageSize, groupsCount, completeGroups, missingAssignments, groupsWithoutPlan, items[] }`. Cada clase es una técnica en un grado: `technicalTrackId, technicalTrackCode, technicalTrackName, isTrackActive, gradeLevelId, gradeLevelName, studentsCount` (activos de todas las secciones), `plannedCount, coveredCount, slots[]` (igual que en `academic/teacher-load`). Sin año usa el año abierto más reciente. Errores: `TeacherLoad.InvalidQuery` (400), `AcademicYear.NotFound` (404). |
| `POST /api/tenant/technical-tracks/teacher-assignments` | `institution.academic.manage` | `{ academicYearId, gradeLevelId, technicalTrackId, subjectId, teacherMembershipId }` | 201 `TeacherAssignmentDto` con `sectionId` y `sectionCode` en `null`, y `technicalGroupId` y `technicalTrackName`. Crea el grupo técnico si es la primera asignación. Errores: `AcademicYear.NotFound`, `GradeLevel.NotFound`, `TechnicalTrack.NotFound` (404); `AcademicYear.Closed`, `TechnicalLoad.TrackInactive`, `TeacherAssignment.Duplicate` (409); `TechnicalLoad.GradeNotTechnical`, `TechnicalLoad.SubjectNotInPlan`, `TeacherAssignment.InactiveOrMissingMember`, `TeacherAssignment.NotTeacher` (400). Cambiar o retirar usa `academic/teacher-assignments/{id}`. Auditoría `technical.teacher_assigned`. |

**Técnica del estudiante (fase 2).** Se guarda en la matrícula de cada año (`student_enrollments.technical_track_id`, llave foránea compuesta `(tenant_id, technical_track_id)`), así queda el historial. El cupo es por técnica, grado y año: cuentan todas las matrículas del año menos las retiradas o trasladadas, y se valida bajo el bloqueo por colegio, así que dos personas no pueden ocupar a la vez el último lugar. Bajar el cupo no saca a nadie. `POST /api/tenant/enrollments` acepta `technicalTrackId` opcional con las mismas validaciones (sin el módulo en `Enabled` responde 403 `Entitlement.ReadOnly`). `StudentEnrollmentDto` y `latestEnrollment` del expediente incluyen `technicalTrackId`, `technicalTrackName` y `requiresTechnicalTrack` (grado Técnico-Profesional). La colocación al año siguiente copia la técnica del año anterior cuando el módulo está activo y el grado nuevo es Técnico-Profesional, sin frenarse por cupo; cada candidato trae `technicalTrackId`, `technicalTrackName` y `technicalTrackWithoutPlan` (la técnica no tiene plan en el grado nuevo). El cambio de sección conserva la técnica. Apagar el módulo no borra técnicas, planes ni la técnica de cada matrícula.

**Clases técnicas (fase 4).** Calificaciones y asistencia usan los mismos endpoints para una clase técnica, identificada por `teacherAssignmentId`: `sectionId` viaja en `null`, la respuesta trae `technicalGroupId` (o `selectedTechnicalGroupId`) y cada estudiante su `sectionCode`. `grade_period_publications` y `course_attendance_records` guardan una sección **o** un grupo técnico, nunca ambos, y RLS rechaza matrículas ajenas a la técnica. Con el módulo apagado estas clases no se listan ni aceptan escrituras; sus registros se conservan. En las materias generales nada cambia.

## Expedientes Estudiantiles y Tutores (host `{slug}.*`, `/api/tenant/students/*`)

| Método y ruta | Permiso | Cuerpo | Respuesta |
| --- | --- | --- | --- |
| `GET /api/tenant/students/overview` | `institution.students.read` o `institution.guardians.read` (cada lista solo con su permiso) | — | `StudentDirectoryOverviewDto` |
| `GET /api/tenant/students` | `institution.students.read` | — | `StudentDto[]` |
| `POST /api/tenant/students` | `institution.students.manage` | `{ "studentCode", "firstName", "lastName", "birthDate", "sigerdExternalId" }` | 201 `StudentDto` |
| `POST /api/tenant/students/{id}/deactivate` | `institution.students.manage` | — | 204 |
| `POST /api/tenant/students/{id}/activate` | `institution.students.manage` | — | 204 |
| `GET /api/tenant/students/guardians` | `institution.guardians.read` | — | `GuardianDto[]` |
| `POST /api/tenant/students/guardians` | `institution.students.manage` | `{ "fullName", "email", "phoneNumber" }` | 201 `GuardianDto` |
| `POST /api/tenant/students/{studentId}/guardians` | `institution.students.manage` | `{ "guardianId", "relationshipType", "hasAcademicAccess", "hasFinancialResponsibility", "hasPickupAuthorization" }` | 201 `StudentGuardianSummaryDto` |
| `DELETE /api/tenant/students/{studentId}/guardians/{guardianId}` | `institution.students.manage` | — | 204 |

La desvinculación elimina únicamente la relación entre el estudiante y el responsable del colegio activo, incluidos los indicadores de acceso y responsabilidad de esa relación. Conserva el registro del responsable, su cuenta y sus vínculos con otros estudiantes; permite volver a vincularlo. Un vínculo inexistente, ya desvinculado o ajeno al colegio devuelve 404 (`StudentGuardian.NotFound`). La eliminación y la auditoría `student.guardian_unlinked` se guardan juntas; la auditoría identifica el vínculo, el estudiante y el responsable mediante sus IDs, sin copiar nombres ni correos. Esta operación no implementa un portal familiar ni modifica membresías o roles institucionales.

## Identidad documental de responsables (host `{slug}.*`)

Base: `/api/tenant/students/guardians/{guardianId}/identity-document`. Registrar un responsable no exige archivos. Los documentos pertenecen al responsable del colegio y se reutilizan entre sus estudiantes; desvincularlo no los elimina.

| Método y ruta relativa | Permiso | Entrada | Respuesta |
| --- | --- | --- | --- |
| `GET /` | `institution.documents.read` | — | `GuardianIdentityDocumentDto` |
| `PUT /` | `institution.documents.manage` | Multipart: `expectedVersion` opcional en primera carga, `pdf` o bien `front` y `back` | 200 `GuardianIdentityDocumentDto` |
| `POST /verify` | `institution.documents.manage` | `{ "expectedVersion": "UUID" }` | 200 `GuardianIdentityDocumentDto` |
| `GET /files/{fileId}` | `institution.documents.read` | — | Contenido privado PDF/JPEG/PNG, `Cache-Control: no-store` |

El DTO contiene `guardianId`, `status` (`PendingDocument`, `PendingReview`, `Verified`), `version` nullable, `files` (`slot`: `Pdf`, `Front` o `Back`; `id`, `originalFileName`, `contentType`, `sizeBytes`, `createdAtUtc`), `verifiedByUserId` y `verifiedAtUtc`. La primera consulta sin archivos devuelve `PendingDocument`, versión nula y lista vacía. Subir o reemplazar produce `PendingReview`; únicamente la revisión manual produce `Verified`. Un reemplazo borra los datos de revisión anterior y cambia la versión. Las escrituras requieren además el módulo comercial `students` habilitado y vigente; la consulta histórica sigue disponible.

Se admiten un PDF con ambas caras o dos imágenes JPG/PNG, con límite de 10 MiB por archivo y 22 MiB por petición multipart. El backend comprueba extensión y firma de contenido, sin confiar en el MIME enviado. La revisión humana determina si las caras son legibles y corresponden al documento; cargar un archivo no acredita identidad. Versiones desactualizadas devuelven 409 (`GuardianDocument.VersionConflict`); recursos ajenos o inexistentes, 404. Los archivos reemplazados dejan de estar accesibles antes de intentar su limpieza física.

Se reutilizan los permisos documentales existentes, sin ampliar plantillas de roles: Administración y Secretaría/Registro tienen lectura y gestión; Dirección, Coordinación, Docentes y Responsables no reciben acceso por sus permisos generales de estudiantes/archivos. Los roles personalizados dependen de sus permisos efectivos. Los archivos de propósito `GuardianIdentity` no pueden consultarse ni eliminarse mediante `/api/tenant/files/{id}`. Ninguna respuesta expone claves S3 ni enlaces públicos.

`guardian_identity_documents` tiene RLS forzado, unicidad por `(tenant_id, guardian_id)`, claves foráneas compuestas hacia responsable/archivos/membresía revisora y concurrencia por `Revision`. El conjunto documental, su revisión y la auditoría se guardan transaccionalmente. Las acciones `guardian.identity_document_replaced` y `guardian.identity_document_verified` registran identificadores y versión, sin nombres, correos, números de cédula ni contenido. El BFF exige Origin y CSRF para las mutaciones, limita multipart y transmite binarios sin entregar tokens al navegador.

## Inscripción de estudiantes nuevos (host `{slug}.*`, `/api/tenant/admissions`)

Diseño y fases: [inscripcion-reinscripcion-rd.md](../product/inscripcion-reinscripcion-rd.md). Una solicitud recoge los datos del estudiante y del tutor principal, el centro de procedencia y los documentos recibidos. Los documentos pendientes no bloquean la solicitud.

| Método y ruta relativa | Permiso | Entrada | Respuesta |
| --- | --- | --- | --- |
| `GET /?status=` | `institution.students.read` | `status` opcional: `Pending`, `Accepted`, `Rejected` | `AdmissionApplicationDto[]` (más recientes primero, máx. 500) |
| `POST /` | `institution.students.manage` | `UpsertAdmissionApplicationRequest` | 201 `AdmissionApplicationDto` |
| `PUT /{id}` | `institution.students.manage` | `UpsertAdmissionApplicationRequest` | 200; 409 `Admission.NotPending` si ya fue decidida |
| `POST /{id}/accept` | `institution.students.manage` | `{ "studentCode": "EST-2026-001" }` | 200; crea expediente, tutor y vínculo; 409 `Student.DuplicateCode` |
| `POST /{id}/reject` | `institution.students.manage` | `{ "reason": "…" }` (5–500) | 200 |

La entrada exige año escolar abierto y grado de la institución (`Admission.InvalidYear`, `Admission.YearClosed`, `Admission.InvalidGrade`), nombres, fecha de nacimiento, nombre y parentesco del tutor y al menos un teléfono o correo del tutor. `receivedRequirementIds` solo admite requisitos activos del catálogo del colegio (`Admission.InvalidDocuments`). Al aceptar se reutiliza un tutor existente con el mismo correo o cédula (hermanos); el vínculo se crea con acceso académico, responsabilidad financiera y autorización de recogida. La aceptación respeta el límite comercial de estudiantes activos y se guarda en una transacción con su auditoría (`admission.created`, `admission.updated`, `admission.accepted`, `admission.rejected`).

`admission_applications` tiene RLS forzado, claves foráneas compuestas hacia año escolar, grado y estudiante, y una restricción que impide estados incoherentes (aceptada sin estudiante, rechazada sin motivo). Recursos de otro colegio devuelven 404 (`Admission.NotFound`).

## Reinscripción y promoción de fin de año (host `{slug}.*`, `/api/tenant/reinscriptions`)

Fases 2 y 3 de [inscripcion-reinscripcion-rd.md](../product/inscripcion-reinscripcion-rd.md). El resultado de cada estudiante del año de origen se calcula con las notas finales publicadas (media de P1–P4 vigentes por materia), el mínimo aprobatorio de la política de evaluación del año (70 si no hay) y la regla del colegio.

| Método y ruta relativa | Permiso | Entrada | Respuesta |
| --- | --- | --- | --- |
| `GET /rule` | `institution.students.read` | — | `{ maxPendingSubjects, isDefault }` (por defecto 3) |
| `PUT /rule` | `institution.students.manage` | `{ "maxPendingSubjects": 0-20 }` | 200 regla |
| `GET /?sourceAcademicYearId=&targetAcademicYearId=` | `institution.students.read` | — | `ReinscriptionOverviewDto` |
| `POST /` | `institution.students.manage` | `{ sourceAcademicYearId, targetAcademicYearId, items[] }` (máx. 1000) | 200 `{ savedCount, overview }` |

Resultado calculado: toda materia reprobada va a recuperación. `Incomplete` si alguna materia no tiene los cuatro períodos publicados o la sección no tiene materias; `PendingRecovery` mientras falte una completiva, una extraordinaria o el examen de una asignatura pendiente del año anterior; tras la extraordinaria, si quedan reprobadas hasta `maxPendingSubjects`, `PromotedWithPending` (pasa debiéndolas, guardadas en `pendingSubjectIds`) y, si quedan más, `Repeats`; `Repeats` también si reprobó el examen de una asignatura que debía; `Promoted` sin reprobadas. El grado sugerido es el siguiente número oficial (mismo nivel y modalidad preferidos) o el mismo grado si repite. Cada ítem guarda `Reinscribed` (exige grado destino y un resultado decidido; `finalResult` permite corregir el calculado) o `NotReturning`. Volver a guardar actualiza la decisión (una por matrícula de origen). Errores: `Reinscription.SameYear`, `InvalidYear`, `TargetBeforeSource`, `TargetClosed`, `InvalidEnrollment`, `InvalidGrade`, `InvalidDocuments`, `ResultRequired`, `GradeRequired`.

### Recuperación de materias (completiva y extraordinaria)

`PUT /recoveries` (`institution.students.manage`) con `{ sourceAcademicYearId, sourceEnrollmentId, subjectId, completiveScore, extraordinaryScore }` → `SubjectOutcomeDto`. Completiva = 50 % nota final + 50 % examen; si no alcanza el mínimo, extraordinaria = 30 % nota final + 70 % examen. El resumen añade a cada materia reprobada `completiveScore`, `extraordinaryScore`, `recoveryStatus` (`PendingCompletive`, `PendingExtraordinary`, `Recovered`, `Failed`, `NotRequired` si el estudiante ya repite) y `recoveryScore`. Exige el año de origen cerrado. Si el estudiante ya tenía decisión guardada y no se corrigió a mano, se actualizan su resultado, grado destino y asignaturas pendientes. Tabla `subject_recoveries` con RLS ENABLE + FORCE. Errores: `SubjectRecovery.CompletiveRequired`, `ExtraordinaryNotNeeded`, `InvalidScore`, `Recovery.SubjectNotFailed`, `YearOpen` (409), `NotRequired` (409), `EnrollmentNotFound` (404).

### Asignaturas pendientes del año anterior

Cada fila del resumen trae `carriedSubjects`: las asignaturas que el estudiante debe del año anterior (`{ sourceEnrollmentId, subjectId, subjectName, originGradeName, originYearCode, minPassingScore, examScore, status, attempt }`, con `status` `Pending`, `Passed` o `Failed`). Se saldan con un examen en la sección **Exámenes pendientes** (ver abajo); Reinscripciones solo muestra un aviso. Con un examen reprobado sin nueva oportunidad la fila queda `Repeats` con `decisionSource: "Automatic"`.

#### Exámenes pendientes (`/api/tenant/pending-exams`)

Cada intento se guarda en `pending_exam_attempts` (RLS `ENABLE` + `FORCE`, FK compuestas con `tenant_id`). Estado: aprobado si algún intento aprobó con el mínimo del año de origen; pendiente si no hay intentos o el último no tiene nota; reprobado si el último reprobó.

| Método y ruta | Permiso | Cuerpo / consulta | Respuesta |
| --- | --- | --- | --- |
| `GET /api/tenant/pending-exams` | `institution.academic.courses.read` | `?academicYearId&search&status=Pending\|Passed\|Failed&page&pageSize` (máx. 50; sin año usa el año actual) | 200 `PendingExamListDto { academicYearId, academicYearCode, yearClosed, isAdministration, total, page, pageSize, pendingCount, passedCount, failedCount, items[] }`. La administración (`institution.students.manage`) ve todo; el docente solo las asignaturas que imparte en la sección actual del estudiante. Cada ítem trae `attempts[]`, `canRecord` y `canGrantRetry`. |
| `PUT /api/tenant/pending-exams/score` | `institution.academic.courses.read` + docente de la materia en la sección actual o administración | `{ sourceEnrollmentId, subjectId, examScore }` | 200 `CarriedSubjectDto`. Registra la nota del intento en curso (crea el intento 1 si falta). Corregir una nota ya registrada es solo de la administración. Errores: `PendingExam.Forbidden` (403), `PendingSubject.NotFound` (404), `PendingSubject.YearClosed` (409), `PendingExam.ScoreRequired`/`PendingExam.InvalidScore` (400). Auditoría `pending_exam.score_recorded`. |
| `POST /api/tenant/pending-exams/retry` | `institution.students.manage` | `{ sourceEnrollmentId, subjectId, reason }` (3–300) | 200 `CarriedSubjectDto` con el intento nuevo pendiente. Solo después de un intento reprobado: `PendingExam.RetryNotAllowed` (409). Auditoría `pending_exam.retry_granted`. |

Promoción del curso (`GET /api/tenant/courses/{sectionId}/promotion`): cada fila trae `carriedSubjects` y `autoRepeats`. Decidir devuelve 409 `PromotionDecision.PendingExam` mientras haya un examen pendiente y 409 `PromotionDecision.CarriedSubjectFailed` cuando repite automáticamente.

`promotion_rules` (una fila por colegio) y `student_reinscriptions` tienen RLS forzado y claves foráneas compuestas hacia estudiante, matrícula de origen, año destino y grado. La ubicación en sección (fase 4) se hará sobre las reinscripciones `Reinscribed`.

## Ubicación en cursos (host `{slug}.*`, `/api/tenant/placements`)

Fase 4 de [inscripcion-reinscripcion-rd.md](../product/inscripcion-reinscripcion-rd.md). Candidatos del año: reinscripciones `Reinscribed` con ese año destino e inscripciones `Accepted` de ese año, de estudiantes activos que aún no tienen matrícula en él.

| Método y ruta relativa | Permiso | Entrada | Respuesta |
| --- | --- | --- | --- |
| `GET /?academicYearId=` | `institution.enrollments.read` | — | `PlacementOverviewDto` (candidatos, secciones con cupos, ubicados) |
| `POST /` | `institution.enrollments.manage` | `{ academicYearId, items: [{ studentId, sectionId }] }` (máx. 1000) | 200 `{ placedCount, overview }` |

La ubicación es todo o nada en una transacción con bloqueo comercial: la sección debe ser del año y del grado decidido (`Placement.GradeMismatch`), con cupos (`Enrollment.SectionCapacityExceeded`, contando el propio lote) y año abierto (`AcademicYear.Closed`). Crea `StudentEnrollment` activo con tipo `Returning` (reinscritos, `IsRepeatingGrade` si repite) o `NewAdmission` (con el centro de procedencia de la solicitud) y audita `enrollment.placed`. Estudiantes de otro colegio o ya ubicados devuelven `Placement.NotCandidate`. No crea tablas nuevas.

## Matrículas por Año Escolar y Cupos de Aula (host `{slug}.*`, `/api/tenant/enrollments/*`)

| Método y ruta | Permiso | Cuerpo | Respuesta |
| --- | --- | --- | --- |
| `GET /api/tenant/enrollments/overview` | `institution.enrollments.read` | — | `EnrollmentsOverviewDto` |
| `GET /api/tenant/enrollments` | `institution.enrollments.read` | — | `StudentEnrollmentDto[]` |
| `POST /api/tenant/enrollments` | `institution.enrollments.manage` | `{ "studentId", "sectionId" }` | 201 `StudentEnrollmentDto` (valida cupo disponible en sección) |
| `POST /api/tenant/enrollments/{id}/transfer-section` | `institution.enrollments.manage` | `{ "targetSectionId" }` | 200 `StudentEnrollmentDto` |
| `POST /api/tenant/enrollments/{id}/withdraw` | `institution.enrollments.manage` | — | 204 (libera cupo en sección) |

## Asistencia docente por materia y día (host `{slug}.*`, `/api/tenant/attendance/*`)

| Método y ruta | Permiso | Cuerpo | Respuesta |
| --- | --- | --- | --- |
| `GET /api/tenant/attendance/courses?attendanceDate=` | `institution.attendance.read` | — | `TeacherAttendanceCourseDto[]`, solo asignaciones propias |
| `GET /api/tenant/attendance?teacherAssignmentId=&attendanceDate=` | `institution.attendance.read` | — | `SectionAttendanceOverviewDto`, solo lista propia |
| `POST /api/tenant/attendance/batch` | `institution.attendance.record` | `{ "teacherAssignmentId", "sectionId", "attendanceDate", "entries": [{ "enrollmentId", "status", "justificationNote" }] }` | 200 `AttendanceBatchRecordResultDto` |

`teacherAssignmentId` identifica la materia, sección y docente de la carga académica; el docente y colegio autorizados se obtienen de la sesión. Una asignación ajena o una sección incompatible responde 404, incluso para un administrador institucional. Sin asignación seleccionada, la consulta devuelve una lista vacía. Cada materia y fecha tiene su pase independiente; un docente con dos materias en la misma sección tiene dos listas. Un curso sin asignación propia no aparece. El permiso de lectura o registro por sí solo no concede acceso a cursos ajenos.

Para `status: "Excused"`, `justificationNote` es obligatorio: debe contener un motivo de hasta 300 caracteres y no puede consistir solo en espacios. La interfaz muestra el campo al seleccionar Excusa; la API y el dominio también validan esta regla. Para los demás estados, la observación sigue siendo opcional.

El guardado exige membresía activa, matrículas activas de la sección, estados válidos, observación de hasta 300 caracteres, fecha dentro del año escolar y no posterior al día actual en República Dominicana. Un año cerrado permite consulta, pero bloquea el guardado con 409. Las escrituras se serializan por colegio para resolver solicitudes concurrentes. La tabla `course_attendance_records` tiene RLS forzado por colegio y propietario, y claves foráneas compuestas. El registro guardado por estudiante es inmutable: no se puede cambiar su estado, motivo de excusa ni observación; el autor también se conserva. Los estudiantes sin guardar siguen disponibles en el mismo curso y fecha. [Modelo e históricos de asistencia](attendance-by-subject.md).

Un intento de modificar una fila guardada responde `409 Attendance.RecordImmutable` y rechaza todo el lote sin insertar filas pendientes. Repetir el mismo estado y nota normalizada (espacios exteriores eliminados; vacío equivale a `null`) es idempotente: responde `200` sin tocar el registro, sus fechas ni añadir una auditoría si no hay filas nuevas. `ProcessedCount` cuenta todas las entradas válidas del lote, `CreatedCount` solo las inserciones y `UpdatedCount` siempre es `0`. Un lote con filas idénticas y estudiantes pendientes inserta únicamente estos últimos.

El resumen `GET /api/tenant/attendance/summary?teacherAssignmentId&startDate&endDate` requiere `institution.attendance.read` y devuelve `CourseAttendanceSummaryDto` de un curso propio. El rango es inclusivo, dentro del año escolar y sin fechas futuras; los rangos inválidos devuelven 400 y una asignación ajena devuelve 404. Incluye métricas y conteos por estado de cada estudiante, sin observaciones. Incluye estudiantes activos sin registros y estudiantes históricos con registros propios en el rango. No deduce ausencias de fechas sin registros ni agrega materias como días institucionales.

## Calificaciones privadas y publicaciones por materia (host `{slug}.*`)

| Método y ruta | Permiso | Cuerpo o resultado |
| --- | --- | --- |
| `GET /api/tenant/grading/courses` | `institution.grading.read` | `GradingCourseDto[]`, sólo carga docente propia y estados de P1–P4, sin notas ajenas. |
| `GET /api/tenant/grading?teacherAssignmentId=&periodCode=` | `institution.grading.read` | `GradingWorkspaceOverviewDto`, filas propias, políticas y capacidades calculadas por servidor. Sin `periodCode` abre el período activo: el primero de P1–P4 sin publicación vigente (P4 si los cuatro están publicados). Un período con un anterior sin publicar devuelve `canRecord`/`canPublish` en falso y `blockedReason`. |
| `POST /api/tenant/grading/policies` | `institution.academic.manage` | `{ academicYearId, policyCode, versionNumber, name, minPassingScore, enabledPeriods: [P1,P2,P3,P4], notes, isValidatedWithPilotSchool, finalCalculation: FourPeriodArithmeticMean }`; 201 con política versionada. |
| `POST /api/tenant/grading/entries/batch` | `institution.grading.record` | `{ teacherAssignmentId, sectionId, subjectId, evaluationPolicyVersionId, periodCode, grades: [{ enrollmentId, numericScore, correctionReason? }] }`; 200 con conteos de borradores. Los períodos van en orden: registrar o publicar un período con uno anterior sin publicar devuelve `409 Grading.PreviousPeriodPending`; publicar con notas faltantes devuelve `409 Grading.IncompletePeriod`. |
| `POST /api/tenant/grading/courses/{id}/periods/{period}/publish` | `institution.grading.publish` | `{ evaluationPolicyVersionId }`; 200 `PeriodPublicationDto`, exige todas las notas de la matrícula activa de esa materia. |
| `POST /api/tenant/grading/courses/{id}/periods/{period}/reopen` | `institution.grading.publish` | `{ reason }` de 5–400 caracteres; 204. Conserva publicación y notas publicadas anteriores; requiere una nueva publicación y aprobación final. |

El docente debe tener rol y membresía activos y ser propietario de la carga. Un curso ajeno responde `404 Grading.CourseNotFound`, incluso con permisos administrativos. Los borradores ajenos permanecen privados también para el tutor. No se admite `FINAL` como entrada manual. El período publicado se bloquea con `409 Grading.PeriodPublished` hasta una reapertura explícita. Los registros históricos sin carga o de otro autor no se apropian: se devuelve `409 Grading.OwnershipConflict` ante conflicto. La autoría permanece inmutable.

Las políticas nuevas requieren elegir explícitamente `FourPeriodArithmeticMean` y exactamente P1–P4. La fórmula opera sobre cuatro notas consolidadas publicadas por materia y redondea a dos decimales, alejándose de cero en empates; no supone cumplimiento integral del MINERD ni transforma faltantes en cero. Las políticas históricas incompatibles no reciben una fórmula por defecto. `isValidatedWithPilotSchool` no se activa automáticamente. Consultar `grading` sin carga permite obtener metadatos de políticas sin filas de notas para la configuración institucional.

## Tutor y revisión final por sección

`TutoredSectionDto` y `FinalReviewWorkspaceDto` incluyen `pendingPublications`, una lista de metadatos con `teacherAssignmentId`, `subjectId`, `subjectCode`, `subjectName`, `periodCode`, `reasonCode` y `reason`. Identifica períodos sin publicar o publicaciones incompatibles por cambios de docente, política o matrícula. La lista no contiene puntajes, estudiantes ni motivos privados de corrección; se consulta únicamente tras validar la tutoría vigente. El servidor sigue determinando `canReview`. El portal agrupa los pendientes por materia en las tarjetas y en la revisión bloqueada.

Cada resultado de materia en `FinalReviewWorkspaceDto.students[].subjects[]` incluye `isPassing`, calculado en el servidor comparando `finalScore` con `MinPassingScore` de la política vigente. La igualdad aprueba. Este indicador por materia no determina por sí solo la promoción del estudiante ni publica el boletín. `FinalSubjectDto.isTechnical` y `FinalStudentDto.technicalTrackName` identifican los módulos técnicos; cada estudiante trae solo los de su técnica.

| Método y ruta | Permiso | Cuerpo o resultado |
| --- | --- | --- |
| `GET /api/tenant/academic/sections/{id}/tutor` | `institution.academic.grades.read` | `SectionTutorDto` o `null`. |
| `PUT /api/tenant/academic/sections/{id}/tutor` | `institution.academic.manage` | `{ teacherMembershipId }`; designa un docente activo del mismo colegio. |
| `GET /api/tenant/report-cards/tutored-sections` | `institution.report-cards.read` | `TutoredSectionDto[]`: disponibilidad y publicaciones pendientes sin notas nuevas. |
| `GET /api/tenant/report-cards/final-review?sectionId=` | `institution.report-cards.review` | `FinalReviewWorkspaceDto`: matriz anual, capacidades, huella de fuentes, revisión aprobada e históricos emitidos. |
| `POST /api/tenant/report-cards/final-review/approve` | `institution.report-cards.review` | `{ sectionId, sourceFingerprint }`; 200 `SectionFinalReviewDto`. |
| `POST /api/tenant/report-cards/final/publish` | `institution.report-cards.publish` | `{ sectionId, sourceFingerprint, correctionReason? }`; 200 `FinalPublicationResultDto`. Publica la sección completa en una transacción. |

El vínculo de tutor concede permisos efectivos de lectura, revisión y publicación final; no concede configurar políticas. Los servicios y RLS exigen el tutor actual de esa sección, sin excepción por ser administrador. Antes de que TODAS las materias de la sección publiquen P1–P4 completos bajo la política y matrícula vigentes, la **revisión final** no contiene `students` ni `subjects` con notas nuevas. Las boletas finales ya emitidas conservan su consulta histórica al tutor actual durante rectificaciones; no son nuevas notas pendientes ni una aprobación vigente.

Aprobar y publicar son acciones distintas. Publicar exige una revisión aprobada con la misma huella de carga, publicaciones, matrícula, tutor y política. Cambios de fuentes invalidan la aprobación con `409 ReportCard.SourcesChanged`; sin aprobación vigente se devuelve `409 ReportCard.FinalApprovalRequired`. Repetir la publicación de la misma final responde `409 ReportCard.AlreadyPublished`. Rectificar exige un motivo de 10–400 caracteres y crea nuevas versiones que enlazan a las anteriores sin sobrescribir sus contenidos. El tutor puede aprobar su propia materia dentro de la revisión anual global, decisión distinta de la antigua aprobación por nota.

Las rutas antiguas de aprobación por nota y publicación parcial permanecen cerradas: `POST /grading/entries/{id}/approve` devuelve `409 Grading.LegacyApprovalDisabled` y `POST /report-cards/publish` devuelve `409 ReportCard.LegacyPublicationDisabled` cuando se supera la puerta de permisos. El `GET /report-cards` antiguo no expone notas ni snapshots. RLS protege notas y versiones publicadas por docente; los metadatos de progreso no contienen puntajes ni motivos libres.

## Ficha e invitaciones de administradores (orden 2)
| Método y ruta | Autorización | Resultado |
|---|---|---|
| GET /api/platform/institutions/{id}/setup | PlatformInstitutionsRead | Perfil, administradores, últimas 50 invitaciones, tareas y porcentaje administrativo. |
| PUT /api/platform/institutions/{id}/profile | PlatformInstitutionsManage | Perfil actualizado; requiere version vigente, 409 si cambió. |
| POST /api/platform/institutions/{id}/invitations | PlatformInstitutionsManage | Body { email }; 201 con estado, sin código de aceptación; 409 si SMTP/clave no están configurados o colegio suspendido. |
| POST /api/platform/institutions/{id}/invitations/{invitationId}/revoke | PlatformInstitutionsManage | 204; 409 si no está disponible en ese colegio. |
| POST /api/invitations/accept | Público, solo host institucional; código y contraseña | Body { invitationId, token, displayName, password }; 204 sin sesión/tokens. 400/403 según validación; 429 por exceso de intentos. |

Profile: name, contactName, contactEmail, phone, address, centerCode, logoUrl, timeZoneId, onboardingOwner, welcomeMeetingCompleted, onboardingNotes y version. No modifica slug ni id.

El navegador acepta por POST /api/auth/accept-invitation del BFF, con Origin validado y cuerpo validado. No usa el proxy autenticado ni entrega JWT al navegador. Tras aceptar, el usuario inicia sesión por el flujo habitual.
[Configuración SMTP y operación](institution-setup-and-invitations.md).

## Suscripciones y derechos (orden 3)
| Método | Ruta | Permiso |
|---|---|---|
| GET | /api/platform/plans | platform.institutions.read |
| POST | /api/platform/plans | platform.institutions.manage |
| GET | /api/platform/product-modules | platform.institutions.read |
| GET | /api/platform/institutions/{id}/subscription | platform.institutions.read |
| PUT | /api/platform/institutions/{id}/subscription | platform.institutions.manage |
| GET | /api/tenant/capabilities | institution.context.read |

**Módulos contratados (Fase 0, 2026-12-19).** Cada elemento de `modules` en `GET /api/tenant/capabilities` trae `state`:
- `Enabled`: contratado, con sus dependencias contratadas y suscripción vigente (`canRead` y `canWrite` en `true`).
- `ReadOnly`: contratado, pero la suscripción no está vigente (`canRead` en `true` y `canWrite` en `false`).
- `Disabled`: no contratado, sin alguna dependencia o no disponible (`canRead` y `canWrite` en `false`).

Los controladores de cada módulo llevan `[RequiresModule("<código>")]`:

| Controlador | Módulo |
|---|---|
| students, admissions, documentos de estudiantes y responsables | `students` |
| academic, courses | `academic` |
| enrollments, placements, reinscriptions, pending-exams; promoción y recuperaciones dentro de courses | `enrollments` |
| attendance | `attendance` |
| grading | `grading` |
| report-cards | `reportcards` |

Si el módulo está `Disabled`, la API responde **404** con ProblemDetails `Entitlement.ModuleDisabled`, como si el endpoint no existiera. La comprobación se hace después de la autorización, así que un anónimo sigue recibiendo 401.

`GET /api/tenant/academic/years/options` queda excluido (`[SkipModuleCheck]`), porque es el selector global de año del portal.

Las escrituras de un módulo `ReadOnly` siguen bloqueadas con **403** por la invariante de persistencia.

Crear plan: code, name, description, revision, price/currency opcionales, billingPeriod (Monthly/Annual/Custom), maxActiveStudents/maxSections opcionales y modules. Código+versión únicos; dependencias obligatorias. Respuesta 201 con versión inmutable.

Asignar: planVersionId, startsAtUtc, endsAtUtc, status (Active/Suspended/Cancelled), reason, overrides [{code, enabled}], version. La versión de concurrencia es null en el alta y la devuelta por GET en actualizaciones. Overrides reemplaza la selección completa; [] hereda todo del plan. Respuesta 200 con Subscription, Plan y Access efectivos; 409 si cambió la versión.

Capabilities devuelve estado efectivo, fin, límites y módulos (canRead/canWrite/reason), sin precios ni motivos privados del operador. No concede permisos. Las escrituras académicas restringidas devuelven 403 ProblemDetails con Entitlement.ReadOnly, Entitlement.StudentLimit o Entitlement.SectionLimit. Consulta histórica sujeta a permisos originales.

## Gestión directa de instituciones (ADR-0006)
| Método | Ruta | Permiso |
|---|---|---|
| GET | /api/platform/institution-management | platform.institutions.read |
| GET | /api/platform/institution-management/slug-availability?slug=... | platform.institutions.read |
| POST | /api/platform/institution-management | platform.institutions.manage |
| GET | /api/platform/institution-management/{id}/modules | platform.institutions.read |
| PUT | /api/platform/institution-management/{id}/modules | platform.institutions.manage |
| POST | /api/platform/institutions/{id}/invitations/{invitationId}/resend | platform.institutions.manage |

Listado: search (máximo 200), status (Active/Suspended), administrator (None/Pending/Expired/Failed/Active), page >= 1 y pageSize 10/25/50. Respuesta {items,total,page,pageSize}; nombre + UUID como orden estable; páginas fuera de rango se ajustan a la última disponible.

Alta: {name,slug,contactEmail,contactName,phone,address,logoUrl,timeZoneId,enabledModules}. Nombre, slug y correo de contacto obligatorios. Guarda perfil, roles y módulos en una transacción; devuelve 201 InstitutionDto. Sin plan. Error de slug duplicado 409.

Módulos: PUT {enabledModules,version}; versión null solo en la primera configuración. Respuesta {enabledModules,version,access}; 409 ante versión obsoleta y 400 ante módulos/dependencias inválidas. Desactivar conserva datos.

Invitar al mismo correo con invitación pendiente devuelve el mismo ID sin otro envío. Reenviar invalida el ID anterior; devuelve 201 con nueva invitación, o 409 si la anterior cambió. Las invitaciones continúan sin exponer códigos ni credenciales.

### Dashboard de administración global (23/10/2026)
GET `/api/platform/institution-management/dashboard`: contexto Platform y permiso PlatformInstitutionsRead. Devuelve totales de instituciones activas/suspendidas, estados del administrador, doce puntos mensuales acumulados, uso de módulos disponibles, cinco colegios recientes, cinco acciones administrativas permitidas y generatedAt. Solo metadatos administrativos; nunca actividad académica ni JSON de auditoría. El listado admite `administrator=NotActive`, además de los estados individuales existentes.


## Correcciones del cierre local del MVP - 10/12/2026

### PDF de boletines

- `GET /api/tenant/report-cards/snapshots/{snapshotId}/pdf`: requiere `institution.report-cards.read` y respeta RLS de las instantáneas. Devuelve PDF con `Cache-Control: no-store` y `X-Content-Type-Options: nosniff`. Usa el snapshot publicado, conserva sus puntajes y permite consultar versiones previas durante una rectificación.
- El lector admite el esquema anual `Student.Subjects` y su catálogo `Subjects`, además del formato histórico compatible con `NumericScore`. Un formato desconocido o incompleto devuelve `409 ReportCard.UnsupportedSnapshotFormat`; el documento original no se modifica.
- El mínimo se toma de la política persistida de esa versión. Si falta o es inválido devuelve `409 ReportCard.InvalidPolicy`; nunca asume 70.
- El PDF por período y el de toda la sección se describen en [Boletines por período](#boletines-por-período-26122026).
- Los PDF se sirven con `Content-Disposition: inline` para abrirlos e imprimirlos desde el navegador.
- Los PDF incluyen todas las materias mediante paginación. No agregan asistencias por clase como días institucionales; esa regla sigue pendiente del colegio (ADR-0009).

### Integridad operativa

- `POST /api/tenant/students/import-csv`: la ejecución real toma el bloqueo transaccional del colegio antes de leer códigos, cupos y año. El alta individual usa el mismo bloqueo; el dry-run no persiste cambios.
- La actualización de períodos valida el calendario resultante completo, aunque la petición incluya un solo período, y rechaza años cerrados dentro del bloqueo.
- Subida y revisión documental comprueban que el estudiante existe y que la matrícula anual pertenece a ese estudiante y colegio antes de subir archivos o crear exoneraciones. Si se omite la matrícula anual se resuelve la última matrícula igual que en la consulta de checklist.

Ver criterios y evidencia en [seguimiento del MVP](../product/mvp-correction-progress.md).

## Cursos (`/api/tenant/courses`)

Un curso es una sección concreta de un grado en un año («1.º de Primaria A»). Permiso de pestaña: `institution.academic.courses.read`.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/tenant/courses?academicYearId=` | Lista de cursos del año (por defecto el abierto). Con `institution.enrollments.read` o `institution.academic.grades.read` se ven todos; si no, solo los cursos donde el usuario imparte clase o es tutor. |
| GET | `/api/tenant/courses/{sectionId}` | Detalle: lista de estudiantes, materias y docentes, candidatos por ubicar y destinos de traslado (estos dos solo con `institution.enrollments.manage`). Para docentes, `admissionType` e `isRepeatingGrade` vienen en `null`. `404 Course.NotFound` si no existe, es de otro colegio o está fuera del alcance. |
| GET | `/api/tenant/courses/technical-classes/{teacherAssignmentId}` | Clase técnica propia: `TechnicalClassDetailDto { class, students[], sections[] }`, con `sectionCode` por estudiante. `sections` se conserva con el año cerrado: las recuperaciones se registran por sección. Exige el módulo `technical` (404 `Entitlement.ModuleDisabled`) y ser el docente asignado. |

`CourseListDto.technicalClasses` trae las clases técnicas propias del docente: `teacherAssignmentId, technicalGroupId, subjectId, subjectName, technicalTrackName, gradeLevelName, academicYearId, academicYearCode, isClosed, studentCount, sectionCodes[]`. Sin el módulo técnico llega vacía.

Agregar estudiantes a un curso usa `POST /api/tenant/placements` con el `sectionId` del curso (máx. 1000 por lote).

### Eliminar materia

`DELETE /api/tenant/academic/subjects/{id}` (permiso `institution.academic.manage`) → `204`. `409 Subject.HasDependencies` si tiene asignaciones en Carga docente o calificaciones; `404 Subject.NotFound` si no existe o es de otro colegio. Queda auditado como `academic.subject_deleted`.

### Retirar materia a un docente

`DELETE /api/tenant/academic/teacher-assignments/{id}` (permiso `institution.academic.manage`) → `204`. `409 TeacherAssignment.HasRecords` si la asignación ya tiene asistencia o calificaciones (se conserva el historial); `404 TeacherAssignment.NotFound` si no existe o es de otro colegio. Auditado como `academic.teacher_assignment_deleted`.

### Cambiar docente de una asignación

`PUT /api/tenant/academic/teacher-assignments/{id}/teacher` con `{ teacherMembershipId }` (permiso `institution.academic.manage`) → `204`. La asistencia y las notas ya registradas se conservan. Errores: `TeacherAssignment.SameTeacher`, `TeacherAssignment.NotTeacher`, `TeacherAssignment.InactiveOrMissingMember` (400), `AcademicYear.Closed` (409), `TeacherAssignment.NotFound` (404, también para otro colegio). Auditado como `academic.teacher_assignment_teacher_changed`.

## Boletines por período (26/12/2026)

Decisión: [ADR-0010](../decisions/0010-report-cards-per-period.md). Todas las rutas exigen el módulo `reportcards` (404 `Entitlement.ModuleDisabled`) y `Cache-Control: no-store`.

| Método y ruta | Permiso | Cuerpo o resultado |
| --- | --- | --- |
| `GET /api/tenant/report-cards/sections?academicYearId=` | `institution.report-cards.read` | `ReportCardSectionListDto`: secciones que el usuario puede ver (todas para la administración, las suyas para el tutor) con el estado de cada período. Sin año, usa el vigente. |
| `GET /api/tenant/report-cards/sections/{id}` | `institution.report-cards.read` | `ReportCardSectionWorkspaceDto`: períodos, estudiantes, `readyPeriods` y `atRiskPeriods`. |
| `GET /api/tenant/report-cards/enrollments/{id}/document?periodCode=` | `institution.report-cards.read` | `ReportCardDocumentDto`: el contenido exacto que imprime el PDF. En el boletín final, cada fila reprobada con recuperación registrada lleva `recovery` con `completive` y `extraordinary` (`finalShare`, `examScore`, `examShare`, `result`); la nota final aprobada no cambia. |
| `GET /api/tenant/report-cards/enrollments/{id}/period-pdf?periodCode=` | `institution.report-cards.read` | PDF de un estudiante. |
| `GET /api/tenant/report-cards/sections/{id}/pdf?periodCode=` | `institution.report-cards.read` | PDF con los boletines listos de la sección; omite los que faltan. |
| `PUT /api/tenant/report-cards/enrollments/{id}/observation` | `institution.report-cards.review` | `{ periodCode, text }` (máximo 400; vacío la retira); 204. Solo el tutor vigente. |

- `periodCode` admite `P1`, `P2`, `P3`, `P4` y `FINAL`.
- Estado de un período: `NotStarted`, `Missing` o `Ready`. La final usa además `AwaitingTutor` (falta aprobarla) y `Outdated` (hubo cambios después de aprobarla).
- Un estudiante está en riesgo cuando el promedio acumulado de alguna materia no llega al mínimo de la política.
- `CourseDetailDto.technicalTracks` resume las técnicas de los estudiantes del curso; queda vacío sin el módulo `technical`.
- Errores: `400 ReportCard.InvalidPeriod`, `404 ReportCard.SectionNotFound`, `404 Enrollment.NotFound`, `403 ReportCard.TutorRequired`, `409 ReportCard.IncompletePeriod`, `409 ReportCard.FinalNotPublished`, `409 ReportCard.InvalidPolicy`.
