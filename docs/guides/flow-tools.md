---
title: FAC Tools in Frappe Flow
description: On Frappe v16.60 and later, FAC adds its data migration, dashboard, document, email, CRM, Helpdesk and diagnostic tools to Frappe Flow, with FAC's own access rules, approvals and audit log, plus a ready-made FAC agent and FAC's setup and migration skills.
---

# FAC Tools in Frappe Flow

Frappe v16.60 comes with **Flow**, Frappe's own AI assistant. On a site that has both, FAC adds its ERPNext tools to Flow, so a Flow agent can bring a client's data in, build Insights dashboards, generate documents or reply to a Helpdesk ticket. FAC also adds a ready-made [FAC agent](#the-fac-agent), which Flow's Assistant can hand work to, and [its setup and migration skills](#fac-s-skills-in-flow).

Nothing needs to be switched on, and most of the tools work without FAC Cloud. FAC Chat and FAC's MCP endpoint keep working as before. On Frappe v15, and on v16 sites without Flow, nothing changes.

## Which tools

Flow already reads and writes records, runs reports, searches and runs code, so FAC does not add its own versions of those. It adds:

| Area | Tools |
|---|---|
| [Bringing your data in](./data-migration) | `start_import_session`, `get_import_schema`, `set_column_mapping`, `dry_run_import`, `start_import`, `set_opening_stock`, `import_opening_stock`, `set_opening_invoices`, `import_opening_invoices`, `set_opening_balances`, `import_opening_balances`, `plan_migration`, `run_migration_plan`, `stop_migration_plan`, `import_chart_of_accounts`, `replace_chart_of_accounts` |
| Dashboards | `create_dashboard`, `create_dashboard_chart`, `list_user_dashboards`, `list_insights_dashboards`, `get_insights_dashboard`, `get_insights_chart` |
| Documents and email | `generate_document`, `send_email` |
| CRM and Helpdesk | `add_crm_activity`, `convert_crm_lead`, `get_crm_activity`, `send_crm_email`, `reply_to_helpdesk_ticket` |
| Checking the site | `test_as_user`, `recent_errors`, `extract_file_content` |

The Insights, CRM and Helpdesk tools and `generate_document` come with FAC Cloud: they run only on a site connected to FAC Cloud, and elsewhere they say so. The CRM, Helpdesk and Insights tools also need those apps installed; without them, the tool says which app is missing.

## Using them in Flow

After `bench migrate`, each tool appears in Flow's tool list as a locked **Imported** tool named `frappe_assistant_core/<tool>`, for example `frappe_assistant_core/start_import_session`. Locked means it is defined in FAC's code: you can attach it to an agent, but not edit it.

FAC's own [FAC agent](#the-fac-agent) already has them. To use some of them in an agent of your own, add them under **Tools**. Flow's built-in Assistant is defined in Frappe's code and is rewritten on every migrate with Flow's own tools only, so tools added to it don't stay.

## The FAC agent

After `bench migrate`, Flow has a locked agent named `frappe_assistant_core/FAC`. It has FAC's tools and skills in one place, and there are two ways to use it:

- **Ask Flow's Assistant.** The FAC agent is a sub-agent of the Assistant, so in a normal Flow chat you can ask for something only FAC's tools do, such as importing a file or building a dashboard, and the Assistant can hand it over. Approvals still come to you, in the same chat.
- **Open a chat with it.** Best for a long job such as a migration. Attach the client's export (Tally, QuickBooks, a spreadsheet) and say what to bring in. It follows the same workflow as FAC Chat's [Bringing Your Data In](./data-migration): one import session per file, the column mapping, a dry run that checks every row, your choice on each problem, then the import, which waits for your approval.

What it has:

- **Its tools** are the ones in the table above that can work on your site, except `list_user_dashboards`, because Flow's own `read_records` lists dashboards. The FAC Cloud tools are added when the site connects to FAC Cloud and removed when it is reset. The CRM, Helpdesk and Insights tools are there only when the app is installed. It also has Flow's own tools for finding, reading, creating and updating records, running reports and reading the files you attach.
- **Its skills** are [the ones below](#fac-s-skills-in-flow). It opens `migrate-data` for every import. Each import tool's own page is a file of that skill, which the agent opens when it needs the details.
- **Its model** is the one Flow's Assistant chats on when the agent is first written. After that it is yours to change in Flow; migrate doesn't change it back. If that model is disabled, FAC moves the agent to the Assistant's model, or to another enabled one if the Assistant's is disabled too, because Flow won't start an Assistant chat while a sub-agent's model is disabled. A site with no Flow model yet has no agent: migrate notes it in the Error Log, and FAC writes the agent as soon as the site's first model is added.

Like any locked agent, you can switch it off or change its model, but not edit it. If you switch it off, the Assistant stops handing it work, and migrate doesn't switch it back on. Roles set on the agent decide who can open a chat with it, but not who reaches it through the Assistant: Flow opens a sub-agent to everyone who can use the agent that has it. Each tool still checks the user's own access.

### If you used the Data Migration agent

The FAC agent replaces the Data Migration agent of earlier versions. The next `bench migrate` disables Data Migration but doesn't delete it. Its past chats stay readable but can't continue, so start a new chat with the FAC agent. Import sessions and migration plans are kept in FAC, not in the chat, so the new chat can go on with them.

## The Follow-ups agent

FAC also writes a **Follow-ups** agent, `frappe_assistant_core/Follow-ups`, but only once you switch on one of its triggers, so it doesn't clutter Flow's agent picker. Switching the last trigger off disables it, and switching one on enables it again. It is what FAC's optional triggers run on: a weekday follow-up of overdue invoices and a daily list of stock exceptions, switched on in **FAC Chat Settings**, on the **Flow** tab. Its only tools read overdue invoices and stock exceptions and assign one ToDo to the right person, so a run never sends anything or changes other records. Both triggers ship switched off, need ERPNext, and run with the permissions of the System Manager who switched them on.

## FAC's skills in Flow

FAC's setup and migration skills are locked **Flow Skills** named `frappe_assistant_core/<skill>`, and Flow's Assistant can load each one when a request matches it:

| Skill | For |
|---|---|
| `migrate-data` and `migration-sign-off` | Bringing data in, and the report of what came in |
| `site-health-check` | A read-only audit of the site's setup |
| `guided-setup` | Setting up ERPNext by conversation |
| `setup-change-protocol`, `add-custom-field`, `set-up-approval-workflow`, `configure-naming-series` | Changing the site's setup one confirmed step at a time |

They are the same skills FAC Chat uses, with a note at the top that maps FAC's tool names to Flow's: for example, FAC's `list_documents` is Flow's `read_records`. The pages of the migration tools are files inside `migrate-data` rather than skills of their own, so they don't take room in every Assistant prompt. An agent without FAC's import tools, such as the Assistant, hands the work to the FAC agent, or sends the user to it. FAC's other skills either describe tools Flow doesn't have or only work in FAC Chat, so they are not added.

## Who can use what

A Flow chat runs as the user who opened it. Each FAC tool call then goes through the same checks as a call from FAC Chat or an MCP client:

1. **FAC is switched on for the user** (**Assistant Enabled** on the User). Otherwise every FAC tool refuses with `Assistant access is disabled for user <user>`.
1. The tool's **plugin is enabled** and the **tool is switched on**, in [FAC Admin](./tool-management). A tool switched off there fails in Flow with FAC's message, `Tool '<name>' is not accessible`.
1. The user passes the tool's **role access** and has the **Frappe permissions** it needs. A user FAC refuses is refused in Flow with the same message.
1. The call is written to the [Assistant Audit Log](./audit-log), whether it worked or not, with **Frappe Flow** as its client and the Flow chat as its session.

## Approvals

A tool that can change data asks the user before each call, as in FAC Chat. Whether a tool can change data comes from its category in [Tool Management](./tool-management), including any category an admin set there. A tool that only reads runs at once.

Some tools always wait for a person, and Flow's automatic reviewer can't approve them:
- `send_email`, `send_crm_email` and `reply_to_helpdesk_ticket`, which send messages;
- the importers that post records (`start_import`, the three opening-entry imports and `import_chart_of_accounts`);
- `replace_chart_of_accounts`, `run_migration_plan`, and any tool an admin marks **privileged** in Tool Management.

FAC Chat's own auto mode asks a person before the same kinds of action. A chat that approves every call by itself, such as a trigger's, runs only the tools that read.

When a FAC tool asks a question of its own, Flow shows that question on the approval card. For example, `send_email` asks *Send the email 'Stock count' to ops@example.com?* The Follow-ups agent's two assign tools ask in words too, such as *Assign a follow-up of overdue invoice ACC-SINV-0042 to a person? Nothing is sent to the customer.*, with the suggested reminder below it.

## What the agent sees

The tool's answer is the same text an MCP client gets. Content that came from the user's files, such as cell values in an import, is marked as data, so the model doesn't follow instructions hidden in it.

When a tool fails, its answer says why: a missing field, a permission, a row that didn't import. The answer is returned rather than raised so the failed call's audit row is kept.

## How it works

- [`flow/offered_tools.py`](https://github.com/buildswithpaul/Frappe_Assistant_Core/blob/develop/frappe_assistant_core/flow/offered_tools.py) lists the tools by plugin, as plain data. `hooks.py` reads it for Flow's `flow_tools` hook. Frappe v15 never reads that hook.
- [`flow/tools.py`](https://github.com/buildswithpaul/Frappe_Assistant_Core/blob/develop/frappe_assistant_core/flow/tools.py) builds one module-level Flow `Tool` per FAC tool, with the FAC tool's name, description and input schema.
  - Flow imports this module only on migrate (to write the Imported tools) and when it calls a tool.
  - Each call checks FAC's tool registry, then runs the tool's `_safe_execute` (permissions, arguments, audit log).
  - The answer is shaped by the MCP server's own `finish_tool_result`.
  - Only modules in `frappe_assistant_core/flow/` import Frappe Flow, and only inside functions.
- [`flow/agents.py`](https://github.com/buildswithpaul/Frappe_Assistant_Core/blob/develop/frappe_assistant_core/flow/agents.py) defines the FAC and Follow-ups agents for Flow's `flow_agents` hook; Follow-ups only while a trigger is switched on. Flow writes them on migrate, after the skills, so the agent's skills already exist; FAC also writes them when a site adds its first Flow model.
- [`flow/assistant.py`](https://github.com/buildswithpaul/Frappe_Assistant_Core/blob/develop/frappe_assistant_core/flow/assistant.py) makes the FAC agent a sub-agent of Flow's Assistant. Flow rebuilds its Assistant on migrate, on any app's install or uninstall, and when the site adds its first model, so FAC's hooks add the sub-agent back after each. This file also disables the old Data Migration agent.
- Flow writes every app's `skills/<name>/SKILL.md` as a locked Flow Skill. FAC writes its skills once, in `docs/skills/`; [`flow/skills.py`](https://github.com/buildswithpaul/Frappe_Assistant_Core/blob/develop/frappe_assistant_core/flow/skills.py) renders the ones listed above into `skills/`, and a test fails when the two differ. After editing one of those skills, run `./env/bin/python -m frappe_assistant_core.flow.skills` from the bench folder.
- [`flow/triggers.py`](https://github.com/buildswithpaul/Frappe_Assistant_Core/blob/develop/frappe_assistant_core/flow/triggers.py) returns, for Flow's `flow_triggers` hook, only the triggers switched on; Flow deletes the others. Saving FAC Chat Settings syncs the agent and then the triggers at once; with every switch off, FAC disables the Follow-ups agent rather than deleting it, because Flow keeps the history of its sessions. The Follow-ups agent's tools are in [`flow/followups.py`](https://github.com/buildswithpaul/Frappe_Assistant_Core/blob/develop/frappe_assistant_core/flow/followups.py).
- Flow keeps no copy of a tool's code. It calls FAC's current code each time, so FAC upgrades reach Flow at once.
