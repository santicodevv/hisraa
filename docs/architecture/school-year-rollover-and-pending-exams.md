# Plan: año de trabajo, paso al año siguiente y exámenes de asignaturas pendientes

**Fecha:** 18 de diciembre de 2026
**Ticket:** KNO-60
**Estado:** aprobado para iniciar; se implementa por fases, una rama y un PR hacia `develop` por fase.

---

## 1. Problemas detectados

1. **El año escolar no se respeta entre pantallas.** El selector de año de Inicio solo filtra las gráficas de Inicio. No se guarda ni se comparte. Cursos no recibe ningún año: el backend (`CourseService.ListAsync`) elige el primer año abierto con fecha de inicio más reciente. Resultado: con 2027-2028 elegido en Inicio, Cursos sigue mostrando los cursos de 2026-2027.
2. **Crear un año no prepara nada.** `CreateAcademicYearAsync` crea el año cerrado y sin cursos. Hay que volver a crear a mano todas las secciones cada año.
3. **Los exámenes de asignaturas pendientes están en el lugar equivocado y son limitados.**
   - Están dentro de Reinscripciones, aunque se toman durante el año escolar nuevo.
   - Solo hay una nota por materia (`SubjectRecovery.PendingExamScore`), que se sobrescribe y no deja historial.
   - Solo la registra la administración (`institution.students.manage`).
   - No hay forma de dar otra oportunidad ni una regla clara si el estudiante reprueba. En Promoción aparecía como un texto suelto ("Reprobó el examen de una asignatura pendiente del año anterior").

## 2. Cómo está modelado hoy (punto de partida)

| Dato | Depende del año | Dónde |
|---|---|---|
| Año escolar (`AcademicYear`) | — | `Academic/Domain/AcademicEntities.cs`. Se crea cerrado y no tiene marca de "actual". |
| Grado (`GradeLevel`) | No | Es del colegio y es igual todos los años. |
| Materia (`Subject`) | No | Es del colegio. |
| Curso / sección (`SchoolSection`) | **Sí** (`AcademicYearId`) | Cada curso pertenece a un solo año. |
| Tutor del curso (`SectionTutorAssignment`) | Sí, por medio de la sección | Es por curso. |
| Materia + docente en el curso (`TeacherAssignment`) | **Sí** | Es la única forma de que un curso tenga materias. Siempre lleva docente. |
| Inscripción del estudiante (`StudentEnrollment`) | **Sí** | Un estudiante tiene una sola inscripción por año. |
| Reinscripción (`StudentReinscription`) | Año origen → año destino | Indica si el estudiante regresa y a qué grado. **No** lo inscribe. |
| Colocación (`PlacementService`) | Año destino | Asigna la sección y crea la inscripción del año nuevo. |

Conclusión: **los datos ya están separados por año**. Las fallas están en cómo las pantallas eligen el año y en que no existe un paso para preparar el año siguiente.

## 3. Reglas acordadas

- **Años encadenados.** El colegio trabaja con un **año actual** (por ejemplo, 2026-2027) y su **año siguiente** (2027-2028), que el sistema deduce. No se registran los estudiantes otra vez desde cero cada año.
- **Los estudiantes pasan por reinscripción.** Al terminar el año actual, todos sus estudiantes (promovidos, con pendientes o repitientes) aparecen automáticamente en Reinscripción hacia el año siguiente. Al aceptarse y colocarse en una sección, vuelven a ser estudiantes de ese año.
- **Los cursos se copian vacíos.** Al preparar el año siguiente se copian los cursos del año actual (grado, sección, tanda y capacidad). **No se copian** estudiantes, tutor ni materias con docente, porque pueden cambiar de un año a otro.
- **Exámenes pendientes:**
  - Los registra **el docente de esa materia en el curso nuevo** del estudiante. Si la materia no se imparte en el grado nuevo, los registra la administración.
  - Si el estudiante reprueba, **solo la administración** puede darle otra oportunidad, indicando el motivo.
  - Mientras tenga un examen pendiente, el estudiante queda **bloqueado** en la Promoción del año.
  - Si reprueba y no se le da otra oportunidad, en Promoción queda **"Repite" automáticamente** y el tutor no puede cambiarlo.
- **La promoción la decide el tutor.** El sistema no sugiere resultados (cambio en la rama `feat/KNO-60-promotion-without-suggestions`).

## 4. Fases

### Fase 0 — Promoción sin sugerencias ✅ (PR #105)
- En la pestaña Promoción no hay resultado preseleccionado ni botones de "Aceptar sugerencia".
- El resumen cuenta solo las decisiones del tutor.
- Se sube como un PR pequeño antes de la Fase 1.

