# CGKC as a free web app (iPhone + Android, no app store, no fees)

> [!WARNING]
> **UNOFFICIAL – QUICK REFERENCE ONLY.** CGKC is not an official tool, technical order or approved weight and balance
> source, and it is not endorsed by the U.S. Air Force or any government agency. It is provided as is, with no warranty of any kind.
> Verify every result against the current technical orders. **Any decision made while using this app, and any consequence of it,
> is the sole responsibility of the user, not the app's creator.**

CGKC also runs as an installable web app. You put the files on a free website once,
send people the link, and they add it to their home screen. It then opens full-screen
with its own icon like a normal app and **works offline** (no signal needed after the first visit).

The files to upload are in **CGKC-web.zip** (the contents of the `www` folder).

---

## Step 1 – Put it online (pick one, all free)

**Already done:** this repository publishes itself to **https://jcooke365.github.io/CGKC/** using GitHub Pages.
Just send that link. The options below are only needed for hosting somewhere else.

### Option A: Netlify Drop (easiest, about 2 minutes, nothing to install)
1. On a computer, unzip **CGKC-web.zip** into a folder.
2. Go to **app.netlify.com/drop** and create a free account (sign in with email or Google).
   Without an account, the site is deleted after one hour.
3. Drag the unzipped folder onto the page.
4. You get a link like `https://random-name-123.netlify.app`.
   Optional: *Site configuration → Change site name* to get something like `https://cgkc-calc.netlify.app`.

### Option B: GitHub Pages
1. Create a free GitHub account and a new **public** repository (free Pages needs a public repository).
2. Upload the contents of CGKC-web.zip (index.html must be at the top level).
3. *Settings → Pages → Deploy from branch → main / root → Save*.
4. Link: `https://YOUR-NAME.github.io/REPO-NAME/`

### Option C: Cloudflare Pages
*Workers & Pages → Create → Pages → Upload assets*, then drag in the folder. Link: `https://NAME.pages.dev`

> **Note:** like any website, anyone who has the link can open the app and view its code (including the T.O. arm curves).
> The link isn't listed anywhere, but it isn't password-protected. Check with your unit that this is acceptable.

---

## Step 2 – Send the link. How people install it

**iPhone / iPad**
1. Open the link in **Safari**.
2. Tap the **Share** button (square with an up arrow).
3. Scroll down, tap **Add to Home Screen**, then **Add**.
4. Open CGKC from the home screen icon. The app also shows these instructions in a banner.

**Android**
1. Open the link in **Chrome**.
2. Tap **Install** in the banner (or ⋮ menu → *Install app* / *Add to Home screen*).

(Android users can also install the APK file instead; both versions are the same app.)

---

## Saving the PDF on a phone
Tap **PDF** and the phone's share sheet opens: choose **Save to Files**, Drive, Mail, Messages, AirDrop or **Print**.

## Good to know
* Entries are stored only on that phone. Nothing is sent anywhere.
* Open the app once with a connection after installing so it's saved for offline use.
* **Publishing an update:** change the files, open `sw.js`, raise the version
  (`cgkc-v3` → `cgkc-v4`), and upload the folder again to the same site.
  Phones pick up the new version the next time they open the app with a connection.
