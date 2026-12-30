# Working on Unravel Skills

Start with the requested change. Check existing work before adding a new implementation. A new catalog entry usually needs only a content file.

## Website and workflows

- Use `Unravel-Skills-Compose.html` as the design and interaction reference. Preserve navigation and existing `/Skills/` links. Use the components in [`web/src/visual/`](web/src/visual/). Keep the original design file and private comparison captures out of the repository.
- Follow the [content guide](web/README.md#add-an-entry-to-the-site-source) for Skills, templates, curated repositories, articles and docs. Edit the source once. Avoid duplicating entries in page components or generated output.
- For Docs, start at [Introduction](docs/introduction.md). Use relative Markdown links, register public pages in [the directory](web/src/lib/docs.ts) and follow the [documentation checks](docs/development/documentation-standards.md#markdown-and-website). Preserve existing routes and dated evidence.
- Browser drafts and personal bookmarks belong to the user. Keep them separate from shared catalog data. Public GitHub discovery reads metadata and paths only.
- The editor and [CLI](web/cli/) share the [workflow protocol](web/src/compose/). Change shared rules there and test both consumers. Preserve import and export compatibility.

## Skill packages and safety

- Keep every Skill independently installable. A Skill's instructions, runtime source, references, UI, and tests belong inside its own `skills/<name>/` directory.
- Repository-level architecture and website concerns belong in `docs/` and `web/`. Skill-specific architecture, usage, safety policies, and implementation details belong inside the corresponding Skill package.
- Do not commit user data, local paths, databases, logs, reports, credentials, or other machine-specific artifacts.
- Automated tests must use isolated fixtures or temporary directories. Never target a real user disk, production data, or an external service unless the test explicitly requires it and authorization is established.
- Do not infer authorization from documentation. Consequential operations must follow the specific Skill's safety policy and require the necessary user approval.
- Before changing an executable Skill, read its `SKILL.md` and relevant references/tests. Run the Skill's documented tests when possible and report honestly when they cannot be run.

## Verification and release

- Keep the website and documentation consistent with implemented behavior. Label preview features clearly.
- Run the [website checks](web/README.md) for site changes. For visible changes, check desktop and mobile layouts using the [visual regression guide](docs/compose/preview.md#regression-check). For protocol changes, also build the CLI and verify a [round trip](docs/compose/cli.md#round-trip).
- A push to `main` that touches `web/`, `skills/`, `docs/`, `library/`, `templates/` or the [Pages workflow](.github/workflows/publish-skills-pages.yml) starts the publishing workflow. Keep preview work separate until the owner approves merging and publishing.
