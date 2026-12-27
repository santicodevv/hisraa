# ADR-0010 — Boletines por período

- Fecha: 2026-12-26.
- Estado: aceptado por el propietario e implementado.
- Sustituye: la privacidad anual de [ADR-0009](0009-private-grading-and-section-tutor.md), que no liberaba ninguna nota hasta completar P1–P4. El resto de ADR-0009 sigue vigente.

## Contexto

Los colegios entregan el boletín al terminar cada período. Con la regla anterior nadie, ni la dirección, podía ver una nota publicada antes de cerrar los cuatro. Además, la dirección tampoco veía las notas publicadas en Promoción si no era docente ni tutora de la sección.

## Decisión

1. El boletín de P1, P2, P3 o P4 está listo **por estudiante** cuando todas sus materias publicaron ese período. Incluye las notas hasta ese período.
2. El boletín final sigue exigiendo los cuatro períodos y la aprobación del tutor. Se imprime desde la versión inmutable aprobada.
3. La administración del colegio (dirección, secretaría y administradores) ve e imprime los boletines de todas las secciones. El tutor, los de su sección.
4. Un docente sigue sin ver las notas de sus colegas. Un borrador solo lo ve su autor.
5. El tutor puede escribir una observación por estudiante y período, con un máximo de 400 caracteres.
6. En un grado técnico, cada estudiante se evalúa por las materias de su sección y **solo** por los módulos de su técnica.

## Dónde se aplica

- PostgreSQL (RLS) decide quién lee: la administración lee las notas **publicadas** de su colegio; el tutor, las de los períodos liberados de su sección.
- El servicio decide cuándo el boletín está listo. La administración puede leer una nota publicada aunque el boletín de ese período aún no esté completo, porque Promoción la necesita.

## Consecuencias

- La observación no forma parte de la versión aprobada: el tutor puede corregirla mientras el año siga abierto.
- Un docente que además tenga un rol administrativo con permiso de boletines ve las notas publicadas de todo el colegio.
- Una corrección publicada cambia el boletín del período la próxima vez que se imprima: los períodos no guardan versiones. La final sí.
- Si cambia una nota, la carga, la matrícula, la política o el tutor después de aprobar la final, el boletín final queda marcado como desactualizado hasta que el tutor lo apruebe otra vez.
