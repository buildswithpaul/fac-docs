# Tracing MCP Requests

When an AI client, an agent or a gateway calls FAC's MCP server, you can link each request in your own system to the [Audit Log](./audit-log) rows it produced. This page covers how to do that, and how to find out why a user's queries fail.

::: tip Applies to
This page describes FAC 3.4.1. Differences in earlier versions are noted where they matter. The headers below work from FAC 2.4.0 on.
:::

---

## The two IDs FAC records

Every audit row carries a **Session ID** and a **Client ID**. FAC takes both from the request. It never invents a meaningful one, so what you send is what you can search for later.

### Session ID

FAC reads the first of these request headers that is set ([`session_id`](https://github.com/buildswithpaul/Frappe_Assistant_Core/blob/v3.4.1/frappe_assistant_core/mcp/protocol.py#L188)):

| MCP protocol version the client uses | Headers read, in order |
|---|---|
| `2024-11-05`, `2025-03-26`, `2025-06-18` | `Mcp-Session-Id`, then `X-Assistant-Session-Id` |
| `2026-07-28` | `X-AR-Session-Id` (set by FAC Chat for its conversation), then `X-Assistant-Session-Id` |

If none is set, the Session ID is empty.

FAC does not issue an `Mcp-Session-Id` of its own, so a client only sends one if it creates its own.

::: warning FAC 2.4.0 to 3.4.0
These versions read `Mcp-Session-Id`, then `X-Assistant-Session-Id`. With neither header, they store a **random ID for each request**. That ID matches nothing else, so on these versions a Session ID only means something if the caller sent one of the headers.
:::

### Client ID

FAC reads the `X-Assistant-Client-Id` header. Without it, FAC uses the client's declared name: `clientInfo.name`. On protocol `2026-07-28`, the client sends that name with every request. On earlier protocol versions, it arrives only in the `initialize` request, so **tool-call rows have an empty Client ID unless you send the header** ([`declared_client_name`](https://github.com/buildswithpaul/Frappe_Assistant_Core/blob/v3.4.1/frappe_assistant_core/mcp/protocol.py#L198)).

---

## End-to-end tracing through a gateway

If your agents reach FAC through your own MCP gateway or orchestration service, use these headers to carry your trace ID into FAC's audit log:

1. **Create a trace ID** for each user query or agent run, in the gateway.
2. **Send it as `X-Assistant-Session-Id`** on every MCP request that the query causes. Make sure the gateway does not also forward an `Mcp-Session-Id`, which would take precedence.
3. **Send the agent's or client's name as `X-Assistant-Client-Id`**, e.g. `cash-collections-agent`.
4. **Log the same trace ID** in the gateway and in any other service the query touches.
5. **Call FAC as the end user, not as one shared account.** The audit log's **User** column is the user the request signed in as, and the tool runs with that user's permissions. If every agent signs in as one shared API user, every row shows that user and the person behind the query is lost. Use per-user OAuth where you can. If you must use a shared account, put the end user in your own trace records.

A tool call with both headers:

```bash
curl -X POST "https://your-site.example.com/api/method/frappe_assistant_core.api.fac_endpoint.handle_mcp" \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -H "X-Assistant-Session-Id: trace-7f3c9a2e" \
  -H "X-Assistant-Client-Id: cash-collections-agent" \
  -d '{"jsonrpc": "2.0", "id": 1, "method": "tools/call",
       "params": {"name": "generate_report",
                  "arguments": {"report_name": "Accounts Receivable", "filters": {"company": "Acme Ltd"}}}}'
```

To follow that trace in FAC, open **/app/assistant-audit-log/view/report** and filter **Session ID** = `trace-7f3c9a2e`. Each row shows the tool, its full input, its output, the status and the time taken.

### Finding the data source of an answer

There is no separate data-source field. A row's **Input Data** names the tool and the exact DocType, report and filters it read. **Output Data** holds a [shortened copy](./audit-log#output-is-a-summary-not-the-full-result) of what came back: its totals and first few records, not every value.

### What FAC does not do yet

- It does not send the session or trace ID back in the response.
- It does not store the JSON-RPC request `id`.
- It does not read W3C `traceparent` or `X-Request-Id` headers. Use `X-Assistant-Session-Id`.
- Requests refused before a tool runs leave no audit row. See [What the audit log does not record](./audit-log#what-the-audit-log-does-not-record). Your gateway's logs are the record for those.

---

## Troubleshooting a user whose queries fail

Work through these in order. Each step either finds the cause or rules out one place it could be.

**1. Check the audit log for the user.**
Filter the [Audit Log](./audit-log) by **User**, the time they were testing, and **Status** is not `Success`.

- **`Error` rows with `ToolReportedError`.** Read the **Error Message**. *Insufficient read permissions for …* or *No permission to access report …* means the user lacks the Frappe permission: check their roles and **User Permissions**, such as company or branch restrictions. A message about a missing record, report or field means the client asked for something that doesn't exist. These rows have no Error Log entry.
- **`Error` rows with `ValidationError`.** The client sent wrong arguments. The **Error Log** has a matching **Validation Error** entry.
- **A very long Execution Time.** The query is too heavy. Ask the client to narrow the date range or filters, or use a summary report rather than listing raw records.
- **No rows at all.** Go to step 2.

**2. No rows: check who the calls run as.**
If the user reaches FAC through a gateway or a shared integration account, their calls are logged under that account, not under them. Filter the audit log by the time they were testing instead of by user, and look at the **User** and **Client ID** columns.

**3. Check assistant access.**
On the user's record (**/app/user**), **Enable Assistant Access** must be ticked. If it isn't, every request is refused with HTTP `403` and nothing is logged.

**4. Check sign-in.**
In **/app/oauth-bearer-token**, filter by the user. No token means the user's client never finished OAuth sign-in to this site. A token marked revoked or past its expiry means their client needs to sign in again. Clients that use an API key instead need a key and secret on the user's record, under **API Access**.

**5. Check tool access.**
On the [FAC Admin page](./fac-admin), under **Tools → Individual Tools**, confirm the tools the user needs are enabled and not restricted to roles or users that exclude them. A tool the user can't use does not appear in their tool list. Calling it anyway returns *Tool '…' not found or not available for the current user*, with no audit row.

**6. Check the server logs.**
For requests that left no trace in Desk:

- `logs/frappe.log` (and the site's own `logs/frappe.log`): `MCP Tool Not Found` lines, one per call to a tool the user can't use
- Web server logs: Gunicorn `WORKER TIMEOUT` lines, which mean a request ran past the worker's timeout and was killed
- Proxy or ingress logs: the HTTP status of each request to `/api/method/frappe_assistant_core.api.fac_endpoint.handle_mcp`. `401` means not signed in, `403` means access refused, and `502` or `504` means the request timed out and the worker was killed.

On Kubernetes, these are the logs of the web pods and the ingress controller, not files in the bench's `logs` folder.

**7. Check the client or gateway.**
If the site shows no sign of the request, it never arrived. The MCP client's or the gateway's own logs hold the error.

---

## Related

- [Audit Log](./audit-log): every field, status and gap
- [Tool Management](./tool-management): tool access by role and user
- [API Reference](/api/reference): the MCP endpoint and authentication
- [OAuth Setup Guide](/getting-started/oauth/setup-guide): connecting clients with OAuth
