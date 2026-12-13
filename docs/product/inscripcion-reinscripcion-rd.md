# Inscripción, reinscripción, promoción y ubicación en cursos (RD)

Fecha: 2026-12-13. Estado: **diseño acordado; fase 1 (inscripción de nuevos) en implementación.**
Ticket: KNO-60. Este documento es la guía de referencia para no perder el hilo entre entregas.

## 1. Problema

El portal modela el ingreso de estudiantes como **«Matrícula»**, un concepto universitario. En las escuelas y colegios
de República Dominicana el proceso real es:

1. **Inscripción**: los tutores llevan a un estudiante **nuevo** al centro, entregan datos y documentos, y el centro
   acepta o rechaza la solicitud.
2. **Reinscripción**: los tutores confirman que un estudiante **que ya estaba** sigue el próximo año y actualizan datos
   (foto, contactos, salud).
3. **Promoción**: al cerrar el año, según sus calificaciones, el estudiante **pasa de grado** (4.º → 5.º), **queda
   pendiente** de recuperación o **repite** (se queda en 4.º).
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

### Fase 2 — Reinscripción

- Lista de estudiantes del año anterior con su resultado de promoción.
- Confirmar por estudiante o por curso completo: *Reinscrito* / *No regresa*; actualizar foto y contactos.
- Documentos de reinscripción del catálogo (`AppliesToAdmissionType` = `Returning`).

### Fase 3 — Promoción de fin de año

- Calcula, por estudiante, asignaturas con nota final < mínimo de la política.
- Regla configurable: máximo de asignaturas reprobadas para promover con pendientes; convocatorias de recuperación.
- La dirección revisa y confirma; el resultado alimenta la reinscripción y la ubicación.

### Fase 4 — Ubicación en cursos (reemplaza «Matricular»)

- Asignar estudiantes aceptados/reinscritos a una sección del grado que les corresponde, con cupos visibles y
  asignación en lote.
- Se retiran del formulario los campos de procedencia (pasan a la solicitud de inscripción).

## 5. Decisiones abiertas (pendientes con el colegio piloto)

1. Lista exacta de documentos de inscripción y de reinscripción. **Decidido (2026-12-13):** no hay lista oficial
   MINERD para la reinscripción; se ofrece un catálogo inicial editable por colegio (foto 2x2 actualizada,
   confirmación de datos del tutor y contactos de emergencia, ficha médica/seguro opcional, acta solo si faltaba).
   El récord del año anterior no se pide porque las notas ya están en Hisraa.
2. Número de asignaturas reprobadas que obliga a repetir. **Decidido (2026-12-13):** por defecto, **3 o más
   reprobadas = repite**; menos de 3 = pendiente de recuperación. Valor **editable por cada colegio**.
3. Quién decide las solicitudes (dirección, secretaría o ambos). Fase 1: cualquier rol con
   `institution.students.write`.
4. Si el código de expediente se genera automáticamente.

## 6. Registro de entregas

| Fecha | Entrega | PR |
|---|---|---|
| 2026-12-13 | Documento de diseño + fase 1 (inscripción de nuevos) | pendiente |
