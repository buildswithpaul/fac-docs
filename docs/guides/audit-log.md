# Audit Log

Every MCP tool call that runs on your site writes one row to the **Assistant Audit Log**. The row records who called which tool, with what inputs, what came back, how long it took and whether it worked. It is the first place to look when you need to know what an assistant or agent did on your site, or why a call failed.

Open it in Desk at **/app/assistant-audit-log**, or from **Quick actions → Audit log** on the [FAC Admin page](./fac-admin).

::: tip Applies to
This page describes FAC 3.4.1. The fields below have existed since FAC 2.4.0. Where older versions behave differently, the page says so.
:::

---

## What each row records

| Field | What it holds |
|---|---|
| **Tool Name** / **Action** | The tool that ran, e.g. `list_documents` or `generate_report`. |
| **Source App** | The app that provides the tool. |
| **User** | The Frappe user the call ran as, which is the user the MCP client signed in as. The tool ran with that user's permissions. |
| **Status** | `Success`, `Error`, `Timeout` or `Permission Denied`. See [Statuses](#statuses). |
| **Error Type** | For failures, what kind. Mostly `ToolReportedError` (the tool caught the problem and returned it) or `ValidationError` (its arguments were wrong). `ExecutionError`, `PermissionError` and `Timeout` appear when a tool raises one of those instead. |
| **Execution Time** | Seconds from the start of the call to its result. |
| **Timestamp** | When the row was written. |
| **Target DocType** / **Target Document** | The DocType and record the call was about, taken from its `doctype` and `name` arguments. For bulk create or update calls, the DocTypes involved. |
| **Client ID** | The MCP client that made the call. See [Tracing MCP requests](./tracing-mcp-requests#client-id). |
| **Session ID** | The caller's session or trace ID. See [Tracing MCP requests](./tracing-mcp-requests#session-id). |
| **IP Address** | The address the request came from: the first address in `X-Forwarded-For` when the request has that header, else the connection's address. Behind a load balancer or Kubernetes ingress, it is the real client only if the proxy sets `X-Forwarded-For`. |
| **Input Data** | The tool's arguments as JSON. |
| **Output Data** | A shortened copy of the tool's result as JSON. See [Output is a summary](#output-is-a-summary-not-the-full-result). |
| **Output Truncated** | Ticked when the shortened copy was still over 50,000 characters and was cut there. |
| **Error Message** | The error the tool returned or raised. |
| **Traceback** | The Python traceback, for calls that raised an exception. |

### Secrets are redacted

Before a row is written, any argument whose name looks like a credential is replaced with `***REDACTED***`. That covers names containing `password`, `secret`, `api_key`, `auth`, `bearer`, `credential` or `private_key`, and names such as `token` or `access_token`. Counts such as `input_tokens` are kept. Keys with those names inside the output are redacted the same way. The check runs on the tool's side and again when the row is written ([`_is_sensitive_key`](https://github.com/buildswithpaul/Frappe_Assistant_Core/blob/v3.4.1/frappe_assistant_core/core/base_tool.py#L53)).

### Output is a summary, not the full result

To keep rows small, FAC shortens the result before storing it:

- A list of more than 10 records under a `data` key is replaced by its count, e.g. `[371 items - truncated for logging]`.
- Any other list of more than 10 items keeps its first 3 items, plus a note of how many more there were.
- Text longer than 1,000 characters is cut there.

Only then is the 50,000-character cap applied. So **Output Data** shows the shape of an answer, its totals and the first few records. It is not a copy of everything the caller received. Together with **Input Data**, which holds the exact DocType, report and filters, it tells you which data an answer came from, but not every value.

---

## Statuses

| Status | Error Type | When | Also in Error Log? |
|---|---|---|---|
| `Success` | | The tool ran and returned a result. | No |
| `Error` | `ToolReportedError` | The tool caught a problem and returned it. **This is the usual failure.** It covers missing permissions (*Insufficient read permissions for Salary Slip*, *No permission to access report …*), records or reports that don't exist, and code that ran too long. | No |
| `Error` | `ValidationError` | The arguments were wrong: a required argument missing, or a value of the wrong type. | Yes, titled **Validation Error** |
| `Error` | `ExecutionError` | The tool raised an unexpected exception. The row has the traceback. | Yes, titled **Tool Execution Error** |
| `Permission Denied` | `PermissionError` | The tool raised Frappe's permission error instead of catching it. | Yes, titled **Permission Error** |
| `Timeout` | `Timeout` | The tool raised Python's `TimeoutError`, e.g. a network call that timed out. | Yes, titled **Tool Timeout** |

A user without permission usually produces an `Error` row with `ToolReportedError`, not `Permission Denied`, so filter on **Error Message** as well as **Status**. Code that runs too long also ends as `ToolReportedError`, not `Timeout`. A request that the web server kills for running too long leaves **no row at all**. See below.

---

## What the audit log does not record

The audit log covers tool calls that **reached a tool**. A request that is refused or cut off before that point leaves no row. When a user reports failures and the log has nothing for them, the request stopped at one of these:

| Where the request stopped | What the caller sees | Where to look instead |
|---|---|---|
| **Not signed in.** Missing, expired or revoked OAuth token, or a wrong API key. | HTTP `401` with a `WWW-Authenticate` header | Web server or ingress access logs. In Desk, check **OAuth Bearer Token** for the user. No Error Log entry is written. |
| **Assistant access is off for the user.** The **Enable Assistant Access** checkbox on the User record is cleared. | HTTP `403`: *Assistant access is disabled for user …* | The User record. Web server access logs. No Error Log entry is written. |
| **The tool is not available to the user.** The tool is disabled, restricted to roles or users that don't include this user, or needs a role the user lacks (e.g. `run_database_query` needs System Manager). See [Tool Management](./tool-management). | A tool error: *Tool '…' not found or not available for the current user.* | `logs/frappe.log` (an `MCP Tool Not Found` line) |
| **The web server killed the request.** A long report ran past the web worker's timeout. | HTTP `502` or `504` through a proxy or ingress. Gunicorn on its own answers `500`. | Web server logs (Gunicorn `WORKER TIMEOUT`), proxy or ingress logs |
| **The request never reached the site.** It failed in the MCP client or in a gateway in front of FAC. | Whatever the client or gateway reports | The client's or gateway's own logs |

A killed request leaves no row because the row is written after the tool finishes, inside the same database transaction. When the worker is killed, the transaction is rolled back and the row goes with it.

Two internal FAC Chat checks, `check_build_plan` and `customisation_impact`, write no rows by design. They read the site to prepare a plan or an approval card and change nothing.

For a step-by-step diagnosis, see [Troubleshooting a user whose queries fail](./tracing-mcp-requests#troubleshooting-a-user-whose-queries-fail).

---

## Who can see the log

`System Manager`, `Assistant Admin` and `Auditor` can open the Assistant Audit Log, and each sees every row. Assistant Admins can read, report on, export and print rows, but not change or delete them. Other roles, including `Assistant User`, get *Insufficient Permission*.

::: info Before FAC 3.5.0
Only `System Manager` and `Auditor` could open the log. Assistant Admins got *Insufficient Permission* even though the FAC Admin page links to it.
:::

To let another role read the log, add a read permission for it on the DocType with **Role Permissions Manager**.

---

## Retention

A daily job deletes rows older than **Assistant Core Settings → Audit Log Retention → Retention Period (Days)**. The default is 180 days. Set it to `0` to keep rows forever.

If you need the log for an audit period longer than the retention period, raise the setting before the rows you need are deleted, or export them regularly.

---

## Exporting rows

1. Open **/app/assistant-audit-log/view/report**.
2. Filter it, for example by **User**, a **Timestamp** range, or **Status** is not `Success`.
3. Use **Pick Columns** to add **Input Data**, **Error Message**, **Session ID** and any other fields you need.
4. **Menu → Export** to download it as Excel or CSV.

---

## Related

- [Tracing MCP requests](./tracing-mcp-requests): link a request in your own system to its audit rows, and troubleshoot failing users
- [Tool Management](./tool-management): which tools a user can call
- [FAC Admin page](./fac-admin): recent activity at a glance
