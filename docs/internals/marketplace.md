---
title: Marketplace — Technical
description: How FAC's marketplace reads a git repo, hashes and installs a pack, locks the records, limits what a pack's pages may touch, and refuses a page that no longer matches its pack.
---

# Marketplace — Technical

This page is the deep dive behind [Marketplace](../fac-chat/marketplace). It covers the repo
format, how content is hashed, how a repo is synced, how a pack is installed, updated,
rolled back and removed, and how a pack's pages are kept inside their manifest.

All code lives in `frappe_assistant_core/marketplace/`. The System Manager endpoints are in
[marketplace/api.py](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/api.py).

## The repo format

A marketplace repo is a git repo on `github.com` or `gitlab.com`. FAC reads a worked example
in its tests, `tests/fixtures/marketplace_repo/`. For a step-by-step walkthrough of building one, see
[Create a Marketplace Repo](../guides/marketplace-repo).

```
fac-marketplace.json          { "format": 1, "name": "...", "description": "...", "packs": ["ops-basics"] }
blocklist.json                optional, used only from the official repo
packs/<folder>/pack.json      id, title, version (required); description, author, homepage,
                              icon, category, min_fac_version, requires
packs/<folder>/skills/<id>.md              YAML front matter + the skill text
packs/<folder>/prompts/<id>.json           one Prompt Template
packs/<folder>/pages/<slug>/page.json      title, description, slug, suggested_roles, manifest
packs/<folder>/pages/<slug>/index.html     the page
                            script.js, style.css (optional)
                            preview.png, preview-2.png, preview-3.png (optional)
```

