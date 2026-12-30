# Unravel Skills website

This Astro build serves one site under `/Skills/`. Start in `web/` with Node 22.23.5 (the tested runtime). On a clean checkout install the locked dependencies once with `npm ci`. Then run the following locally.

```sh
npm run check:data
npm exec -- tsc --noEmit
npm exec -- tsc -p tsconfig.cli.json
node .cli-build/cli/uskill.js --help
node --test --test-concurrency=1 tests/*.test.mjs
npm run build
node scripts/check-compat.mjs
node cli/uskill.ts open --home --port 48731
```

Only the generated `dist/` folder is served on 127.0.0.1. Rebuild after content changes. Drafts use browser storage scoped to the same address and port. Save workflow JSON or a full ZIP before changing browser or port. A local preview requires no deployment. Keep the original design file and private review evidence outside the repository.

## Add entries from the website

- In **Library → Add repository**, paste an HTTPS GitHub URL, or type it and press **Find skills**. A folder or file URL resolves to its repository. The browser sends the owner and repository name to the public GitHub API. A successful metadata response saves the repository and updates its description, star count and license snapshot locally. Click **Choose skills** to query an existing repository again.
- Select individual paths and press **Add to Library**. Saved skills are source links. The same path is saved once per repository, independent of branch, while matching folder names in different locations remain separate. Removing a repository preserves those individual links. A selected link follows the default branch recorded at selection time. It is not a pinned or installed copy.
- For a private address or offline use, select **Save link only** before pasting the link. This mode skips GitHub requests entirely.
- On **Templates**, choose **Save template**. Select an existing browser draft or import a workflow JSON or full ZIP. Give the copy a distinct name. For legacy workflows, first use **Import workflow** to inspect migration. Opening a saved template creates an independent draft. Save a JSON backup for portability.
- Saved entries are searchable and stored in a separate browser database on this origin. Browser profiles, devices, private windows and other ports do not share the data. Clearing site data removes it. Removing a local entry requires confirmation and does not remove any Compose drafts.
- These controls manage a personal collection. Use the repository files below for entries distributed with the site. A saved personal template can use the built-in profile, while a new packaged gallery template currently requires the editable blank profile.

### GitHub lookup boundaries

Each successful discovery uses two anonymous GET requests to api.github.com. The [repository endpoint](https://docs.github.com/en/rest/repos/repos#get-a-repository) supplies metadata. The [recursive tree](https://docs.github.com/en/rest/git/trees#get-a-tree) lists paths on the default branch. User credentials, pasted query strings and fragments are excluded. Redirects are refused. Existing bookmarks are never scanned in the background. If public access is unavailable or rate limited, retry later or keep the link only.

Each regular file named exactly `SKILL.md` is a candidate. The picker shows its folder name and full path, including nested folders. It does not read the instructions, inspect frontmatter, run code, follow symlinks or check installation compatibility. Search covers the returned paths. Select matches applies to all matching candidates, including those below the first 50 rows. At most 10,000 candidates are listed. Truncated results are marked partial. The site uses the upstream license identifier when supplied and links to a detected root license file when available. A repository-wide label does not establish permissions for a specific file.

## Add an entry to the site source

Paths below are relative to the repository root. Use stable lower-case slugs with hyphens. The static build reads these directories, derives the navigation and indexes titles, tags and summaries. Article and documentation body search loads on demand.

| Add | Files | Result |
| --- | --- | --- |
| Independent Skill | `skills/<slug>/SKILL.md`, optionally `README.md` and `catalog.json` | Library, search, detail page and source links |
| GitHub collection | `library/repositories/<slug>.json` | Repositories, stable fragment link and search |
| Editable template | `templates/<slug>/template.json` and `workflow.json` | Gallery, diagram, detail page, related resources and independent drafts |
| Standalone note | `web/src/content/blog/<slug>.md` beginning with an H1, blank line and introduction | Articles, reading navigation and full-text search |
| Existing series article | Edit the original Markdown in place | Its existing public URL remains stable |
| Docs | Markdown under `docs/` and an entry in `web/src/lib/docs.ts` | Section navigation and search |

### Independent Skills

Keep package-specific files inside each Skill folder. `SKILL.md` supplies the name and description. Optional `catalog.json` controls display and search. The full description remains available on the detail page.

```json
{
  "name": "Example Skill",
  "summary": "Explain what the reader can accomplish.",
  "category": "development",
  "tags": ["example"]
}
```

Available categories are development, planning, learning and utilities. If no metadata is supplied, the catalog uses the Skill name, utilities and an empty tag list. A Skill without a README gets a documentation notice. The site never installs a package. Displayed installation commands remain unverified until exercised on an appropriate client.

### Repository entries

Use an owner-qualified filename when projects share a name. Keep its slug stable as templates reference it. Supply the canonical GitHub repository URL without a trailing slash.

```json
{
  "name": "Example collection",
  "type": "Community collection",
  "description": "What is in the collection and when it is useful.",
  "sourceUrl": "https://github.com/example/skills",
  "status": "Collected"
}
```

The example is illustrative. Only add reviewed sources intended for display. Status defaults to `Collected`. Use `Reviewed` for a page review. `Tested` requires a `review` with the actual test scope and evidence. Optional fields include `note`, `skillUrl` within the same repository tree and `guidePath` for a registered local guide. No upstream code is fetched during discovery. Check licensing and permissions separately before any reuse.

### Templates

1. Open Compose, select Start blank, add steps and connect them across the three existing owner reviews. Fit the nodes into the 1692 by 660 canvas, with margin for the labels. Save workflow JSON.
2. Choose a permanent template slug. Put the saved file into `templates/<slug>/workflow.json`. Remove project-specific notes and check references, privileges, licenses and any private information before distribution.
3. Add `template.json`. The optional related lists use directory slugs and repository file stems. They provide navigation only.

```json
{
  "version": 1,
  "description": "Review repository evidence and the reader’s first steps.",
  "skills": ["readme"],
  "repositories": ["awesome-copilot"]
}
```

Use a positive integer and increment it for each changed template. The versioned key including `-v1` can be up to 39 characters. The build validates a full `unravel-workflow/1` document and resolves related entries. It normalizes the initial revision to zero. Open in Compose generates a new ID prefixed with the template key. An existing draft retains its graph, rules, annotations, locks and budget. A later release replaces the gallery entry. Keep prior source packages in version control or a local archive if older download URLs must be served.

The original UI Design template retains its dedicated four views and fixed policy. Gallery additions use the editable blank profile and its three required gates. New gate types, runtimes or specialized boards require protocol work and tests. The editor exports instructions. Executing a workflow and verifying an external Skill installation are separate tasks.

## Compatibility and verification

Vercel serves the Astro build from the domain root. [The preview rewrites](vercel.json) map requests under `/Skills/` to the same pages and assets that GitHub Pages serves under the repository name. Check `/Skills/`, `/Skills/brand-mark.svg` and a nested editor URL on the deployed preview.

`/skills/`, `/curated/`, `/blog/` and `/docs/` retain their original route families under the site base. `#explore` opens the integrated Library. The previous landing page is available under `/classic/`. Series metadata in `web/src/lib/blog.ts` keeps existing slugs independent of filenames. The series bodies and Skill instructions remain unchanged.

Test a change with search, deep links, copy and keyboard navigation. For a new template, open two drafts, edit one, refresh, export a full ZIP, verify with the CLI and reimport. Test at desktop and phone widths. Changes under `library/` and `templates/` trigger the same PR checks as changes under `web/`. Once on `main`, these paths also trigger Pages publishing. Keep pending work on a preview branch until publication is approved.
