# Save to Library

**Library** combines the shared catalog with links you save in this browser. **Templates** holds reusable workflows. A repository bookmark, a Skill link and a template are separate entries.

## Save a public GitHub repository

1. Choose **Library → Add repository**. Paste one public HTTPS GitHub repository URL. Pasting starts a lookup. If you typed it instead, choose **Find skills**.
2. Check the owner, project description, Stars and license when available. The repository is saved locally once its metadata loads, even if the Skill list fails.
3. Filter by name or folder. Check the full `SKILL.md` path before selecting entries with similar names. Choose **Add to Library** to save the selected links.
4. Open **Library → Repositories** to find the project. Use **Choose skills** to repeat discovery. Removing a repository leaves the individual Skill links in place.

The lookup reads public metadata and the default branch's file tree. A match means the path exists. Inspect the source, license and dependencies before [installing a Skill](../getting-started/installation.md). An upstream change can affect a saved link.

## Save a link without a lookup

Select **Save link only** before pasting a link, then choose **Save link**. Use this for an offline bookmark or if you do not want to send a repository name to GitHub. Never paste credentials or access tokens.

If GitHub limits requests, wait before retrying. A partial tree can omit Skills. Check the repository directly if a known path is missing.

## Save a template

1. Open **Templates → Save template**.
2. Under **Source**, choose a browser draft or **Workflow JSON or full ZIP**. For an older workflow, use **Import workflow** and review the migration first.
3. Enter a distinct template name and choose **Save template**.
4. In **My templates**, choose **Open in Compose**. Each new draft can be edited without changing the saved template. Use **Download JSON** to back up the template.

## What travels with you

Your browser stores personal entries separately for each site address and profile. Clearing site data can remove them. Before moving to another browser or preview, [export your drafts](compose.md#choose-a-file), download personal templates as JSON and keep the repository and Skill URLs. In the new browser, import the workflows, save the templates and add the links again.

A workflow backup does not include your entire Library. To add a shared entry for everyone, follow the [contribution guide](../development/contributing.md).
