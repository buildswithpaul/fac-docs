---
title: FAC Chat — Technical
description: Client-side mechanics of FAC Chat — how the widget mounts on Frappe Desk pages, how streamed responses render as blocks, and how sessions move between the widget and the SPA (the mobile app is coming soon).
---

# FAC Chat — Technical (client side)

::: info Scope
This page covers the **client-side** mechanics of FAC Chat — how the widget mounts
on Desk pages, how streamed responses are rendered, and how a session follows a user
across surfaces. The managed cloud engine that runs the LLM (streaming, model routing,
billing, memory, RAG, workflows) is a separate backend and is not documented here.
:::

For what FAC Chat is and how to enable it, start with the
[FAC Chat overview](./index).

## The widget on the Desk page

The widget is a Vue panel built from FAC Chat's own components, so it renders replies
exactly as the SPA does. It is part of FAC's frontend build (`bench build`), which needs
**Node.js 22.12 or newer on every bench, including Frappe v15**. If the frontend was never
built, the widget simply doesn't appear and Desk is unaffected.

When FAC Chat is enabled, only a tiny launcher script loads on each Desk page. It waits
for Frappe's `app_ready` signal (with a short DOM-ready fallback), then asks the server
whether it should render for the current user before loading the panel or building any
UI. The panel mounts inside its own **Shadow DOM**, so its styles never leak into Desk
and Desk's styles never reach it. It follows Desk's light/dark theme live.

Where the panel opens depends on the screen size:

- **Desktop (1024px and wider):** a 400×650 panel next to the launcher, above it when
  it fits, otherwise below it.
- **Tablet (481–1023px):** a sheet across the bottom of the screen, above the launcher.
- **Phone (480px and narrower, a phone held upright):** a sheet from the bottom edge,
  85% of the visible height, so the message box stays clear of the browser's toolbar.
  The top of the Desk page stays in view, dimmed; tapping it closes the widget.
- **Phone held sideways (480px tall or less, wider than tall, under 1024px wide):** a
  full-height panel on the right, 420px wide (the whole width on a narrower screen). The
  left of the Desk page stays in view, dimmed; tapping it closes the widget. A bottom
  sheet would be only a sliver at that height.

That server check returns two independent flags:

- **`show_widget`** — whether the launcher renders on the page **at all**.
- **`can_use`** — whether the user can actually chat, versus seeing an onboarding
  screen.

