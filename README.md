# WorkSync 

A full-stack MERN app: role-based project and task management, dependency-aware Kanban boards, analytics, and two Groq-powered AI features. Includes light and dark mode.


 ## Live Demo

- **Frontend:** [https://worksync-frontend-nine.vercel.app/](https://worksync-frontend-nine.vercel.app/)
- **API Health Check:** [https://worksync-api.vercel.app/api/health](https://worksync-api.vercel.app/api/health)


**Stack:** React 18, React Router 6, Redux Toolkit, Recharts, Vite | Express 4, MongoDB (Mongoose), JWT, Zod | Groq (free tier) for AI.

## Quick start

Requirements: Node 18+ and a MongoDB instance (local, or a free Atlas cluster).

```bash
npm run install:all
cp backend/.env.example backend/.env      # then edit MONGODB_URI, JWT_SECRET, GROQ_API_KEY
npm run seed                              # synthetic demo data (wipes the DB it points to)
npm run dev                               # API (5000) + web (5173) together
# or separately: npm run dev:api   and   npm run dev:web
```

Get a free Groq key at https://console.groq.com. It lives only in `backend/.env` (git-ignored) and is never sent to the browser. Without a key the app still works fully; AI endpoints report "not configured" and the insights page falls back to a computed summary.

**Demo logins** (password `Password@123`): `manager@worksync.dev`, `manager2@worksync.dev`, `rahul@worksync.dev`, `priya@worksync.dev`, `vikram@worksync.dev`, `sneha@worksync.dev`, `karan@worksync.dev`, `meera@worksync.dev`. The login page has one-click fill buttons.

## Feature checklist

| Area | Implemented |
|---|---|
| Auth | Login / Register open as a dialog over the landing page (`/?auth=login`), plus standalone `/login` and `/register` pages; register (manager / member), shared login, JWT, persistent login, protected + role-based routes and redirects |
| Manager dashboard | Active projects, unique members, pending, overdue; recent activity, upcoming deadlines, project progress, workload, completion stats (all computed from DB) |
| Projects | Cards with manager, members, dates, status, progress; debounced search, sort, filter by status/manager; state in URL and restored on refresh; grid/list view |
| Project form | Required-field validation, deadline >= start, no duplicate members, cannot remove members with open tasks, archived = read-only |
| Project details | Overview, Tasks (Kanban + list + filters), Members, Activity tabs (tab and filters in URL) |
| Tasks | Priority, status, due date, hours, assignee (must be in project), subtasks, dependencies |
| Kanban | Drag and drop, keyboard/touch-friendly "Move to" menu, live announcements, optimistic update with rollback and error toast, URL-persisted filters |
| Rules (server-enforced) | Flow To Do > In Progress > In Review > Completed; only manager approves; send-back needs a review comment; subtasks complete before review; dependencies complete before start; self/indirect cycle prevention; same-project dependencies; completed tasks read-only |
| Comments | Add, edit own, delete own, live via 8s polling plus optimistic add; review feedback highlighted |
| Member dashboard | Assigned, completed, pending, overdue, blocked; deadlines, tasks by project, activity, completion stats |
| Analytics | 5 charts + KPI cards with previous-period change; filter by project and date range (presets or custom) |
| AI Insights (manager) | Questions about real data; stats computed in code; project scope selector; advisory only |
| AI Task Assistant (member) | Plan, suggested subtasks, challenges, tests; select/edit; saved only after confirmation; duplicates skipped |
| Profile | Edit name, photo, bio, designation, skills; shows projects and stats |
| Team | Team page with search, member detail pages, per-member stats, add/remove members from the Members tab |
| Tasks | Sidebar Tasks / My Tasks page with filters, sorting and pagination |
| AI chat history | Manager AI chats are saved in localStorage (per account), survive page changes and refreshes, and can be selected, deleted or exported to CSV |
| Notifications | Real-time (Server-Sent Events) with unread badge; assignments, reviews, comments, members, archive, unblocked tasks, due-soon and overdue reminders |
| Bonus | Dark mode (system default, remembered) |

See `CHECKLIST.md` for a requirement-by-requirement status.

## Architecture

```
backend/src
  config/       env + db
  models/       User, Project, Task (subtasks embedded), Comment, Activity
  middleware/   auth (JWT, role guard), validate (Zod), error handler
  services/     taskRules (pure rules), access (resource-level auth), taskView, stats, groq client
  controllers/  auth, user, project, task, comment, dashboard, analytics, insights
  routes/       single route table with role guards + rate limiters
  seed.js       synthetic data
backend/tests   unit tests for business rules (npm test)
frontend/src
  app/ features/(auth|projects|tasks|ui) components/ hooks/ pages/ services/ utils/
```

- **Redux Toolkit** holds auth, UI (theme, toasts), the project list/detail and the task board/detail. Board moves are optimistic in the reducer (`pending` stores the previous status, `rejected` restores it).
- **Performance:** route-level `React.lazy`, vendor/chart chunks, debounced search, `React.memo` on cards, stale-response guards on fetches, aggregated stats queries.
- **Accessibility:** skip link, labelled controls, focus-trapped dialogs, `aria-live` announcements, tab semantics, reduced-motion support, AA-minded colour tokens in both themes.

## Security and AI notes

- Every mutation is authorised on the server: role guards, project ownership/membership checks, assignee checks, archived/completed read-only checks, compare-and-set status updates.
- Helmet, CORS allow-list, request size limits, global + auth + AI rate limiting (per user).
- **AI privacy:** the insights prompt contains aggregate numbers and project/task titles; team member names are replaced by `Member-N` labels and mapped back after the response. The task assistant sends only title, description, priority, hours and existing subtask titles. No emails or ids of people are sent.
- **AI safety:** the LLM output is advisory text; task plans are validated with Zod, trimmed and de-duplicated before display, and are saved only on explicit confirmation. Provider errors (429, timeouts, invalid JSON) map to friendly errors; core features never depend on AI.

## Assumptions

- "Active projects" counts non-archived projects that are not yet Completed. Dashboard counts exclude archived projects.
- A member can be removed from a project once they have no non-completed tasks (completed tasks are read-only and cannot be reassigned).
- Subtasks are editable while a task is To Do or In Progress; they lock in review and when completed.
- Comments stay open on completed tasks, but are read-only in archived projects. A manager can restore an archived project.
- Managers may also move a task backwards (To Do from In Progress/In Review) with a required reason. Set `STRICT_WORKFLOW=true` to enforce only the original transitions.
- Dates: new or changed project start/deadline and task due dates cannot be in the past; task due dates must fall inside the project window.
- Profile pictures are set from an image URL (http/https) and saved to the account.
- Notifications use Server-Sent Events over `fetch` (the JWT stays in a header, not the URL). If the connection drops it reconnects with back-off and re-syncs. Notifications are kept for 60 days. Due-soon / overdue reminders run every 30 minutes on the server.

- AI chat history lives only in the browser (key `ws-ai-chats:v1:<userId>`), up to 50 chats of 200 messages each. It is kept after logout so it is there when you return; use Delete to remove it. CSV cells that start with `=`, `+` or `@` are prefixed with a quote so spreadsheets cannot run them as formulas.

## Troubleshooting

- **`Cannot reach the API on port 5000`** (or `ECONNREFUSED`) in the Vite terminal means the API process is not running. Use `npm run dev` from the project root to start both. If MongoDB is down the API now stays up and answers 503 "database is not connected" while it keeps retrying; look for `MongoDB connected` in the API terminal.
- **`ECONNRESET` on `/api/notifications/stream`** happens when the live stream is cut (backend restart, tab closed). The app reconnects by itself. The API now closes streams cleanly on restart and uses a longer keep-alive, and the dev proxy only prints one short warning when the API is really down.
- **`Application Control policy has blocked ... rollup`** (Windows): `frontend/package.json` already maps `rollup` to the pure-JS build (`@rollup/wasm-node`). Delete `node_modules` and `package-lock.json`, then `npm install`.

## Deploy

See **[DEPLOYMENT.md](DEPLOYMENT.md)** for deploying the frontend and the API as two separate Vercel projects, with every environment variable explained.

## Tests

| Command | What it checks |
|---|---|
| `npm test` | Unit tests for the business rules (cycles, transitions, dates, progress) |
| `npm run test:e2e` | 28 API steps against a real database: roles, workflow, dependencies, archive, analytics, notifications and both AI features (Groq mocked). Needs MongoDB; uses a DB whose name ends in `_test` |
| `npm --prefix backend run test:serverless` | Boots the API through the Vercel handler: cold start, reused DB connection, CORS, cron secret, polling support |
| `npm --prefix frontend run test:ui` | DOM tests: logout redirect, searchable dropdown, AI page layout, debounce, Kanban rollback, URL-restored filters |

## Scripts

`npm run seed` | `npm run dev:api` | `npm run dev:web` | `npm test` | `npm run build`
