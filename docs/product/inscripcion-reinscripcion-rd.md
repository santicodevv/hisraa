# Inscripción, reinscripción, promoción y ubicación en cursos (RD)

Fecha: 2026-12-13. Estado: **fases 1 a 3 entregadas; fase 4 (ubicación en cursos) en implementación.**
Ticket: KNO-60. Este documento es la guía de referencia para no perder el hilo entre entregas.

## 1. Problema

El portal modela el ingreso de estudiantes como **«Matrícula»**, un concepto universitario. En las escuelas y colegios
de República Dominicana el proceso real es:

1. **Inscripción**: los tutores llevan a un estudiante **nuevo** al centro, entregan datos y documentos, y el centro
   acepta o rechaza la solicitud.
2. **Reinscripción**: los tutores confirman que un estudiante **que ya estaba** sigue el próximo año y actualizan datos
   (foto, contactos, salud).
3. **Promoción**: al cerrar el año, según sus calificaciones y recuperaciones, el estudiante **pasa de grado**
   (4.º → 5.º), **pasa debiendo asignaturas** (hasta 3, que salda el año siguiente con un examen) o **repite**
   (se queda en 4.º).
4. **Ubicación**: el centro asigna a cada estudiante inscrito o reinscrito a una **sección** de su grado (5.º A, 5.º B…).

El formulario actual de «Matricular estudiante» mezcla ubicación en sección con datos de procedencia («nombre del
centro»), que pertenecen a la inscripción, no a la ubicación.

## 2. Referencias consultadas

- MINERD publica cada año una circular de inscripción y reinscripción (p. ej. la del año 2023-2024). Los requisitos
  documentales pueden variar por año: el catálogo debe ser **configurable por colegio**.
- La falta de **acta de nacimiento no puede impedir la inscripción**: el sistema permite documentos pendientes.
- En centros públicos **no se cobra** por inscribir ni reinscribir.
- Mínimo aprobatorio por asignatura: **70**. Existen convocatorias de recuperación (completivo / extraordinario).
- **No se encontró el texto vigente** de la regla de cuántas asignaturas reprobadas obligan a repetir. Por la regla del
  proyecto de no inventar fórmulas MINERD, esa regla será **configurable por colegio** (dentro de
  `EvaluationPolicyVersion`) y se validará con el colegio piloto.

Fuentes: El Caribe (guía de inscripción en escuelas públicas), Presidencia/MINERD (acta de nacimiento), Diario Libre
(circular 2023-2024 y gratuidad), documentos de la Dirección de Educación Secundaria del MINERD (mínimo de 70).

## 3. Modelo propuesto

| Concepto en la interfaz | Qué representa | Implementación |
|---|---|---|
| Solicitud de inscripción | Datos de un estudiante nuevo y su tutor, documentos entregados, decisión | **Nuevo**: `AdmissionApplication` (módulo Students) |
| Estudiante | Expediente permanente | Existente: `StudentRecord` (se crea al **aceptar** la solicitud) |
| Reinscripción | Confirmación anual de un estudiante existente | Fase 2 |
| Resultado de promoción | Promovido / Pendiente / Repite, a partir de notas finales | Fase 3 |
| Ubicación en sección | Estudiante en una sección este año | Existente: `StudentEnrollment` (se renombra en la UI) |

`StudentEnrollment` se conserva por dentro: asistencia, calificaciones y boletines dependen de él. Lo que cambia es el
flujo y los nombres visibles («Ubicación en curso» en vez de «Matrícula»).

## 4. Fases

### Fase 1 — Inscripción de estudiantes nuevos (en curso)

- Nueva sección del portal **Estudiantes → Inscripciones**.
- **Nueva solicitud**: año escolar, grado solicitado, datos del estudiante (nombres, apellidos, fecha de nacimiento,
  sexo, nacionalidad, lugar de nacimiento, cédula/NUI, dirección), **centro de procedencia** (nombre y código
  MINERD/SIGERD), datos del tutor principal (nombre, parentesco, teléfono, correo, cédula) y observaciones.
- **Documentos entregados**: lista de verificación tomada del catálogo del colegio
  (`EnrollmentDocumentRequirement` con `AppliesToAdmissionType` = `All` o `NewAdmission`). Se marcan los recibidos;
  los pendientes **no bloquean** la solicitud.
- Estados: **En revisión → Aceptada | Rechazada**. Rechazar exige motivo. Solo se edita mientras está en revisión.
- **Aceptar**: pide el código de expediente (convención actual, p. ej. `EST-2026-031`) y, en una sola transacción, crea
  el `StudentRecord`, el `Guardian` y el vínculo `StudentGuardianLink` (con acceso académico y responsabilidad
  financiera). La solicitud guarda el estudiante creado.
