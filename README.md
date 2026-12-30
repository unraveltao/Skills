<div align="center">
  <img src="web/public/brand-mark.svg" alt="" width="84">
  <h1>Unravel Skills</h1>
  <p><strong>Break Down Experience. Reuse Capabilities.</strong></p>
  <p>Install a reusable workflow for development, learning, planning, or everyday utilities.</p>
  <p>
    <a href="https://unraveltao.github.io/Skills/skills/"><img src="https://img.shields.io/badge/Browse-Unravel_Skills-6D28D9?style=flat-square" alt="Browse Unravel Skills"></a>
    <a href="https://unraveltao.github.io/Skills/docs/getting-started/installation/"><img src="https://img.shields.io/badge/Guide-Installation-0369A1?style=flat-square" alt="Installation guide"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-15803D?style=flat-square" alt="MIT License"></a>
  </p>
</div>

Find a Skill in the Library or start from a template in Compose. Export a workflow for your agent when it is ready for review.

[Documentation](docs/introduction.md) · [Save to Library](docs/guides/library.md) · [Build a workflow](docs/guides/compose.md) · [Workflow CLI](docs/compose/cli.md) · [Architecture](docs/concepts/architecture.md)

## Try the workspace locally

This branch previews the new workspace. The catalog and guide badges link to the published site.

With Node 22.23.5 and npm, run these commands from the repository root. Install dependencies once per checkout and rebuild after editing content.

```sh
cd web
npm ci
npm run build
node cli/uskill.ts open --home --port 48731
```

Open **Templates → UI Design → Open in Compose** to start a workflow in Compose. Review the approval steps, then export a Skill ZIP. To work with files from the terminal, see the [CLI guide](docs/compose/cli.md).

In **Library → Add repository**, paste a public GitHub URL and select the Skill links to save. Choose **Save link only** before pasting to skip the public API lookup. **Templates → Save template** saves a copy of a workflow.

Personal entries and drafts stay in the current browser profile at the same address and port. The preview does not write to GitHub. Export workflow JSON before switching browsers.

## Find a Skill

| I want to… | Try this Skill | Category |
| --- | --- | --- |
| Understand an unfamiliar GitHub project | [GitHub Project Coach](https://unraveltao.github.io/Skills/skills/github-project-coach/) | `Development` |
| Build a learning plan and pick up where I left off | [Learning Coach](https://unraveltao.github.io/Skills/skills/learning-coach/) | `Learning` |
| Turn a rough idea into a plan I can review | [Idea Advisor](https://unraveltao.github.io/Skills/skills/idea-advisor/) | `Planning` |
| Find what's using space on my Windows drive | [Disk Governance](https://unraveltao.github.io/Skills/skills/disk-governance/) | `Utilities` |
| Review, improve, or draft a project README | [Unravel README Skill](https://unraveltao.github.io/Skills/skills/readme/) | `Development` |
| Draft a project README | [Awesome Copilot create-readme](https://unraveltao.github.io/Skills/docs/guides/create-readme/) | External · `Documentation` |

**Explore more** through the [Unravel catalog](https://unraveltao.github.io/Skills/skills/) for Skills maintained in this repository or [Curated Skills](https://unraveltao.github.io/Skills/curated/) for external projects maintained by their authors. Curated listings distinguish a project-page review from Skill testing.

## Install one Skill

1. **Read its instructions.** Open the Skill's README and `SKILL.md` to check requirements, usage, and limits.
2. **Copy the whole folder.** Put `skills/<name>/` in the location your Agent client uses for Skills. Keep the supporting files together.
3. **Confirm it loads.** Reload the client if required, then try a read-only request that matches the Skill.

> [!NOTE]
> The [installation guide](https://unraveltao.github.io/Skills/docs/getting-started/installation/) covers client locations and compatibility. The `npx skills add` command in that guide still awaits an end-to-end installation test. The `uskill` CLI works with workflow files.

## Maintain the collection

Read [AGENTS.md](AGENTS.md) before editing. The site builds its shared collection from these files. Use the [content guide](web/README.md#add-an-entry-to-the-site-source) for examples and validation rules.

| To add or update | Edit |
| --- | --- |
| An installable Skill | [`skills/<slug>/`](skills/) with `SKILL.md`, supporting files and optional `catalog.json` |
| A workflow template | [`template.json` and `workflow.json`](templates/readme-review/) in one folder under `templates/` |
| A curated GitHub repository | One JSON file per project in [`library/repositories/`](library/repositories/) |
| An article | The [original Markdown](web/src/content/blog/). Keep existing [series slugs](web/src/lib/blog.ts) stable. |
| A documentation page | [`docs/`](docs/) and the [navigation index](web/src/lib/docs.ts) |

Run the [website checks](web/README.md) before submitting changes. Keep Skill-specific instructions, runtime code, references and tests together so each package works on its own.

[Published docs](https://unraveltao.github.io/Skills/docs/) · [Contributing guide](CONTRIBUTING.md) · [Contributors](CONTRIBUTORS.md)

This repository is licensed under the [MIT License](LICENSE).
