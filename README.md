# fac-docs

Documentation site for **Frappe Assistant Core (FAC)** — the open-source AI assistant for Frappe.

Built with [VitePress](https://vitepress.dev/) and hosted on GitHub Pages.

## Local development

```bash
# Install (Node 20+ recommended)
npm install

# Start dev server with hot reload
npm run docs:dev

# Build the static site
npm run docs:build

# Preview the built site
npm run docs:preview
```

The dev server runs at `http://localhost:5173/`. Pages live under `docs/` — edit a `.md` file and the page hot-reloads.

## Structure

```
docs/
├── .vitepress/config.ts   Nav, sidebar, theme
├── public/                Static assets (CNAME, favicon, logo)
├── index.md               Landing page
├── getting-started/
├── guides/
├── guide-me/              Step-by-step walkthroughs with screenshots
├── api/
├── fac-chat/              FAC Chat: overview, attachments, suggestions,
│                          browser diagnostics, conversation recall, marketplace,
│                          technical
├── internals/
└── reference/
```

## Deployment

Pushes to `main` are auto-deployed by `.github/workflows/deploy.yml`:

1. GitHub Actions builds the site with `npm run docs:build`
2. Uploads `docs/.vitepress/dist` as the Pages artifact
3. GitHub Pages serves it

### First-time setup

1. Push this repo to GitHub
2. **Settings → Pages → Source**: select **GitHub Actions**
3. (Optional) **Settings → Pages → Custom domain**: enter your domain
4. Update `docs/public/CNAME` to match
5. Update the `base` field in `docs/.vitepress/config.ts`:
   - Custom domain: keep `'/'`
   - Project page (`username.github.io/fac-docs/`): set to `'/fac-docs/'`

## Editing tips

- Use **relative links** to `.md` files (e.g. `./oauth/setup-guide`) — VitePress rewrites them to clean URLs at build time
- Don't include `.md` extensions in links — clean URLs only
- New sections need an entry in `docs/.vitepress/config.ts` `sidebar`
- Frontmatter is optional, but `title:` overrides the H1 in the sidebar

## Drift register

Corrections made when this site's content disagreed with the shipped app. One line each, newest first.

- **2026-12-19** — `fac-chat/other-apps.md` and `guide-me/other-frappe-apps.md` said FAC lists every installed app on the apps screen; it lists only the apps it supports (Helpdesk, Insights, CRM, `chat/embed/apps.py` `SUPPORTED_APPS`). Corrected while moving the widget switches into FAC Chat's Settings → Workspace.

- **2026-12-11** — FAC 3.4.1. Three pages linked "Audit Log" to `api/reference`, which had no audit log section; they now link to the new `guides/audit-log`. `api/reference` said the endpoint "reads and propagates" `Mcp-Session-Id`: FAC reads it (and `X-Assistant-Session-Id`) into the audit row but never returns it; corrected, with a link to the new `guides/tracing-mcp-requests`.
- **2026-12-30** — FAC 3.4.2. `run_python_code` removed for security (GHSA-5cj6-r52q-c4gq), so the count on `develop` is **61 tools**, 41 of them offered to any MCP client, and `data_science` has 2. The Python orchestration and code execution security guides went with it.
- **2026-11-22** — FAC 3.4.0. Tool count corrected from 41 to **59 tools across 5 plugins**, 41 of them offered to any MCP client and 18 (`faco`) reachable only from FAC Chat. The `migration` plugin (16 tools) was missing from the tool reference, plugin management and the architecture page; `faco` has 18, not 16 (`customisation_impact` and `check_build_plan` were not listed); the plugin table gave `core` 16 instead of 19. The landing page listed 29 tools, seven of them FAC Chat-only; it now lists the 41 an MCP client is offered.
- **2026-10-29** — `docs/fac-chat/index.md` anchored `is_page_api_method`, `_personal_html`, `_without_tags` and `_personal_style` in `api/fac_page.py` at lines the functions had left; re-anchored to their current lines.
- **2026-10-26** — `docs/fac-chat/index.md` said a personal FAC Page is "live as soon as it is saved". Its script is held until the owner clicks Run new version (HTML and style changes show at once, and both are sanitised server-side), and publishing a page, sharing it or switching a rule on always asks, even under an approved build plan. The section now says so.
- **2026-10-24** — `docs/api/tool-reference.md` anchored `customisation_result` at `utils/customisation.py#L151` and `server_script_guard` at `#L91`; the functions had moved. Re-anchored to their current lines.
- **2026-10-18** — FAC 3.2.0. Tool count corrected from 30 to **38 tools across 5 plugins**: `data_science` has 3 (`analyze_business_data` was removed in 3.1.0, but the tool reference, plugin management, the architecture page and the landing page still listed it), and `faco` has 16, not 7 or 8 (the three Insights tools and five CRM/Helpdesk tools were missing from the tool reference). `guides/fac-admin.md` described stat cards and a bottom Recent Activity feed that the page no longer has; it now describes the status strip and the right-hand column (MCP endpoint, FAC Chat, Chat usage, Quick actions, Recent activity), and lists the **Other Frappe apps** settings group.
- **2026-10-04** — `docs/api/tool-reference.md` listed `submit_document` as a current tool. The app renamed it to `document_action` and added `cancel` and `amend` actions (`plugins/core/tools/document_action.py`; `submit_document` survives only as a hidden alias in `TOOL_NAME_ALIASES`). The tool table now names `document_action` and its three actions.
- **2026-09-24** — FAC 3.0 went GA (`v3.0.0`, tag cut 2026-09-23). Removed all "public beta" / "rough edges" framing from `fac-chat/index.md`; the FAC Chat install instructions told readers to `bench get-app --branch beta` / `git checkout beta`, but `public/beta` sits at `3.0.0-beta.3` — **older** than the `main`/`v3.0.0` stable release, so following them was a downgrade. All install instructions across the site now point at `main`/stable.
- **2026-09-24** — `fac-chat/index.md` now states plainly that the pre-write approval gate (pause + approve/reject card on `create_document`/`update_document`/`delete_document`/`submit_document`) is a **FAC Chat-only** feature. Verified against the app repo: `submit_document.py`/`create_document.py` have no approval logic, every `requires_approval` enforcement point lives under `frappe_assistant_core/chat/`, and `get_pending_approvals` queries Frappe's own Workflow Actions, not an AI approval gate. Over the plain MCP server a write executes immediately, inside the caller's Frappe permissions.
- **2026-09-24** — Tool count corrected from 24 to **30 tools across 5 plugins** (`docs/api/tool-reference.md`, `docs/guides/plugin-management.md`, `docs/internals/architecture.md`, `docs/.vitepress/config.ts` OG description). The `faco` plugin (8 tools: `send_email`, `generate_document`, 6 `browser_*` tools) was missing from all four pages. FAC 3.0 also collapsed four search tools (`search`, `search_doctype`, `search_link`, `fetch`) into one `search_documents` — pages describing the old four as currently available were fixed; `core` plugin count corrected from 17 to 15.

## License

Documentation content: same as the project (AGPL-3.0).
