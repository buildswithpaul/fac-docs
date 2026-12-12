---
title: FAC Chat — Marketplace
description: Add skills, prompts and pages from a git repo, install them as a pack, and keep them up to date, with a lock on what a shared pack can do.
---

# Marketplace

The Marketplace lets you add ready-made skills, prompt templates and pages to your site
from a git repository, instead of writing each one yourself.

## What it is

A **pack** is a folder of skills, prompts and pages in a git repo. A **repo** is the place the
packs live. Every site starts with the official repo, `FAC-Suite/fac-marketplace`. You can add
other repos on GitHub or GitLab that you trust.

You open the Marketplace from the navigation rail in FAC Chat. Admins see the **Packs** tab and
a **Repos** panel. Everyone else sees only **Agents**, and only when agent templates are
available to them.

## What it solves

- You do not have to rebuild the same tracker, report page or skill on every site.
- You can see exactly what a pack will add, and what each page may read or change, before
  anything is installed.
- You can update a pack, or go back one version, without losing the roles and sharing you set.
- A pack page cannot touch the parts of the site that decide who may do what, run code, hold
  settings or credentials, or send data out: users and roles, scripts, web pages, print formats,
  email, webhooks and the like. Every doctype of Frappe's own system modules is closed to pack
  pages, apart from ToDo, Note and Event, and so is every child table. The admin still approves
  what each page may read and change in your business data.

## How it works

1. **Add a repo** (admin). Paste a GitHub or GitLab URL. FAC downloads it and lists its packs.
   You can pin it to a branch, tag or commit; if you do not, FAC follows the newest release tag.
2. **Find a pack.** Narrow the list by repo or by category, such as Manufacturing or
   HR & Payroll. A pack with pages shows a screenshot of its first page on its card.
3. **Preview a pack.** Open a pack to see its pages first: each one's screenshots, which you can
   open full size, and a plain sentence for each thing it may read or change. Below them, one
   list shows what the assistant gains, each entry tagged as a skill or a prompt. If your
   site is missing something the pack needs, the reason is shown beside **Install**, which stays
   off until it is fixed.
4. **Install.** Choose which roles may open each page, then confirm. The pages open for those
   roles straight away; unpublish one from its FAC Page form if you are not ready. The install is
   tied to the version you previewed, so if the pack changes in between, FAC asks you to review
   it again.
5. **Update or roll back.** A new version shows what was added, removed and changed. If a page
   would gain access, or a new page arrives, you confirm it first. You can roll back one version.
   After a rollback, automatic updates leave that pack alone until a newer version is released,
   so a bad release does not come back overnight.
6. **Uninstall.** The pack's records are removed. A page, skill or prompt you deleted yourself
   stays deleted, and updates do not bring it back.

If the marketplace blocks a pack, its pages stop opening and show why, and its skills and prompts
stop reaching the assistant. They come back as they were when the block is lifted or the pack is
updated to a fixed version.

Installed records are **locked**: you cannot edit them, so a pack stays what its author shipped.
To change one, make a **local copy**, which is yours to edit and is never touched by updates.
Use **Make a local copy** on the pack's page, or ask the assistant to change the record: it makes
the copy for you (after you approve it) and edits that.
A copy does not get the author's later fixes. When an update changes the record you copied, the
copy's form in Desk says so and links to what changed, and its card under **Pages** shows
**Original updated**.

### Example

An admin adds a pack called "Ops Basics". Its preview says: *Reads ToDo. Changes ToDo:
description.* The admin gives the page to the System Manager role and installs it. Later the
author releases version 1.1 that also lets the page change `status`. The update does not run
by itself: it asks the admin to confirm, because the page would change more than before.

## Why we built it

Pages and skills are powerful, and sharing them used to mean copying text between sites. A
repo gives packs a version history and an author, and the manifest and the lock keep a shared
pack inside clear limits. You decide which repos to trust.

If you used packs through FAC Cloud before, they are moved to the marketplace for you. A pack
your site cannot take, for example because it needs an app you have not installed or the
marketplace has blocked it, is listed in the **Packs** tab with the reason, so you can install it
once that no longer applies.

## Deep dive

To publish your own packs, see [Create a Marketplace Repo](../guides/marketplace-repo).

See [Marketplace — Technical](../internals/marketplace) for the repo format, how content is
hashed, the sync and update rules, the lock, the manifest and denylist, and when a page is
refused.
