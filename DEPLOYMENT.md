# Deploying WorkSync on Vercel (frontend and backend as two separate projects)

```
Browser ──> Vercel project "worksync-web"  (Root Directory: frontend)   static React app
   │
   └──────> Vercel project "worksync-api"  (Root Directory: backend)    Express as a serverless function
                         │
                         └──> MongoDB Atlas (free M0 cluster)
```

The two projects are deployed independently and only talk over HTTPS, so each has its own environment variables.

## 0. Before you start
- Push the project to GitHub. `.env` files are git-ignored. Never commit real secrets.
- Accounts: Vercel, MongoDB Atlas, Groq (free keys at https://console.groq.com).

## 1. MongoDB Atlas
1. Create a free **M0** cluster.
2. **Database Access** > add a user with a password (use letters and numbers to avoid URL-encoding trouble).
3. **Network Access** > **Add IP Address** > `0.0.0.0/0` (Vercel functions have no fixed IP).
4. **Connect** > Drivers > copy the string and add the database name:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/worksync?retryWrites=true&w=majority`

## 2. Generate two secrets
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # run twice: JWT_SECRET, CRON_SECRET
```

## 3. Deploy the API (project 1)
Vercel > **Add New > Project** > import the repo, then:

| Setting | Value |
|---|---|
| Root Directory | `backend` |
| Framework Preset | Other |
| Build / Output / Install commands | leave empty (defaults) |

**Environment Variables** (Settings > Environment Variables, tick Production + Preview):

| Name | Value |
|---|---|
| `MONGODB_URI` | the Atlas string from step 1 |
| `JWT_SECRET` | first generated secret |
| `JWT_EXPIRES_IN` | `7d` |
| `CLIENT_URL` | `http://localhost:5173` for now (you change it in step 5) |
| `GROQ_API_KEY` | your Groq key |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` |
| `CRON_SECRET` | second generated secret |
| `STRICT_WORKFLOW` | optional: `true` to enforce only the original status transitions |

Do **not** set `PORT` or `NODE_ENV` (Vercel does it). Deploy, then open
`https://<your-api>.vercel.app/api/health`. You should see `{"ok":true,"db":true,"ai":true}`.

## 4. Deploy the web app (project 2)
**Add New > Project** > same repo, then:

| Setting | Value |
|---|---|
| Root Directory | `frontend` |
| Framework Preset | Vite (detected) |
| Build Command / Output | `npm run build` / `dist` (defaults) |

**Environment Variables:**

| Name | Value |
|---|---|
| `VITE_API_URL` | `https://<your-api>.vercel.app/api` (must end with `/api`) |
| `VITE_REALTIME` | `poll` |

These are baked in at build time: **after changing them you must redeploy**. `frontend/vercel.json` already makes page refreshes on routes like `/projects/123` work.

## 5. Connect them (CORS)
1. Copy the web URL, e.g. `https://worksync-web.vercel.app`.
2. In the **API** project set `CLIENT_URL` to
   `https://worksync-web.vercel.app,https://*.vercel.app`
   (comma separated, no trailing slash; the second entry also allows preview deployments. Remove it if you want production only).
3. **Redeploy the API** (Deployments > ... > Redeploy). Env changes only apply to new deployments.

## 6. Demo data (optional)
`npm run seed` **wipes** the database it points at, so use a database you can lose. From your computer:
```bash
cd backend
# macOS / Linux / Git Bash
MONGODB_URI="mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/worksync" npm run seed
# PowerShell
$env:MONGODB_URI="mongodb+srv://..."; npm run seed
```
Logins (password `Password@123`): `manager@worksync.dev`, `rahul@worksync.dev`.

## 7. Check it works
- `/api/health` shows `db: true`.
- Open the web URL, log in, create a project. If you see a CORS error in the browser console, revisit step 5.
- Open the app in two browsers (manager + member), assign a task: the member gets a notification within about 15 seconds.
- AI Insights answers (needs `GROQ_API_KEY`).

## 8. What is different on Vercel (read before presenting)
| Topic | Behaviour |
|---|---|
| Live notifications | Serverless functions cannot keep a connection open, so the app **checks for new notifications every 15 seconds** instead of instant push. The API tells the app this itself (HTTP 501) and it switches over automatically. |
| Reminders ("due soon" / "overdue") | Run by **Vercel Cron once a day at 06:00 UTC** (`backend/vercel.json`). The Hobby plan allows only daily cron jobs. On Pro you can use `*/30 * * * *`. |
| Cold starts | The first request after idle can take a couple of seconds while the function wakes and connects to the database. |
| Rate limiting | Counters live in memory, so they apply per running instance (good enough for a demo, not a hard global limit). |
| AI time limit | AI requests get up to 30 seconds (`maxDuration`). |

## 9. Troubleshooting
| Symptom | Fix |
|---|---|
| Browser: "blocked by CORS policy" | `CLIENT_URL` must contain the exact web URL (https, no trailing slash). Redeploy the API after editing. |
| Login works locally but every request fails on Vercel | `VITE_API_URL` missing or not ending in `/api`. Fix it and **redeploy the web project**. |
| API returns 503 "database is not connected" | Wrong `MONGODB_URI`, wrong password, or Atlas Network Access does not allow `0.0.0.0/0`. Check the function logs (Deployments > Functions/Logs). |
| 404 when refreshing a page | `frontend/vercel.json` is missing, or Root Directory is not `frontend`. |
| `/api/cron/reminders` returns 401/503 | `CRON_SECRET` not set in the API project (Vercel sends it automatically once it exists). |
| AI shows "not configured" or "rate limited" | Set/fix `GROQ_API_KEY`; the rest of the app keeps working without it. |
| Preview deployment cannot log in | Add `https://*.vercel.app` to `CLIENT_URL`, or set the preview's own `VITE_API_URL`. |

## 10. Environment variable reference
| Variable | Where | Required | Purpose |
|---|---|---|---|
| `MONGODB_URI` | API | yes | Database connection |
| `JWT_SECRET` | API | yes (production refuses to start without it) | Signs login tokens |
| `JWT_EXPIRES_IN` | API | no (`7d`) | Token lifetime |
| `CLIENT_URL` | API | yes | Allowed web origin(s) for CORS |
| `GROQ_API_KEY` | API | for AI | Groq key (never sent to the browser) |
| `GROQ_MODEL` | API | no | Model name |
| `CRON_SECRET` | API | for reminders | Protects the cron endpoint |
| `STRICT_WORKFLOW` | API | no | `true` = original transitions only |
| `VITE_API_URL` | Web (build time) | yes on Vercel | API address ending in `/api` |
| `VITE_REALTIME` | Web (build time) | recommended `poll` | Use polling for notifications |

Local development needs none of the `VITE_` variables (Vite proxies `/api` to port 5000) and uses `backend/.env` (see `backend/.env.example`).

## Tests that cover this setup
```bash
MONGODB_URI=mongodb://127.0.0.1:27017/worksync_test npm --prefix backend run test:serverless   # runs the API exactly as the Vercel handler
npm --prefix frontend run test:ui                                                                # includes the polling fallback
```
