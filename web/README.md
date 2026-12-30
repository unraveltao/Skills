# Unravel Skills website

The Astro site in `web/` is the published GitHub Pages source. The publishing workflow builds and deploys `web/dist/`.

## Run locally

From the repository root:

```bash
cd web
npm install
npm run build
npm run dev
```

Astro's build outputs to `web/dist/`. The configured base path is `/Skills/`, matching this GitHub Pages project site. Do not add a second website entry point at the repository root.

## Current scope

- Centered homepage Hero with minimal engineering grid, search, four category filters and responsive 3/2/1 Skill cards.
- Light/Dark (manual only), six accent colors, local persistence, mobile menu, copyable candidate install commands.
- One static detail route per Skill discovered from `skills/*/SKILL.md`.
- Where a `README.md` exists, display its sanitized Markdown; otherwise explicitly show a documentation-pending message linking to the source.
- Docs Getting Started and a Hello World blog page.

## Boundaries and deferred work

The deployed website uses the **M3.1** catalog adapter. Category and tag mapping is provisional UI data and must be replaced or validated against `manifest.yaml` in M3.2. Missing lifecycle statuses and versions are intentionally not invented. Missing READMEs are not generated silently.

The Skills CLI commands are **unverified candidates** for this repository. Actual installation, agent discovery, package validation, and permissions require separate tests.

M3.2 will create `catalog.json`, `llms.txt`, machine-readable Markdown exports, and data schema validation. No agent-discovery APIs or backend services have been implemented here.

The legacy root-level `index.html`, `script.js`, and `style.css` have been retired. `web/` is the single website source of truth.

## Docs content source

Website Docs pages are generated from Markdown under the root `docs/` tree. The navigation registry lives in `web/src/lib/docs.ts`. The former single-page Getting Started prototype is replaced by multi-page Markdown-driven Docs. Historical development records are preserved under `docs/development/`; their statements and dates are not updated or reclassified as current verification.

## Shared Library preview

Start in `web/` with Node 22.23.5 or compatible. After installing the site's dependencies, run:

```sh
npm run build
node cli/uskill.ts open --home --port 48731 --library-sync
```

Open [Library](http://127.0.0.1:48731/Skills/library/) or [Templates](http://127.0.0.1:48731/Skills/templates/). Use the same address, browser profile and port as any existing local collection. The browser database remains local. Leaving out `--library-sync` keeps the server static and disables writes. The static site supports public reads. There is no token field, account synchronization service or background upload.

1. **Add repository** can discover public GitHub repositories and select individual `SKILL.md` links on the default branch. **Save link only** skips lookup. **Save template** accepts a workflow JSON or full package. Keep private material local.
2. **GitHub sync → Share to GitHub** reads the current shared collection. Select entries, inspect **Review selected JSON**, and confirm public visibility before creating or updating a draft. Nothing is selected by default. The browser sends only the selected entries to the local preview. A draft in this public repository is public immediately. Do not select private repository names, private instructions, credentials or confidential material. Conservative checks for obvious secrets and local paths cannot identify all sensitive data.
3. On a different device or browser, open **GitHub sync → Restore here**. Select missing entries and restore. An open data draft is readable before merge. Otherwise the source is `main`. No login is needed to restore public content. Existing entries and conflicting templates stay unchanged. To share a variant, save a separately named copy. Remove affects the local browser only.

### Data and permissions

- The shared document is `library-sync.json` at the repository root, version `unravel-library/1`. It contains canonical GitHub links, Skill paths with branch names, and complete saved workflow snapshots with a portable ID and pending gates. No source archive, Stars cache, IndexedDB identifier or editing history is copied. **Choose skills** refreshes live metadata. A linked file can change upstream. Restore generates local IDs and commits entries and workflow snapshots in one IndexedDB transaction.
- Server writes use [GitHub CLI](https://cli.github.com/manual/gh_api) on PATH, signed into github.com as the repository owner with existing contents and pull request write access. The bridge accepts only same-origin JSON POSTs from the explicitly enabled loopback preview. Use trusted builds only. Stop with Ctrl+C. Avoid launching from untrusted folders.
- The server checks the reviewed head, builds a [single-file tree change](https://docs.github.com/en/rest/git/trees#create-a-tree), and creates a `review/library-data-<base-sha>` branch and a [draft pull request](https://docs.github.com/en/rest/pulls/pulls#create-a-pull-request) targeting main. Later additions fast-forward only an open owner draft. No direct main write, force update, automatic merge, GitHub Star, install or deployment is performed.
- Reopen or reload after concurrent changes. If a write is interrupted, check the branch and open pull requests before trying again. If the branch exists without a PR, open a draft for that branch on GitHub after reviewing its contents. A closed unmerged branch at the same base must be reviewed and reopened before reuse. No automatic branch deletion. Sync stops on an ambiguous draft, a truncated tree, or 100 open main PRs. The file is limited to 900 KiB and 5,000 entries. Large templates can be backed up individually using JSON.

### Verification

Run `node --test tests/*.test.mjs`, `npm exec -- tsc --noEmit`, `npm exec -- tsc -p tsconfig.cli.json`, `npm run check:data`, `npm run build`, and `node scripts/check-compat.mjs`. For the two-profile test, start a built preview with `--home --no-browser` and no write flag. Pass a Playwright Chromium browser and the printed base URL ending in `/Skills/` to `checkLibrary` from `tests/library-browser.mjs`. It intercepts all GitHub reads and writes with isolated fixtures. Only a deliberate, separate public draft can validate live write permissions.
