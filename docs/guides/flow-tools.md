---
title: FAC Tools in Frappe Flow
description: On Frappe v16.60 and later, FAC adds its data migration, dashboard, document, email, CRM, Helpdesk and diagnostic tools to Frappe Flow, with FAC's own access rules, approvals and audit log.
---

# FAC Tools in Frappe Flow

Frappe v16.60 comes with **Flow**, Frappe's own AI assistant. On a site that has both, FAC adds its ERPNext tools to Flow, so a Flow agent can bring a client's data in, build Insights dashboards, generate documents or reply to a Helpdesk ticket.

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

Add the tools you want to one of your own Flow agents, under **Tools**. Flow's built-in Assistant is defined in Frappe's code and is rewritten on every migrate with Flow's own tools only, so tools added to it don't stay.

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

When a FAC tool asks a question of its own, Flow shows that question on the approval card. For example, `send_email` asks *Send the email 'Stock count' to ops@example.com?*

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
- Flow keeps no copy of a tool's code. It calls FAC's current code each time, so FAC upgrades reach Flow at once.
