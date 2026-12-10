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
in its tests, `tests/fixtures/marketplace_repo/`.

```
fac-marketplace.json          { "format": 1, "name": "...", "description": "...", "packs": ["ops-basics"] }
blocklist.json                optional, used only from the official repo
packs/<folder>/pack.json      id, title, version (required); description, author, homepage,
                              icon, min_fac_version, requires
packs/<folder>/skills/<id>.md              YAML front matter + the skill text
packs/<folder>/prompts/<id>.json           one Prompt Template
packs/<folder>/pages/<slug>/page.json      title, description, slug, suggested_roles, manifest
packs/<folder>/pages/<slug>/index.html     the page
                            script.js, style.css, preview.png (optional)
```

The parser is [repo_format.py:268](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/repo_format.py#L268). It takes the repo as a map of
path to bytes and does no database work.

- **Only listed packs are read.** A pack folder that `fac-marketplace.json` does not list is
  dropped before parsing ([sync.py:57](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/sync.py#L57)).
- **Format version.** `format` must be `1`; any other value is refused.
- **Front matter.** A skill needs YAML front matter between `---` lines. Keys are `skill_id`,
  `title`, `description`, `category`, `skill_type`, `linked_tool` and `requires_app`. The id
  falls back to the file name.
- **Defaults are applied at parse time**: `skill_type` is `Tool Usage`, `rendering_engine` is
  `Jinja2`, a prompt argument's `argument_type` is `string` and `is_required` is `0`. That keeps
  the catalogue, the hashes and the installed records in agreement
  ([repo_format.py:27](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/repo_format.py#L27)).
- **Unknown folders** inside a pack, and entries in `pages/` without a `page.json`, are ignored
  with a notice.
- **A broken manifest** does not fail the repo. The pack is listed, but the problem is stored as
  its `invalid_reason` and it cannot be installed.

### Download limits

FAC downloads one archive over HTTPS and needs no `git` binary
([fetch.py:200](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/fetch.py#L200)). The archive is read in memory and never written
to disk. Any link, special file, absolute path or `..` segment rejects the whole archive. The
limits are 20 MB for the download, 64 MB unpacked, 2000 files and 1 MB per file
([fetch.py:25](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/fetch.py#L25)).

## Hashing

Every installed record stores a `content_hash`. It is how FAC tells that a record still matches
what its pack shipped ([hashing.py:41](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/hashing.py#L41)).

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
- Prompt arguments are reduced to five keys (`argument_name`, `argument_type`, `is_required`,
  `description`, `default_value`), and **`is_required` is turned into an integer**, because a
  Check column stores `0` or `1`. The key is `is_required`, not `required`. A pack that spells
  it another way hashes differently from its saved record
  ([hashing.py:29](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/hashing.py#L29)).

## Syncing a repo

Adding a repo, pressing **Sync now** and the nightly job all run
[sync.py:149](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/sync.py#L149). It resolves a commit, downloads that commit, parses it,
and replaces the repo's catalogue rows. A failure is stored on the repo as its sync error and
nothing else changes.

### Which commit

The rules are in [fetch.py:119](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/fetch.py#L119):

1. **A pinned ref wins.** If the repo has a `ref` (a branch, a tag or a commit), that is what
   is synced.
2. Otherwise the **highest version tag**. A leading `v` is dropped. Prereleases and dev
   releases are skipped, and tags that are not versions are ignored.
3. Otherwise the **default branch**.

The commit that was resolved is stored with the catalogue row, and every later step works from
that commit, not from the branch name.

### Schedule and auto-update

- The nightly job at midnight ([hooks.py:160](../../../apps/frappe_assistant_core/frappe_assistant_core/hooks.py#L160))
  syncs the official repo first, then the others. Each repo has its own savepoint, so one
  failing repo does not stop the rest ([sync.py:318](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/sync.py#L318)).
- **Auto-update is set per repo.** It is on for the official repo and off for a repo you add.
  After the syncs, the job updates installed packs of auto-update repos that show
  *Update available*. A pack whose update would let a page read or change more, or would add a
  page, is left for an admin to confirm
  ([install.py:649](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L649)).
- A pack shows *Update available* only when both its commit and its version differ from the
  installed ones, so a commit that does not change the version number is not offered
  ([sync.py:113](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/sync.py#L113)).
- A pack is *Incompatible* when its `min_fac_version` is newer than the FAC on the site.

### The block list

The official repo may carry a `blocklist.json`. Its entries are stored at each official sync
([sync.py:188](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/sync.py#L188)) and applied to **every** repo, matched by the
repo's canonical URL and the pack id.

An entry blocks a pack when it has no `commit` and no `content_hash` (the whole pack), or when
its `commit` or `content_hash` matches the pack's commit or any item hash
([sync.py:233](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/sync.py#L233)). A blocked catalogue row cannot be installed. A
blocked installed pack gets the status *Blocked*, and its pages stop opening. The state is
recomputed on every sync from the stored entries, so removing an entry unblocks the pack.
Only the official repo's block list counts; a block list in any other repo is ignored.

## Install, update, roll back, uninstall

### Install

[install.py:516](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L516) takes the pack, a role list for each page, and the
commit the admin previewed.

1. **Consent is bound to a commit.** The preview returns the commit it showed. If the catalogue
   has moved on by the time the admin confirms, the install is refused with
   "This pack changed since you opened it".
2. The pack must not already be installed, and must not be blocked.
3. **An unknown role is refused.** Every role named for a page must exist on the site.
4. The pack is refused when it is invalid, when a page's read scope reaches too far (see
   [Reports and names](#reports-and-names)), or when a requirement is missing
   ([install.py:153](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L153)).
5. Records are created by the installer, and the installed pack records which record belongs to
   which pack item.

What gets created:

- **Skills** are `Published` and `Public`. **Prompts** are created the same way. If a skill or
  prompt with the same id already exists on the site, that item is skipped and reported, and the
  rest of the pack installs.
- **Pages** are `Shared`, with `origin` set to `Marketplace`, the roles the admin chose, and
  **unpublished**. An admin publishes them when ready. A page whose slug is taken gets a free
  name such as `todo-board-2`.

### Requirements

A pack, and each page inside it, can declare what it needs under `requires`: `apps`,
`doctypes`, `reports` and `custom_fields` (written `DocType.fieldname`)
([install.py:105](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L105)). Anything missing is listed and blocks the
install.

**An unknown skill category is a missing requirement.** A skill's `category` must name an
existing Prompt Category. If it does not, the install is blocked with
"Needs the skill category ... which this site does not have"
([install.py:131](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L131)).

### Update

[install.py:611](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L611) moves the records to the catalogue version. It keeps
record names, roles and sharing. Records whose hash changed are rewritten, new items are
created, and items the pack dropped are deleted, but only if the record is still the pack's.

A version that lets a page read or change more, or that adds a page, runs only when
`confirmed_commit` equals the catalogue commit the admin previewed
([install.py:359](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L359)). The scheduler never confirms. If the commit moved
after the preview, the update is refused with "This pack changed since you previewed it".

**Opt-out by deleting a page.** If an admin deletes a pack's page record on the site, the site
has opted out of that page. Updates and rollbacks skip it and report "deleted on this site",
even if a local page is later made with the same name
([install.py:251](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L251)).

### Roll back

Every update keeps the version it replaced. [install.py:628](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L628) moves
back to it. It works from the stored metadata, so it does no download. Only one step back is
kept, and it needs the same confirmation as an update when the older manifest grants more than
the page has now.

### Uninstall

[install.py:636](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/install.py#L636) deletes the records that are still linked to the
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
([api.py:208](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/api.py#L208)). The copy is a new record with `-copy` added to its
id:

- A page copy is `Local`, `Only me` and unpublished. The caller needs write access to the source
  page, because a copy carries its script.
- A skill or prompt copy is `Private` and `Draft`.

The copy has no `marketplace_pack`, so the lock does not apply and updates never touch it.

## The manifest and the denylist

A page's `manifest` says what the page may read and change. It has three parts
([manifest.py:50](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/manifest.py#L50)):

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
([manifest.py:74](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/manifest.py#L74)):

- These named doctypes: `User`, `Role`, `Has Role`, `DocPerm`, `Custom DocPerm`,
  `User Permission`, `Server Script`, `Client Script`, `Webhook`, `Notification`,
  `Communication`, `Email Account`, `Custom Field`, `Property Setter`, `FAC Page`, `FAC Skill`,
  `Prompt Template` and `FAC Marketplace Repo`.
- Any doctype that starts with `FAC `, `Assistant ` or `Prompt `.

Matching is **case-insensitive** and ignores surrounding spaces, because Frappe finds a doctype
whatever the case. The same list is kept in the frame code
([pageManifest.js:8](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/frontend/src/utils/pageManifest.js#L8)), and the two
must be kept equal. A pack whose page names a denied doctype stays in the catalogue but cannot
be installed.

### Reports and names

Names in a manifest must be the record's own. **Canonical names are required**: if the site's
doctype is `ToDo`, then `todo` is refused with "must be written as ToDo". Reports are judged by
what they run ([read_scope.py:48](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/read_scope.py#L48)):

- A report whose `ref_doctype` is denied is refused.
- A **Script Report or Query Report** runs its own code, so the page must also declare the
  report's `ref_doctype` in its reads.
- A **Custom Report** is followed to the report it runs, and on to that one's own source, until
  a real report is reached. A missing report, or a loop, is refused. The doctypes in a Custom
  Report's saved columns must be declared in the page's reads, and none may be denied.

The check runs again every time the page is opened, not only at install.

### What a read may ask for

The frame allows only the read methods it knows, each with a fixed list of arguments
([pageManifest.js:55](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/frontend/src/utils/pageManifest.js#L55)). Any other argument is refused.

- **Plain fieldnames only.** A field must match letters, digits and underscores. A table path, a
  link path, an alias, a function or a wildcard is refused
  ([pageManifest.js:77](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/frontend/src/utils/pageManifest.js#L77)).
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
- **its reads now reach data no page may read**.

Opening a refused page fails with a permission error and the reason. A refused page is also
**hidden from the Pages list**
([fac_page.py:270](../../../apps/frappe_assistant_core/frappe_assistant_core/api/fac_page.py#L270)), so the menu never offers a page that would not open.

## Who sees what

The Marketplace view in FAC Chat has two tabs:

| Person | Sees |
|---|---|
| System Manager | **Packs**, with the **Repos** panel for adding, syncing, removing and setting auto-update; and **Workflows** when workflow templates are available |
| Everyone else | Only **Workflows**, and only when workflow templates are available |

Every repo, pack and install endpoint requires System Manager
([api.py:50](../../../apps/frappe_assistant_core/frappe_assistant_core/marketplace/api.py#L50)). The view only hides what the server would refuse
anyway.

## Sites that used packs from FAC Cloud

On a site that already used FAC Cloud packs, the packs it had turned on are moved to the
official repo automatically. A site that does not use FAC Cloud is unaffected.
