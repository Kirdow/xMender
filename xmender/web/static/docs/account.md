# Account and settings

## First sign-in {#first-sign-in}

Every xMender server has one built-in owner account called `admin`. The first time someone opens xMender, it asks for the **temporary password** that the server printed when it started, and a new password of your choice.

- The temporary password is in the xMender service output. With systemd it shows up in `journalctl -u xmender`.
- Your new password must be at least 10 characters and different from the temporary one.

Other people get an account from an admin (see [Users and admin](#admin)), or create one themselves on the login page if an admin has turned on **account creation**.

## Creating an account {#register}

When account creation is on, the login page shows **No account? Create one**.

- Usernames are 3 to 32 characters: letters, digits, `_`, `.` and `-`.
- Passwords are at least 10 characters.
- New accounts can use both **Integrations** and **Tasks** right away.

## Signing in and out {#sessions}

You stay signed in in that browser for a while (14 days by default; the server owner can change it). **Log out** is the arrow button next to your name at the bottom of the sidebar.

Changing your password signs out your other browsers. When an admin sets a new password for you, all your sessions are signed out.

## Settings page {#settings}

Open **Settings** in the sidebar.

### Default model {#default-model}

The AI model used by every agent step that does not pick its own model. The list comes straight from Anthropic, so it only shows models your API key can use. **Reload list** fetches it again; otherwise it is kept for about 10 minutes.

If no default is set and a step has no model of its own, that step fails with *No model chosen for this step and no default model in Settings.* See [AI steps](#ai).

### Time zone {#time-zone}

Your time zone is taken from your browser the first time you sign in, and you can change it here. It is used by:

- the [Time window filter](#steps/filter_time), unless the step sets its own zone. Without any zone, that filter uses UTC and adds a warning to the run.

The **Usage** page always uses your browser's time zone for its days and periods.

### Profile {#profile}

Optional personal details that [AI steps](#ai/profile) get for good measure, for example to tell whether an email is really meant for you or only pretends to be. Every field can stay empty, and the steps are told that none of it is required. Press **Save profile** to keep your changes; **Clear** deletes the whole profile.

| Field | What to enter |
|---|---|
| **First names** | All your first names, in the order they are registered. **+ Add first name** adds one, **↑** moves it up, **✕** removes it. At most 10, up to 64 characters each. Middle names go here too. |
| **Primary** | The name you go by (in Sweden: your *tilltalsnamn*). With several first names, pick exactly one. A single name is your primary name automatically. |
| **Hidden** | Names you never share. See below. Your primary name cannot be hidden. |
| **Last name** | Up to 128 characters. |
| **Birthday** | Written as `YYYY-MM-DD`, for example `1990-01-31`. |
| **Phone number** | Pick the country first, then type the number with or without its country code. See below. |
| **Shipping address** | **Address line 1**, **Address line 2**, **Postal code**, **City**, **State or region** and **Country**, as you would write them on a parcel. Nothing is checked. This **Country** is separate from the phone number's country. |
| **Nicknames** | Other names people use for you, in your own words (up to 1,000 characters). |

> [!warning]
> Everything you fill in here is sent to Anthropic with every AI step that runs. Fill in only what you are happy to share that way. The profile is stored encrypted, like your keys.

#### Hidden first names {#hidden-names}

Some people never share some of their first names, for example the extra names in the Swedish population register. Tick **Hidden** for those.

- AI steps still get hidden names, so they can recognise you when an email uses your full registered name.
- They are told never to write a hidden name.
- Whatever they write anyway, and whatever the email itself contains, xMender replaces every hidden name with `[hidden name]` before a task posts to Discord, sends an HTTP webhook, posts to your Dashboard, or stores its run log and replies. That includes subjects and placeholder values such as `{{email.body}}`.
- Matching ignores upper and lower case and accents (`Björn`, `BJORN` and `bjorn` are all hidden), and also catches the Swedish possessive (`Ralfs`). A whole word must match: hiding `Ralf` does not touch `Ralfie`. A hidden name that is also an ordinary word (such as *Bo*) is hidden wherever that word appears.

The email itself is never changed: the Inbox, and **What the step saw** in a [follow-up session](#sessions/what-the-model-sees), show it as it arrived.

#### Phone number {#phone}

Pick the number's country in the first list, then type the number the way you usually write it. xMender turns it into the international form that AI steps get, and shows the result under the field after saving (**Agents get +46 701234567.**). The field keeps what you typed.

| You type (country Sweden) | Agents get |
|---|---|
| `070-123 45 67` | `+46701234567`: the leading 0 is dropped and the country code added |
| `+46 70 123 45 67` or `0046 70 123 45 67` | `+46701234567`: the code you typed is used, whatever the country list says |
| `46 70 123 45 67` | `+46701234567`: digits that start with the country's code are read as including it |
| `+46 (0)70 123 45 67` | `+46701234567`: the `(0)` is dropped |

Spaces, dashes, dots, slashes and brackets are ignored. Countries without a dropped leading 0 are handled: in Italy, San Marino and the Vatican the 0 is kept; in Hungary the leading `06`, and in Russia, Kazakhstan and Belarus the leading `8`, are dropped instead. If the result looks wrong, type the number with `+` and its country code.

### Password {#password}

Enter your current password and the new one twice. At least 10 characters.

## Installing xMender as an app {#install}

xMender can be installed like an app. It then opens in its own window with its own icon, without the browser's address bar, and the Docs and Dashboard are one tap away. It is still the same site: your account, tasks and settings are shared with the browser.

| Where | How |
|---|---|
| Chrome, Edge (Windows, macOS, Linux, ChromeOS) | Click the install icon at the right end of the address bar, or open the browser menu and choose **Install xMender** (Edge: **Apps → Install this site as an app**). |
| Safari on macOS (Sonoma or newer) | **File → Add to Dock**. |
| Safari on iPhone and iPad | Tap **Share**, then **Add to Home Screen**. If **Share** is not visible, tap the three-dots button first. Other iOS browsers that offer **Add to Home Screen** work the same way. |
| Chrome on Android | Tap **Install app** when offered, or open the menu (three dots) and choose **Add to Home screen**, then **Install**. Samsung Internet and Edge have the same option in their menu. |
| Firefox on Android | Menu (three dots) → **Add to Home screen**. |
| Firefox on desktop | Firefox does not install sites as apps on most systems. Use xMender in a normal tab or pin the tab. |

On Android and desktop, long-pressing or right-clicking the app icon offers shortcuts to **Dashboard**, **Tasks** and **Docs**.

> [!note]
> Installing needs a secure address: `https://…`, or `http://localhost` / `http://127.0.0.1` on the same computer. If your browser offers no install option over a plain `http://` address from another device, ask the server owner to put xMender behind HTTPS.

Sign in once inside the installed app. On iPhone and iPad the app keeps its own sign-in, separate from Safari.

### Without a connection {#offline}

The installed app needs the xMender server for everything it shows. Without a connection it still opens, then says *Cannot reach xMender. Is the service running?* The Docs you have already opened stay readable. Only the app's own files are kept on your device, never your mail, tasks or settings.

To remove the app, uninstall it like any other app, or remove it from the home screen.

## What each page is for {#pages}

| Page | What you do there | Who sees it |
|---|---|---|
| Dashboard | See your inboxes, whether their last check worked, and what your tasks posted. | Everyone |
| Inbox | Check for mail now, read what every task did with each email, sorted into Gmail's tabs. | Everyone |
| Tasks | Build and edit tasks. | Users with the **tasks** permission |
| Integrations | Connect Gmail, Discord, HTTP webhooks and the Anthropic API. | Users with the **integrations** permission |
| Usage | AI tokens and cost. | Everyone |
| Settings | Default model, time zone, profile, password. | Everyone |
| Admin | Users, permissions and account creation. | Admins |
| Docs | This documentation. | Everyone, also without signing in at `/docs` |
