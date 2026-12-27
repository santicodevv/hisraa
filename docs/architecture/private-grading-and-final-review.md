# Calificaciones privadas, tutor de sección y publicación final

Estado: implementado y verificado con pruebas automatizadas; migración local aplicada. La revisión visual en navegador permanece pendiente. Decisión: [ADR-0009](../decisions/0009-private-grading-and-section-tutor.md). Esta guía sustituye el circuito anterior de aprobación individual para el nuevo cierre anual; no elimina sus datos históricos.

> Desde el 26/12/2026 el boletín se entrega por período y la administración del colegio ve las notas publicadas: [ADR-0010](../decisions/0010-report-cards-per-period.md) sustituye la privacidad anual que describe esta guía.

## Responsabilidades

El docente trabaja con sus asignaciones reales de materia y sección. Consultar o registrar notas requiere una membresía activa y ser propietario de la carga correspondiente. El colegio se obtiene del subdominio y de la sesión; nunca se selecciona mediante un `TenantId` del navegador.

El tutor es un docente responsable de una sección de un año escolar, designado por quien dispone de gestión académica. Puede enseñar también una materia de esa sección. La designación es distinta del vínculo de un responsable familiar y no concede acceso general a todos los cursos del colegio.

El administrador configura la estructura, las políticas y el tutor. Ese permiso administrativo no permite consultar notas ajenas antes de la liberación. Los permisos generales son necesarios, pero cada operación vuelve a comprobar la propiedad de la carga o el vínculo de tutor.

## Captura y publicación de los períodos

1. El docente abre una de sus materias y selecciona P1, P2, P3 o P4.
2. Captura las notas consolidadas de los estudiantes y guarda borradores. Buscar y paginar sólo cambia la presentación; el guardado incluye todos los cambios de la lista.
3. Publica el período mediante una acción explícita. La publicación exige una política compatible y las notas de todas las matrículas activas de esa carga.
4. La versión publicada conserva los puntajes y la huella de la matrícula a la que correspondían. No se modifica al guardar posteriormente otro período. Si el autor deja de estar activo después de publicar, sus publicaciones válidas no pierden valor histórico: se mantienen como fuentes del cierre mientras la carga, la matrícula y la política sigan siendo compatibles. La captura y las nuevas publicaciones sí exigen un docente activo.

Una nota de cero es una calificación válida. Una casilla sin nota es un pendiente y no participa en una final como si fuera cero. La selección de FINAL no constituye una vía de captura manual.

La pantalla separa guardar de publicar, presenta los bloqueos devueltos por el servidor y mantiene un contexto fijo de materia y sección. No ofrece aprobación individual de notas por un usuario con un permiso genérico.

## Liberación de la revisión del tutor

El tutor puede ver el avance de las secciones a su cargo antes de acceder a los puntajes. Esos metadatos contienen estados y cantidades, sin calificaciones ni motivos privados de corrección.

La revisión de notas ajenas se libera para la sección completa cuando todas sus materias asignadas tienen P1–P4 publicados para las matrículas activas actuales y una política coherente. El servidor proporciona las capacidades `CanReview`, `CanApprove`, `CanPublish` y el motivo del bloqueo; el navegador no deduce la autorización contando tarjetas.

Antes de la liberación, las nuevas listas de notas y los resultados todavía privados no deben incluirse en la respuesta y esconderse después mediante CSS. Las políticas RLS aplican la misma restricción, incluso ante consultas que omitan los filtros de EF Core.

Los metadatos de publicación están separados de los puntajes publicados para que el cálculo de disponibilidad no dependa circularmente de políticas que protegen las propias notas.

## Cálculo, aprobación y publicación

La final de cada materia se calcula en el servidor a partir de sus cuatro notas consolidadas publicadas y de la política versionada. Es una regla institucional explícita del flujo solicitado, no una certificación general de cumplimiento de todas las reglas del MINERD.

Con las fuentes completas, el tutor revisa los resultados por estudiante y materia. La aprobación conserva una huella de las publicaciones, las matrículas, la carga, la política y el tutor. Publicar exige que las fuentes sigan coincidiendo con la versión aprobada.

Aprobar y publicar son acciones distintas. Una aprobación no emite boletas por sí sola; tampoco lo hace guardar P4. La publicación final se solicita expresamente y genera documentos históricos inmutables.

El tutor puede aprobar el cierre anual de una sección donde también imparte una materia. La autorización procede de su responsabilidad sobre ese cierre y no de reutilizar el antiguo permiso para aprobar una nota individual propia.

## Correcciones y cambios de contexto

Reabrir un período publicado exige un motivo. El motivo y los puntajes anteriores permanecen en recursos privados; el avance público no contiene ese texto libre. Republicar crea otra versión, sin sobrescribir las publicaciones previas.

