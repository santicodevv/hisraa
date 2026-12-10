# Seguimiento de correcciones del MVP

Actualizado: 10 de diciembre de 2026. Estado: correcciones locales verificadas; prueba manual y staging pendientes.

Documento vigente: [Diagnóstico y continuación, revisión 2](KNOROOMS_Diagnostico_y_Plan_de_Continuacion_2026-12-10.pdf).
El PDF `KNOROOMS_Diagnostico_MVP_y_Primer_Despliegue.pdf` del 9/12 se conserva como antecedente; sus cifras y su afirmación de «solo falta nube» no describen el cierre actual.

## Estado por identificador

| ID | Estado | Cambio y evidencia |
| --- | --- | --- |
| V-01 | Completado | Precondición de correo no nulo en dos pruebas de auditoría. Compilación normal sin rebajar CS8604. |
| V-02 | Completado | Redis simulado sin red y fallback aislado por caso; cuatro regresiones de límite 429. |
| V-03 | Completado local | Docker disponible; integraciones PostgreSQL/S3 reales con rol sin BYPASSRLS. |
| F-01 | Completado | Lector del esquema anual y formatos históricos compatibles; JSON desconocido o incompleto devuelve conflicto sin alterar datos. |
| F-02 | Completado | Umbral de la política persistida, sin asumir 70. Precisión de notas/promedios y mínimo fraccionario preservada. |
| F-03 | Diferido por decisión del propietario | Se mantiene privacidad anual: tutor, P1-P4 completos de toda la sección y matrícula incluida. No se habilitan parciales anticipados ni se modifica RLS. |
| F-04 | Completado | CSV y alta individual adquieren el bloqueo antes de consultar códigos, cupos y año. Seis escenarios concurrentes deterministas. |
| F-05 | Completado | Paginación real, encabezados repetidos, referencias PDF válidas, resumen y firmas al final. Muestras 0/18/19/40 revisadas. |
| F-06 | Presentación corregida; regla pendiente | Sin agregar clases como días en PDF. El colegio debe definir asistencia institucional. |
| F-07 | Completado en alcance revisado | Seis escenarios de períodos, documentos y logo; más PDF y concurrencia CSV. No equivale a una auditoría exhaustiva del producto. |

## Correcciones adicionales detectadas al probar

- Los períodos se validan contra el calendario resultante completo, incluidos los que no se envían en una actualización parcial. Se rechaza modificar un año cerrado bajo bloqueo.
- Subida y revisión documental comprueban estudiante y pertenencia de matrícula antes de almacenar archivos o exonerar. La matrícula anual omitida se resuelve igual que en el checklist y en la subida.
- El endpoint de PDF de período comprueba la misma puerta anual que la pantalla y rechaza resultados incompletos. El copy explica esa restricción.

## Verificación del cierre

