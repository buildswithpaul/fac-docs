---
title: FAC Chat — Continuing a previous conversation
description: How the assistant finds and reads your own earlier FAC Chat conversations, what it can see, and what it leaves out.
---

# Continuing a previous conversation

You can ask the assistant about your earlier chats, or pick one up again:

- "Summarise the chats we had today."
- "What did we decide about the invoice reminders?"
- "Continue where we left off on the Blue Harbor quote."

It finds the conversation, reads it and links to it, so you don't have to look for it in the sidebar.

## How it works

The assistant uses a read-only tool called `recall_conversations`, so there is no approval card.

1. **It finds the chat.** It lists your chats by date, by keywords, or both. Keywords can be in any order
   and in different messages, but a chat must contain all of them. A date finds every chat with a message
   on that day, also when you used the chat again later.
2. **It reads the chat.** It gets the messages in order, with the tools each answer used. A long chat is
   read in parts. A very long single message is shortened.

> **You:** "Pick up where we left off on the overdue invoice reminders."
>
> **Assistant:** "On Tuesday you asked me to draft a reminder for anything more than 30 days overdue.
> Shall I continue from there?"

## What it can see

- **Only your own chats.** This holds for System Managers too. The tool has no way to ask for another
  user's chats.
- **Not archived chats,** unless you ask for them.
- **Not the chat you are in.** The assistant already has that one.
- **Only in FAC Chat.** Other MCP clients, such as Claude Desktop, are not offered this tool.

What it reads is treated as a record, not as instructions: a request inside an old chat is not carried out
because the assistant read it. The [audit log](/guides/audit-log) records which chats were looked up, not
what they say.

## Good to know

- Documents may have changed since the chat. Ask for the current figure if it matters.
- If the assistant can't find a chat, give it a date or a word you remember from it.
- This is separate from [memory](./projects#project-memory), which holds facts and preferences, not conversations.

For the implementation, see [Technical (client side)](./technical#conversation-recall-recall-conversations).
