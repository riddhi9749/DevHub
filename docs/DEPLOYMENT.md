# Deployment guide

Order matters: **Atlas (database) → Render (API) → Vercel (frontend) → connect them**. Allow about 40 minutes the first time.

Before you start, push the project to GitHub (see the Git commands at the end of this file) and run `npm run check` inside `devhub-backend` on your computer.

## 1. MongoDB Atlas (database)

1. In Atlas, open your cluster, then **Database Access → Add New Database User**. Choose a new strong password (letters and numbers only avoids encoding problems) and the role **Read and write to any database**. Use a different password from the one you used while learning.
2. **Network Access → Add IP Address → Allow access from anywhere (`0.0.0.0/0`)**. Render's free plan has no fixed IP address, so this is required. Security comes from the database password.
3. **Database → Connect → Drivers** and copy the connection string. Edit it to include the database name and your password:
   `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/devhub?retryWrites=true&w=majority`
   If the password contains special characters such as `@`, `:` or `/`, replace each with its percent code (`@` becomes `%40`).
4. Optional: `npm run seed` on your computer, with this connection string in `.env`, adds sample data.

Indexes are created automatically the first time the API starts.

## 2. Render (backend)

1. Go to https://render.com, sign in with GitHub and choose **New → Blueprint**. Pick your repository. Render reads `render.yaml`.
   (Manual alternative: **New → Web Service**, root directory `devhub-backend`, build command `npm ci`, start command `npm start`, health check path `/api/health`.)
2. Fill in the variables Render asks for:
   - `MONGODB_URI`: the Atlas string from step 1
   - `CLIENT_ORIGIN`: put `https://placeholder.vercel.app` for now, you will change it in step 4
   - `GEMINI_API_KEY`: optional, enables the AI tools
   `JWT_SECRET` is generated for you.
3. Wait for the deploy to finish, then open `https://<your-service>.onrender.com/api/health`. You should see `{"status":"ok","database":"connected",...}`.

Notes about the free plan:
- The service **sleeps after 15 minutes without traffic**. The first request afterwards takes up to a minute. The app shows a "Waking up the server" message. A free uptime monitor that opens `/api/health` every 10 minutes keeps it awake.
- The disk is **temporary**: uploaded images (project thumbnails and profile pictures) are deleted whenever the service restarts or redeploys. Text data in Atlas is not affected. To keep images, add a Render Disk (paid), mount it at `/var/data`, and set `UPLOAD_DIR=/var/data/uploads`. For a portfolio demo you can accept this.

## 3. Vercel (frontend)

1. Open `frontend/js/config.js` and set `PRODUCTION_API_URL` to `https://<your-service>.onrender.com/api` (it must end with `/api`). Commit and push.
2. Go to https://vercel.com, **Add New → Project**, import the repository and set:
   - **Root Directory:** `frontend`
   - **Framework Preset:** Other
   - Build command and output directory: leave empty
3. Deploy. You get an address such as `https://devhub.vercel.app`.

## 4. Connect them

1. In Render, open the service → **Environment**, set `CLIENT_ORIGIN` to your Vercel address (no trailing slash). To also allow Vercel preview deployments use `https://devhub.vercel.app,*.vercel.app`. Save: Render redeploys.
2. Open your Vercel address, sign up, log in and try the checklist below.

## Checklist

- [ ] `/api/health` shows `ok` and `connected`
- [ ] Signup and login work, and a refresh keeps you logged in
- [ ] Creating a project works (images disappear after a restart on the free plan)
- [ ] Open the site in a private window with a second account: follow, message and notification bell work live
- [ ] Settings: theme, profile picture, password change
- [ ] AI Tools answer (needs `GEMINI_API_KEY`)
- [ ] `https://<your-vercel-address>/nothing` shows the 404 page

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Render logs show "Configuration problem" | The message names the missing variable. Add it in Render → Environment. |
| Browser console says "blocked by CORS policy" | `CLIENT_ORIGIN` does not match the address in the browser bar exactly (check `https`, spelling, no trailing slash). |
| "Can't reach the server" right after a break | The free service is waking up. Wait a minute and retry. |
| Render logs show "Could not connect to MongoDB" | Atlas Network Access must allow `0.0.0.0/0`, and the user and password in `MONGODB_URI` must be correct. |
| Chat shows offline, but everything else works | `PRODUCTION_API_URL` in `config.js` is wrong, or the service is asleep. |
| API errors show a "Reference" code | Search the Render logs for that `requestId`. |

## Git commands

```bash
git add .
git commit -m "chore: production-ready build"
git push origin main
```

Every push to `main` redeploys both Render and Vercel automatically.
