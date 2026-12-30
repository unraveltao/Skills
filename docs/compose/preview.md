# Local workspace preview

The Astro workspace runs under `/Skills/` and shares the workflow protocol with the CLI. Keep private design references and review evidence outside the repository.

## Reproduce

Use the checked-in `web/package-lock.json` and the Node version specified in [the CLI guide](cli.md). From `web/` run the following commands.

```powershell
npm.cmd ci --ignore-scripts --no-fund --no-audit
.\node_modules\.bin\tsc.cmd --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.cli.json
node --test tests/*.test.mjs
npm.cmd run check:data
npm.cmd run build
node scripts/check-compat.mjs
node cli/uskill.ts open --home --port 0 --no-browser
```

The source command serves the built `web/dist/` on loopback. The compiled command belongs next to the corresponding static build in the portable package. Stop the foreground process with Ctrl+C. Use the printed address in the same browser profile to keep draft storage. Export JSON before switching address or browser.

Home, Templates, Library and Compose are static routes. Native GET buttons allow navigation before deferred modules load. Search, filters, file input and examples become interactive after setup. The editor requires JavaScript and local IndexedDB. The generated canvas is a full page. Opening a template creates a separate draft. Resume Compose reopens the last saved draft. The files menu lists saved workflows, JSON, full imports, standalone light exports and the editing tools. Ordinary groups retain all steps. Encapsulation collapses a compatible set of nodes and preserves their edges. Expanding a subflow does not allocate another budget.

## Regression check

Import `checkWorkspace` from `web/scripts/check-workspace.mjs` in an isolated Playwright harness. Call `await checkWorkspace(browser, base)` with a Chromium browser and the printed loopback URL ending in `/Skills/`. The test disables JavaScript for its own contexts and uses Enter to verify five native destinations at each of two widths. It checks navigation before client startup. Run the full browser checks with JavaScript enabled to verify the editor itself. The acceptance harness separately holds the workspace module during a real click and then releases it.

After a UI change compare the pinned reference and the extracted build at identical viewport, fonts, zoom and scroll. Preserve every original screenshot and refusal, including failed candidates. An owner must review the differences before any release decision.
