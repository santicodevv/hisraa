# Asistencia por docente, materia y día

Regla confirmada por el propietario el 1 de diciembre de 2026. Seguimiento: KNO-104.

Cada docente registra su propia asistencia por materia y fecha. Sus cursos proceden de `TeacherAssignment`: año, sección, materia y membresía docente. Si imparte dos materias en la misma sección, dispone de dos pases de lista independientes. No se implementan varios bloques de una misma materia dentro del mismo día.

## Acceso y persistencia

La API devuelve únicamente las asignaciones de la membresía activa del usuario autenticado en el colegio resuelto por subdominio. Tanto lectura como escritura comprueban la asignación en el servidor; no se aceptan identificadores de docente ni colegio para elegir al propietario. Los permisos institucionales siguen siendo necesarios. Tener permisos de administración no habilita consultar ni modificar las listas de otro docente en esta superficie.

Los nuevos registros se almacenan en `course_attendance_records`, con autor inmutable y unicidad por colegio, asignación, docente, matrícula y fecha. RLS exige contexto institucional, colegio y usuario propietario de una membresía activa. Las inserciones y actualizaciones además comprueban que la asignación pertenece a esa membresía y sección. Las relaciones usan claves compuestas con `tenant_id`. El guardado por lote es transaccional y utiliza el bloqueo de escrituras institucionales antes de consultar registros existentes.

Los estados son presente, ausente, tardanza y excusa. Excusa exige un motivo de hasta 300 caracteres; se rechazan motivos vacíos o compuestos solo por espacios al registrar o reintentar un guardado. Para los demás estados, la observación es opcional. Escribir una observación no selecciona un estado automáticamente. No se puede registrar fuera de las fechas del año, en una fecha futura de República Dominicana ni en un año cerrado. El cierre no impide consultar las listas propias.

## Guardado inmutable por estudiante

Una asistencia guardada por estudiante, asignación y fecha es definitiva: no se puede cambiar su estado, motivo de excusa ni observación. El bloqueo corresponde a cada estudiante registrado, no a toda la lista del curso: los estudiantes todavía sin asistencia pueden registrarse después para la misma materia y fecha.

La API devuelve `409 Attendance.RecordImmutable` si un lote intenta cambiar cualquier registro guardado. Primero verifica todos los registros existentes y luego inserta los pendientes dentro de la misma transacción y bloqueo institucional; ante conflicto no guarda ninguna fila nueva del lote.

Reenviar el mismo estado y la misma nota normalizada (sin espacios en los extremos; vacío equivale a ausencia de nota) es idempotente: responde `200`, no altera el registro ni sus fechas y no genera otra auditoría si el lote no crea filas. `ProcessedCount` incluye todas las entradas válidas recibidas, `CreatedCount` cuenta únicamente las nuevas y `UpdatedCount` permanece en cero. Los lotes pueden incluir registros idénticos ya guardados junto con estudiantes pendientes.

## Históricos y boletas

`attendance_records` conserva el registro diario institucional anterior sin modificación ni atribución artificial a materias. Su campo de autor reflejaba al último editor y no permite deducir la materia original. No se copian sus filas a cada docente.

Las boletas finales del circuito actual no incluyen asistencia. Los registros por materia no se suman como días de asistencia institucional. La política para transformar asistencias de varias clases en un único día escolar queda pendiente de una definición explícita del colegio. Este cambio tampoco resuelve el pendiente de delimitar la asistencia de boletas por período. La pantalla muestra la asistencia propia por materia, sin mezclarla con el histórico diario.

## Resumen por rango de fechas

`GET /api/tenant/attendance/summary?teacherAssignmentId&startDate&endDate` consulta exclusivamente una asignación propia. El rango es inclusivo, debe pertenecer al año escolar y no puede terminar después de la fecha actual de República Dominicana. Conserva la consulta de años cerrados. Devuelve cantidades por estado y estudiante, incluidos estudiantes retirados con registros del rango y estudiantes activos sin registros. Un día sin registro no se interpreta como ausencia ni permite deducir cuántas clases debían impartirse.

La pantalla del curso permite seleccionar Desde/Hasta y consultar el resumen sin modificar el pase de lista. Las cantidades representan registros de esa materia; no representan días institucionales ni una regla de asistencia para las boletas. El resumen no devuelve observaciones ni motivos privados de excusa.

## Interfaz

`/attendance` muestra tarjetas de cursos asignados, con sección, materia y avance del pase de lista en la fecha elegida. Al abrir una tarjeta, el docente accede a sus estudiantes y estados, observaciones y guardado. Las filas guardadas quedan bloqueadas; las filas pendientes conservan sus controles y pueden guardarse después. El diseño sigue los tokens grises y la tipografía IBM Plex Sans del portal actual; las tarjetas adaptan el flujo a la decisión del propietario.

Los cursos sin asignación, sin estudiantes, sin permisos y los fallos de carga tienen estados explícitos. Los cambios pendientes deben conservarse ante errores y advertirse antes de cambiar de contexto. Los datos de las tarjetas y listas proceden exclusivamente de la API.
