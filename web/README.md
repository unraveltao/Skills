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

## Owner sign-in on a protected Vercel Preview

Open **Sign in with GitHub** from Library or Templates on the designated preview URL. On first use choose **Set up on GitHub**. Confirm the private app as `unraveltao` and install it with **Only select repositories → Skills**. GitHub asks for Contents and Pull requests write access plus implicit metadata read. The platform grants broader rights than the application uses. Only accept the installation if these permissions and the exact preview callback are expected. Return to the same preview in the same browser, sign in, and authorize the GitHub App. Never paste a GitHub token into this site.

- The server handles the [GitHub App manifest](https://docs.github.com/en/apps/sharing-github-apps/registering-a-github-app-from-a-manifest) and [web authorization with PKCE](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app). It drops the private key, webhook secret and refresh token. It verifies the account's numeric ID and login, the exact app installation, the selected repository's numeric ID and owner, and the permission set before reading or writing the shared collection. An unexpected account, suspended installation, broader repository selection or extra permission fails closed.
- On this preview, the **GitHub sync** dialog uses a same-origin Vercel Function. Choose entries and check the exact JSON before confirming. The server can only append to `library-sync.json` on a `review/shared-library-<base-sha>` draft. A new hosted collection starts from main. The separate local CLI test namespace is never silently appended to a hosted draft. The public draft and its branch are immediately visible. No merge, promotion or background write is implemented.
- Local collection entries still live in browser storage. Sign out on shared machines. Sign-out clears the session and requests GitHub token revocation. It does not remove local entries or uninstall the app. If revocation fails, check authorized GitHub Apps in GitHub settings. Revoke the application or suspend the installation to remove future GitHub access.
- The server seals OAuth client configuration and user sessions for this host in separate Secure, HttpOnly cookies. Session lifetime is at most one hour. The first-use client cookie expires after 30 days. Clearing browser data, changing devices or moving to another preview URL may require setup again. Before creating a replacement app, review obsolete app registrations on GitHub. For a preconfigured shared app, register the exact HTTPS callback `/api/owner` on the designated preview and provide `SKILLS_APP_ID`, `SKILLS_APP_SLUG`, `SKILLS_CLIENT_ID` and `SKILLS_CLIENT_SECRET` together as protected server configuration restricted to the trusted preview. A client ID alone cannot authorize the web flow.

### Deployment and verification

Keep Vercel Authentication enabled. Restrict the sensitive `SKILLS_OWNER_SESSION_KEY` to one trusted preview branch. Generate 32 random bytes and encode them as 64 lowercase hex characters in a secure provisioning tool. No client-side environment variable, repository file or log should contain this key. Key rotation invalidates previous cookies. The function requires the exact deployment host in `VERCEL_URL` and `VERCEL_ENV=preview`. The production environment and deployments missing configuration reject requests. When using a custom static build, serve the built pages under `/Skills/`, bundle `api/owner.ts` with its server dependencies, and preserve the root-level `/api/owner` route without a trailing-slash redirect. The portable CLI build now includes the shared `server/publish.js` module.

Run `node --test tests/owner-login.test.mjs` for provider fixtures and the full suite below. Verify signed-out requests on a protected preview, then test setup and access with the owner in a separate step. A simulated OAuth flow does not establish live authorization.

## Local Library preview

Start in `web/` with Node 22.23.5 or compatible. After installing the site's dependencies, run:

```sh
npm run build
node cli/uskill.ts open --home --port 48731 --library-sync
```

Open [Library](http://127.0.0.1:48731/Skills/library/) or [Templates](http://127.0.0.1:48731/Skills/templates/). Use the same address, browser profile and port as any existing local collection. The browser database remains local. Leaving out `--library-sync` keeps the server static and disables writes. The local preview supports public reads. There is no token field or background upload.

1. **Add repository** can discover public GitHub repositories and select individual `SKILL.md` links on the default branch. **Save link only** skips lookup. **Save template** accepts a workflow JSON or full package. Keep private material local.
2. **GitHub sync → Share to GitHub** reads the current shared collection. Select entries, inspect **Review selected JSON**, and confirm public visibility before creating or updating a draft. Nothing is selected by default. In local mode the browser sends only the selected entries to the loopback server. A draft in this public repository is public immediately. Do not select private repository names, private instructions, credentials or confidential material. Conservative checks for obvious secrets and local paths cannot identify all sensitive data.
3. On a different device or browser, open **GitHub sync → Restore here**. Select missing entries and restore. An open data draft is readable before merge. Otherwise the source is `main`. No login is needed to restore public content. Existing entries and conflicting templates stay unchanged. To share a variant, save a separately named copy. Remove affects the local browser only.

### Data and permissions

- The shared document is `library-sync.json` at the repository root, version `unravel-library/1`. It contains canonical GitHub links, Skill paths with branch names, and complete saved workflow snapshots with a portable ID and pending gates. No source archive, Stars cache, IndexedDB identifier or editing history is copied. **Choose skills** refreshes live metadata. A linked file can change upstream. Restore generates local IDs and commits entries and workflow snapshots in one IndexedDB transaction.
- Local writes use [GitHub CLI](https://cli.github.com/manual/gh_api) on PATH, signed into github.com as the repository owner with existing contents and pull request write access. The bridge accepts only same-origin JSON POSTs from the explicitly enabled loopback preview. Use trusted builds only. Stop with Ctrl+C. Avoid launching from untrusted folders.
- The server checks the reviewed head, builds a [single-file tree change](https://docs.github.com/en/rest/git/trees#create-a-tree), and creates a `review/library-data-<base-sha>` branch and a [draft pull request](https://docs.github.com/en/rest/pulls/pulls#create-a-pull-request) targeting main. Later additions fast-forward only an open owner draft. No direct main write, force update, automatic merge, GitHub Star, install or deployment is performed.
- Reopen or reload after concurrent changes. If a write is interrupted, check the branch and open pull requests before trying again. If the branch exists without a PR, open a draft for that branch on GitHub after reviewing its contents. A closed unmerged branch at the same base must be reviewed and reopened before reuse. No automatic branch deletion. Sync stops on an ambiguous draft, a truncated tree, or 100 open main PRs. The file is limited to 900 KiB and 5,000 entries. Large templates can be backed up individually using JSON.

### Verification

Run `node --test tests/*.test.mjs`, `npm exec -- tsc --noEmit`, `npm exec -- tsc -p tsconfig.cli.json`, `npm run check:data`, `npm run build`, and `node scripts/check-compat.mjs`. For the two-profile test, start a built preview with `--home --no-browser` and no write flag. Pass a Playwright Chromium browser and the printed base URL ending in `/Skills/` to `checkLibrary` from `tests/library-browser.mjs`. It intercepts all GitHub reads and writes with isolated fixtures. Only a deliberate, separate public draft can validate live write permissions.