The launcher only mounts when `show_widget` is true — that is, for FAC Chat members
and for admins (System Manager / Administrator). For anyone else the widget never
appears; there is no hidden DOM, no launcher, nothing. See
[Who sees the widget](./index#who-sees-the-widget) for the user-facing rules.

On top of that, each user can hide the launcher for themselves via a per-user
preference. That opt-out is checked **after** `show_widget`, so it applies to
everyone who can see the widget — admins included — and can be toggled back on later.

Because the visibility decision is made per request (not baked in at login), adding
a user to FAC Chat takes effect on their **next page refresh** — no server restart,
no re-login.

### Hot toggle

The launcher exposes small remount and teardown helpers so that toggling FAC Chat on
or off from the admin settings takes effect on the current Desk session without a
full reload. Disabling tears the widget down; enabling re-runs the access check and
mounts it in place.

The widget's composer has the same **Thinking** control and **Web search** toggle as FAC
Chat. The widget has no model picker: it starts on **Auto**, then follows the model you chose in FAC Chat (see [Model choice follows the user](#model-choice-follows-the-user)). **Open full assistant** hands the
conversation to FAC Chat (`/copilot`) on the same session.

## Browser tools and approvals in the widget

Browser tools (navigate, page context, form data, screenshot, diagnostics) work even
while the panel is closed. The sensitive ones — screenshot, form data and diagnostics —
ask for confirmation first, with **Reject / Approve / Always allow**. This is the widget's own confirmation for browser tools, not the approval card FAC Chat shows for writes (see [Writes pause for approval](./index.md#writes-pause-for-approval-—-a-fac-chat-only-gate)). The panel opens to
ask; anything other than Approve or Always allow is treated as Reject. The
administrator's **Enable DOM Content Extraction** switch is honoured, and extraction
stays off if the setting can't be read. Any approval request opens the panel and flashes
the browser tab title so it is not missed.

## Code and tables

Replies render the same in the widget and the SPA: numbered lists, tables that scroll
horizontally in a narrow panel, and syntax-highlighted code (Python, JavaScript, JSON,
SQL, bash, HTML/XML, CSS, YAML). Thinking and tool steps appear in the order they
happened, inside a collapsible "how this ran" card.

### Tool steps

Each tool step in that card is one line saying what the assistant did, such as
"Listed records → Customer", followed by how many records came back and how long the
call took. Click a step to open it.

- **Summary** shows what was asked for in plain words (each filter as a sentence, the
  fields, the order and the limit) and what came back: a table when the result is a list
  of records, the filled-in fields when it is one record, or the reason when the call
  failed. A table shows five rows first, with a link to show the rest.
- **Raw** shows the request and the response as the tool sent them, indented for
  reading, each with a Copy button. Use it when you need a value the summary leaves
  out, or to report a problem.

A step where the assistant ran a short script to read several things at once has tabs
of its own.

- **What it did** lists each step the script took, in the same plain words as an
  ordinary step ("Listed records → Company"), with how many records it found and how
  long it took. Click a step to see what it asked for and the first few rows that came
  back. A step that failed says why, and one that did not finish says so. The script's
  line counts them: "Ran a script · 4 steps". A script that loops over many records
  lists its first 40 steps and says how many there were. Most steps are lookups; with
  [auto-approve mode](#auto-approve-mode) on, a script can also create and update
  records, and each of those is a step too.
- **Code** shows the script with line numbers.
- **Output** shows what it printed: lists of records as tables, anything else as text.

"What it did" needs a FAC Cloud release that reports a script's steps. Without one the
step opens on Code, and its line reads "Ran a script".

The tab you last chose is remembered in your browser, separately for ordinary steps and
for scripts, so someone who works from Raw is not sent back to Summary on every step.

A very large result is cut short while a reply is still arriving, to keep the connection
steady. The step then says so and asks you to reload the page, after which the whole
result is shown.

## Auto-approve mode

The message box in FAC Chat and the Desk widget has an **Auto-approve** switch. With it on, the assistant creates
and edits ordinary records without an approval card and ends its reply with a **Changes made**
list. With it off, every change asks first.

- **It needs FAC Cloud to offer the mode.** The switch appears only when the runtime reports
  the `auto_approve` feature. On a site whose runtime does not, nothing changes.
- **On by default, after a notice.** The switch is on for a user who has never chosen. The
  first time, a notice above the message box says what the mode does, with **Got it** and
  **Turn off**. Until the user chooses **Got it** the switch shows as off and the mode is not
  sent to the runtime
  ([`turn_approval_mode`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/approval_mode.py#L52)). The choice is stored per user in
  **FAC Chat User Preferences** and follows them to every browser.
- **What still asks.** Submitting or cancelling a document, editing one that is already
  submitted or cancelled, deleting, sending a message, publishing, changing users, roles,
  system settings or customisations, moving a document to another workflow state, editing a
  record that is already public, a batch of records in one call, and any tool the user set to
  "ask". The runtime holds these rules; they are not configurable.
- **What FAC tells the runtime.** For each write, FAC reports facts about it
  ([`change_facts`](../../../apps/frappe_assistant_core/frappe_assistant_core/utils/change_facts.py#L131)). Two of them serve this mode: whether the
  record being edited is already submitted or cancelled, and whether the record is itself a
  message going out.
- **Changes made.** A record the assistant created has **Undo**, which deletes it. A record it
  updated is listed without Undo, because the earlier values are not kept, and
  [`undo_change`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/changes.py#L26) refuses an update row
  ([`find_open_change`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/block_builder.py#L691)).
- **FAC Chat and the Desk widget.** Both show the switch and send the mode. In the widget's narrow
  message box the switch is an icon. The mobile app and Raven send no mode, so they ask as
  before.

## Suggested replies

When a reply ends with a question or an offer to go on ("Shall I submit it and move on to
step 2?"), FAC Chat and the Desk widget show up to three short answers as buttons under it, such
as **Yes, go on to step 2** and **Stop here**. Tapping one sends it as your message, the same as
typing it.

- **Where they come from.** FAC Cloud writes them with the reply and sends them as a
  `suggested_replies` event. The relay keeps up to three single-line answers of at most 80
  characters and stores them on the reply as a `suggested_replies` block, so a reload shows them
  again.
- **When they show.** Only under the latest reply, once it has finished. They disappear as soon as
  anything newer arrives. A reply that asks nothing has none.
- **Without FAC Cloud support** nothing changes: no event, no buttons.

## Rendering streamed responses (blocks)

FAC Chat renders assistant replies as a sequence of **blocks** — thinking, text,
tool calls, interactive approvals, sources, and plans — rather than one opaque
string. This keeps a long, tool-using answer readable as it streams.

1. When a message is sent, an assistant **shell** message is created up front, so a
   reply that is interrupted and resumed can always be matched back to its message.
2. As the response streams, each event (a chunk of thinking, a chunk of text, a tool
   call starting, a tool result, an approval request, a source citation, a plan
   update) is folded into the growing blocks structure on the server.
3. Interactive steps — where the assistant pauses to ask you to approve or answer
   something — become **interaction blocks** whose status updates in place once you
   respond.
4. When the response completes, the finished blocks are saved as a snapshot on the
   conversation message.

On refresh, the SPA and widget render that saved snapshot **directly** — there is no
event replay and no re-streaming. What you saw when the message finished is exactly
what you see when you come back to it.

If a reply was paused for an approval and later resumed, the saved blocks are
rehydrated first. Once the assistant is running the resumed reply, the pending
interaction is resolved to approved / rejected / answered, and new blocks are
appended after it — so the conversation stays coherent across the pause. If the
resume fails before that (FAC Cloud cannot be reached, or is still busy with an
earlier request in the same conversation), the saved reply is left as it was, so
after a reload the approval is waiting for your answer again. An approval that
expired in the meantime is marked expired instead.

## Sessions across surfaces

A conversation is identified by a `session_id`, and that identifier is shared across
the widget and the `/copilot` SPA, and the mobile app will share it when it ships
(it is coming soon). Handing a live conversation from one
surface to another (open it in the widget, continue it full-screen in the SPA) is done with short-lived handoff keys in the tab's `sessionStorage`:

- `faco_widget_session` — carries a conversation from the SPA into the widget.
- `faco_active_session` — carries a conversation from the widget into the SPA. The
  widget's **Open full assistant** button uses it to continue the same session in
  `/copilot`.
- `faco_widget_persistent_session` — remembers the widget's current conversation
  across page loads.

The widget header's **New chat** button
([WidgetPanel.vue:6](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/frontend/src/widget/panel/WidgetPanel.vue#L6))
asks the server for a new `session_id` through `chatStore.createSession()`, the call the
SPA's own **New chat** uses, then reloads the session list so the welcome screen offers
the conversation just left. The widget's watch on the current session writes the new id
to `faco_widget_persistent_session`, so it survives a reload. The button is disabled
while the chat is empty, while a reply streams, and while an approved card resumes
([WidgetPanel.vue:277](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/frontend/src/widget/panel/WidgetPanel.vue#L277)).

Because all three surfaces share the same `session_id` namespace, messages and
history stay consistent no matter where you continue the conversation.

### A turn that is still running

A reply streams into the surface that sent it, but any surface that opens the
conversation while the reply is still being written joins it. That includes the
widget after **Open full assistant**, the widget after **Back to Desk**, and a
second FAC Chat tab. The joining surface shows the reply as it stands (thinking,
tool steps, approvals and text, in order) and keeps streaming it, with the
working indicator and Stop.

- **The live snapshot.** While a turn runs, the site keeps a snapshot of it in
  Redis under `fac_live_turn:<session_id>`. It holds the blocks so far (the same
  shape a saved reply has), the text, the open thinking block, the turn's owner,
  and the number of the last event folded in.
  - Block changes are written at once; text and thinking at most every 500 ms.
  - The snapshot expires after 10 minutes and is deleted when the turn ends.
  - Nothing is written for users under a processing restriction.
- **Numbered events.** Every streamed event of a turn carries the turn's token
  (`turn`), a sequence number (`seq`), and the id of the client request that
  started it (`client_turn`).
- **Reading the snapshot.** `GET frappe_assistant_core.chat.api.chat.get_live_turn?session_id=…`
  returns the snapshot to the conversation's owner, or `null` when nothing is
  running. Anyone else is refused, even if the conversation has no saved
  messages.
- **Joining.** A surface that opens a conversation reads its history and the
  snapshot together, holding streamed events meanwhile. It then shows the
  snapshot as a live reply and applies only the events numbered after it.
- **Catching up.** A surface re-reads the snapshot when:
  - a sequence number is skipped;
  - its socket reconnects;
  - a turn starts on another surface. It reloads the history too, so that
    surface's question appears.

Desk tabs keep separate widget conversations (each tab claims its own), so two
Desk tabs never share a turn.

## Model choice follows the user

The model a user picks is saved on the server, so it follows them to another browser and to the Desk widget.

- **Storage.** The choice lives in the hidden `selected_model` field of **FAC Chat User Preferences**: `auto`, a model id, or empty for none. The browser's local storage is only a cache. A browser that holds a choice the server has never seen uploads it once.
- **Reading it.** `GET frappe_assistant_core.chat.api.models.get_available_models` returns `selected_model` beside the model list, empty when the user has not chosen. It reads empty on a site that has not been migrated.
- **Saving it.** `POST frappe_assistant_core.chat.api.models.set_selected_model` with `model_id` saves the choice for the session user, and returns `{success, selected_model}`. An empty `model_id` clears it, and an id over 140 characters is refused ([`set_selected_model`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/models.py#L238)). The picker saves in the background and a failed save is retried on the next change or load.
- **A turn that names no model.** When a client sends no model for a turn (the Desk widget's first turn in a fresh browser, or the Raven bot), FAC runs it on the saved model if the user can still use it, and otherwise on the default. An explicit `auto` or an explicit model id is always honoured ([`_effective_model_id`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/messages.py#L186), [`usable_saved_model`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/models.py#L68)).
- **The widget.** It keeps the choice in memory only and never writes the server value back.
- **A choice that is no longer usable** (the model left the list, or auto mode is off) is dropped locally for that browser. The server value is left alone, so a short gap in the model list does not wipe every browser's choice.

## Routing notice

When the assistant changes the model it is using, the relay passes the notice on to the client as a `routing_notice` event. Besides the earlier fields it now carries `from`, `to` and `reason` ([`_dispatch_relay_event`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay.py#L385)). For a `task_model_changed` notice the client shows one line, chosen by `reason`:

| `reason` | Line shown |
|---|---|
| `unavailable` | Switched to a different model for this task because the previous one isn't available right now |
| `rate_limited` | ... because the previous one is busy right now |
| `plan` | ... because the previous one isn't included in your plan |
| `health` | ... because the previous one is having problems right now |
| `tier` | Switched to a stronger model for this step |
| anything else | Switched to a different model for this task |

## A reply that stops making progress

The relay watches the stream from the assistant. It ends the turn with a `stream_error` carrying `error_code: "RELAY_STALLED"` when it sees a heartbeat and:

- no non-heartbeat event has arrived for `RELAY_NO_PROGRESS_SECONDS` (420 s), or
- the turn has run for `RELAY_MAX_TURN_SECONDS` (1800 s).

Heartbeats prove the connection is alive, not that the turn is moving, so they never reset the progress clock ([`_relay_deadline_tripped`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay.py#L515)). The check runs only when a heartbeat arrives, so a real event is never replaced by the stall. The partial turn is saved as errored, and the user sees "The assistant stopped waiting for a reply". See [Troubleshooting](./index.md#the-assistant-stopped-waiting-for-a-reply).

## When the assistant is busy

The assistant answers HTTP 503 with a `Retry-After` header when it has no room for another turn. SDK 1.14.0 turns that into a `stream_error` coded `AR_BUSY` that carries `retry_after`, before any event that could cost credits. The relay re-opens the stream through [`stream_with_busy_retry`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/busy_retry.py#L52) instead of failing the turn:

- Up to `MAX_BUSY_RETRIES` (3) retries, so four attempts in all. Before each wait it emits `{"event": "stream_status", "status": "busy_retrying", "attempt": n, "retry_after": s}`, and the chat shows "FAC Cloud is busy, retrying…" and restarts its activity timer.
- Each wait is `retry_after` seconds, capped at `MAX_WAIT_SECONDS` (30), slept in 0.5 s slices. A Stop during the wait ends the turn without re-opening the stream.
- After the last refusal the turn ends with a `stream_error` coded `AR_BUSY` and the message "FAC Cloud is busy. Try again in a minute."
- Only an attempt whose first event is the `AR_BUSY` refusal is retried. A stream that has started is never re-opened.

Both relay loops use it: a new message and the resume after an approval.

## Relay in a background job

With **Relay Chat Answers in a Background Job** on, the relay of a turn runs as an RQ job on the
dedicated `faco_relay` queue instead of in the web worker's pool. For operators, see
[Chat relay workers](../getting-started/installation#chat-relay-workers).

- **Deciding.** `_relay_in_job` ([`_relay_in_job`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/messages.py#L117)) answers once per turn, before
  the draining check. A turn runs as a job only when the setting is on, the queue is declared in
  `workers`, and the cached probe sees at least one relay worker that has not been asked to stop
  ([`use_job_relay`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay_dispatch.py#L105), [`_probe_workers`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay_dispatch.py#L56)).
  The probe result is cached per process for 15 s, and 30 s after a failed probe, which reads as no workers.
- **Fallback, not refusal.** Any failure to decide, or to enqueue, relays the turn in the web
  worker's pool and clears the job-marked live entry ([`_start_relay`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/messages.py#L148)). Busy but present workers do not trigger the fallback: the job waits its turn.
  Raven turns always relay in-process (`start_turn(in_process=True)`), because their turn observers are process-local and the Raven bot already runs in an RQ job.
  Users under a processing restriction never run as a job, so their content is never in the queue's Redis.
- **Job id.** `faco_relay|<turn>`, enqueued with `deduplicate=True`
  ([`enqueue_relay`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay_dispatch.py#L113), [`relay_job_id`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay_dispatch.py#L109)). The newer live entry
  supersedes an older one, and the older job returns without calling FAC Cloud (`holds()` is false),
  so no queued job is cancelled by hand.
- **Timeout.** 2100 s, passed on every enqueue, so it does not depend on the operator's
  `workers.faco_relay.timeout` ([`RELAY_JOB_TIMEOUT_SECONDS`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay_dispatch.py#L24)): `RELAY_MAX_TURN_SECONDS` (1800) plus 300 for busy retries, saving and margin.
  The relay runs in the job's main thread ([`run`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay_job.py#L13)), so RQ's timeout lands inside the relay's own
  error handling. That handler saves the partial answer as errored, and the job ends as finished,
  not failed.
- **Job state and staleness.** An entry for a job turn is also stale once its job is gone, failed
  or finished while the entry lives, or queued with no live worker, but only once the entry is 10 s old
  ([`is_stale`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/live_turn.py#L97), [`relay_job_lost`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay_dispatch.py#L159)).
  A starting entry still waits up to 180 s. A failure reading RQ never makes a turn stale. A stale job turn is ended by
  [`mark_turn_interrupted`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/live_turn.py#L332) with the copy "This answer was interrupted before it finished. Retry to run it again."
  An interrupted turn refreshes the user's cached credit balance.
- **Data in the queue.** The job's kwargs hold the message, attachments and context. A success
  callback sets `result_ttl` to 0 so RQ deletes the job, and a failure callback keeps the failed
  record with the content stripped ([`relay_job_succeeded`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay_dispatch.py#L146), [`relay_job_failed`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay_dispatch.py#L151)). A
  hard-killed worker runs no callback, so its job keeps its content for Frappe's failed-job TTL.
- **Draining.** A relay worker has no signal when it is told to stop, so the job polls the
  worker's `shutdown_requested_date` in Redis every 5 s ([`watch_rq_worker`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay_shutdown.py#L137)). Once it is set, the turn
  has `faco_relay_job_shutdown_grace` seconds (300 by default, less a 12 s margin) before
  `should_give_up()` makes it save as interrupted ([`should_give_up`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay_shutdown.py#L68)). Nothing is re-queued: FAC Cloud stops a turn when its stream drops,
  so Retry is the honest path. A "FAC Cloud is busy" wait stops once the grace is over, too, and saves the turn as interrupted.
- **Check.** `relay_report` compares live and busy relay workers with **Expected Concurrent
  Chatters** and reports the queue length ([`relay_report`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/server_setup.py#L169)). It counts only workers not asked to stop.

## When FAC Cloud is slow or unreachable

The short, non-streaming calls (credit status, notifications, the model list, the membership check) wait at most 3 seconds and share one circuit breaker ([`ar_breaker`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/ar_breaker.py#L16)). Chat streams never use it.

- **The breaker.** Three consecutive timeouts, refused connections or 5xx answers open it for 60 seconds, during which these calls skip FAC Cloud. Failures more than 10 minutes apart do not add up. When the 60 seconds lapse, the next call is the probe: a success closes it, a failure reopens it. A 4xx answer (401, 404, 429) is not a transport failure and never counts. The membership check cannot tell a 5xx from a 4xx, because the SDK folds every error into one marker, so there only timeouts and refused connections count. Opening and closing each write one log line to `faco.ar_breaker`; a timeout writes no Error Log row.
- **Credit status.** [`get_my_credit_status`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/users.py#L423) serves a per-user copy for 45 seconds. When FAC Cloud cannot answer, or answers with any error other than 404, it returns the last figure with `stale: true`, or `unavailable: true` if there is none. Every surface that prints the personal figure (the credit meter, My usage, the plan card, the personal-limit banners and the quota Spotlight) shows "May be out of date" next to a stale one, and nothing for `unavailable`. A turn that completes ends the copy's freshness but keeps its value for stale serving.
- **Model list.** [`_model_list`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/models.py#L86) is one copy per site: trusted for 300 seconds, and an outage is remembered for 30 seconds. The last good list is kept past its 300 seconds and served with `stale: true` during an outage or while the breaker is open.
- **Membership.** The status (`Active`, `Pending`, `none`, `unknown`) is cached per user. The last definite answer is kept for 24 hours, so a user FAC Cloud has already refused stays refused while it is unreachable. Only a user it has never answered for gets in on a short 5-second guess.

## Users without a seat

[`has_seat`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/settings/access.py#L88) is true only for an `Active` member. For anyone else (`Pending` or none), credit status answers `{"no_seat": true}` and notifications answer `{"notifications": [], "no_seat": true}` before any call to FAC Cloud, and a 404 from the credit-status call reads the same way. A `Pending` user can still chat; they only have no personal figure to show.

The chat and the Desk widget ask for credit status and notifications only once the access check reports ready, and the notification poll stops on `no_seat`.

## Reading the stored code (`get_current_code`)

The approval card compares the stored code with the proposed code on an update. It reads the stored code with `GET frappe_assistant_core.chat.api.current_code.get_current_code?doctype=…&name=…&fields=[…]` ([`get_current_code`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/current_code.py#L131)).

- The caller needs **read** permission on that record, or the call is refused.
- Only code-bearing fields are returned: `script`, `condition`, `query`, `html`, `javascript`, `report_script`, `css` and `message`; the go-live fields `subject`, `style` and `roles`; and fields that are code on one doctype only, such as a Print Format's `raw_commands` and `format_data`, a Custom Field's display conditions and `options`, and a Property Setter's `value`. Other names, fields the doctype does not have, and fields above the caller's permission level are ignored.
- The result is `{fieldname: value}`, with an empty string for a field with no value, or `{}` when nothing was requested that qualifies.
- A child table whose rows hold code can be requested by its fieldname: a Workflow's `transitions`, a Notification's `recipients` and a DocType's `fields`. It comes back as a list of its stored rows, each with the row `name`, the columns that identify the row (`state`, `action`, `next_state`; `receiver_by_document_field`, `receiver_by_role`; `fieldname`, plus `fieldtype` for a DocType field) and its code columns (`condition`; `condition`, `cc`, `bcc`; `depends_on`, `mandatory_depends_on`, `read_only_depends_on`, `options`). Only columns the caller may read on the child doctype are returned, and the table itself must be within the caller's permission levels.

## Code a write puts live by opening a DocType (`get_code_going_live`)

The approval card of a DocType update that sets `permissions` or `istable`, of a Property Setter on a DocType's `istable`, `issingle` or `is_virtual`, or of a Custom DocPerm write, lists the code on that DocType which the write would put live. It reads it with `GET frappe_assistant_core.chat.api.doctype_code.get_code_going_live?target=…`, or `?custom_docperm=…` for a Custom DocPerm update that leaves its parent out ([`get_code_going_live`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/doctype_code.py#L19)).

- The caller needs **read** permission on the DocType, and on the Custom DocPerm when one is named.
- The result is a list of `{source, name, field, key, code}`: each `eval:` condition and HTML field's options on the DocType's own fields, its Custom Fields and its Property Setters, as the form would run them ([`code_going_live`](../../../apps/frappe_assistant_core/frappe_assistant_core/utils/customisation.py#L664)). Entries from a Custom Field or Property Setter are left out when the caller cannot read that kind of record.
- It is `[]` when the DocType is already reachable by other people, since its code went live, with its card, when it was opened.

## Field placement (`get_field_placement`)

The approval card shows where a new Custom Field will appear before anything is saved. It asks `GET frappe_assistant_core.chat.api.field_placement.get_field_placement?doctype=…&insert_after=…&fieldtype=…` ([`get_field_placement`](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/field_placement.py#L38)).

- The caller needs **read** permission on the doctype. A child table is allowed when the caller can read a parent that embeds it.
- The result is `{tab, section, collapsed, first_tab, sentence, warning}`, or `{}` when the location cannot be predicted. `sentence` is the plain description, and `warning` is true when the field would be collapsed or not on the first tab, which the card shows in a warning style. Nothing is written.
- After a save, `create_document` and `update_document` report the real location, plus `placement_warning` when it is hidden. See [Customisation results](../api/tool-reference.md#customisation-results).

## Conversation recall (`recall_conversations`)

For what this looks like to use, see
[Continuing a previous conversation](./conversation-recall). This section covers
the guards, the search algorithm, and how a compacted conversation is
reassembled — all of it local FAC code, registered on the `faco` MCP plugin
alongside the browser and document tools
([plugin.py:82](../../../apps/frappe_assistant_core/frappe_assistant_core/plugins/faco/plugin.py#L82)).
The tool is classified **read-only**
([tool_category_detector.py:85](../../../apps/frappe_assistant_core/frappe_assistant_core/utils/tool_category_detector.py#L85)),
so it defaults to "Always allow" rather than sitting behind an approval card.

### Ownership is structural, not a permission check

Every query in `RecallConversations`
([recall_conversations.py:122](../../../apps/frappe_assistant_core/frappe_assistant_core/plugins/faco/tools/recall_conversations.py#L122))
filters on `frappe.session.user` directly, in both the listing path
([`_index`](../../../apps/frappe_assistant_core/frappe_assistant_core/plugins/faco/tools/recall_conversations.py#L191))
and the transcript path
([`_transcript`](../../../apps/frappe_assistant_core/frappe_assistant_core/plugins/faco/tools/recall_conversations.py#L366)).
That closes the System Manager exemption present in the shared FAC Chat Message
permission condition — an admin gets no special reach through this tool — and
it is why the tool has no `user` argument at all: the model has no vocabulary
to ask for someone else's history. Archived messages (`is_archived=1`) are
excluded from every filter, so an archived conversation is unreachable by
either listing or direct `session_id` lookup.

### Listing: term-matching, not phrase-matching

`_terms()` ([recall_conversations.py:102](../../../apps/frappe_assistant_core/frappe_assistant_core/plugins/faco/tools/recall_conversations.py#L102))
splits a query into lowercase content words, drops stop-words, and trims a
trailing `s` (length > 3, not a double-`s`) so "reminders" and "reminder" both
reduce to the same term. `_matching_session_ids()`
([recall_conversations.py:263](../../../apps/frappe_assistant_core/frappe_assistant_core/plugins/faco/tools/recall_conversations.py#L263))
then runs one `LIKE` query per term (values parameterised throughout) and
intersects the resulting session-id sets in Python — a session qualifies when
every term appears *somewhere* in that session, not necessarily the same
message. When the intersection is empty, the tool falls back to the plain
recent-conversations listing and sets `fell_back_to_recent: true` rather than
returning nothing.

Per-session `preview` and `matched_snippet` text are fetched with one bounded
query per session id, not a single shared-limit query across all of them —
see the docstrings on `_previews()` and `_snippets()`
([recall_conversations.py:291](../../../apps/frappe_assistant_core/frappe_assistant_core/plugins/faco/tools/recall_conversations.py#L291),
[recall_conversations.py:321](../../../apps/frappe_assistant_core/frappe_assistant_core/plugins/faco/tools/recall_conversations.py#L321)).
A single shared row budget ordered by creation can be spent entirely by one
chatty session before the query reaches a sparser one, leaving it listed but
without a preview.

### Transcript: latest summary + messages after its anchor

`_transcript()` ([recall_conversations.py:366](../../../apps/frappe_assistant_core/frappe_assistant_core/plugins/faco/tools/recall_conversations.py#L366))
reads the newest non-superseded row from **FAC Chat Summary**
(`FACChatSummary.latest_for_session`,
[fac_chat_summary.py:78](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/doctype/fac_chat_summary/fac_chat_summary.py#L78)),
resolves its `anchor_message_id` to that message's `creation` timestamp, and
returns the summary text plus every message **after** that timestamp — cutting
at the anchor message, not at the summary row's own (later) creation time,
since the summary is written after every message of the turn it describes.
An anchor that no longer resolves (its message was purged) degrades to the
plain recent-messages tail; the summary still carries the earlier context.

This is deliberately not "the whole conversation" or "the last N messages" —
compactions are cumulative (each new summary is written from the *previous*
summary plus everything since, so it subsumes it), which is exactly what makes
`latest summary + post-anchor messages` a complete account of the conversation
rather than a slice of it. **FAC Chat Summary** rows are written by the relay
as the compaction event arrives —
`_persist_chat_summary()` calls `FACChatSummary.record()`
([relay.py:124](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay.py#L124)
→ [fac_chat_summary.py:45](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/doctype/fac_chat_summary/fac_chat_summary.py#L45)),
called from the shared event dispatcher's `context_summarized` branch
([relay.py:124](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay.py#L124),
branch at [relay.py:137](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/relay.py#L137))
— and `record()` supersedes every prior row for that session in the same call,
so exactly one row is ever "live" per session even though older rows are kept
(each one still anchors a divider in the transcript; see below). A failed
summary write is caught and logged rather than allowed to fail the turn.

`get_session_history` returns every summary for a session (oldest first, for
rebuilding dividers) alongside its usual message page
([sessions.py:21](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/sessions.py#L21),
`FACChatSummary.all_for_session` called at
[sessions.py:55](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/api/chat/sessions.py#L55)).

### The summarization divider is now durable and expandable

Earlier, the "Earlier messages were summarized" divider was pushed only by the
live `context_summarized` socket event — a page reload showed an unbroken
transcript with no sign a compaction had happened, and the summary text was
never visible anywhere. `mergeSummaryDividers()`
([summaryDividers.js:15](../../../apps/frappe_assistant_core/frappe_assistant_core/chat/frontend/src/stores/chat/summaryDividers.js#L15))
now rebuilds one divider per **FAC Chat Summary** row on load and on
reconnect-reconciliation, keyed to the message it anchors to (a summary whose
anchor has aged out of the loaded window is appended instead of dropped — the
compaction still happened). `ChatInterface.vue` renders a matching divider as
clickable and expands it in place to show `summaryText`, with the expanded-set
keyed by `anchorMessageId` (falling back to the row's timestamp) rather than
list position — a v-for index is not stable across a session switch or as
older rows age out of the server's windowed history, so an index-keyed set
could leak "expanded" onto the wrong divider entirely.

## Installable app (PWA)

The SPA ships a web app manifest and a service worker, following Raven's approach, so
browsers can install `/copilot` as an app. Nothing outside FAC is configured: no web
server or nginx change.

- **Manifest.** A static `manifest.webmanifest` in the SPA build, linked from the page
  head, sets `/copilot/` as the app's id, start URL and scope, `standalone` display,
  the colours, and the icons (192 and 512 px, a maskable 512 px for Android, and a
  180 px Apple touch icon).
- **Service worker at `/copilot/sw.js`.** A worker only controls pages under the path
  its script is served from, and the build lands under `/assets/`, so a Frappe page
  renderer serves the built worker from within the SPA's path, with
  `Cache-Control: no-cache` so a deploy reaches installed apps without a stale-worker
  window. With FAC Chat switched off, the renderer declines and the URL answers 404
  like the rest of `/copilot`.
- **What is cached.** The precache holds what the first screen needs (the entry
  script, its static imports and CSS, fonts, icons and the offline page), read from
  Vite's build manifest, about 0.6 MB. Every other chunk (diagram renderers, the
  workflow builder) is cached the first time it is used; chunk names carry a content
  hash, so a cached copy never goes stale.
- **Navigations always go to the network.** The rendered `/copilot` page carries the
  user's boot data and CSRF token, so it is never cached. When the network fails, the
  worker answers with the precached offline page. Only `/copilot` navigations are
  handled; Desk, `/api` and the rest of the site are untouched.
- **Install prompt.** Chrome and Edge fire `beforeinstallprompt` once, often before the
  app mounts, so the SPA captures it at start-up. The account menu's **Install app**
  item shows while the browser offers installation and the app is not already running
  installed; on iPhone and iPad, which have no prompt, it explains Add to Home Screen.

The Desk widget is built separately and has no service worker.

### Feeling like an app on touch screens

What separates an installed app from a web page is mostly how it answers the finger.
These apply on touch screens (`pointer: coarse`); desktop is unchanged.

- **Launch paint.** An inline script in the page head paints the root background before
  any CSS or script loads, so an installed app does not flash white at start-up. It uses
  the theme the app last showed (the `fac_chat_paint` key in `localStorage`, written by the
  theme store), or the OS colour scheme on a first launch. Once the theme store applies the
  real theme it removes the `data-boot-paint` attribute and the stylesheet takes over.
- **iPhone launch screens.** Before the page itself loads, iOS shows the
  `apple-touch-startup-image` that matches the phone's exact screen, or a white screen when
  none does. `index.html` links one per iPhone screen size (iPhone SE to iPhone 17 Pro Max)
  in light and dark, from `public/splash/`: the icon on `--ql-bg`. They are left out of the
  service worker's precache (`globIgnores` in `vite.config.js`): iOS reads them from the
  page's links, so precaching would only download 22 images onto every device.
- **Screen-to-screen fade.** Route changes run through the View Transitions API, a 180 ms
  cross-fade. The first screen, same-path changes (a query string), reduced-motion users
  and browsers without the API keep the instant swap. So does a move made from the open
  drawer: `installDrawerNavigation` (a router `beforeEach`) closes the drawer and waits two
  frames before the navigation continues, so its slide runs while the new screen renders,
  and the drawer's slide is that move's motion.
- **Swipe the drawer.** Below 1024 px, a swipe to the right opens the chat list and follows
  the finger; a swipe to the left closes it. A drag past 35% of the drawer, or a quick
  flick, decides. A mostly-vertical move is left to the page as a scroll. An opening swipe
  starts anywhere except the 24 px strip along the left edge, which Safari, iOS Home Screen
  apps and Android gesture navigation keep for going back and a page cannot claim. Some
  swipes are left alone too: on a text field, across something that scrolls sideways (a
  wide table, a code block), and a drag after a long press, which is selecting text.
- **Touch feedback.** Buttons dim while pressed. A long press on a button, tab, menu item
  or the navigation no longer selects its label or opens the link callout; message text
  keeps normal selection. Grey tap highlights are off.
- **No page bounce.** `overscroll-behavior: none` on the page stops the rubber-band bounce
  and pull-to-refresh, so pulling down never reloads the app. Lists inside the app still
  scroll.
- **Haptics.** Sending a message and opening the drawer with a swipe give a short
  vibration on Android. iOS has no web vibration, so there this does nothing.
- **The drawer on every screen.** Below 1024 px the drawer shows the chat list on every
  screen, not only chat. Where a screen passes no list (Pages, Settings, Agents and the
  rest), `useDrawerChats` reads the chat store and opens, starts and archives chats itself.
  The drawer keeps its own compositor layer (`will-change: transform`), so a slide starts
  at once.
- **Phone layout (640 px and below).** The drawer's icon rail becomes a row along its
  bottom (`flex-direction: column-reverse` on the drawer), so chat titles get the drawer's
  full width and the account menu opens upwards from the avatar at the right of that row.
  The chat header drops its help button: **Help & Feedback** is in the account menu. A
  settings section shows a back arrow and its own name in the header in place of the menu
  button. The bell's notifications panel spans the screen just below the bell, measured
  when it opens, instead of hanging from it off the left edge. On any touch screen
  (`hover: none`), a chat's options button and the new-project button take 44 px.

### Phone features of the installed app

- **Share target.** The manifest's `share_target` takes a multipart POST to
  `/copilot/share-target` with `title`, `text`, `url` and `files`, limited to the file
  types the composer can upload. The service worker answers it: it keeps the share in
  the `fac-chat-share` cache and answers `303` to `/copilot/chat?shared=1`, so a reload
  never posts it again. The chat takes the share once and offers it in a "Shared from
  another app" card. Only **Add to message** applies it: the text (title, text and URL,
  each left out when another part already contains it) becomes the draft, and the files
  go to the composer as if picked with the attach button. Nothing is sent. The offer
  step is deliberate: any website can POST a form to the share target, a service worker
  cannot tell that from the OS share sheet (fetch metadata never reaches it), and the
  composer uploads files as soon as they are attached.
  Android's share sheet offers installed apps; iOS does not support share targets.
- **Shortcuts.** The manifest lists **New chat** (`/copilot/chat`) and **Pages**
  (`/copilot/pages`), shown on a long press of the app icon.
- **Icon badge.** While the open conversation waits on an approval, the Badging API
  puts a dot on the installed app's icon, and clears it once nothing waits. It is a dot,
  not a count, because the page only knows the open conversation.
- **Push notifications.** Web Push with VAPID, sent by the site itself through
  `pywebpush` (`chat/push_alerts.py`, endpoints in `chat/api/push.py`). The relay's
  socket emit calls `push_alerts.on_relay_event`, which queues one deduplicated `short`
  job when a turn stops for an approval (`stream_complete` with `interrupted`) or fails
  (`stream_error`). The job sends nothing to a user who is disabled or has no seat. Each
  device is a **FAC Push Subscription** row; the endpoint must be on a known push
  service (FCM, Mozilla, Apple, WNS), since the server POSTs to it, and a user keeps at
  most 10 devices. A 404 or 410 from the push service deletes the row. Nothing is sent
  while any of the user's screens is on view: an open, visible FAC Chat reports every
  60 seconds to a Redis hash that forgets it after 90. The payload holds the chat title,
  not message content. The VAPID key pair is made on first use and the private key is
  stored encrypted on FAC Chat Settings. Sites need the `pywebpush` dependency
  (`bench setup requirements`). Notifications are opt-in per device, so the chat also
  offers them where they matter: while the latest reply holds an unanswered approval
  card, `PushInvite.vue` asks below it, on pages FAC Chat's service worker controls only
  (never Desk's widget), when the browser supports push, the device has no subscription
  and the site is not blocked. **Not now** is remembered in `localStorage`
  (`faco_push_invite_dismissed`); a refused permission prompt ends the offer too.

## What lives on the backend (not here)

The following are handled by the managed FAC Cloud backend and are
intentionally **not** part of this client-side page: the signed request contract
between your site and the cloud, model routing and streaming, subscription quota and
billing, conversation memory and RAG, and workflow automation. FAC's role on the
client is to gate access, mirror conversations into your own database, and render
the streamed output deterministically.
