# Turning on Google Drive sync

With sync on, everyone gets a **Sign in with Google** button in the sidebar. Their progress (Werkwoorden, Zeg het maar, Inburgering A2 and every drill score) is saved to a private, hidden app folder in **their own** Google Drive and merged on every device they sign in on. Nobody else, including you, can see another person's progress. The site only asks for access to its own hidden folder, not to anyone's files.

You do this once. It takes about 10 minutes and is free.

## 1. Create a Google Cloud project

1. Go to <https://console.cloud.google.com/> and sign in.
2. Create a new project, for example **Huisje Boompje Beestje**.

## 2. Turn on the Google Drive API

1. In the search bar at the top, search for **Google Drive API**.
2. Open it and click **Enable**.

## 3. Set up the sign-in screen (Google Auth Platform)

1. Go to **Google Auth Platform** (search for it, or go to APIs & Services → OAuth consent screen).
2. Click **Get started** and fill in:
   - **App name:** Huisje, Boompje, Beestje
   - **User support email:** your email
   - **Audience:**
     - **Internal** if all your colleagues use the same Google Workspace account (company Google accounts). Then only people in your organisation can sign in, and no further steps are needed.
     - **External** if people use personal Gmail accounts.
   - **Contact email:** your email
3. Under **Data Access**, click **Add or remove scopes**, find `.../auth/drive.appdata` ("See, create, and delete its own configuration data in your Google Drive"), tick it and save. Google classes this scope as non-sensitive, so no review by Google is needed.
4. Only if you chose **External**: under **Audience**, the app starts in **Testing** mode, where only people you add as **Test users** (up to 100) can sign in. Either add your colleagues' email addresses there, or click **Publish app** to let anyone with a Google account sign in.

## 4. Create the client ID

1. Go to **Google Auth Platform → Clients → Create client**.
2. **Application type:** Web application. **Name:** Huisje Boompje Beestje.
3. Under **Authorized JavaScript origins**, add your site's address, for example `https://your-project.vercel.app`. Add your custom domain too if you have one. No path and no slash at the end. You don't need any redirect URIs.
4. Click **Create** and copy the **Client ID** (it ends in `.apps.googleusercontent.com`). You don't need the client secret.

## 5. Put the client ID in the site

Open `sync-config.js` and paste the client ID between the quotes:

```js
window.HBB_SYNC = {
  googleClientId: '1234567890-abc123def456.apps.googleusercontent.com'
};
```

Commit and deploy. The **Sign in with Google** box now appears at the bottom of the sidebar (on phones, under the menu button).

## Good to know

- **Each visit:** Google only gives a website a sign-in pass for about an hour, and a new one needs a tap. So on each visit, the first tap or click anywhere on the site renews it and syncs (a Google window may flash open for a moment; it doesn't ask for the password again). After that, new progress uploads automatically a few seconds after each round. If you close that Google window, use **Sync now** instead.
- **Conflicts:** if the same lesson changed on two devices, the most recent change wins for that lesson.
- **Disconnect** stops syncing on that device. Progress stays in the browser and in Drive.
- To remove all synced progress, open drive.google.com → Settings (gear) → **Manage apps** → Huisje, Boompje, Beestje → **Delete hidden app data**.
- Changes in the Google Cloud console can take from a few minutes to a few hours to work.