Los cambios de publicaciones, carga, matrícula, política o tutor impiden reutilizar una aprobación anterior. Una boleta ya publicada se conserva. Su versión emitida sigue siendo consultable por el tutor vigente de la sección, incluso mientras se prepara una rectificación o se configura otra política. Ese acceso histórico no libera los nuevos puntajes ni los borradores de la corrección: éstos siguen sujetos a completar de nuevo los cuatro períodos. Su rectificación necesita otro circuito aprobado, un motivo y una nueva versión del documento.

La reasignación de un docente no transfiere automáticamente la autoría de notas históricas. Los datos anteriores sin un vínculo inequívoco de carga se conservan y no se atribuyen a otro profesor por coincidencia de materia o sección.

## Protección de históricos y superficies anteriores

Se mantienen las instantáneas de boletas y las notas existentes. Las rutas de consulta, aprobación, publicación y exportación anteriores deben respetar la nueva privacidad o rechazar la operación; no pueden funcionar como un acceso alternativo a notas o cierres incompletos.

La auditoría conserva los eventos históricos. Cuando un resumen anterior incluye una calificación o un promedio, su lectura debe exigir acceso al recurso académico protegido. Los nuevos eventos administrativos deben limitarse a identificadores, cantidades y transiciones, sin puntajes ni contenido privado de las notas.

## Alcance normativo

La [Ordenanza 04-2023 del MINERD](https://ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-primaria/zhtq-ordenanza-04-2023-sistema-de-evaluacion-de-los-aprendizajespdf.pdf), consultada el 3 de diciembre de 2026, describe cuatro períodos en primaria y secundaria y contempla bloques de competencias y recuperación. Esta entrega recibe calificaciones ya consolidadas de cada período bajo la política del colegio. No inventa recuperaciones, equivalencias de competencias ni decisiones automáticas de promoción.

Los casos de ingreso tardío, traslado, evaluación pendiente o recuperación no se resuelven asignando ceros ni publicando una boleta incompleta. Requieren que el colegio complete y valide las fuentes pertinentes.

La asistencia por materia conserva su modelo independiente. No se suman clases como si fueran días institucionales de asistencia ni se incorporan esos valores a una boleta sin una regla explícita para ese propósito.

## Evidencia de aceptación

Antes del cierre de la implementación deben verificarse los siguientes casos con PostgreSQL real y el rol sin `BYPASSRLS`:

- Un docente no consulta ni modifica notas de otro, tampoco mediante rutas anteriores, instantáneas o resúmenes numéricos de auditoría.
- Un tutor ve el avance sin puntajes antes de la liberación y accede a la revisión sólo al completar todas las materias y períodos de su sección.
- Una política, materia o matrícula incompatible impide la publicación. Faltantes y ceros producen resultados distintos.
- P4 no publica una final. La publicación exige aprobación manual de las fuentes actuales.
- Una corrección conserva el historial e invalida una aprobación anterior.
- Otro colegio, otra sección y otro tutor permanecen aislados.
- Buscar, paginar o cambiar de período conserva los borradores o advierte antes de descartarlos.

Los contratos HTTP detallados se documentan en [api-contract.md](api-contract.md).


## Verificación de esta entrega — 3 de diciembre de 2026

- Migración `20261203161052_AddPrivateGradingPublicationWorkflow` aplicada localmente tras respaldo y revisión de aislamiento. Nuevas tablas con RLS habilitado y forzado; rol `hisraa_app` sin privilegios de superusuario ni `BYPASSRLS`.
- Se conservaron los conteos de los datos locales: 5 instituciones, 14 usuarios, 81 estudiantes, 81 matrículas, 28 asignaciones docentes y 2 registros de asistencia. No se sembraron políticas, notas ni boletas inventadas.
- Backend: compilación sin errores ni advertencias; suite completa con 66 pruebas unitarias y 52 pruebas de integración aprobadas, con una omisión preexistente de delimitación de asistencia de boletas por período. Las guardas finales se volvieron a verificar con las 66 unitarias y dos escenarios completos PostgreSQL. Una integración adicional confirmó la conversión de una boleta FINAL anterior sin revisión a una nueva versión aprobada, conservando intactos su contenido y su vínculo histórico; las operaciones y su verificación usaron el rol sin `BYPASSRLS`.
- Las pruebas de aislamiento incluyen SQL directo, savepoints de EF, privacidad entre docentes y colegios, tutor antes/después de la liberación, documentos históricos y prohibición de agregar puntajes a una publicación ya confirmada.
- La API rechaza una nota numérica omitida en JSON, sin convertirla en cero. Un cero explícito sigue siendo válido.
- Frontend: formato, lint, tipos, build y 510 pruebas aprobados. Incluye borradores entre páginas y búsquedas, permisos, publicación separada, política, tutor e historial.
- Comprobación HTTP local: materias propias y sus estudiantes disponibles; una asignación de otro docente responde 404. Las rutas de Calificaciones, Boletas y Asistencia responden 200; la API está saludable.
- Auditorías independientes de multi-tenancy y seguridad finalizadas sin veto pendiente. No fue posible realizar la comprobación visual mediante navegador automatizado por falta de conexión nativa.
