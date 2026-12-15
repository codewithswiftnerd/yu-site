# YU Initiative website: going live on Netlify

## 1. Put the code on GitHub
Push everything in this folder to the root of your GitHub repo:
index.html, package.json, netlify.toml, DEPLOY.md, and the assets, manage and netlify folders.
Delete any old files in the repo that are not in this list.

## 2. Connect it on Netlify
Add new site > Import an existing project > GitHub > pick the repo.
Leave "Build command" empty and "Publish directory" as `.` (netlify.toml sets it). Deploy.
Do NOT use drag-and-drop: it skips the parts that save forms and lock the staff page.

## 3. Staff login (required)
Site configuration > Environment variables > add:
- ADMIN_USER = a username of your choice
- ADMIN_PASSWORD = a strong password
Then Deploys > Trigger deploy > Deploy site.

## 4. Email alerts (optional but recommended)
Forms > Enable form detection, then Deploys > Trigger deploy > Clear cache and deploy site.
Then Site configuration > Notifications > Form submission notifications > Email.
Every submission is copied to Netlify Forms, so alerts and CSV downloads work there too.

## The staff page
Open https://YOUR-SITE.netlify.app/manage and sign in on the staff sign-in page with ADMIN_USER and ADMIN_PASSWORD.
- Tick "Keep me signed in" to stay signed in for 30 days on that device; otherwise it lasts 12 hours. Use Sign out on shared computers.
- After 6 wrong passwords, sign-in is locked for 15 minutes from that connection.
- Changing ADMIN_PASSWORD in Netlify (and redeploying) signs everyone out.
- Every registration, volunteer, partnership, support, contact and newsletter form from every visitor shows here.
- Tap a box to switch lists, search, Copy for Excel (paste into Excel or Google Sheets), Clear this list.
- Publish a news update: it appears on the News page and homepage for everyone. Remove takes it down.
Data is stored in Netlify Blobs (built into Netlify, no extra account).

## Custom domain
yuinitiative.org and www.yuinitiative.org already work. For any other domain,
add it to the SITE_HOSTS line near the top of the script in index.html.
