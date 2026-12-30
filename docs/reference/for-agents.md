# For Agents

Use the task to select an independently installable Skill or inspect an exported workflow. Keep discovery, validation and permission decisions separate.

## Find the instructions

1. Check the scope, prerequisites and restrictions in `skills/<slug>/SKILL.md`. For an external entry, inspect the original source and the relevant license.
2. Load only the references needed for the task. Keep scripts and other support files with their [Skill package](skill-structure.md).
3. For an exported workflow, identify its revision, required tools and owner decisions. Compare the package with the expected workflow using the [CLI](../compose/cli.md#round-trip) when both are available.

## Interpret catalog data

A Skill's optional `catalog.json` supplies display and search metadata. It cannot grant permissions or change the Skill's instructions. The site's `search.json` contains searchable article and documentation text. Neither is a repository-wide Skill installation API.

## Check authority

A bookmark, a successful import or a simulated review cannot authorize execution. Check the user's request and the host's permissions before taking consequential actions. See [Using Skills](../guides/using-skills.md) and [read-only Skill review](../compose/review.md).