### Fase 1 — Año de trabajo en todo el portal ✅ (PR #106)
- Ajuste posterior: el año se elige con el selector de **Inicio** (no hay selector en el menú lateral).
- Se agrega un selector de **año de trabajo** en la barra superior del portal.
  - Se guarda en una cookie del portal; no es dato del cliente que el backend acepte para permisos.
  - El valor por defecto es el año actual.
- Las páginas del servidor leen ese año y lo envían a la API.
  - Inicio, Cursos (`courseListPath(academicYearId)`), Grados y secciones, Estudiantes, Evaluaciones y Reinscripciones.
  - Inicio deja de tener su propio selector local.
- Si el año elegido no tiene cursos, Cursos muestra un aviso en lugar de los cursos de otro año.
- El backend valida que el año pertenezca al colegio, como ya lo hace `Course.InvalidYear`.
- **Hecho cuando:** al cambiar de año en cualquier pantalla, todas muestran solo los datos de ese año, y hay tests que lo verifican.

### Fase 2 — Preparar el año siguiente ✅ (PR #107)
- En Años escolares, cada año vigente tiene **«Preparar año siguiente»**: muestra qué se copia y, si el año siguiente no existe, permite ajustar sus fechas (código sugerido `2027-2028`).
- El backend calcula el año actual y el año siguiente a partir de las fechas, sin que el usuario elija pares de años.
- Se agrega la acción **"Preparar {año siguiente}"** para la administración (`institution.academic.manage`):
  - Crea el año siguiente si no existe.
  - Copia los cursos del año actual sin estudiantes, tutor ni materias.
  - Es idempotente: si un curso ya existe, no lo duplica.
  - Deja un registro de auditoría.
- Reinscripciones trabaja siempre de año actual → año siguiente. El paso de colocación se mantiene.
- **Pendiente de confirmar:** si conviene copiar también la lista de materias **sin docente** (hoy una materia en un curso exige docente).
- **Hecho cuando:**
  - Desde 2026-2027 se prepara 2027-2028 con los mismos cursos vacíos.
  - Los estudiantes reinscritos se colocan en esos cursos.
  - Hay tests de integración con dos colegios (colegio-a y colegio-b).

### Fase 3 — Exámenes de asignaturas pendientes (sección propia) ✅ (implementada)
- Ruta: **Académico → Exámenes pendientes** (`/academic/pending-exams`). La ven quienes ven Cursos; el docente solo sus materias.
- Corregir una nota ya registrada es solo de la administración, para que «otra oportunidad» siga siendo decisión suya.
- Se agrega una sección **"Exámenes pendientes"** en el menú del portal, al nivel de Materias o Estudiantes, filtrada por el año de trabajo.
  - Lista a quienes deben materias, con la materia, el grado y año de origen, el estado y los intentos.
  - Tiene paginación de 10 en 10, búsqueda y filtros por estado.
- Se agrega la tabla nueva `pending_exam_attempts`: un registro por intento, con nota, fecha y quién lo registró.
  - Tiene RLS (`ENABLE` + `FORCE`) y claves foráneas compuestas con el `tenant_id`.
  - La revisa el Multi-tenancy Guardian.
- Permisos:
  - Registra la nota el docente de la materia en la sección nueva del estudiante (`TeacherAssignment`), o la administración.
  - Solo la administración puede dar otra oportunidad, con un motivo obligatorio.
- Promoción del año:
  - Con un examen pendiente, el estudiante queda bloqueado.
  - Con un examen reprobado y sin nueva oportunidad, queda "Repite" bloqueado.
  - El texto de la fila pasa a ser, por ejemplo: "Matemáticas (2026-2027): examen reprobado, intento 1".
- Reinscripciones:
  - Se quita la pestaña "Asignaturas pendientes".
  - Queda un aviso con enlace a la sección nueva.
- Se migran las notas que ya existen en `SubjectRecovery.PendingExamScore` como intento 1.
- **Hecho cuando:** el docente registra la nota, la administración da otra oportunidad, Promoción respeta el bloqueo y el "Repite" automático, y pasan los tests de aislamiento y de autorización.

## 5. Verificación por fase

- **Backend:**
  - `dotnet build Hisraa.slnx` y `dotnet test Hisraa.slnx`.
  - Tests de integración con colegio-a y colegio-b cuando se toquen tablas institucionales.
- **Frontend:**
  - `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
- **Documentación:**
  - Actualizar `docs/architecture/api-contract.md` y `CONTINUIDAD.md` al cerrar cada fase.
