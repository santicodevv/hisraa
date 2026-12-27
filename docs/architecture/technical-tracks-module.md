# Plan de control: módulos que se apagan de verdad y módulo de Técnicas (politécnicos)

**Ticket:** KNO-60
**Creado:** 19 de diciembre de 2026
**Última actualización:** 26 de diciembre de 2026
**Estado general:** 🟢 En marcha. Todas las fases (P y 0 a 5) terminadas.

---

## Cómo usar este documento

- Es el **documento de control** del trabajo. Cada vez que una fase avanza, se actualiza el **Tablero** (sección 1) y se marcan las casillas de esa fase (sección 7).
- Cada fase es **una rama y un PR hacia `develop`**. Una fase no empieza hasta que la anterior esté mergeada, salvo que se diga lo contrario.
- Toda fase debe pasar las verificaciones completas:
  - Backend: `dotnet build Hisraa.slnx` y `dotnet test Hisraa.slnx`.
  - Portal (`apps/web`): `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm build`.
- **Regla de oro:** toda fase incluye una prueba de "**colegio sin el módulo: todo funciona igual que antes**".

**Leyenda de estados:** ⬜ Pendiente · 🔄 En curso · 👀 En revisión (PR abierto) · ✅ Terminada (mergeada en `develop`) · ⛔ Bloqueada

---

## 1. Tablero de control

| Fase | Nombre                               | Rama                                  | PR   | Estado         | Depende de |
| ---- | ------------------------------------ | ------------------------------------- | ---- | -------------- | ---------- |
| P    | Rediseño de Carga docente (previa)   | `feat/KNO-60-teacher-load-redesign`   | #109 | ✅ Terminada   | —          |
| 0    | Módulos que se apagan de verdad      | `feat/KNO-60-module-gating`           | #110 | ✅ Terminada   | P          |
| 1    | Catálogo de técnicas y su plan       | `feat/KNO-60-technical-tracks-catalog` | #111 | ✅ Terminada   | 0          |
| 2    | Técnica del estudiante               | `feat/KNO-60-student-technical-track` | #114 | ✅ Terminada   | 1          |
| 3    | Grupos técnicos y carga docente      | `feat/KNO-60-technical-groups`        | #115 | ✅ Terminada   | 2          |
| 4    | Calificaciones y asistencia técnicas | `feat/KNO-60-technical-classes`       | #116 | ✅ Terminada   | 3          |
| 5    | Boletín, promoción y resultados      | `feat/KNO-60-technical-results`       | #117 | ✅ Terminada   | 4          |

> La fase **P** es el trabajo ya hecho de Carga docente (plan por grado, pestañas, tabla "Por docente", menú "⋯"). Está terminado en local pero **no se ha subido**. Se sube primero para no mezclarlo con lo nuevo.

---

## 2. Resumen

Hisraa es un SaaS para muchos colegios y **cada colegio contrata módulos distintos**. Este plan cubre dos cosas:

1. **Que los módulos se apaguen de verdad (Fase 0).** Si un colegio no contrató un módulo (por ejemplo, Asistencia), no debe verlo en ningún lugar del portal. Hoy lo sigue viendo en modo "solo consulta" (ver sección 4).
2. **Un módulo nuevo: "Técnicas (politécnico)" (Fases 1 a 5).** En los politécnicos, cada estudiante de 4.º a 6.º cursa una técnica (Informática, Contabilidad, Gastronomía…) junto con estudiantes de otras secciones. Hoy el sistema no puede representarlo: una materia técnica puesta en 4.º A se le aplica a **todos** los de 4.º A.

**Importante: el módulo de Técnicas solo agrega cosas; nunca quita pantallas.**

- Un colegio **sin** Técnicas sigue usando Carga docente, Calificaciones, Asistencia, Promoción, Boletas, Recuperaciones y Pendientes **igual que hoy**. Solo no ve las piezas técnicas dentro de esas pantallas.
- Un colegio **con** Técnicas ve lo mismo **más** las piezas técnicas.

---

## 3. Reglas acordadas

