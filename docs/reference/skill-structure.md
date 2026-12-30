# Skill Structure

Each `skills/<name>/` folder is intended to be independently installable.

## Required entry point

```text
skills/
  example-skill/
    SKILL.md
```

The `SKILL.md` file contains metadata (such as name and description), instructions, workflow, and restrictions. Consult the actual package rather than assuming all Skills share one runtime.

## Optional files

```text
skills/
  example-skill/
    SKILL.md
    README.md
    catalog.json
    references/
    scripts/
    tests/
```

- `README.md` explains the Skill to human readers when present.
- `catalog.json` can supply a display name, summary, category and tags for the site.
- `references/` contains further instructions and specifications.
- `scripts/` contains executables only when needed.
- `tests/` contains test code or scenarios when present.

These resources are **optional**. A missing README does not mean a missing Skill.

## Website data and lifecycle

The build reads the package's `SKILL.md`, optional README and optional `catalog.json`. Without a category or tags, it uses `utilities` and an empty tag list. Use the [content guide](../../web/README.md#independent-skills) to choose valid metadata. [Architecture](../concepts/architecture.md) explains how a shared Skill differs from a personal bookmark.
