# WorkSync - final requirements checklist (strict)

How to read this: **Met** = implemented and verified (see "Evidence"). **Met*** = implemented, with a note you should know about.
**Deviation** = intentionally differs from the written requirement (and how to switch it off). Nothing in this list is marked Met unless it was checked.

Evidence key: **E2E** = `npm run test:e2e` (28 API steps against a real database, Groq mocked) | **UI** = `npm run test:ui` (7 DOM tests) | **Unit** = `npm test` (7 rule tests) | **Code** = implemented, reviewed in code, not automatically tested.

## User roles

### Project Manager
| Requirement | Status | Evidence |
|---|---|---|
| Create, edit and archive projects | Met | E2E |
| Add or remove team members (Members tab and edit form) | Met | E2E |
| Create and assign tasks | Met | E2E |
| Change task priorities and set dependencies | Met | E2E |
| Review completed work and approve tasks | Met | E2E |
| View project and team analytics (Analytics, Team, Members tab) | Met | E2E |
| Use AI Project Insights | Met* | E2E with mocked Groq. A live Groq call was not run (no API key here) |
| Manage only projects they own | Met | E2E (other manager gets 403 / empty results, incl. `?manager=` trick) |

### Team Member
| Requirement | Status | Evidence |
|---|---|---|
| View projects they belong to and their tasks | Met | E2E |
| Update status of their assigned tasks | Met | E2E |
| Comment on tasks in their projects | Met | E2E |
| Create and manage subtasks of their assigned tasks | Met | E2E |
| View personal work analytics (My Analytics page + dashboard) | Met | E2E (API), Code (page) |
| Use AI Task Assistant | Met* | E2E with mocked Groq (live Groq not run) |
| Cannot create/archive projects, add/remove members, assign tasks, or modify others' tasks (comments allowed) | Met | E2E (403s) |

## Pages
| Page / requirement | Status | Evidence |
|---|---|---|
| Landing: introduction, key features, Login and Register | Met* | Code. Login/Register open as a dialog (`/?auth=login`); `/login` and `/register` pages still exist. UI test covers the dialog and logout redirect |
| Register for Manager and Team Member; one common Login page | Met | E2E |
| Login: JWT, persistent login, protected routes, role-based redirect | Met | E2E (API), UI (redirects) |
| Role-based and resource-level authorization on the backend | Met | E2E |
| Manager dashboard: 4 cards, recent activity (10), upcoming deadlines, project progress, workload, completion stats, all from live data | Met* | E2E. Pending/overdue exclude archived projects (the spec is silent for managers) |
| Projects page: card fields (name, description, manager, members, dates, status, progress %) | Met | Code |
| Search, sort, filter by status, deadline and project manager; URL-restored on refresh | Met* | E2E (API), UI (URL restore). A manager only ever sees their own projects, so the manager filter has one choice for them |
| Statuses Active / Completed / Archived; progress = completed / total (0% when empty) | Met | E2E, Unit |
| Create / Edit project form with all fields | Met | Code |
| Validation: required fields, deadline >= start, no duplicate member, removal blocked while tasks are open, archived read-only | Met | E2E |
| Extra validation you asked for: no past dates, due date inside project window | Extended | E2E |
| Project details tabs: Overview (info, progress, task stats, upcoming deadlines), Tasks, Members, Activity | Met | E2E (API), Code (UI) |
| Tasks tab: Kanban, list view, search and filters | Met | Code, UI (filters/URL) |
| Members tab: info + assigned / completed / pending | Met | E2E |
| Activity tab: chronological events with actor and timestamp | Met | E2E |
| Task fields: title, description, assignee in project, priority, status, due date, hours, subtasks, dependencies | Met | E2E |
| Kanban: drag and drop | Met* | Code. The drag gesture itself is not automated; the keyboard/touch "Move to" menu uses the same code path |
| Kanban: accessible alternative, instant update, persisted, rollback + error on failure | Met | UI (rollback), E2E (persistence), Code (menu) |
| Kanban filters by priority, assignee, due date; restored on refresh | Met | E2E (API), Code |
| Members can move only their assigned tasks through permitted statuses | Met | E2E |
| Task details: info, assignee, priority, status, due date, subtasks, dependencies, comments, activity | Met | Code, E2E (API) |
| Subtasks: create/edit/delete/complete; % dynamic, 0% when none | Met | E2E |
| Dependencies: same project, no self, no indirect cycles, blocked cannot start, blocked visibly marked, backend validated | Met | E2E |
| Completion rules (To Do > In Progress > In Review; subtasks first; only manager completes; send-back needs comment; completed read-only) | Met | E2E |
| **Other status transitions are not permitted** | **Deviation** | Managers can also move a task back to To Do (needs a written reason), because you asked for it. Set `STRICT_WORKFLOW=true` in `backend/.env` to enforce only the original transitions. **Decide before delivery** |
| Comments: name, picture, text, timestamp; edit/delete own only | Met | E2E |
| Comments appear without a page refresh | Met* | Instant for the author; others see them within 5 seconds (polling) or immediately via live notification events. This is near-real-time, not websocket push |
| Member dashboard: 5 cards, deadlines, tasks by project, recent activity (10), personal stats; archived excluded | Met | E2E |
| Analytics (manager only): project completion %, status distribution, workload, overdue by project, completed over time | Met | E2E (API), Code (charts) |
| Analytics filters: project + date range; creation date for populations, completion timestamps for the trend; charts update live | Met | E2E |
| AI Insights: real data, stats computed in code, no invented entities, project selector, accessible projects only, never modifies data | Met* | E2E (mocked Groq; verified that member names, emails and ids are not sent) |
| AI Task Assistant: plan, subtasks, challenges, tests; select/edit; saved only after confirmation; no duplicates; saved subtasks appear immediately; output validated | Met* | E2E (mocked Groq: de-duplication, invalid/non-JSON/schema-bad output rejected, one retry, rate limit) |
| Profile: name, picture, email, bio, designation, skills; edit own; projects and task stats | Met | E2E |