| Tema                   | Regla                                                                                                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Duración               | La técnica empieza en 4.º y termina en 6.º. **Es la misma los tres años**; el estudiante no la cambia.                                                                      |
| Elección               | El colegio decide fuera del sistema qué técnica toma cada estudiante. El sistema **solo la registra**.                                                                      |
| Materias de la técnica | Una técnica tiene varias materias (módulos técnicos), cada una con su docente. Ejemplo: Informática → Redes, Programación.                                                  |
| Plan por grado         | Cada grado tiene su propio plan. El colegio decide cómo nombrarlos: "Redes I / II / III" o un solo "Redes" repetido. El sistema permite las dos formas.                     |
| Calificación           | Igual que las materias generales: periodos P1, P2, P3 y P4. Se usa el mismo libro de calificaciones.                                                                        |
| Cupo                   | Cada técnica tiene su propio cupo (ej.: Informática 45, Contabilidad 25). Si se llena, la administración pone al estudiante en otra; el sistema solo impide pasarse.        |
| Grupos                 | No se parte una técnica en varios grupos. Toda la técnica de un grado en un año es **una sola clase**.                                                                      |
| Horario                | Lo maneja el colegio. Hisraa no maneja horarios.                                                                                                                            |
| Estudiante sin técnica | Por ahora, un aviso en Estudiantes: **"Sin técnica registrada"**. Más adelante pasa al sistema de alertas.                                                                  |
| Datos anteriores       | No hay migración: cada colegio digita sus técnicas desde cero.                                                                                                              |
| Colegio sin el módulo  | Todas sus pantallas funcionan igual que hoy. Solo se ocultan las piezas técnicas (pestaña "Técnicas", casilla "Materia técnica", regla de técnica en promoción, etiquetas). |

---

## 4. Diagnóstico 1: hoy los módulos no se apagan

### 4.1 Cómo funciona hoy

- El catálogo de módulos está en `backend/src/Hisraa.Modules/Modules/Entitlements/Contracts/EntitlementContracts.cs` (`ProductModuleCatalog`): `students`, `academic`, `enrollments`, `attendance`, `grading`, `reportcards` y `moodle` (este último aún no disponible).
- La consola de plataforma guarda qué módulos tiene cada colegio (`InstitutionModuleSettings.EnabledModules`).
- `ProductModuleCatalog.Resolve` calcula para cada módulo si el colegio puede **leer** (`CanRead`) y **escribir** (`CanWrite`).
- Las escrituras se bloquean bien en `CommercialWriteGuard.cs`: al guardar, se revisa a qué módulo pertenece cada entidad y se rechaza si no está activo.

### 4.2 El problema

`CanRead` es `true` para **todo módulo disponible en el producto**, aunque el colegio no lo haya contratado. La idea original era permitir la **consulta histórica** cuando vence la suscripción, pero ese mismo valor decide si una sección se muestra en el portal.

**Resultado:** un colegio sin Asistencia sigue viendo Asistencia, solo que sin poder guardar. Pasa lo mismo con Evaluación, Boletas, etc.

### 4.3 Dónde se nota

Rutas relativas a `apps/web/src`, salvo que se indique otra cosa.

- **Menú lateral (escritorio y móvil):** `features/school/navigation/school-navigation.ts` (`SCHOOL_NAV_ITEMS`) filtra solo por permiso y rol, sin ningún campo de módulo. `getDeniedSchoolNavItem`, que controla el acceso por URL, tampoco revisa módulos.
- **Rutas:**

| Ruta                             | Revisa                                        | Sin el módulo contratado                            |
| -------------------------------- | --------------------------------------------- | --------------------------------------------------- |
| Inicio (`server/home-page.tsx`)  | permiso + `canRead`                           | se ve                                               |
| Estudiantes, Responsables        | `students` / `enrollments` `canRead`          | solo lectura                                        |
| Admisiones                       | `students`                                    | solo lectura                                        |
| Reinscripciones                  | `students` + `academic`; **no `enrollments`** | solo lectura; al guardar falla en el backend        |
| Académico (`academic-page.tsx`)  | `academic` + `enrollments` `canRead`          | solo lectura                                        |
| Cursos y detalle                 | lista: solo permiso                           | las pestañas Asistencia y Calificaciones siguen ahí |
| Exámenes pendientes              | **solo permiso**                              | se ve normal                                        |
| Boletas / Revisión final         | `reportcards` `canRead`                       | solo lectura                                        |
| Ajustes → Reglas de calificación | lectura solo por permiso                      | solo lectura                                        |
| Ajustes, Moodle                  | solo permiso                                  | se ve normal                                        |

