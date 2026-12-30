# Architecture

The site reads shared files at build time. A visitor's browser keeps personal copies. Compose and the CLI exchange workflow files. These three boundaries determine where to make a change and what can be recovered.

## Shared content

| Content | Maintained in | Used by |
| --- | --- | --- |
| Installable Skill | `skills/<slug>/SKILL.md`, supporting files and optional `catalog.json` | Library, Skill details and search |
| Curated repository | `library/repositories/<slug>.json` | Repository cards and template references |
| Gallery template | `templates/<slug>/template.json` and `workflow.json` | Template preview and new editable drafts |
| Articles | `web/src/content/blog/` and series metadata in `web/src/lib/blog.ts` | Articles and search |
| Documentation | Markdown in `docs/` registered in `web/src/lib/docs.ts` | Reading pages, navigation and search |

The built-in **UI Design** template has its own views and rules. Additional gallery templates use the editable blank profile. The [content guide](../../web/README.md#add-an-entry-to-the-site-source) gives file examples and validation rules.

Astro builds static pages in `web/dist/`. Edit the source files and rebuild. Keep stable slugs when changing titles so saved links and references continue to work.

## Browser storage

Opening a template creates a draft with its own identity. Compose stores drafts in IndexedDB. Personal bookmarks, selected Skill links and saved templates are stored separately from the shared collection. A new deployment hostname, port or browser profile has separate storage.

A public GitHub lookup reads repository metadata and the default branch's file tree. It stores the link and selected paths locally. There is no account or remote write step. See [Save to Library](../guides/library.md) for offline use and backups.

## Workflow files

The editor and CLI share validation, revision and packaging code in `web/src/compose/`. A workflow JSON file or full ZIP can move between them. A light ZIP omits editable state. The [workflow protocol](../compose/protocol.md) describes compatibility and migration. The [CLI guide](../compose/cli.md) shows how to verify an export.

## Execution and review

Simulation describes outcomes. A compatible host supplies tools, permissions and real checks. Review each [Skill package](../reference/skill-structure.md) independently. A valid file or a successful build does not authorize an action or establish the behavior of an agent.
