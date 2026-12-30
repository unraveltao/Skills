# Contributing

Start with the [contribution policy](../../CONTRIBUTING.md) and [repository instructions](../../AGENTS.md). Discuss a new Skill with the owner before implementing it.

## Choose the source

| Change | Where to start |
| --- | --- |
| Add a Skill or change its behavior | [Skill structure](../reference/skill-structure.md) and that package's instructions and tests |
| Add a template, repository or article | [Content examples](../../web/README.md#add-an-entry-to-the-site-source) |
| Write or update a guide | [Documentation standards](documentation-standards.md#markdown-and-website) |
| Change a shared workflow rule | [Workflow protocol](../compose/protocol.md) and [CLI round trip](../compose/cli.md#round-trip) |

## Check the change

Follow the [preview and regression guide](../compose/preview.md) and verify the affected routes. Test a new template by opening two drafts and editing one. Check that the other draft stays unchanged. Report what passed, failed or remained untested in the pull request.

## Earlier decisions

The [catalog assessment](../compose/catalog.md), [structure plan](repo-structure-plan.md) and [readiness audit](skill-readiness.md) record earlier evaluations. Use [Architecture](../concepts/architecture.md) for the current layout.