- Permisos: lectura con `institution.students.read`; crear, editar y decidir con `institution.students.write`.
- Seguridad: tabla institucional con **RLS ENABLE + FORCE**, FK compuestas por `tenant_id`, nunca se acepta
  `TenantId` del cliente; pruebas de aislamiento con `colegio-a` / `colegio-b`. Auditoría de creación y decisión.
- Fuera de alcance en esta fase: carga de archivos en la solicitud (los archivos se suben en el expediente después de
  aceptar, con el panel de documentos existente), portal para que los padres soliciten en línea.

### Fase 2 — Reinscripción (implementada junto con la fase 3)

- Pantalla **Estudiantes → Reinscripciones**: año que termina y año que empieza (la app solo permite un año
  abierto, así que normalmente el de origen ya está cerrado).
- Nota de implementación: si la sección no tiene materias o falta algún período publicado, el resultado es
  «Notas incompletas» y la secretaría debe indicar el resultado antes de reinscribir.

- Lista de estudiantes del año anterior con su resultado de promoción.
- Confirmar por estudiante o por curso completo: *Reinscrito* / *No regresa*; actualizar foto y contactos.
- Documentos de reinscripción del catálogo (`AppliesToAdmissionType` = `Returning`).

### Fase 3 — Promoción de fin de año

- Calcula, por estudiante, asignaturas con nota final < mínimo de la política.
- Toda asignatura reprobada va a recuperación: **completiva** (50 % nota final + 50 % examen) y, si no aprueba,
  **extraordinaria** (30 % nota final + 70 % examen). Se aprueba con el mínimo de la política. Las recuperaciones se
  registran con el año de origen ya cerrado.
- Tras la extraordinaria se cuentan las que siguen reprobadas: ninguna → **Promovido**; hasta el máximo del colegio
  (3 por defecto, configurable de 0 a 20) → **Promovido con pendientes**, que pasa de grado debiéndolas; más →
  **Repite**.
- **Asignaturas pendientes del año anterior**: en el año siguiente el estudiante cursa su grado nuevo de forma normal
  y, aparte, presenta un **examen** de cada asignatura que debe. El examen solo salda esa deuda; no toca las notas
  del año en curso. Si reprueba un examen, **repite el grado que está cursando**. Mientras falte algún examen, su
  resultado de fin de año queda **Pendiente**.
- Si el estudiante ya tenía decisión guardada, las recuperaciones actualizan su resultado, grado destino y
  asignaturas pendientes, salvo que la dirección haya corregido el resultado a mano.
- La dirección revisa y confirma; el resultado alimenta la reinscripción y la ubicación. Implementada en
  **Reinscripciones** (pestañas «Fin de año» y «Asignaturas pendientes»).

### Fase 4 — Ubicación en cursos (reemplaza «Matricular») — implementada

- Asignar estudiantes aceptados/reinscritos a una sección del grado que les corresponde, con cupos visibles y
  asignación en lote.
- Se retiran del formulario los campos de procedencia (pasan a la solicitud de inscripción).

## 5. Decisiones abiertas (pendientes con el colegio piloto)

1. Lista exacta de documentos de inscripción y de reinscripción. **Decidido (2026-12-13):** no hay lista oficial
   MINERD para la reinscripción; se ofrece un catálogo inicial editable por colegio (foto 2x2 actualizada,
   confirmación de datos del tutor y contactos de emergencia, ficha médica/seguro opcional, acta solo si faltaba).
   El récord del año anterior no se pide porque las notas ya están en Hisraa.
2. Número de asignaturas reprobadas que obliga a repetir. **Decidido (2026-12-15):** Hisraa calcula una
   sugerencia según la configuración del colegio (pasar con pendientes y su máximo, evaluación especial MINERD,
   materia técnica reprobada = repite) y el **tutor del curso decide** el resultado final en la pestaña Promoción.
3. Quién decide las solicitudes (dirección, secretaría o ambos). Fase 1: cualquier rol con
   `institution.students.write`.
4. Si el código de expediente se genera automáticamente.

## 6. Registro de entregas

| Fecha | Entrega | PR |
|---|---|---|
| 2026-12-13 | Documento de diseño + fase 1 (inscripción de nuevos) | #88 |
| 2026-12-13 | Decisiones de documentos de reinscripción y regla de repetir | #89 |
| 2026-12-13 | Fases 2 y 3: reinscripción y promoción (regla editable, resultado calculado) | #90 |
| 2026-12-13 | Fase 4: ubicación en cursos (reemplaza «Matricular») | pendiente |

## Cursos (reemplaza «Ubicación en cursos») — 2026-12-13

- Académico → **Cursos**: una card por curso («1.º de Primaria A»). Al entrar: tabs **Estudiantes** (agregar los reinscritos o aceptados del grado, trasladar, retirar) y **Materias**.
- Los docentes solo ven sus cursos (donde dan clase o son tutores), en solo lectura y sin datos de expediente.
- Próximo: tabs **Asistencia** y **Calificaciones** dentro del curso; se quitarán del menú (decisión del dueño: todo desde el curso).