- **Pestañas del detalle de curso:** `courseTabsFor` (`features/school/courses/schemas/course-schemas.ts`) oculta Asistencia y Calificaciones solo si `canRead` es falso, y eso nunca pasa. La pestaña Promoción no revisa ningún módulo.
- **Inicio:** los accesos rápidos, la búsqueda rápida y las métricas usan `canRead`, así que también siguen saliendo.
- **Secciones sin módulo asignado en el portal:** Recuperaciones, Exámenes pendientes y Promoción no revisan nada. En el backend, sus escrituras pertenecen a `enrollments`.
- **Backend:**
  - No hay ningún filtro por módulo en los controladores; solo se revisan permisos.
  - **Ningún endpoint de lectura revisa si el módulo está contratado.**
- **Mensajes engañosos:**
  - `school-commercial-status.tsx` le dice a un colegio **sin** Asistencia que tiene "Consulta histórica disponible".
  - `settings-overview.tsx` muestra los módulos no contratados como "Solo consulta".
- **Consola de plataforma:**
  - Los íconos (`module-selector.tsx`) y las descripciones (`institution-management-schemas.ts`) de cada módulo están fijos en el código.
  - También están fijos los textos "de 6 módulos" (`institution-directory-mobile.tsx` e `institution-directory-row.tsx`).

### 4.4 Solución: tres estados por módulo

| Estado     | Cuándo                                                            | Qué ve el colegio                                                                         |
| ---------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `Enabled`  | Contratado, con sus dependencias activas y la suscripción vigente | Todo, con edición                                                                         |
| `ReadOnly` | Contratado, pero la suscripción venció, se suspendió o se canceló | Todo, sin edición, con el aviso de "solo consulta"                                        |
| `Disabled` | **No contratado**, sin una dependencia o no disponible            | Nada: no aparece en el menú, la ruta responde 404 y no hay pestañas, accesos ni búsquedas |

---

## 5. Diagnóstico 2: hoy una técnica cuelga de la sección

Todo el sistema supone que **una materia se da en una sección, a todos sus estudiantes**:

| Parte                       | Dónde                                                    | Cómo arma la lista de estudiantes                                                            |
| --------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Asignación de docente       | `TeacherAssignment` (año, `SectionId`, materia, docente) | Siempre pertenece a una sección                                                              |
| Calificaciones              | `GradingService.cs`                                      | Inscripciones activas con `SectionId == course.SectionId`                                    |
| Asistencia por materia      | `AttendanceService.cs`, `CourseAttendanceRecord`         | Igual                                                                                        |
| Publicación de periodos     | `GradePeriodPublication`                                 | Igual                                                                                        |
| Boletín                     | `ReportCardsService.cs` y `.Pdf.cs`                      | Materias = asignaciones de la sección del estudiante                                         |
| Promoción                   | `ReinscriptionService.cs`                                | Igual. La regla `TechnicalFailureRepeats` revisa **cualquier** materia técnica de la sección |
| Recuperaciones y pendientes | `ReinscriptionService.Recoveries.cs`, `.PendingExams.cs` | A partir de las materias de la sección                                                       |
| Cursos                      | `CourseService.cs`                                       | Materias = asignaciones de la sección                                                        |

**Riesgo actual:** si se asignan Informática y Contabilidad a 4.º A, cada estudiante de 4.º A aparece en las dos. Además, alguien podría repetir el año por una técnica que nunca cursó.

**Lo que ya sirve y no hay que cambiar:**

- `GradeEntry` se guarda por inscripción + materia + periodo, así que una nota técnica cabe tal cual.
- `Subject.IsTechnical` ya marca las materias técnicas.
- `GradeLevel.Modality` (`General` / `TechnicalProfessional`) ya marca los grados de 4.º a 6.º de un politécnico.
- La asistencia diaria (por sección) no cambia.

---

## 6. Diseño

### 6.1 Modelo

```
 Técnica: Informática (cupo 45)
 ├─ Plan 4.º: Redes I, Programación I
 ├─ Plan 5.º: Redes II, Programación II
 └─ Plan 6.º: Redes III, Programación III

 Inscripción del estudiante (por año)
 ├─ Sección: 4.º A          → materias generales (plan del grado)
 └─ Técnica: Informática    → módulos del plan de Informática en 4.º

 Grupo técnico: Informática · 4.º · 2026-2027   (estudiantes de A, B y C)
 ├─ Redes I         → Prof. Pérez
 └─ Programación I  → Prof. Gómez
```

### 6.2 Tablas nuevas

Todas llevan `tenant_id`, RLS con ENABLE + FORCE y llaves foráneas compuestas.