## Important instructions
| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Error handling, debounced search, memoization, lazy loading | Met | UI (debounce), Code (React.memo / useMemo / useCallback, lazy routes and images). Searchable dropdowns for growing lists also debounce |
| 2 | Persistence, mobile friendly, accessibility, loading/empty/error states | Met* | Code. Responsive layout and accessibility are built in (labels, focus handling, live regions) but were not audited with a screen reader or on real devices |
| 3 | Optimistic updates with rollback, especially Kanban | Met | UI (Kanban), Code (subtasks, comments, notifications) |
| 4 | Role, ownership and business rules validated on the backend | Met | E2E |
| 5 | Code quality, reusable components, clean structure, Redux | Met | Code review, lint clean |
| 6 | Free LLM (Groq), key never on the frontend or in git, rate limits and bad output handled, core app works without AI, synthetic data, minimal personal data to the AI | Met* | E2E (mocked Groq). `.env` is git-ignored; no key is ever sent to the browser |
| Bonus | Dark mode | Met | Code |

## Deployment
The frontend and backend can be deployed independently on Vercel (see `DEPLOYMENT.md`). Evidence: serverless-handler test (8 checks), clean-install production build of the frontend. On Vercel, notifications refresh every 15 seconds instead of instant push, and reminders run once a day.

## Extras beyond the document
Tasks page, Team page with member details, Activity page with search/filters, real-time notifications (delete / clear read), AI chat history in the browser with per-question select, delete and CSV export, task delete, restore archived project, collapsible sidebar, login dialog on the landing page.

## What was NOT verified (be honest in your demo)
1. **Live Groq** responses: only a mocked Groq was used. Add `GROQ_API_KEY` and try both AI features once.
2. **Real MongoDB**: the API tests ran against FerretDB (a MongoDB-compatible server). Run `MONGODB_URI=mongodb://127.0.0.1:27017/worksync_test npm run test:e2e` against your local MongoDB to confirm (it refuses to run unless the database name ends in `_test`).
3. **Visual QA**: layout, spacing and responsiveness were checked through DOM structure and tests, not by eye in a browser.
4. **Drag-and-drop gesture** and screen-reader behaviour were not automated.
