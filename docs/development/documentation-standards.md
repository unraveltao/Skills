# Documentation Standards

These rules keep repository documentation useful without duplicating every Skill's internal documentation.

## Where documentation belongs

| Content | Location |
| --- | --- |
| Project overview and repository-wide architecture | `docs/concepts/` |
| Installation and first-use guidance | `docs/getting-started/` |
| Task-oriented workflows | `docs/guides/` |
| Skill structure and agent guidance | `docs/reference/` |
| Compose CLI, workflow protocol, reviews and development notes | `docs/compose/` |
| Contribution, validation, plans, and historical records | `docs/development/` |
| Skill-specific usage, architecture, safety, references | `skills/<name>/` |

A Skill's architecture belongs with that Skill. The global Architecture document should explain only repository-wide boundaries and relationships.

## Writing

- Prefer short, descriptive headings.
- Explain the user's goal before implementation detail.
- Use concrete examples when they remove ambiguity.
- Distinguish current behavior from planned behavior.
- Do not describe an unverified command, feature, or compatibility claim as supported.
- Link to the authoritative Skill source instead of copying large sections into global Docs.
- Preserve historical validation records when they provide evidence; do not silently rewrite them into current guarantees.

## Skill README

A Skill README is the human-facing entry point for that Skill. It should normally answer:

1. What is this Skill?
2. When should I use it?
3. What does it do and not do?
4. What are its important safety or compatibility boundaries?
5. Where are the detailed references?
6. What version or implementation boundary applies?

The README may link to the Skill's architecture document rather than duplicating its complete implementation.

## Markdown and website

Repository Docs are Markdown-first. The website renders selected Markdown files into the public Docs navigation.

1. Write one Markdown file with a single H1. Use short H2 and H3 headings for the on-page outline. Preserve anchors used by existing links.
2. Link to Markdown files relative to the current file, for example `../compose/cli.md#round-trip`. The reader maps registered pages to the current site base. Repository-only files open on GitHub.
3. Register public pages once in `web/src/lib/docs.ts`. Keep the slug stable when editing a title. The reader, navigation and search use this registry.
4. From `web/`, run `node --test tests/docs.test.mjs`, `npm run build` and `node scripts/check-compat.mjs`. Follow the [preview instructions](../compose/preview.md) to check the directory, search, heading links and source link at desktop and mobile widths.