| Entidad            | Tabla                      | Campos clave                                                 | Notas                                                                                              |
| ------------------ | -------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Técnica            | `technical_tracks`         | `code`, `name`, `capacity` (vacío = sin límite), `is_active` | Catálogo del colegio. No depende del año.                                                          |
| Plan de la técnica | `technical_track_subjects` | `technical_track_id`, `grade_level_id`, `subject_id`         | Como el plan por grado, pero por técnica. Solo materias técnicas y grados `TechnicalProfessional`. |
| Grupo técnico      | `technical_groups`         | `academic_year_id`, `grade_level_id`, `technical_track_id`   | Único por año, grado y técnica. Se crea solo cuando hace falta. Es el "curso" de la técnica.       |

### 6.3 Cambios en tablas existentes

| Entidad                                            | Cambio                                                                                                                     |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `StudentEnrollment`                                | Nuevo campo `technical_track_id` (opcional). Al estar en la inscripción, queda el historial de cada año.                   |
| `TeacherAssignment`                                | `section_id` pasa a ser opcional y se agrega `technical_group_id`. Regla en base de datos: **exactamente uno** de los dos. |
| `GradePeriodPublication`, `CourseAttendanceRecord` | El mismo cambio: `section_id` o `technical_group_id`.                                                                      |

**¿Por qué no una tabla aparte para las clases técnicas?** Calificaciones, publicación, asistencia por materia, cambio y retiro de docente, y carga docente ya trabajan sobre `TeacherAssignment`. Extendiéndola, el docente de Redes I usa **la misma pantalla** que el de Matemática y no se duplica nada.

### 6.4 La pieza central: una sola forma de saber quién está en cada clase

Hoy cada servicio repite su propio filtro por sección. Ese filtro se reemplaza por dos consultas compartidas:

```
ClassRoster(asignación)      → estudiantes de la clase
  de sección → inscripciones activas de esa sección
  de grupo   → inscripciones activas del año, del grado del grupo y con la técnica del grupo

StudentSubjects(inscripción) → materias del estudiante
  asignaciones de su sección
  + asignaciones de su grupo técnico (si tiene técnica)
```

Calificaciones, asistencia por materia, boletín, promoción, recuperaciones, pendientes y revisión final usan **solo** estas dos consultas. **Sin el módulo, ninguna inscripción tiene técnica**, así que estas consultas devuelven exactamente lo mismo que hoy.

### 6.5 Cupo

- Se cuenta por técnica, grado y año.
- Se valida dentro de la transacción con el bloqueo por colegio que ya existe (`LockCommercialTenantAsync`). Así, dos personas no pueden ocupar a la vez el último cupo.
- Si se baja el cupo, no se saca a nadie; solo se impide agregar más.

### 6.6 El módulo en el catálogo

```csharp
new("technical", "Técnicas (politécnico)", ["academic", "enrollments"], true)
```

- **Dependencias:** depende de `academic` y `enrollments`. No depende de `grading`: sin Evaluación, las técnicas igual organizan grupos y docentes.
- **Bloqueo de escrituras:**
  - `CommercialWriteGuard` asocia las entidades nuevas al módulo `technical`.
  - Los cambios técnicos en entidades de otros módulos se validan además con `EnsureCanWriteAsync("technical")`.
- **Permisos:** se reutilizan `institution.academic.manage` y `institution.students.manage`. No hacen falta permisos nuevos.

### 6.7 Qué ve cada colegio

| Pantalla                    | Colegio **sin** Técnicas | Colegio **con** Técnicas                                                                  |
| --------------------------- | ------------------------ | ----------------------------------------------------------------------------------------- |
| Académico                   | Igual que hoy            | + vista **Técnicas**: cupo, ocupación ("Informática · 4.º: 38/45") y plan por grado       |
| Materias                    | Igual que hoy            | + casilla "Materia técnica" y filtro General / Técnica                                    |
| Plan del grado              | Igual que hoy            | Solo ofrece materias generales; las técnicas se planifican en su técnica                  |
| Carga docente               | Por curso · Por docente  | + pestaña **Técnicas** con cobertura por grupo. "Por docente" incluye las clases técnicas |
| Estudiantes / inscripción   | Igual que hoy            | + campo "Técnica" con el cupo disponible, y aviso **"Sin técnica registrada"** con filtro |
| Colocación (año siguiente)  | Igual que hoy            | Copia la técnica del año anterior                                                         |
| Calificaciones / Asistencia | Igual que hoy            | + clases técnicas ("Redes I · Informática 4.º"), con lista mixta y una columna de sección |
| Detalle del curso           | Igual que hoy            | + "Técnicas en este curso: Informática (12), Contabilidad (9), Sin técnica (2)"           |
| Boletín                     | Igual que hoy            | + bloque "Módulos técnicos — Informática"                                                 |
| Promoción                   | Igual que hoy            | + regla "Reprobar técnica hace repetir", aplicada solo a **su** técnica                   |