- `dotnet test backend/Knorooms.slnx --no-restore --logger "console;verbosity=minimal"`: **125 unitarias y 90 integraciones aprobadas**, cero fallos y una omisión histórica justificada.
- La prueba omitida de asistencia institucional depende de una regla pendiente y de un circuito legacy ya deshabilitado. No se añadió una omisión nueva para ocultar errores. El circuito PDF actual verifica que no agrega clases como días.
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`: aprobados; **629 pruebas en 92 archivos**.
- `dotnet format` aplicado solo a los archivos implicados; comprobación de whitespace posterior con `--verify-no-changes`: aprobada. No certifica el formato de todo el árbol previo.
- Muestras sintéticas PDF con 0, 18, 19 y 40 materias: 1, 1, 2 y 3 páginas; lectura de contenido, referencias xref y revisión visual completadas.
- Revisión independiente de privacidad anual, concurrencia, calendario y vinculación documental: sin veto pendiente.

## Próximo paso

1. Recorrido manual del propietario con dos colegios y roles distintos. Registrar incidencias y resolver los bloqueantes antes de avanzar.
2. Definir con el colegio la regla de asistencia institucional y los procesos de recuperación/completivo/extraordinario que necesite el piloto.
3. Validar staging: PostgreSQL/Redis/S3 privados, correo externo Resend, proxy/IP real, DNS/TLS, sesiones, copias y restauración, logs/alertas y recuperación.
4. Planificar el backlog posterior (foto, constancias, SIGERD, promoción, reportes, horarios y Moodle) según alcance y necesidad real.

Sin migraciones nuevas ni cambios RLS. No se modificó la base de negocio ni se publicaron notas reales. Las pruebas usaron recursos aislados. No se realizaron commits, push, despliegues ni envíos externos. Se preservaron los cambios locales anteriores.

## Preparación de staging y producción - 10/12/2026

Estado: preparación del proyecto completada y probada localmente; entornos remotos aún no aprovisionados ni desplegados.

| ID | Estado | Evidencia |
| --- | --- | --- |
| ENV-01 | Completado | API valida identidad de entorno antes del arranque y jobs: dominios, base/rol, bucket, issuer/audience, TLS, secretos no triviales, MFA y ausencia de seed/automigración. Staging tiene configuración endurecida propia. |
| ENV-02 | Completado | Web valida runtime y termina con salida 1 si es inválido; build sin secretos, cookies seguras y rechazo de devserver etiquetado como desplegado. |
| ENV-03 | Completado | Sesiones, índices de usuario y rate limiting Redis separados por entorno; TLS/password/hostname de proveedor verificados. |
| ENV-04 | Completado | Staging restringe invitaciones y recuperación a buzones exactos, sin comodines, antes de contactar SMTP/Resend. Mensajes rechazados pueden permanecer pendientes en el Outbox de staging; revisar solo esa cola. |
| ENV-05 | Completado | Comparador de los dos archivos privados rechaza identidad, recursos o secretos compartidos y configuración insegura; integrado en CI. |
| ENV-06 | Completado | Compose por proyecto, API sin puerto público y web en loopback; recursos externos PostgreSQL/Redis/S3 propios. SQL por entorno con roles mínimos y conexión cruzada revocada. |
| ENV-07 | Completado | Aviso visible de staging; contextos Docker excluyen archivos .env y claves privados. Guía de release/migración/recuperación preparada. |

### Verificación de esta etapa

- Backend: **164 unitarias aprobadas** con `dotnet test backend/tests/Knorooms.UnitTests/Knorooms.UnitTests.csproj -c IsolationCheck --no-restore`; salida 0. Incluye la corrección de comodines en correo y siete regresiones HTTPS/credenciales S3. Formato whitespace dirigido y comprobación posterior aprobados.
- Integración: **90 aprobadas y una omisión histórica** en Release, PostgreSQL y S3 aislados. La pasada inicial detectó el comodín permitido; esa regresión quedó corregida y se verificó en las unitarias finales. No se oculta el fallo inicial ni se afirma que ese comando combinado inicial terminó en 0.
- Frontend: formato, lint, tipos, **649 pruebas en 94 archivos** y build aprobados. Tras endurecer la terminación del proceso: 20 pruebas dirigidas, lint/tipos y rebuild aprobados. Smoke standalone sin identidad terminó con salida 1 en 1,75 s, servidor temporal retirado.
- Infraestructura: `node --test infrastructure/deploy/validate-environments.test.mjs`: **20 aprobadas**. Compose `config --quiet` aprobado para ambas plantillas sin arrancar instalaciones.
- `prepare-roles.sql` ejecutado dos veces por entorno en PostgreSQL 17 efímero sin puertos: sin conexión cruzada, CREATE para app, superusuario, bypass ni LOGIN automático; contenedor retirado.
- PDF actualizado a revisión 3, con preparación y pendientes de entornos. Contratos de despliegue: [guía](../architecture/deployment-environments.md).

### Uso antes de desplegar

Copiar `infrastructure/deploy/staging.env.example` y `production.env.example` a archivos privados fuera de Git, completar recursos y secretos distintos y ejecutar:

```powershell
node infrastructure/deploy/validate-environments.mjs C:/private/staging.env C:/private/production.env
```

Los ejemplos contienen placeholders y deben fallar hasta completarlos. El parser restringe expansiones `$` y cadenas PostgreSQL ambiguas; seguir la guía para formatos y credenciales. No imprimir la salida expandida de Compose porque contiene secretos; usar `config --quiet`.

El Compose incluido transmite un buzón permitido de staging (`__0`); para varios deben añadirse explícitamente al servicio o configurarse mediante el proveedor. Las claves por entorno son distintas y estables; el cifrado MFA deriva de JWT y su rotación requiere plan específico.

### Pendientes reales

Elegir proveedor y dominio definitivo, aprovisionar bases/roles/Redis/buckets separados, TLS/DNS, credenciales mínimas, IAM y redes, protección de promoción a producción, correo externo, respaldos/restauración y alertas. Verificar que las credenciales staging no accedan a producción. Los controles de nombres/archivos no prueban por sí solos el aislamiento físico o los permisos del proveedor. No copiar datos personales reales a staging sin anonimización.

Sin despliegues, secretos reales generados, cambios RLS ni modificación de la base de negocio. La API local abierta se mantuvo en ejecución; se usaron salidas de compilación independientes para evitar interferir con ella.
