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
a **Repos** panel. Everyone else sees only **Workflows**, and only when workflow templates are
available to them.

## What it solves

- You do not have to rebuild the same tracker, report page or skill on every site.
- You can see exactly what a pack will add, and what each page may read or change, before
  anything is installed.
- You can update a pack, or go back one version, without losing the roles and sharing you set.
- A pack cannot reach into sensitive data such as users, roles or scripts. Those doctypes are
  closed to every pack page.

## How it works

1. **Add a repo** (admin). Paste a GitHub or GitLab URL. FAC downloads it and lists its packs.
   You can pin it to a branch, tag or commit; if you do not, FAC follows the newest release tag.
2. **Preview a pack.** The preview lists the skills, prompts and pages, a plain sentence for
   each thing a page may read or change, and anything your site is missing.
3. **Install.** Choose which roles may open each page, then confirm. The install is tied to the
   version you previewed, so if the pack changes in between, FAC asks you to review it again.
4. **Update or roll back.** A new version shows what was added, removed and changed. If a page
   would gain access, or a new page arrives, you confirm it first. You can roll back one version.
5. **Uninstall.** The pack's records are removed. A page you deleted yourself stays deleted.

Installed records are **locked**: you cannot edit them, so a pack stays what its author shipped.
To change one, make a **local copy**, which is yours to edit and is never touched by updates.

### Example

An admin adds a pack called "Ops Basics". Its preview says: *Reads ToDo. Changes ToDo:
description.* The admin gives the page to the System Manager role and installs it. Later the
author releases version 1.1 that also lets the page change `status`. The update does not run
by itself: it asks the admin to confirm, because the page would change more than before.

## Why we built it

Pages and skills are powerful, and sharing them used to mean copying text between sites. A
repo gives packs a version history and an author, and the manifest and the lock keep a shared
pack inside clear limits. You decide which repos to trust.

If you used packs through FAC Cloud before, they are moved to the marketplace for you.

## Deep dive

See [Marketplace — Technical](../internals/marketplace) for the repo format, how content is
hashed, the sync and update rules, the lock, the manifest and denylist, and when a page is
refused.
