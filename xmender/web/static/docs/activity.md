# Dashboard, Inbox and run log

The **Dashboard** shows your inboxes and the posts your tasks wrote for you. The **Inbox** page shows what your tasks did with recent mail. Both only show your own inboxes and mail.

## Inboxes {#inboxes}

The Dashboard has one card per connected Gmail inbox, with chips:

| Chip | Meaning |
|---|---|
| checked … | When the inbox was last checked. |
| every N min | How often xMender checks. |
| N queued | More new mail is waiting than one check handles; it follows on the next checks. |
| ok / error | Whether the last check worked. On error the message is shown below. |

While the Dashboard is open, it reloads the cards every 30 seconds.

## Posts {#posts}

Below the inboxes, **Posts** shows what your tasks posted to the Dashboard with a [Template post (Dashboard)](#steps/dashboard_post) or [Dashboard (Agent)](#steps/dashboard_agent) step, newest first. Think of it as a Discord channel inside xMender: the same prompts and templates work, without a webhook.

Each post shows:

- the **subject** of the email it is about. Click it to open that email in the Inbox, on its tab, with its run log open. An email older than the Inbox list is shown pinned above the list; **Close** removes it.
- when it was posted, the sender, and a pink chip with the **task** that posted it (a link to the task if you can edit tasks).
- the post's title, if the step gave it one, and its text. Discord markdown is shown formatted: `**bold**`, `*italic*`, `__underline__`, `~~strike~~`, `||spoiler||` (click to show), `` `code` `` and code blocks, `#` headings, `-#` small text, lists, `>` quotes, and links (`[text](https://…)` or plain addresses; they open in a new tab).

The 20 newest posts are shown; **Show older posts** loads more. New posts appear at the top on the 30-second reload and get a red edge. The **✕** button removes a post from the Dashboard; the email and its run log stay in the Inbox. Posts of a deleted task stay, under the name it had. Deleting an inbox removes its mail, and the posts about that mail with it.

## Inbox {#inbox}

The **Inbox** page lists processed mail, split into the same tabs as Gmail: **Primary**, **Promotions**, **Social**, **Updates** and **Forums**. It opens on **Primary**; click a tab to see the others. Each email shows under the tab Gmail put it in. Mail whose tab xMender could not tell (for example if you turned tabs off in Gmail, or mail processed before the tabs existed) shows under **Primary**.

**Refresh now** checks all your inboxes right away and reports how many new emails were processed, or the error. See [How mail is checked](#mail).

## Live updates {#live}

While the Inbox is open, it reloads the list every 30 seconds. The line next to **Refresh now** counts down to the next update. This only shows what xMender already has; it does not check your mail any sooner. New mail still arrives at the regular check (`every N min`) or when you press **Refresh now**.

Updates never get in your way:

- Open run logs, opened email text, scroll positions and keyboard focus stay as they are. A card whose tasks finish in the meantime is updated in place.
- Mail that arrives above where you are reading does not push the page; what you are looking at stays put.
- A card with selected text is left alone until the selection is cleared.
- An email you have open stays in the list even after newer mail pushes it past the 50 shown.

If an update fails, the line says so and retries 30 seconds later.

### New mail marks {#new-mail}

Mail that appears while the page is open gets a red edge and a `new` badge, and a red **new above** bar separates it from what was there before. The browser tab title shows the count, for example `(2) xMender`, so you can see it from another tab.

The marks clear by themselves once you are looking: after the page has had focus for about 12 seconds in a row, plus 5 more. If the page already has your focus when mail arrives, its marks stay for 5 seconds so you still notice it. Switching to another window or tab restarts the count.

## Recent activity {#recent-activity}

The list on each Inbox tab: the 50 most recent emails xMender processed in that tab, newest first, kept up to date while the page is open (see [Live updates](#activity/live)). Each card shows the subject, when it was processed, the sender and a chip per task, `Task name: result`, for the tasks that did real work: those that reached an agent step (any step marked *(Agent)*, including **Filter (Agent)**) or ran an action, whatever their result. Tasks that ended earlier, for example at a filter that did not match, get no chip while the card is closed.

- **Click a card** to open the run log of every task for that email. The card then shows a chip for every task that ran.
- The **arrow** button shows the start of the email's text, and also a chip for every task that ran.
- *No task ran on this email* means no enabled task existed for that inbox when the email arrived.

Deleted tasks keep their runs here under the name they had.

## Reading a run log {#run-log}

Each task's run starts with its name and result chip (`completed`, `partial`, `stopped`, `error`, `skipped`; see [Tasks → Run results](#tasks/run-status)). Below it, one line per step:

```
2.  Classify (Agent)  pass  label: invoice · claude-… · 1,240 in / 85 out · $0.004120
```

From left to right: the step number (`↳` for the chain line of a [chained task](#chains/running)), the step type, the **outcome**, and details.

| Outcome | Meaning |
|---|---|
| pass | A filter matched, or an agent step finished. |
| no-match | A filter did not match, and was set to continue. |
| stop | A filter did not match and ended the task. |
| skip | The step's **Run this step** condition did not hold (or, on the `↳` line, the chain condition). |
| sent | An action posted or sent its message. |
| error | The step failed; the detail says why. |

The details can include:

- what decided a filter, for example `missing words: invoice` or `3 sign(s): auth_fail, reply_to_mismatch, free_mail`;
- the model that answered, the attachments it read, tokens and cost;
- a **warning**, for example `bill.due had no value`, `no time zone set in Settings; used UTC`, or skipped attachments.

A box under the line shows the full output: the AI's reply, the values Extract found, the Discord message as sent, the Dashboard post, or the HTTP body as sent (cut after 4,000 characters).

AI steps that ran have an **Ask** button at the end of their line. Use it to ask the model why it decided what it did; the conversation opens on the **Sessions** page. A **session** chip next to it opens the session already started about that step. See [Follow-up sessions](#sessions).

> [!tip]
> When a task does not do what you expect, open the email on the Inbox page first. The run log shows exactly which step stopped it and why. If an AI step's reason is unclear, press **Ask** on its line.
