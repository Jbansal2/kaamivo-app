# Connect Google Calendar: one-time setup (app owner)

> **Easier way (like MausBot):** add a Composio project key in
> **Settings → AI → Other services → Composio**. Composio runs verified
> sign-ins for Google Calendar, Gmail, Slack, Notion and 250+ apps, so
> **Connect** works for every app with no Google Cloud setup. Get a key at
> <https://platform.composio.dev> (Settings → API Keys).
>
> The steps below are only for running Google's sign-in yourself, without
> Composio. Kaamivo uses Composio when a key is saved, and this otherwise.

Users of Kaamivo only press **Connect** on Google Calendar in Marketplace → Apps.
For that button to work, the Kaamivo build needs one Google OAuth client. You,
the app owner, create it once. It's free.

## 1. Create the Google Cloud project

1. Open <https://console.cloud.google.com> and sign in.
2. Create a project, e.g. **Kaamivo**.
3. **APIs & Services → Library** → search **Google Calendar API** → **Enable**.

## 2. Set up the consent screen (what users see when they press Connect)

In **Google Auth Platform** (or **APIs & Services → OAuth consent screen**):

1. **Branding**: app name `Kaamivo`, your support email, logo (optional).
2. **Audience**: **External**. While it's in _Testing_, add each Google account
   that may connect under **Test users** (up to 100), starting with your own.
3. **Data access → Add or remove scopes**: add
   `https://www.googleapis.com/auth/calendar.events` (plus `openid` and `email`).

## 3. Create the client

1. **Clients → Create client**.
2. Application type: **Desktop app**. Name: `Kaamivo Desktop`.
3. Copy the **Client ID** and **Client secret**.

## 4. Put them in the build

In the `desktop` folder, copy `.env.example` to `.env` and fill it in:

```
MAIN_VITE_GOOGLE_CLIENT_ID=1234-abc.apps.googleusercontent.com
MAIN_VITE_GOOGLE_CLIENT_SECRET=GOCSPX-...
```

`.env` is git-ignored. Restart `npm run dev` (or rebuild the installer) and
**Connect** on Google Calendar now opens Google's sign-in.

For Google, a desktop app's client secret isn't really secret (it ships inside
the app). The PKCE check in the sign-in is what protects each user.

## 5. Before you ship to everyone

- In _Testing_, only your test users can connect, and Google ends their
  connection after **7 days** (they press Connect again).
- To open it to every Google user, press **Publish app**. `calendar.events` is a
  _sensitive_ scope, so Google asks for **verification**: a home page and
  privacy policy on a domain you own (e.g. kaamivo.com), and a short video of
  the Connect flow. Until it's verified, users see an "unverified app" warning.

## What users get

- **Connect** → Google's page in their browser → pick an account → **Allow**.
- Kaamivo keeps a lasting sign-in token, encrypted with Windows, on their PC
  only. It never sees their Google password.
- **Disconnect** removes it from the PC and tells Google to revoke it.
