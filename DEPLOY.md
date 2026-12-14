# Deploying the YU Initiative website on Netlify

## 1. Deploy from GitHub (not drag-and-drop)
The staff-area lock is a Netlify edge function. Edge functions only run when the
site is deployed from Git or the Netlify CLI. A drag-and-drop deploy would leave
/manage unprotected.

1. Push this folder to your GitHub repository.
2. Netlify: Add new site > Import an existing project > GitHub > choose the repo.
3. Build command: leave empty. Publish directory: `.` (already set in netlify.toml).
4. Site name: e.g. `yuinitiative`, so the site lives at https://yuinitiative.netlify.app

## 2. Set the staff username and password
Netlify: Site configuration > Environment variables > Add a variable
- `ADMIN_USER`      e.g. `yuadmin`
- `ADMIN_PASSWORD`  a long password (12+ characters, not used anywhere else)

Then trigger a new deploy (Deploys > Trigger deploy) so the function picks them up.

## 3. Using the staff area
Go to https://yuinitiative.netlify.app/manage
The browser asks for the username and password before anything loads.
The public website has no link to this page.

To change the password later: edit ADMIN_PASSWORD in Netlify and redeploy.

## 4. Collecting form submissions (Netlify Forms)
All forms (registration, volunteer, partnership, support, contact, newsletter) post to Netlify Forms.
1. Netlify: Forms > Enable form detection, then redeploy once.
2. After the deploy, Forms lists six forms: registration, volunteer, partnership, support, contact, newsletter.
3. Email alerts: Site configuration > Notifications > Emails and webhooks > Form submission notifications.
4. Download entries: open a form > Download as CSV.
Spam: each form has a hidden trap field; Netlify also filters spam automatically.

If you connect a custom domain (e.g. yuinitiative.org), add it to SITE_HOSTS near the top of the
script in index.html, otherwise forms on that domain only save in the visitor's browser.
