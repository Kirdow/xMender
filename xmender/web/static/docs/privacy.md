# Security and privacy

## What xMender stores {#stored}

| Data | Kept |
|---|---|
| Passwords, App Passwords, API keys, webhook URLs and header values | Encrypted. Never shown again after saving. Your own login password is stored only as a one-way hash. |
| Your [profile](#account/profile) | Encrypted. Shown only to you, under Settings. xMender does not copy it into run logs or stored prompts (a stored prompt keeps a placeholder where the profile was), though an AI reply may mention details from it. |
| Processed emails | Sender, recipients, subject, date, the first 300 characters of text, and the **whole message as received** (compressed, including attachments), so [follow-up questions](#sessions) can resend what an AI step read. Mail processed before follow-ups existed has no stored message. |
| Run logs | What each step did, including AI replies and the messages or bodies that were sent (up to 4,000 characters each). For AI steps also the full prompt sent to the model and its full reply. [Hidden first names](#account/hidden-names) are replaced with `[hidden name]` in all of it, except in the copy of the email inside a stored prompt. |
| Follow-up sessions | Your questions, the answers, and a copy of what the step saw (prompt and reply). |
| Usage | Tokens and cost per AI call. |

If you [install xMender as an app](#account/install), your device keeps a copy of the app's own files (page layout, scripts, icons and docs pages) so it can open without a connection. Mail, tasks, settings and anything from your account are never stored there.

Your inbox itself is opened read-only: xMender never marks, moves, labels or deletes mail.

## What leaves the server {#sent}

| Where | What |
|---|---|
| Anthropic | For each **AI step** only: your instructions and the email (headers listed in [AI steps](#ai/what-the-model-sees), Gmail's delivery checks, the body, and attachments if you allowed them), plus your [profile](#ai/profile) if you filled it in, hidden names included. Steps without AI send nothing to Anthropic. For each **follow-up question**: the same again (with your current profile), plus the conversation so far. For each **[Prompt helper](#ai/prompt-helper)** request: the step's instructions and settings, the task's name and step list, and your requests (no email). |
| Discord | The message your step posts. Never a [hidden first name](#account/hidden-names). |
| HTTP webhooks | The body you wrote, with placeholders filled in. Never a hidden first name. |
| Google | Only the login and mail check for your inbox. |

The page footer shows anyone, signed in or not, which xMender commit the server runs. It contains no account data.

## Masked addresses and keys {#masking}

Connected Gmail addresses are shown masked (`j*****e@gmail.com`), and the Anthropic key as `sk-ant-••••`. On the **Integrations** page you can hold the eye button to see them. No other page can reveal them.

## Protection built in {#protections}

- **AI steps** treat email content as untrusted data and have no tools. See [AI steps → Safety](#ai/safety).
- **Discord** posts never ping `@everyone`, roles or users.
- **HTTP webhooks** cannot reach the xMender machine or your local network (unless the server owner allows it), and do not follow redirects. See [HTTP webhooks](#integrations/http-webhooks).
- **Placeholders** insert values as plain text; an email cannot inject placeholders or template code.
- **Sign-in** uses a cookie that scripts cannot read and other sites cannot send.
- Other users cannot see your integrations, tasks or mail.

## Deleting your data {#deleting}

- Delete a task: its past runs stay on the Inbox page.
- Delete a Gmail inbox: its processed-mail history and runs are deleted with it.
- Follow-up sessions keep their own copy of what the step saw, so they stay when the task, run or inbox is deleted. Delete a session on its page.
- An admin deleting your account removes everything that belongs to it.
