# How mail is checked

## Polling {#polling}

xMender checks every connected inbox on a fixed schedule: right when the server starts, then every few minutes (5 by default; the server owner sets it). The Dashboard shows the interval on each inbox card, for example `every 5 min`.

**Refresh now** on the Inbox page checks all your inboxes immediately and tells you how many new emails were processed. If a check is already running for an inbox, the new one waits for it to finish.

You do not need to reload the page to see mail from the regular checks: an open Inbox page picks it up within 30 seconds ([Live updates](#activity/live)).

## Only new mail {#only-new-mail}

When you connect an inbox, xMender remembers where the inbox is "now" and only processes mail that arrives after that. Old mail is never run through tasks.

If Google resets the inbox's internal numbering (rare), xMender starts again from "now" without processing anything, to avoid running old mail twice.

## Batches {#batches}

Each check processes at most a set number of emails (25 by default). If more arrived, the inbox card shows a pink **queued** chip and the rest are handled on the next checks.

Every email is processed once. Checking again, or a restart of the server, never runs tasks on the same email twice.

## What happens to each email {#per-email}

1. The email is read without marking it as read. Gmail's own **category** (Primary, Promotions, …) and **labels** are fetched with it.
2. The email is saved in xMender's activity list.
3. Every **enabled** task of that inbox runs on it. Tasks that run after another task wait for that task first (see [Task chains](#chains)). Tasks marked **needs fixing** are skipped.
4. Each task's result is saved as a **run** that you can open on the Inbox page.

What xMender reads from each email: sender, recipients (To, Cc), subject, date, the body (see below), attachments, all headers, and the Gmail category and labels.

## The email body {#body}

Most emails come in two versions: an HTML version (what Gmail shows you) and a plain-text version. The plain-text version often leaves things out, such as a name, an amount or a whole table, so xMender uses the **HTML version** when there is one and converts it to text:

- Headings, **bold**, lists, links and image descriptions are kept. Tables of data, like the lines of an invoice, stay tables; tables that only lay out the page become ordinary paragraphs.
- What you would not see in Gmail is left out: styles, scripts, tracking images, and text the email hides with its own styling (for example `display:none`).
- Links are kept in full, never shortened.

The plain-text version is used instead when there is no HTML version, or when the HTML version has much less text (fewer than a quarter of the words), as in an email that is mostly images.

The body comes in two forms:

| Form | Looks like | Used by |
|---|---|---|
| **Markdown** | `**Tier 1**`, `[Subscriptions](https://…)`, tables with `\|` between cells | [AI steps](#ai/what-the-model-sees), and `{{email.body}}` in the **Message** of a Template post (Discord or Dashboard), where Markdown is shown formatted |
| **Plain text** | `Tier 1`, `Subscriptions (https://…)`, table cells joined with ` \| ` | [Filter (Built-in)](#steps/filter_builtin), `{{email.snippet}}` (without the link addresses), and `{{email.body}}` everywhere else |

For an email with only a plain-text version, both forms are that same text. In a template you can choose the form yourself with the `plain` and `markdown` [modifiers](#placeholders/modifiers).

## When a check fails {#errors}

If xMender cannot log in or read the inbox, the inbox card on the Dashboard turns red with the error, and the Integrations card shows **poll error**. Common causes:

- The App Password was deleted, or you changed your Google password (which revokes App Passwords). Create a new App Password and paste it under **Integrations → Edit**.
- A network problem between the xMender server and Google. These usually clear by themselves.

The next successful check clears the error. See [Troubleshooting](#troubleshooting) for more.
