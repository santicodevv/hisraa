# ADR-0009 — Calificaciones privadas y cierre final por tutor de sección

- Fecha: 2026-12-03.
- Estado: aceptado e implementado. Verificación automatizada y migración local completadas el 3 de diciembre de 2026; revisión visual pendiente por navegador no disponible.
- Sustituido en parte por [ADR-0010](0010-report-cards-per-period.md): el boletín ya se entrega por período.
- Alcance: Academic, Grading, ReportCards, autorización institucional y sus pantallas.

## Contexto

El propietario solicita que cada docente capture y publique exclusivamente las calificaciones de sus materias y secciones. Cada sección dispone de un docente tutor responsable de revisar el resultado anual y autorizar su publicación. Publicar el cuarto período no equivale a publicar la boleta final.

El modelo anterior permite consultas institucionales amplias y publicación de boletas sin representar este circuito. Ocultar columnas en el navegador no proporciona la privacidad requerida: los contratos, servicios y políticas RLS deben aplicar las mismas restricciones.

## Decisión

1. La carga docente identifica el recurso autorizado. Toda consulta o escritura comprueba el colegio, la membresía activa y la asignación. Ser administrador institucional no concede acceso general a notas ajenas.
2. Cada sección del año escolar tiene como máximo un tutor vigente. La designación o sustitución exige gestión académica, selecciona una membresía docente activa del mismo colegio y se audita. No se introduce un editor general de roles.
3. El docente guarda borradores y publica explícitamente P1, P2, P3 y P4 por materia y sección. La publicación requiere las notas de todas las matrículas activas de esa carga. Una ausencia de calificación nunca se interpreta como cero.
4. Cada publicación conserva una versión privada e inmutable de sus puntajes. Los metadatos de avance no contienen notas ni porcentajes de rendimiento de los estudiantes.
5. El tutor puede consultar el avance de su sección sin ver notas ajenas. Su acceso a esas notas se habilita únicamente cuando todas las materias de la carga vigente tienen los cuatro períodos completos y publicados para la matrícula actual. Como docente, conserva su acceso normal a las notas de sus propias materias.
6. La final de cada materia se calcula en servidor con las cuatro notas consolidadas publicadas, según la política de evaluación versionada del colegio. No existe una captura manual de FINAL ni se promedian materias para sustituir el resultado de cada una.
7. El tutor revisa la matriz de resultados y aprueba una versión exacta de las fuentes. Publicar las boletas finales es una acción manual posterior y distinta. El cuarto período, una sincronización o un cálculo nunca publican automáticamente.
8. El tutor puede impartir una materia de su sección y revisar el cierre anual que la incluye. Esta aprobación corresponde al conjunto anual de la sección; no reutiliza ni relaja la aprobación individual histórica de una nota por otro registrador. El vínculo de tutor y las fuentes aprobadas quedan auditados.
9. La revisión queda ligada a una huella de publicaciones, política, carga, matrículas y tutor. Cambiar cualquiera de esas fuentes impide publicar usando una aprobación anterior.
10. Reabrir un período publicado requiere un motivo y conserva la versión publicada anterior. La nueva publicación debe volver a completar el circuito de revisión. Las boletas ya emitidas no se sobrescriben: una rectificación genera otra versión con su motivo y referencia al documento anterior. La versión ya publicada permanece consultable por el tutor vigente de su sección durante la rectificación; esto no concede acceso a los nuevos borradores o resultados todavía no liberados.
11. Las rutas anteriores no constituyen una vía alternativa para consultar notas ajenas, aprobar notas por identificador o publicar cierres parciales. Se conservan los datos y contratos históricos con autorización compatible o rechazo explícito.

## Política escolar y fuentes oficiales

Se consultó la [Ordenanza 04-2023 del MINERD](https://ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-primaria/zhtq-ordenanza-04-2023-sistema-de-evaluacion-de-los-aprendizajespdf.pdf), especialmente sus artículos 12 y 47–50. La norma contempla cuatro períodos en primaria y secundaria, evaluación por competencias y recuperación pedagógica; no respalda tratar cualquier promedio genérico como cumplimiento escolar completo.

El promedio de cuatro notas consolidadas solicitado por el propietario constituye una regla explícita de la política institucional. La configuración exige `FinalCalculation: FourPeriodArithmeticMean` y los cuatro períodos P1–P4, creados mediante una operación de administración académica; no se deduce esa regla de un JSON histórico incompatible. El campo histórico `IsValidatedWithPilotSchool` conserva su significado informativo, no se activa automáticamente ni se utiliza como sustituto de la configuración institucional. Esta implementación no certifica que esas entradas sustituyan el registro por competencias, las recuperaciones, los ajustes curriculares o todas las reglas de promoción. No se inventan equivalencias ni se publican resultados incompletos para resolver esos casos.

## Consecuencias y verificación requerida

- RLS debe distinguir al propietario y al tutor autorizado, además de aislar colegios. Las políticas de lectura de notas no deben depender circularmente de otras políticas de notas.
- Los metadatos y las instantáneas privadas se separan para informar el avance sin filtrar puntajes.
- La matrícula y la carga actuales deben verificarse nuevamente dentro del guardado, aprobación y publicación transaccionales.
- Deben probarse dos colegios, dos docentes, un tutor antes y después de la liberación, peticiones manipuladas, rutas anteriores, correcciones y cambios concurrentes de las fuentes.
- El frontend separa Mis materias, captura de un período y revisión final; las capacidades y motivos de bloqueo proceden del servidor.
- Se preservan Asistencia, sus registros definitivos, los calendarios personalizados y los históricos existentes.
