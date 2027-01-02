---
title: Create a Marketplace Repo
description: Publish your own packs of skills, prompt templates and pages from a GitHub or GitLab repo, so any FAC site can add the repo and install them.
---

# Create a Marketplace Repo

A marketplace repo is an ordinary git repo that holds **packs**. A pack bundles skills, prompt
templates and FAC Pages. Any FAC site can add your repo in its Marketplace, preview the packs and
install them. When you release a new version, the sites see an update.

Build one when you want to reuse the same work on more than one site. For example, a consultant
can ship the pages and skills they build for every client, or an in-house team can share them
across its companies. The official repo,
[FAC-Suite/fac-marketplace](https://github.com/FAC-Suite/fac-marketplace), uses exactly this
format and is a good example to copy.

**You need:** a public repo on `github.com` or `gitlab.com`, and a FAC site of version 3.5 or later
to test on. Adding a repo to a site needs the **System Manager** role.

## 1. Create the repo

Create a **public** repo on GitHub or GitLab. FAC downloads it without signing in, so it refuses
a private repo, a self-hosted GitLab and any other host.

At the top of the repo, add `fac-marketplace.json`:

```json
{
  "format": 1,
  "name": "Northwind Consulting Packs",
  "description": "Pages and skills we use on every ERPNext project.",
  "packs": ["sales-review"]
}
```

`packs` lists the pack folders under `packs/`. A folder you leave out of this list is not read, so
you can keep a pack you are still working on in the repo without publishing it.

The finished repo looks like this:

```
fac-marketplace.json
packs/sales-review/pack.json
packs/sales-review/skills/sales-review-style.md
packs/sales-review/prompts/sales-weekly-review.json
packs/sales-review/pages/open-quotations/page.json
packs/sales-review/pages/open-quotations/index.html
packs/sales-review/pages/open-quotations/script.js      optional
packs/sales-review/pages/open-quotations/style.css      optional
packs/sales-review/pages/open-quotations/preview.png    optional, recommended
```

## 2. Describe the pack

Each pack folder has a `pack.json`:

```json
{
  "id": "sales-review",
  "title": "Sales Review Pack",
  "description": "A weekly sales review: open quotations, and how FACO should report on them.",
  "version": "1.0.0",
  "author": "Northwind Consulting",
  "homepage": "https://github.com/northwind/fac-packs",
  "icon": "chart-line",
  "category": "Sales & CRM",
  "requires": { "apps": ["erpnext"] }
}
```

| Field | Required | What it does |
|---|---|---|
| `id` | yes | Identifies the pack on every site that installs it. **Never change it after a release**, because sites find updates by this id. |
| `title`, `version` | yes | `version` is a number such as `1.2.0`, and a higher one is what tells a site there is an update. Raise it with every change. |
| `description`, `author`, `homepage`, `icon` | no | Shown on the pack's card and page. |
| `category` | no | One label used by the Marketplace's category filter. Use one of the official repo's categories (Manufacturing, Retail & Distribution, Services, Healthcare, Construction, Education, HR & Payroll, Accounting, Sales & CRM, Purchasing, General) so your packs group with the others. |
| `min_fac_version` | no | Sites running an older FAC show the pack as *Incompatible*. |
| `requires` | no | What the site must have: `apps`, `doctypes`, `reports`, and `custom_fields` written as `Doctype.fieldname`. A site that is missing one cannot install the pack and sees the reason. |

## 3. Add skills

A skill is a Markdown file in `skills/`, with YAML front matter at the top:

```markdown
---
skill_id: "sales-review-style"
title: "Sales review style"
description: "How to present a weekly sales review: totals first, then the deals that moved."
skill_type: "Workflow"
---
# Weekly sales review

Start with the week's totals, then list the quotations that changed stage...
```

- If you leave out `skill_id`, the file name is used.
- The other keys you can set are `category`, `linked_tool` and `requires_app`.
- `skill_type` is `Tool Usage` unless you say otherwise.
- If a site already has a skill with the same id, the site's own skill is kept and yours is
  skipped. Give your ids a prefix (`nw-`, `sales-`) so they don't collide.

Write skills only for knowledge the model does not already have: your process, your naming, the
way a client wants reports laid out.

## 4. Add prompt templates

A prompt template is a JSON file in `prompts/`:

```json
{
  "title": "Weekly sales review",
  "description": "Review the week's quotations and orders for one company.",
  "template_content": "Review sales for {{ company }} for the week ending {{ week_end }}.",
  "arguments": [
    { "argument_name": "company", "argument_type": "string", "is_required": 1, "description": "Company" },
    { "argument_name": "week_end", "argument_type": "string", "is_required": 0, "description": "Week ending" }
  ]
}
```

- If you leave out `prompt_id`, the file name is used.
- `rendering_engine` is `Jinja2` unless you say otherwise.
- Spell the required flag `is_required`, with the value `0` or `1`. A different spelling makes the
  site think the template has changed on every sync.
- For a dropdown, set `argument_type` to `select` and give the choices as comma-separated text in
  `allowed_values`, such as `"allowed_values": "Summary,Detailed"`.
- A `boolean` argument accepts `true`, `false`, `1` or `0`, and `{% if %}` in a `Jinja2` template
  treats `false` and `0` as off.

## 5. Add pages

Each page is a folder in `pages/` with a `page.json` and the page's own files:

```json
{
  "title": "Open quotations",
  "description": "Quotations still open, oldest first, with their value and owner.",
  "slug": "open-quotations",
  "suggested_roles": ["Sales Manager", "Sales User"],
  "manifest": {
    "reads": ["Quotation"],
    "writes": [],
    "requires": { "apps": ["erpnext"], "doctypes": ["Quotation"] }
  }
}
```

`index.html` is the page's markup, `script.js` its code and `style.css` its styles. The script
finds its markup through `root_element`, and reads data with `fac.list`:

```js
const rows = await fac.list("Quotation", {
  fields: ["name", "party_name", "grand_total", "transaction_date"],
  filters: { docstatus: 1, status: "Open" },
  order_by: "transaction_date asc",
  limit: 200,
});
```

**The manifest is a promise the site holds you to.** A marketplace page always runs in a
walled-off frame. That frame refuses every read or write the manifest does not declare. The admin
sees the manifest in plain words before installing.

- **`reads`** lists the doctypes the page reads. Reports work too: a Script or Query Report also
  needs its own doctype in `reads`.
- **`writes`** lists what it may change. Each entry is `{ "method", "doctype", "fields" }`, where
  the method is `set_value`, `insert`, `delete`, `submit` or `cancel`.
- **Read fields by plain name only.** `"*"`, child-table paths, aliases and functions are refused.
- **Some doctypes are always off limits:** users, roles and permissions; anything that runs
  code; email and integrations; settings; FAC's own records; every child table; and nearly every
  doctype in Frappe's system modules. A page that names one cannot be installed.
  [The denylist](../internals/marketplace#the-denylist) lists them all.
- Name each doctype exactly as the site does: `Quotation`, not `quotation`.

`suggested_roles` pre-fills the roles the admin can pick in the install dialog. Roles the site
does not have are left out.

**Add screenshots.** A site admin sees your page only through its pictures until they install it.
Add `preview.png`, and `preview-2.png` and `preview-3.png` if you want more views. The first page's
`preview.png` is the pack's card picture. Keep each under 1 MB.

::: warning Screenshots are public
Take them from invented demo data, never from a client's site. Customer names, employees and
amounts in a preview are visible to anyone.
:::

**Quick way to make a page:** describe it to FACO on a test site ([Build a page by
asking](/guide-me/build-a-page)), then copy its HTML, script and style from the FAC Page form into
your folder and write the manifest for what it reads. Test it again after installing it from your
repo. A page built on a site can make calls that the framed version refuses.

## 6. Check the limits

A repo that breaks these limits does not sync:

- at most 20 MB to download, 64 MB unpacked, 2000 files, and 1 MB for any one file;
- no symbolic links and no paths that go outside the repo.

A mistake in a single pack affects only that pack. If a pack has a broken `pack.json`, invalid
front matter or invalid JSON, it is listed with the reason and cannot be installed. The rest of
the repo still works.

## 7. Add the repo to a site and test it

1. In FAC Chat, open **Marketplace**. On the **Packs** tab, press **Add repo** in the **Repos**
   panel.
2. Paste the repo's URL. While you are still building, enter your working branch under **Branch or
   tag (optional)** so the site follows it.
3. FAC downloads the repo and lists its packs. Anything it ignored (an unknown folder, a page
   without a preview) is listed under the repo as notes from the last sync.
4. Open a pack, check what its pages may read and change, and install it.
5. After pushing a change, press **Sync** on the repo. If you bumped the pack's `version`, the
   installed pack shows *Update available*.

A repo you add has **Auto-update** off, so its updates wait for an admin. Switch it on in the
**Repos** panel if you want the site to update itself each night. Even then, an update that lets a
page read or change more, or that adds a page, waits for an admin to confirm.

## 8. Release

If a site has not pinned your repo to a branch or tag, it follows your **highest version tag**,
such as `v1.2.0`. It ignores prereleases like `v1.3.0-beta.1`. When there are no version tags, it
follows the default branch.

To release:

1. Raise `version` in each pack you changed. A site offers an update only when the version is
   higher than the installed one, so to undo a release, publish the old content under a higher
   number.
2. Tag the commit, for example `v1.2.0`, and push the tag.

The sites see it at their next sync. Installed records are read-only on the site, so an update
reaches every site that hasn't removed the record. If a site admin deleted one of your records,
that record stays deleted, and a site admin who wants changes makes a local copy, which your
updates never touch.

## See also

- [Marketplace](../fac-chat/marketplace): what a site admin sees.
- [Marketplace — Technical](../internals/marketplace): the full repo format, hashing, sync rules,
  the manifest and the denylist.
- [FAC-Suite/fac-marketplace](https://github.com/FAC-Suite/fac-marketplace): the official repo, a
  complete working example.
