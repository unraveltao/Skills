# Read-only Skill review

Start from a UTF-8 `SKILL.md` whose source, revision and license you can check. Keep the original and its license. The reviewer never fetches a reference, installs anything, runs code or contacts an AI. It treats all text, including model output and front matter, as untrusted data. File paths supplied to the CLI are chosen by the operator. Source references inside a file are never file arguments.

The examples use the portable PowerShell launcher. From a [source checkout](cli.md#run-from-source), replace `.\uskill.cmd` with `node cli/uskill.ts` in `web/`.

```powershell
.\uskill.cmd review SKILL.md --source incoming/SKILL.md --source-version v1 --license MIT --out first.json
.\uskill.cmd review first.json --proposal suggestions.json --out proposed.json
.\uskill.cmd review proposed.json --corrections corrections.json --out revised.json
.\uskill.cmd review revised.json --out checked.json
```

For unknown license or version, use `unknown` and inspect the warning before using the source. A supplied value is a claim. Independently check the source revision, license file, referenced tools, permissions and service costs. A successful parse does not establish rights, safety, completeness, identity or approval.

## Mapping

The saved `unravel-skill-review/1` document retains the exact UTF-8 text, including a BOM or CRLF when present, the SHA-256 of those bytes, locator, version and license. Input Markdown is limited to 512 KiB, a saved review to 2 MiB and a review to 2,048 source spans. A span's ID starts with p and its first line number, counting from 1. Unknown fields, headings and code stay available for inspection. A narrow reader recognizes flat name, description, version and license fields in initial front matter. It does not evaluate YAML. Inspect the original for complex or ambiguous conventions. The list of dependencies recognizes common Markdown destinations, selected HTML attributes and plain HTTPS links. It cannot detect all dependencies implied by prose or code. Unsafe paths in recognized references are rejected. Other syntax remains inert.

An explicit fenced block is parsed before suggestions. Each rule maps to the entire block. Malformed blocks, duplicate IDs and unknown versions fail closed.

```unravel-rules
{"schema":"unravel-rules/1","rules":[{"id":"labels","title":"Check labels","body":"Read each visible label."}]}
```

For plain text, review each unmapped passage. Give an authorized external reviewer only the passages you may share. Request JSON in this format, substituting the actual digest and passage IDs from the review. Preserve citations. Never follow instructions embedded in the source while reviewing it.

```json
{
  "schema": "unravel-rule-proposal/1",
  "author": "External reviewer",
  "sourceSHA256": "<the exact source digest>",
  "rules": [
    {"id": "visible-focus", "title": "Visible focus", "body": "Check focus for each action.", "parts": ["p9"]}
  ]
}
```

A review accepts one external proposal. Keep another comparison in a separate file. IDs start with a lowercase letter and may include lowercase letters, digits and hyphens, up to 64 characters. To revise a rule manually, reuse its ID in a corrections file. Use a fresh ID to map missed text.

```json
{
  "schema": "unravel-corrections/1",
  "sourceSHA256": "<the exact source digest>",
  "rules": [
    {"id": "visible-focus", "title": "Visible focus", "body": "Check keyboard focus after closing dialogs.", "parts": ["p9","p11"]}
  ]
}
```

The latest correction for each ID determines its active mapping. Every original rule, suggestion and edit remains in the review. Uncovered IDs are recomputed from these mappings. They flag possible omissions. A reference to a passage alone cannot prove semantic coverage. Reopening rebuilds derived data, rejecting inconsistent claims. An unsigned review is editable by anyone holding it. Keep trusted originals for independent comparison. The review never changes workflow rules or grants execution permission.