The parser is [repo_format.py:333](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/repo_format.py#L333). It takes the repo as a map of
path to bytes and does no database work.

- **Only listed packs are read.** A pack folder that `fac-marketplace.json` does not list is
  dropped before parsing ([sync.py:64](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/sync.py#L64)).
- **Format version.** `format` must be `1`; any other value is refused.
- **Category.** A pack may name one `category` (text), such as `Manufacturing` or `HR & Payroll`.
  It is a browsing label: the Packs tab, which filters by repo and category only, builds its
  category filter from the categories the listed packs carry, and packs without one appear only
  under *All categories*. It is not checked
  against a list and is not part of any content hash, so changing it never makes a pack update.
- **Front matter.** A skill needs YAML front matter between `---` lines. Keys are `skill_id`,
  `title`, `description`, `category`, `skill_type`, `linked_tool` and `requires_app`. The id
  falls back to the file name.
- **Defaults are applied at parse time**: `skill_type` is `Tool Usage`, `rendering_engine` is
  `Jinja2`, a prompt argument's `argument_type` is `string` and `is_required` is `0`. That keeps
  the catalogue, the hashes and the installed records in agreement
  ([repo_format.py:29](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/repo_format.py#L29)).
- **Previews.** A page may ship up to three screenshots, `preview.png`, `preview-2.png` and
  `preview-3.png`, kept in that order as the page's `preview_paths`. FAC never stores the images:
  the pack page and the card load them from the repo host at the synced commit. The first page's
  `preview.png` is the pack's card thumbnail. Each is subject to the 1 MB file limit below. A page
  without `preview.png` still parses and installs, but adds a sync notice.
- **Unknown folders** inside a pack, and entries in `pages/` without a `page.json`, are ignored
  with a notice.
- **A malformed file fails only its own pack.** A broken manifest, a skill without valid front
  matter, a prompt or `page.json` that is not valid JSON, or a `pack.json` that cannot be read or
  has a field of the wrong type does not fail the repo. The pack is listed, the problem is stored
  as its `invalid_reason`, and it cannot be installed. The rest of the repo still syncs, and so
  does the official repo's block list ([repo_format.py:281](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/repo_format.py#L281)). A `pack.json` that cannot be read keeps its declared
  `id` when that is text, and the folder name otherwise.

### Download limits

FAC downloads one archive over HTTPS and needs no `git` binary
([fetch.py:226](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/fetch.py#L226)). The archive is read in memory and never written
to disk. Any link, special file, absolute path or `..` segment rejects the whole archive. The
limits are 20 MB for the download, 64 MB unpacked, 2000 files and 1 MB per file
([fetch.py:26](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/fetch.py#L26)).

## Hashing

Every installed record stores a `content_hash`. It is how FAC tells that a record still matches
what its pack shipped ([hashing.py:51](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/hashing.py#L51)).

The hash is a SHA-256 of the record's content fields, serialised as JSON with sorted keys and
no spaces ([hashing.py:12](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/hashing.py#L12)):

| Doctype | Fields in the hash |
|---|---|
| FAC Page | `html`, `script`, `style`, `manifest` |
| FAC Skill | `title`, `description`, `content`, `skill_type`, `linked_tool`, `category`, `requires_app` |
| Prompt Template | `title`, `description`, `template_content`, `rendering_engine`, `arguments` |

Three rules keep the pack's hash and the saved record's hash equal:

- A missing field counts as `null`.
- A JSON field (the page manifest) read back from the database as a string is parsed first.
- Prompt arguments are reduced to six keys (`argument_name`, `argument_type`, `is_required`,
  `description`, `default_value`, `allowed_values`), and **`is_required` is turned into an
  integer**, because a Check column stores `0` or `1`. The key is `is_required`, not `required`. A pack that spells
  it another way hashes differently from its saved record. `allowed_values` is hashed only when
  set, so a record installed before FAC carried it keeps its hash
  ([hashing.py:36](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/hashing.py#L36)).

## Syncing a repo

Adding a repo, pressing **Sync now** and the nightly job all run
[sync.py:170](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/sync.py#L170). It resolves a commit, downloads that commit, parses it,
and replaces the repo's catalogue rows. A failure is stored on the repo as its sync error and
nothing else changes. A sync that succeeds stores its notices (an ignored folder, a page with no
preview) on the repo as `sync_notices`, replacing the last sync's, and the Repos panel lists them
under the repo.

### Which commit

The rules are in [fetch.py:145](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/fetch.py#L145):

1. **A pinned ref wins.** If the repo has a `ref` (a branch, a tag or a commit), that is what
   is synced.
2. Otherwise the **highest version tag**. A leading `v` is dropped. Prereleases and dev
   releases are skipped, and tags that are not versions are ignored.
3. Otherwise the **default branch**.

On GitHub a branch or tag name is read from `/git/ref/heads/…` and then `/git/ref/tags/…`, and an
annotated tag is followed to its commit. A full 40-character commit is used as given. Only an
abbreviated commit falls back to `/commits/…`, which GitHub throttles for anonymous callers.

The commit that was resolved is stored with the catalogue row, and every later step works from
that commit, not from the branch name.

### Schedule and auto-update

- The nightly job at midnight ([hooks.py:160](../../../apps/frappe_assistant_core/frappe_assistant_core/hooks.py#L160))
  syncs the official repo first, then the others. Each repo has its own savepoint, so one
  failing repo does not stop the rest ([sync.py:405](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/sync.py#L405)).
- **Auto-update is set per repo.** It is on for the official repo and off for a repo you add.
  After the syncs, the job updates installed packs of auto-update repos that show
  *Update available*. A pack whose update would let a page read or change more, or would add a
  page, is left for an admin to confirm. A commit the admin rolled back from is skipped too
  (see [Roll back](#roll-back))
  ([install.py:709](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L709)).
- A pack shows *Update available* only when its commit differs and its version is newer than the
  installed one, compared as version numbers (`1.10.0` is newer than `1.9.0`). A commit that does
  not raise the version is not offered, so neither is a tag moved back to older content
  ([sync.py:133](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/sync.py#L133)).
- A pack whose `version` is not a version number is listed but cannot be installed.
- A pack is *Incompatible* when its `min_fac_version` is newer than the FAC on the site.

### The block list

The official repo may carry a `blocklist.json`. Its entries are stored at each official sync
([sync.py:211](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/sync.py#L211)) and applied to **every** repo, matched by the
repo's canonical URL and the pack id.

An entry blocks a pack when it has no `commit` and no `content_hash` (the whole pack), or when
its `commit` or `content_hash` matches the pack's commit or any item hash
([sync.py:256](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/sync.py#L256)). A blocked catalogue row cannot be installed. A
blocked installed pack gets the status *Blocked*, its pages stop opening, and **its skills and
prompts stop being served**: skills move to `Deprecated` and prompts to `Archived`, so FAC Chat
and MCP clients no longer receive them ([sync.py:371](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/sync.py#L371)). Each item remembers the status it had. The state is
recomputed on every sync from the stored entries, so removing an entry unblocks the pack and puts
each skill and prompt back to its earlier status; so does the update that fixes a blocked pack.
The *Blocked* status is written before any item changes, and each item changes on its own: a
record that will not save is logged and gets its status written directly, so one bad record never
undoes the block ([sync.py:343](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/sync.py#L343)).
Only the official repo's block list counts; a block list in any other repo is ignored.

## Install, update, roll back, uninstall

### Install

[install.py:569](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L569) takes the pack, a role list for each page, and the
commit the admin previewed.

1. **Consent is bound to a commit.** The preview returns the commit it showed. If the catalogue
   has moved on by the time the admin confirms, the install is refused with
   "This pack changed since you opened it".
2. The pack must not already be installed, and must not be blocked.
3. **An unknown role is refused.** Every role named for a page must exist on the site.
4. The pack is refused when it is invalid, when a page's read scope reaches too far (see
   [Reports and names](#reports-and-names)), or when a requirement is missing
   ([install.py:143](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L143)).
5. Records are created by the installer, and the installed pack records which record belongs to
   which pack item.

What gets created:

- **Skills** are `Published` and `Public`. **Prompts** are created the same way. If a skill or
  prompt with the same id already exists on the site, that item is skipped and reported, and the
  rest of the pack installs.
- **Pages** are `Shared`, with `origin` set to `Marketplace`, the roles the admin chose, and
  **published**, so they open for those roles (and System Manager) at once. An admin may
  unpublish one; updates and rollbacks keep that choice. A page whose slug is taken gets a free
  name such as `todo-board-2`.

### Requirements

A pack, and each page inside it, can declare what it needs under `requires`: `apps`,
`doctypes`, `reports` and `custom_fields` (written `DocType.fieldname`)
([install.py:95](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L95)). Anything missing is listed and blocks the
install.

**An unknown skill category is a missing requirement.** A skill's `category` must name an
existing Prompt Category. If it does not, the install is blocked with
"Needs the skill category ... which this site does not have"
([install.py:121](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L121)).

### Update

[install.py:666](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L666) moves the records to the catalogue version. It keeps
record names, roles and sharing. Records whose hash changed are rewritten, new items are
created, and items the pack dropped are deleted, but only if the record is still the pack's.

A version that lets a page read or change more, or that adds a page, runs only when
`confirmed_commit` equals the catalogue commit the admin previewed
([install.py:383](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L383)). The scheduler never confirms. If the commit moved
after the preview, the update is refused with "This pack changed since you previewed it".

**Opt-out by deleting a record.** If an admin deletes a pack's page, skill or prompt on the site,
the site has opted out of that item. Updates and rollbacks skip it and report "deleted on this
site", even if a local record is later made with the same name
([install.py:260](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L260)).

### Roll back

Every update keeps the version it replaced. [install.py:686](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L686) moves
back to it. It works from the stored metadata, so it does no download. Only one step back is
kept, and it needs the same confirmation as an update when the older manifest grants more than
the page has now.

**A rollback holds the commit it left.** The pack's `held_commit` is set to the version rolled
back from, and the nightly auto-update skips that commit; it resumes when the repo moves to a
newer commit. An admin can still update to the held commit by hand, which clears the hold. A
rollback keeps no earlier version, so **Roll back** is offered only when one exists and never
moves forward ([install.py:383](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L383)).

### Uninstall

[install.py:696](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L696) deletes the records that are still linked to the
pack, then the pack. A record that was unlinked, or a page the site opted out of, is left alone.
A repo cannot be removed while one of its packs is installed, and the official repo cannot be
removed.

## The lock and local copies

Records that came from a pack are read-only for everyone except the installer
([lock.py:37](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/lock.py#L37)). The lock refuses an edit to the content fields
or to the provenance fields (`marketplace_pack`, `content_hash`, and `origin` on a page). It
also refuses creating a record that claims a pack, and linking a record to one. Visibility,
owner, roles and the published flag stay editable.

To change a pack record, make a local copy
([local_copy.py:97](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/local_copy.py#L97)). The Marketplace view's button calls it through
[api.py:222](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/api.py#L222), and the assistant through the
`copy_marketplace_record` tool. Only a record from a pack can be copied. The copy is a new record
with `-copy` added to its id:

- A page copy is `Local`, `Only me` and unpublished. The caller needs write access to the source
  page, because a copy carries its script.
- A skill or prompt copy is `Private` and `Draft`.

The copy has no `marketplace_pack`, so the lock does not apply and updates never touch it.

A copy remembers where it came from: `copied_from` (the original's name), `copied_from_hash` (the
original's content hash) and `copied_from_commit` (the pack's installed commit). Only the
installer changes a pack record's content, so when the original's hash later differs, an update
changed it ([local_copy.py:69](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/local_copy.py#L69)). The copy's Desk form then shows a notice
with a link to the host's comparison of the two commits, and `list_pages` marks the page copy
`original_updated`. Nothing is shown once the original is uninstalled or unlinked, or to a user
who cannot read the original.

## The manifest and the denylist

A page's `manifest` says what the page may read and change. It has three parts
([manifest.py:104](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/manifest.py#L104)):

```json
{
  "reads": ["ToDo"],
  "writes": [{ "method": "set_value", "doctype": "ToDo", "fields": ["description"] }],
  "requires": { "doctypes": ["ToDo"] }
}
```

The page runs in a frame that enforces the manifest. Anything it does not declare is refused.

### The denylist

No page may read or write a denied doctype, whatever its manifest declares
([manifest.py:128](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/manifest.py#L128)):

- **A named list** ([manifest.py:14](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/manifest.py#L14)) of the doctypes that decide who may do what (`User`, `Role`,
  `Role Profile`, `DocShare`, `User Permission` and the like), that run code on the server, in
  Desk or on the website (`Server Script`, `Client Script`, `Custom HTML Block`, `Web Page`,
  `Web Form`, `Print Format`, `Report`, `Workspace`, `DocType`, `Workflow` and others), that send
  data out (`Webhook`, `Notification`, `Email Account`, `Auto Email Report`, `Data Export` and
  others), that hold credentials or copy the site elsewhere (`OAuth Client`, `Connected App`, the
  OAuth tokens, the backup settings), site-wide settings (`System Settings`, `Website Settings`,
  `Custom Field`, `Property Setter`), and this app's own records.
- Any doctype that starts with `FAC `, `Assistant ` or `Prompt `.
- **Every doctype of Frappe's system modules**: `Core`, `Custom`, `Desk`, `Email`,
  `Integrations`, `Website`, `Automation`, `Workflow`, `Printing`, `Social`, and v16's `System`,
  `Build`, `Data`, `Users`, `Studio` and `Flow`. A named list always misses something, so the
  module decides. Only `ToDo`, `Note` and `Event` are allowed from these modules, and that list is
  kept tiny on purpose. `Contacts` and `Geo` are ordinary business data and stay open ([read_scope.py:35](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/read_scope.py#L35)).
- **Every child table.** Frappe saves a child row by loading and saving its parent, so a write to
  a child table such as `User Role Profile` would change a `User`. A page may not name a child
  table in its reads or writes at all.
- **Table fields whose rows are denied.** A write rule may not name a Table or Table MultiSelect
  field whose row doctype is denied, and a write rule with no field list (a whole record) may not
  reach a doctype that has such a field ([read_scope.py:158](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/read_scope.py#L158)). In the frame, a write may set plain values only:
  a list or object value, which would rewrite child rows, is refused
  ([pageManifest.js:263](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/frontend/src/utils/pageManifest.js#L263)).

Matching is **case-insensitive** and ignores surrounding spaces, because Frappe finds a doctype
whatever the case. The same list is kept in the frame code
([pageManifest.js:8](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/frontend/src/utils/pageManifest.js#L8)), and the two
must be kept equal. The module rule, the child-table rule and the Table field rule need the
site's doctype meta, so only the server applies them, at install, update, rollback and every time
the page is opened; the frame only ever receives a manifest the server has checked. A pack whose
page names a denied doctype stays in the catalogue but cannot be installed, and a page installed
before a rule was added is refused when it is opened.

### Reports and names

Names in a manifest must be the record's own. **Canonical names are required**: if the site's
doctype is `ToDo`, then `todo` is refused with "must be written as ToDo". Reports are judged by
what they run ([read_scope.py:82](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/read_scope.py#L82)):

- A report whose `ref_doctype` is denied is refused.
- A **Script Report or Query Report** runs its own code, so the page must also declare the
  report's `ref_doctype` in its reads.
- A **Custom Report** is followed to the report it runs, and on to that one's own source, until
  a real report is reached. A missing report, or a loop, is refused. The doctypes in a Custom
  Report's saved columns must be declared in the page's reads, and none may be denied.

The check runs again every time the page is opened, not only at install.

### What a read may ask for

The frame allows only the read methods it knows, each with a fixed list of arguments
([pageManifest.js:108](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/frontend/src/utils/pageManifest.js#L108)). Any other argument is refused.

- **Plain fieldnames only.** A field must match letters, digits and underscores. A table path, a
  link path, an alias, a function or a wildcard is refused
  ([pageManifest.js:130](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/frontend/src/utils/pageManifest.js#L130)).
- **`fields: ["*"]` is refused**, for the same reason: it would read every field.
- `order_by` and `group_by` take plain names, and filters take plain keys.
- `debug` is refused.
- A `parent` doctype must itself be declared in the reads.

### `runs_in`: frame or realm

[fac_page.py:133](../../../apps/frappe_assistant_core/frappe_assistant_core/api/fac_page.py#L133) tells the browser where a page runs:

- **`frame`**: a walled-off frame that enforces the manifest. Every marketplace page runs here,
  and so does every personal page.
- **`realm`**: Desk's own window. Only a page written on the site and shared with approval runs
  here. A marketplace page never does.

A marketplace page is served together with its manifest, which the frame enforces.

## Refusals

A marketplace page is served only while it still matches its pack
([fac_page.py:168](../../../apps/frappe_assistant_core/frappe_assistant_core/api/fac_page.py#L168)). It is refused when:

- **its content was changed** after install, so its hash no longer matches. The lock stops edits
  through the document, and this check catches a direct database write;
- **its manifest is not an object**, or is not valid JSON;
- **its pack is gone**, because the installed pack was removed;
- **its pack is blocked**, with the block reason when there is one;
- **its manifest now names something no page may reach**: a denied doctype, a child table, a
  Table field with denied rows, or a report that reads too far.

Opening a refused page fails with a permission error and the reason, which Desk, the chat panel
and the page app all show. A refused page is also
**hidden from the Pages list**
([fac_page.py:270](../../../apps/frappe_assistant_core/frappe_assistant_core/api/fac_page.py#L270)), so the menu never offers a page that would not open.

## Who sees what

The Marketplace view in FAC Chat has two tabs:

| Person | Sees |
|---|---|
| System Manager | **Packs**, with the **Repos** panel for adding, syncing, removing and setting auto-update; and **Agents** when agent templates are available |
| Everyone else | Only **Agents**, and only when agent templates are available |

Every repo, pack and install endpoint requires System Manager
([api.py:51](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/api.py#L51)). The view only hides what the server would refuse
anyway.

## Usage counts

Each use is one row per day, kind, item and user in the System Manager read-only
`FAC Usage Count` DocType ([usage.py](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/usage.py#L38)). A use is first counted in Redis, as one
increment on that day's hash ([record_use](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/usage.py#L67)), so it is kept even when the request
is a GET that Frappe rolls back, and it holds no database lock. The buffered counts are added
to `FAC Usage Count` every 5 minutes and just before each heartbeat builds its report
([flush_usage_counts](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/usage.py#L96)), so Desk can be up to 5 minutes behind. Counts that cannot
be written stay in Redis for the next run, and `bench clear-cache` keeps them. Rows older than
30 days are deleted by a daily job ([purge_old_usage_counts](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/usage.py#L292)). Counting never
blocks the request: a failure is logged to `frappe_assistant_core.usage` and skipped.

**A use is credited to its pack when it is counted.** When the flush writes a row, it stores in
`pack_key` the `repo#pack_id` of the installed pack the item belongs to: the pack installed it,
or it is a local copy of a record the pack installed ([pack_keys_of](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/usage.py#L248)).
The site's own items and turns get an empty `pack_key`. A row keeps the key it was first written
with when later uses are added to it. The heartbeat reports each row under its stored key, so
uninstalling a pack does not move its earlier use to `own`; a local copy used after the uninstall
counts as `own`.

| Kind | Counted when | Where |
| --- | --- | --- |
| `skill_read` | A skill's `SKILL.md` is read, not a `skills/get` metadata call | [resources.py:159](../../../apps/frappe_assistant_core/frappe_assistant_core/api/handlers/resources.py#L159) |
| `prompt_use` | A prompt template is rendered by `prompts/get` | [prompts.py:442](../../../apps/frappe_assistant_core/frappe_assistant_core/api/handlers/prompts.py#L442) |
| `page_open` | A FAC Page is served. A draft preview and a refused page are not counted | [fac_page.py:136](../../../apps/frappe_assistant_core/frappe_assistant_core/api/fac_page.py#L136) |
| `turn` | A chat turn is accepted. Not for a user under a GDPR Art. 18 restriction, and not again for a "Send anyway" resend after a low-balance refusal | [messages.py:540](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/messages.py#L540) |

### What the heartbeat sends

`site_profile["marketplace"]` is always present, even when empty
([site_profile.py:104](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/site_profile.py#L104)), and is built by
[marketplace_section](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/usage_report.py#L33). It is sent only when FAC Cloud chat is
enabled and registered, every 6 hours:

```json
{
  "packs": [
    {"repo": "github.com/acme/fac-packs", "pack_id": "sales-review", "version": "1.2.0",
     "status": "Installed", "installed_on": "2026-12-01", "items": 6, "opted_out": 1}
  ],
  "days": [
    {"day": "2026-12-12",
     "packs": {"github.com/acme/fac-packs#sales-review":
                {"page_open": 14, "skill_read": 3, "prompt_use": 0, "users": 4}},
     "own": {"page_open": 40, "skill_read": 12, "prompt_use": 5, "users": 9},
     "surfaces": {"user@example.com": {"desktop_browser": 12, "mobile_app": 3}}}
  ]
}
```

- `repo` is the repo URL's host and path, lower-case, without scheme, `.git`, credentials or a
  trailing `/`. `installed_on` and `day` are `YYYY-MM-DD`.
- `days` covers the last 7 days, lists only days with at least one count, newest first.
- `own` is the site's own items as totals, never their names; it is omitted when all its counts
  are 0. A pack with no use that day is omitted from `packs`.
- **`surfaces` is keyed by Frappe user name, which is the login email (or `Administrator`).** The
  emails leave the site. Surfaces are `mobile_app`, `phone_browser`, `desktop_browser`, `widget`,
  `raven` and `api`.
- At most 50 packs (the most recently installed) and 200 users per day are sent. Use of an
  installed pack past the 50 is not sent, not even as `own`.
- A pack key in `days` can be missing from `packs`: use counted before a pack was uninstalled
  stays under that pack's key for as long as its days are in the window.

## Sites that used packs from FAC Cloud

On a site that already used FAC Cloud packs, the packs it had turned on are installed from the
official repo automatically ([migration.py:99](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/migration.py#L99)). A site that does not use FAC Cloud is unaffected.

- A pack the installer refuses is not installed: it is blocked, invalid, reads or writes a
  doctype no page may touch, or needs something the site lacks
  ([install.py:161](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L161)). It is kept in a list, and System Managers see
  it in the **Packs** tab as a notice: "These packs from FAC Cloud could not be installed", with
  the reason for each one and a link to the pack. Install it there once the reason no longer
  applies; installing it takes it off the list ([api.py:160](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/api.py#L160)). A refused
  pack does not hold the move open, because retrying would refuse it again.
- If an install fails unexpectedly, or FAC Cloud or the official repo cannot be reached, the move
  stays pending and is tried again later. Only a run in which no install failed finishes it.
