# Cómo contribuir a Hisraa

El proceso completo (roles, ceremonias, tablero, DoR/DoD) está en [docs/SCRUM.md](docs/SCRUM.md). Las reglas técnicas obligatorias están en [AGENTS.md](AGENTS.md).

Si es tu primera vez, lee [docs/SCRUM.md §10 — Guía para el equipo](docs/SCRUM.md#10-guía-para-el-equipo): incorporación, flujo diario paso a paso, cómo revisar PR y qué hacer cuando un check falla.

## Antes de empezar

1. Todo cambio parte de un ticket de Jira del proyecto **KNO** que esté en el sprint activo.
2. Asígnate el ticket y muévelo a **En curso**.

## Ramas

Flujo de entornos:

| Rama | Se despliega en | Cómo llega el código |
| --- | --- | --- |
| `develop` | **staging** (`staging.hisraa.com`) | PR desde tu rama de trabajo |
| `main` | **producción** (`hisraa.com`) | PR de `develop` → `main`, después de probar en staging |

Crea la rama desde `develop` actualizado y abre el PR contra `develop`. Solo los *hotfix* urgentes salen de `main` y luego se integran también en `develop`. Ramas con la clave del ticket:

| Tipo | Ejemplo |
| --- | --- |
| Historia | `feature/KNO-12-exportar-boleta-pdf` |
| Error | `fix/KNO-31-sesion-expira-antes` |
| Tarea | `chore/KNO-7-dependabot`, `test/KNO-9-pruebas-attendance`, `docs/KNO-5-proceso-scrum` |

## Commits

[Conventional Commits](https://www.conventionalcommits.org/es/) con el módulo como ámbito y la clave al inicio de la descripción:

```text
feat(reportcards): KNO-12 exportar boleta en PDF
fix(identity): KNO-31 rotar refresh token al renovar sesión
test(attendance): KNO-9 cubrir registro duplicado por fecha
```

## Pull requests

- El **título lleva la clave**: `feat(reportcards): KNO-12 exportar boleta en PDF`.
- Completa la plantilla (el campo *Ticket de Jira* es obligatorio).
- Checks requeridos: CI backend, CI frontend, política de archivos y **Ticket de Jira**, tanto en `develop` como en `main`.
- En `develop` no se exige aprobación; en `main` se necesita 1 aprobación; un commit nuevo descarta la aprobación anterior y todas las conversaciones deben quedar resueltas.
- Al abrir el PR el ticket pasa solo a **En revisión**; al mergearlo pasa a **Finalizado** con un comentario que enlaza el PR.

## Archivos locales y protección de Git

Las configuraciones de asistentes (`.agents`, `.codex`, `.claude`, `.impeccable`,
`AGENTS.md` y `CLAUDE.md`), los documentos Word y las carpetas raíz `output` y
`tmp` se conservan exclusivamente en cada equipo. No deben versionarse.

Después de clonar, activa los bloqueos de commit y push (requieren Node.js):

```bash
git config core.hooksPath .githooks
node .github/scripts/check-repository-files.mjs
```

Revisa siempre `git diff --cached --stat` y `git diff --cached` antes de hacer
commit; añade rutas explícitas con `git add <archivo>`. Los hooks comprueban el
índice antes del commit y los árboles que se envían antes del push. CI vuelve a
comprobar los archivos versionados, incluso si se omiten los hooks locales.
Las exclusiones no borran archivos del historial anterior; retirarlos del
seguimiento conserva la copia local con `git rm --cached`.

## Verificación local

```bash
docker compose -f infrastructure/docker/docker-compose.yml up -d
cd backend && dotnet build Hisraa.slnx && dotnet test Hisraa.slnx
cd apps/web && pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
```