**Si un colegio apaga el módulo después de usarlo:** no se borra nada. Se dejan de ver las pantallas técnicas y no se puede editar nada técnico. Las notas ya puestas siguen en el boletín y en el historial del estudiante.

---

## 7. Fases en detalle

### Fase P — Subir el rediseño de Carga docente

**Objetivo:** dejar en `develop` el trabajo ya hecho antes de empezar lo nuevo.

- [x] Correr las verificaciones completas del portal (`format:check`, `lint`, `typecheck`, `test`, `build`)
- [x] Commit y PR hacia `develop` con KNO-60 en el título (#109)
- [x] CI en verde y merge

**Listo cuando:** el PR está mergeado.

---

### Fase 0 — Módulos que se apagan de verdad

**Objetivo:** un colegio no ve, en ningún lugar, un módulo que no contrató.

**Backend**

- [x] `ModuleAccessDto` con un campo `State` (`Enabled`, `ReadOnly` o `Disabled`)
- [x] `ProductModuleCatalog.Resolve`: `CanRead` solo en `Enabled` o `ReadOnly`
- [x] Filtro reutilizable `[RequiresModule("...")]` que responde 404 cuando el estado es `Disabled`
- [x] Aplicar el filtro a los controladores de asistencia, evaluación, boletas, inscripciones, reinscripciones, recuperaciones, pendientes y promoción
- [x] Pruebas de integración con `colegio-a` (con el módulo) y `colegio-b` (sin el módulo) para cada módulo

**Portal**

- [x] Helper único `moduleState(capabilities, code)`. Ninguna pantalla vuelve a leer `canRead` por su cuenta
- [x] Campo `module` en `SCHOOL_NAV_ITEMS`, revisado en `getSchoolNavigationItems` y `getDeniedSchoolNavItem`
- [x] Las rutas de un módulo en `Disabled` llaman a `notFound()`
- [x] Pestañas del detalle de curso (Asistencia, Calificaciones, Promoción) según su módulo
- [x] Accesos rápidos, búsqueda rápida y métricas de Inicio según el estado del módulo
- [x] Reinscripciones, Recuperaciones, Exámenes pendientes y Promoción → `enrollments`
- [x] `school-commercial-status.tsx`: solo lista los módulos en `ReadOnly`
- [x] `settings-overview.tsx`: "No habilitada" para los módulos en `Disabled`
- [x] Consola: total real de módulos en lugar de "de 6", e ícono y descripción por defecto

**Documentación**

- [x] Actualizar `docs/architecture/subscriptions-and-entitlements.md` con los tres estados
- [x] Actualizar `api-contract.md` (campo `state` en capabilities)

**Resultado (PR #110):** backend con `State`, filtro `[RequiresModule]` en 13 controladores y `[SkipModuleCheck]` para el selector de año. Portal con helper único `features/school/modules/module-access.ts`. Pruebas: `ModuleGatingIntegrationTests`, más pruebas del helper y del menú. Pendiente: verificarlo en el navegador con la API actualizada.

**Listo cuando:** un colegio sin Asistencia no ve Asistencia en ningún lugar (menú, pestañas, Inicio, búsqueda, URL directa) y su API responde 404. Lo mismo para cada módulo. Un colegio con todos los módulos ve exactamente lo mismo que antes.

---

### Fase 1 — Catálogo de técnicas y su plan

**Objetivo:** el colegio puede crear sus técnicas, con cupo y plan por grado.

**Backend**

- [x] Módulo `technical` en `ProductModuleCatalog`, asociado en `CommercialWriteGuard`
- [x] Entidades `TechnicalTrack` y `TechnicalTrackSubject`, con migración, RLS (ENABLE + FORCE) y registro en `PostgresRlsPolicySql`
- [x] Servicio y endpoints: listar, crear y editar técnica; consultar y guardar el plan por grado
- [x] Validaciones: solo materias técnicas, solo grados `TechnicalProfessional`, código único y cupo ≥ 1 o vacío
- [x] El plan por grado (`grade_level_subjects`) solo ofrece materias generales cuando el módulo está activo
- [x] **Revisión del Multi-tenancy Guardian aprobada**
- [x] Pruebas de integración y de aislamiento (`colegio-a` / `colegio-b`)

**Portal**

- [x] Ícono y descripción del módulo en la consola de plataforma
- [x] Vista **Académico → Técnicas**: lista con cupo, crear y editar, y diálogo "Plan de <técnica>" por grado
- [x] Sin el módulo: ocultar la casilla "Materia técnica", las etiquetas "Técnica" y la regla de técnica en promoción

**Listo cuando:** un colegio con el módulo crea "Informática" con cupo 45 y su plan para 4.º, 5.º y 6.º. Un colegio sin el módulo no ve nada técnico, y todo lo demás funciona igual.

---

### Fase 2 — Técnica del estudiante

**Objetivo:** cada estudiante de 4.º a 6.º tiene registrada su técnica, sin pasarse del cupo.

**Backend**

- [x] Campo `TechnicalTrackId` en `StudentEnrollment`, con migración y llave foránea compuesta
- [x] Endpoint para asignar o cambiar la técnica de una inscripción, con validación de cupo bajo bloqueo
- [x] Solo se permite en grados `TechnicalProfessional` y con el módulo activo
- [x] Colocación al año siguiente: copia la técnica del año anterior, y avisa si la técnica no tiene plan en el grado nuevo
- [x] Consulta de "estudiantes sin técnica" (servirá más adelante para el sistema de alertas)
- [x] **Revisión del Multi-tenancy Guardian aprobada**

**Portal**

- [x] Campo "Técnica" en la inscripción y en la ficha, con el cupo disponible ("Informática — quedan 7")
- [x] Aviso **"Sin técnica registrada"** en la lista y la ficha, con un filtro para verlos
- [x] Ocupación por técnica en Académico → Técnicas

**Decisiones de la fase**

- El cupo cuenta todas las matrículas del año, menos las retiradas o trasladadas.
- La colocación copia la técnica **sin frenarse por cupo**: el lugar ya era del estudiante.
- Cambio de sección: en el mismo grado la técnica se mantiene; a otro grado técnico se valida el cupo allí; a un grado general se le quita. Sin el módulo activo no se toca.
- Asignar técnica usa el permiso `institution.enrollments.manage`, y consultar el cupo `institution.enrollments.read`.

**Listo cuando:** se asigna la técnica respetando el cupo; al pasar a 5.º la técnica se mantiene sola, y los que no tienen técnica se ven claramente.

---

### Fase 3 — Grupos técnicos y carga docente

**Objetivo:** cada módulo técnico de cada grupo tiene su docente.

**Backend**

- [x] Entidad `TechnicalGroup` (año + grado + técnica), con migración y RLS
- [x] `TeacherAssignment`: `SectionId` opcional y nuevo `TechnicalGroupId`, con la regla "exactamente uno"
- [x] Revisar todos los usos de `TeacherAssignment`: cambio de docente, retiro, borrados y listados
- [x] Tablero de carga docente técnica: cobertura por grupo
- [x] "Por docente" incluye las clases técnicas
- [x] **Revisión del Multi-tenancy Guardian aprobada**

**Portal**

- [x] Pestaña **"Técnicas"** en Carga docente, solo con el módulo activo
- [x] Reutilizar el panel, el menú "⋯" y "+ Asignar docente" de "Por curso"
- [x] "Por docente" muestra "Redes I · Informática 4.º"

**Decisiones de la fase**

- El grupo nace con el primer docente asignado y se retira con el último; así no estorba al borrar un año o un grado.
- Solo se asigna docente a módulos que están en el plan de la técnica. Si un módulo sale del plan, conserva su docente y se muestra "Fuera del plan".
- Cambiar o retirar al docente usa las mismas rutas que una materia general.
- Con el módulo apagado la carga técnica no se ve ni se cambia, pero no se borra: al reactivarlo sigue ahí.
- Hasta la Fase 4, el docente de una técnica todavía no ve su clase en Calificaciones ni en Asistencia; hasta la Fase 5, el cierre y el boletín no cuentan los módulos técnicos. **Un politécnico real no debe cerrar el año antes de la Fase 5.**

**Listo cuando:** en Carga docente → Técnicas se ve "Informática 4.º: 2/2 módulos con docente", y "Por curso" y "Por docente" siguen igual para las materias generales.

---

### Fase 4 — Calificaciones y asistencia de las clases técnicas

**Objetivo:** el docente de una técnica califica y pasa asistencia a sus estudiantes de varias secciones en una sola lista.

**Backend**

- [x] Crear la consulta compartida `ClassRoster` (filtrada por matrícula da también las materias de un estudiante, así que no hizo falta `StudentSubjects` aparte)
- [x] Reemplazar **todos** los filtros `SectionId == ...` de calificaciones y asistencia por materia
- [x] `GradePeriodPublication` y `CourseAttendanceRecord` aceptan un grupo técnico
- [x] "Mis cursos" (calificaciones y asistencia) incluye las clases técnicas
- [x] Pruebas: una clase técnica con estudiantes de 4.º A y 4.º C; los demás no aparecen
- [x] **Revisión del Multi-tenancy Guardian aprobada**

**Portal**

- [x] Las clases técnicas aparecen en Cursos, en el grupo "Clases técnicas", con sus pestañas Estudiantes, Asistencia y Calificaciones
- [x] Columna "Sección" en la lista de una clase técnica

**Decisiones de la fase**

- Una publicación o una asistencia pertenece a una sección **o** a un grupo técnico, nunca a los dos. La base de datos lo exige.
- La base de datos también rechaza notas y asistencias técnicas de quien no cursa esa técnica.
- Con el módulo apagado, las clases técnicas no se ven ni se editan, pero sus notas y asistencias se conservan y vuelven al reactivarlo.
- La migración no se puede revertir si ya hay registros técnicos: falla en vez de perderlos.

**Límite conocido**

- La nota es única por estudiante, materia y período. Si dos técnicas comparten una materia y un estudiante cambia de una a otra con notas puestas, el docente nuevo recibe `Grading.OwnershipConflict` y no puede guardar ni publicar ese período. Los cambios de sección ya funcionan así en las materias generales.

**Listo cuando:** el docente de Redes I ve, califica y publica a sus estudiantes de A, B y C en una sola lista, y las materias generales funcionan igual que antes.

---

### Fase 5 — Boletín, promoción y resultados

**Objetivo:** cada estudiante es evaluado y promovido **solo** por las materias de su técnica.

**Backend**

- [x] Boletín (pantalla y PDF) con las materias de cada estudiante, incluido el bloque "Módulos técnicos — <técnica>"
- [x] Revisión final con las materias de cada estudiante
- [x] Promoción: resultados con las materias de cada estudiante; `TechnicalFailureRepeats` solo para su técnica
- [x] Recuperaciones y exámenes pendientes con las materias de cada estudiante
- [x] Detalle del curso: resumen "Técnicas en este curso"
- [x] **Pruebas clave:** dos estudiantes de la misma sección con técnicas distintas, cada uno evaluado solo por la suya; quien reprueba otra técnica no repite

**Portal**

- [x] Bloque técnico en el boletín
- [x] Resumen de técnicas en el detalle del curso
- [x] La regla de técnica en Promoción, solo con el módulo activo

**Decisiones de la fase**

- El boletín se entrega **por período** y al final el completo, aprobado por el tutor ([ADR-0010](../decisions/0010-report-cards-per-period.md)).
- Si un módulo técnico también se imparte como materia de la sección, cuenta una sola vez.
- Las recuperaciones de un módulo técnico las registra su docente desde la clase técnica, por sección, y solo para los estudiantes de su técnica. Si la sección ya imparte esa materia, manda el docente de la sección.
- Con el módulo apagado, el docente técnico deja de ver esas recuperaciones y exámenes pendientes; la administración los conserva.

**Listo cuando:** el boletín y la promoción de cada estudiante incluyen solo las técnicas que cursa. Esta fase es la más delicada, porque toca la promoción.

---

## 8. Riesgos y cómo se controlan

| Riesgo                                                              | Control                                                                                            |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Que un colegio sin Técnicas note algún cambio                       | Prueba obligatoria de "sin el módulo: todo igual" en cada fase                                     |
| Que quede algún lugar con el filtro viejo por sección               | Fase 4: búsqueda de todos los `SectionId ==` sobre inscripciones; todo pasa por `ClassRoster`      |
| Fuga de datos entre colegios en las tablas nuevas                   | RLS con FORCE, llaves foráneas compuestas, pruebas `colegio-a`/`colegio-b` y revisión del Guardian |
| Dos personas ocupan el último cupo a la vez                         | Validación dentro de la transacción con bloqueo por colegio                                        |
| Al ocultar módulos (Fase 0), un colegio pierde algo que sí contrató | Prueba con un colegio que tiene todos los módulos: debe ver exactamente lo mismo que antes         |

---

## 9. Preguntas abiertas

Mientras no se respondan, se usa el **supuesto** indicado.

| #   | Pregunta                                                                                            | Supuesto                              | Respuesta |
| --- | --------------------------------------------------------------------------------------------------- | ------------------------------------- | --------- |
| 1   | ¿El cupo (ej. Informática 45) es por grado o para los tres grados juntos?                           | **Por grado** (45 en 4.º, 45 en 5.º…) |           |
| 2   | Sin el módulo, ¿se oculta "Modalidad" en el formulario de grados?                                   | Sí, se oculta y queda `General`       | Aplicado en Fase 1 (supuesto) |
| 3   | Estudiante transferido a 5.º o 6.º: ¿se le asigna la técnica al inscribirlo, sin más?               | Sí                                    | Aplicado en Fase 2 (supuesto) |
| 4   | Si cambia de sección durante el año (de 4.º A a 4.º C), ¿mantiene su técnica?                       | Sí                                    | Aplicado en Fase 2 (supuesto) |
| 5   | Una materia que está en todas las técnicas (ej. Emprendimiento): ¿una clase por técnica o una sola? | **Una por técnica**                   | Aplicado en Fase 3 (supuesto) |

---

## 10. Bitácora

| Fecha      | Cambio                                                                                                                     |
| ---------- | -------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-19 | Análisis inicial y reglas acordadas con el usuario.                                                                        |
| 2026-12-19 | Revisión del sistema de módulos: se confirma que hoy no se apagan. Se agrega la Fase 0.                                    |
| 2026-12-19 | Aclarado: el módulo de Técnicas solo agrega piezas y nunca quita pantallas.                                                |
| 2026-12-19 | El documento pasa a ser el plan de control, con tablero, fases y tareas.                                                   |
| 2026-12-19 | Fase P: verificaciones completas en verde y PR #109 abierto hacia `develop`.                                               |
| 2026-12-19 | Fase P mergeada (#109).                                                                                                    |
| 2026-12-19 | Fase 0: PR #110 abierto. Decisión: un módulo sin una dependencia contratada queda `Disabled` (oculto), no en solo lectura. |
| 2026-12-20 | Fase 0 mergeada (#110).                                                                                                    |
| 2026-12-20 | Fase 1: PR #111 abierto. Probada en el navegador con tbccaminando (datos de prueba retirados). Decisiones: la vista Técnicas se lee con `institution.academic.grades.read` (el docente no la ve); las migraciones locales se aplican con `hisraa_migrator`, como indica el README. |
| 2026-12-21 | Fase 1 mergeada (#111). Fase 2 en curso: técnica en la matrícula, cupo bajo bloqueo, consulta de estudiantes sin técnica y copia en la colocación. Guardian aprobado. |
| 2026-12-22 | Fase 2: PR #114 abierto y mergeado. |
| 2026-12-23 | Fase 2 probada en el navegador con tbccaminando: todo funciona; tres detalles visuales se corrigen en la Fase 3. |
| 2026-12-23 | Fase 3 implementada: grupos técnicos, docente por módulo y pestaña "Técnicas" en Carga docente. Guardian aprobado y probada en el navegador con tbccaminando (datos de prueba retirados), con y sin el módulo. PR #115 abierto. |
| 2026-12-23 | Fase 3 mergeada (#115). |
| 2026-12-23 | Fase 4 implementada: el docente ve, califica, publica y pasa asistencia a su clase técnica en una sola lista, con la sección de cada estudiante. Guardian aprobado. Probada en el navegador como docente, con y sin el módulo, en una base de datos temporal. PR #116 abierto. |
| 2026-12-26 | Fase 4 mergeada (#116). |
| 2026-12-26 | Fase 5 implementada: pantalla nueva de Boletines por período, PDF con logo y módulos técnicos, y promoción, recuperaciones y pendientes solo con la técnica de cada estudiante. La auditoría de seguridad encontró que dos docentes de un módulo compartido entre técnicas podían ver recuperaciones ajenas; corregido y con prueba. Guardian aprobado. Probada en el navegador como tutor, dirección y secretaría en una base de datos temporal. PR #117 abierto. |
| 2026-12-26 | Fase 5 mergeada (#117). |
