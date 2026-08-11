# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

SVL is a full-stack ERP/CRM system ("NexorCRM") for a packaging company: leads, deals, quotations,
requirements, production, stock/vendor management, HR (attendance, payroll, leave), invoicing/payments,
and separate portals for customers and vendors. It's a Spring Boot backend + React (Vite) frontend, both
nested one directory deeper than you'd expect: `backend/backend/` and `frontend/frontend/`.

## Commands

### Backend (`backend/backend/`, Java 21, Maven, Spring Boot 3.5, PostgreSQL)

Development is on Windows/PowerShell, so use the `.cmd` wrapper (`./mvnw` only works from the Bash tool):

```
.\mvnw.cmd spring-boot:run              # run the API (port 8082)
.\mvnw.cmd test                         # run all tests (only 3 test classes — it's fast)
.\mvnw.cmd test -Dtest=ClassName        # run a single test class
.\mvnw.cmd test -Dtest=ClassName#method # run a single test method
.\mvnw.cmd clean package                # build the jar (svlbackend.jar)
```

Config is `src/main/resources/application.properties`, driven by env vars (loaded via `spring-dotenv`
from a `.env` file — see `spring.config.import` for the search path). Key env vars: `DB_URL`,
`DB_USERNAME`, `FRONTEND_URL`, mail (`MAIL_*`), Meta Lead Ads tokens (`META_*`), JWT/auth cookie settings.
Several of these (`JWT_SECRET`, `META_PAGE_ACCESS_TOKEN`, `META_APP_SECRET`, `RECOVERY_SECRET_TOKEN`) have
real-looking values checked into `application.properties` as their fallback defaults rather than empty
placeholders — always set them explicitly via env rather than relying on those defaults.

### Schema changes (Flyway + `ddl-auto=validate`)

`spring.jpa.hibernate.ddl-auto=validate`, so Hibernate never creates or alters tables — **any entity
field you add must have a matching Flyway migration or the app fails to start** with a schema
validation error. This is the single most common way to break the backend.

Migrations live in `src/main/resources/db/migration/`, named `V<number>__description.sql`:
- Highest real number is currently `V269`; pick the next unused one (check the directory yourself —
  this number moves fast). Ignore `V999__add_owner_and_audit_fields_to_requirements.sql`
  — it's a sentinel parked at the top of the range, so don't treat 999 as "the latest" or number past it.
- `spring.flyway.out-of-order=true` and `validate-on-migrate=false` are set, so gaps and edits to
  already-applied files won't error — which also means a bad migration fails silently at the schema
  level and only surfaces later as a Hibernate validation error. Never reuse a number.
- Existing migrations lean on `ADD COLUMN IF NOT EXISTS` / idempotent DDL; follow that so re-runs against
  partially-migrated databases stay safe.

### Frontend (`frontend/frontend/`, React 19, Vite 7)

```
npm run dev       # start dev server on :5173 (strictPort — fails if taken, won't pick another)
npm run build     # production build
npm run preview   # preview a production build
```

`vite.config.mjs`'s dev-server `proxy` block only matters if the frontend calls a relative `/api` path —
but `utils/api.js` sets axios's `baseURL` to the **absolute** `VITE_API_URL` from `.env` when present,
which bypasses that proxy entirely (the browser calls that host directly; check Network tab request URLs,
not the proxy config, to know where dev traffic is actually going). Local `frontend/frontend/.env` toggles
between a commented-out `https://erp.svlpackaging.com` and an active `http://localhost:8082` — whichever is
uncommented decides whether `npm run dev` talks to your local backend or production. Vite only reads `.env`
at server startup, so changing it requires restarting `npm run dev`. `strictPort: true` on the dev server
means a stale process on 5173 causes a hard failure rather than a silent port bump.

No test runner or linter is configured in `package.json` — don't assume `npm test` or `npm run lint`
exist. There are no frontend tests at all, so verify UI changes by running the app.

## Architecture

### Backend structure

Standard layered Spring Boot app under `com.nexorcrm.backend`:
- `controller/` — ~100 REST controllers, one per domain area (Lead, Deal, Quotation, Requirement, Stock,
  Vendor, Payroll, Attendance, etc.)
- `service/` — business logic, one service per controller/domain
- `repo/` — Spring Data JPA repositories (note: the package is `repo`, not `repository` — a stray empty
  `repository/` package exists, don't create new files there)
- `entity/` — JPA entities
- `dto/` — request/response DTOs
- `config/`, `security/` — `SecurityConfig` (JWT, CORS, CSP) and `JwtFilter`
- `validation/`, `exception/`, `util/`

### Auth & authorization model

- Stateless JWT auth (access token + refresh token cookie), enforced via `JwtFilter` +
  `SecurityConfig.securityFilterChain`. CSRF is disabled (stateless API).
- Roles: `SUPER_ADMIN`, `ADMIN`, `MANAGER`, `TEAM_LEAD`, `EMPLOYEE`, `CUSTOMER`, `VENDOR`. Coarse-grained
  URL rules live in `SecurityConfig` (e.g. `/api/customer/**` → `CUSTOMER` only, `/api/superadmin/**` →
  `SUPER_ADMIN` only, `/api/admin/**` → `SUPER_ADMIN`/`ADMIN`); finer-grained checks use `@PreAuthorize`
  in controllers.
- On top of role-based URL security there's a separate **page-access permission system** (`UserGroup`,
  `RoleScopePagePermission`, `PageAccessController`) that gates which admin UI pages/menu items a user's
  group can see — this is a product feature, not a Spring Security mechanism. See
  `frontend/frontend/src/constants/pageAccess.js` (`PAGE_ACCESS_OPTIONS`, `ROUTE_ACCESS_RULES`) and
  `docs/new-page-checklist.txt` for the full "add a new admin page" checklist:
  1. Add the route in `frontend/frontend/src/adminPhpRoutes.js`
  2. Add a page key in `pageAccess.js` (`PAGE_ACCESS_OPTIONS`)
  3. Map the route to that key in `pageAccess.js` (`ROUTE_ACCESS_RULES`)
  4. Grant access to groups via the Group Access admin UI (`SUPER_ADMIN` bypasses this)
  5. If the page calls backend APIs, make sure those endpoints allow staff roles (not `CUSTOMER`-only)
     and add `@PreAuthorize` as needed.
- There's also a fully separate vendor auth flow (`VendorAuthController`, `/api/vendor-auth/**`,
  `VendorRefreshToken`) parallel to the staff/customer JWT flow.

### Deal lifecycle: status-driven workflow with round-robin assignment

The primary order pipeline (Lead → Deal → Design → Production → Delivery) is driven entirely by
`Deal.status` (a plain string, not an enum), orchestrated in `DealService`:
- `DealService.updateStatus()` (`/api/v1/deals/{id}/status`) is the hinge: when the new status matches a
  known stage name (`"Design"`, `"Design + Production"`, `"Production"`, `"Delivery"`), it calls a matching
  `assign*Request(sourceLeadId)` method (`assignDesignRequest`, `assignProductionRequest`,
  `assignDeliveryRequest`) that auto-assigns the deal to an `EMPLOYEE`, round-robin, from whichever
  `UserGroup` is configured for that status in the **Deal Flow** config (`DealFlowService`/
  `DealFlowController`, rules shaped `{status, handledByGroupId}`). The chosen assignee is written to a
  per-stage column on `Deal` (`designAssignedToUserId`, `productionAssignedToUserId`,
  `deliveryAssignedToUserId`) and "remembered" on `Lead` (`designOwnerId`, `productionOwnerId`,
  `deliveryOwnerId`) so the same person tends to stay assigned across a deal's lifecycle.
- Visibility is gated per stage by `canView*Request(actor, deal, visibleGroupIds)` methods: admins/managers
  see everything, other staff see a deal if their `UserGroup` has that stage's page-access key, if they're
  in the Deal Flow group for that status, or if they're the directly assigned `EMPLOYEE`. Edit permission
  (`canEditDeal`) follows the same shape, checked against all three `*AssignedToUserId` columns plus
  `ownerUserId`.
- Each stage has its own sub-status column (`designRequestStatus`, `productionWorkStatus`,
  `deliveryStatus` — also plain strings) that the assigned employee progresses independently of the
  top-level `Deal.status`. Follow this exact pattern (extra `*AssignedToUserId` + `*Status` columns on
  `Deal`, a matching `assign*Request` + `canView*Request` pair in `DealService`) if you add another stage —
  don't invent a new mechanism.

There is a **second, largely-parallel** order system — `SalesOrder` → `Job` → `JobTask`
(`ErpWorkflowController`, `/api/v1/erp/**`), auto-created once a `SalesOrder`'s advance payment clears 50%
(`LeadPaymentEntryService.verifyAndProcessMilestones`). It has its own task-based `DESIGN`/`PRINTING`
department tracking with assign/status/proof endpoints, but is far less wired into the frontend than the
Deal pipeline above (e.g. `AdminSalesOrderDashboard.jsx` fetches job/task data but doesn't render it) —
treat the Deal-based pipeline as the one actually in use, and check which system a given
lead/customer-facing feature is really reading from before extending either one.

### Frontend structure

- Entry: `src/main.jsx` → `src/App.jsx`, which builds routes largely from
  `src/adminPhpRoutes.js` — a big table of `{path, component}` entries (legacy `.php`-style paths kept
  for URL compatibility with the old app) mapped to lazy-loaded page components under
  `src/pages/admin/*Page.jsx`. Most admin pages are auto-lazy-loaded via
  `import.meta.glob("./pages/admin/*Page.jsx")`; a handful of pages need eager/explicit lazy imports
  (see `explicitLazyComponents` in `App.jsx`) — follow that pattern if a new page isn't picking up
  automatically.
- Distinct route trees/layouts per audience: `AdminLayout` (staff, behind `ProtectedRoute`),
  `CustomerLayout` (customer portal), `VendorLayout` (behind `VendorProtectedRoute`), plus public pages
  (`pages/public/`, login/activation pages).
- The staff/customer login page actually routed at `/login` is `pages/common/LoginPage.jsx` (styled via
  `assets/css/LoginAuth.css`). `pages/admin/LoginPage.jsx`, `Login2Page.jsx`, and `Login3Page.jsx` are
  unused leftover template variants from the admin theme — don't edit those expecting it to affect the
  real login page.
- `src/context/AuthContext.jsx` owns the staff/customer session (decodes the JWT for role/user info,
  handles idle timeout via `useIdleTimer`). `src/context/PageAccessContext.jsx` owns the page-permission
  data described above.
- `src/utils/api.js` is the single Axios instance: attaches the bearer token, and on a 401 (excluding
  login/refresh calls themselves) transparently calls `/api/auth/refresh` once and retries the original
  request; only forces logout if the refresh itself comes back 401/403. New API calls should go through
  this instance (directly or via the `src/api/*Api.js` / `src/services/*Service.js` wrapper modules —
  both patterns exist in the codebase; follow whichever one the domain already uses).
- TanStack React Query is installed and wired up (`src/providers/QueryProvider.jsx`) but only adopted in
  ~a dozen pages (dashboards, call/attendance pages); the other ~300 admin pages fetch with bare
  `useEffect` + axios. Both are current — match the page you're editing rather than converting it.
- CSS is largely hand-written per-feature stylesheets under `src/assets/css/` and colocated
  `ComponentName.css` files next to components (e.g. `components/admin/*.css`), not a utility framework.

### Cross-cutting notes

- Frontend and backend are separate origins (`5173` / `8082` locally); see the Frontend commands section
  above for how dev traffic actually gets routed between them. CORS and the CSP `frame-ancestors`
  directive in `SecurityConfig` govern production and must stay in sync with `FRONTEND_URL` if it changes.
- Backend test coverage is minimal — three classes (`BackendApplicationTests`,
  `BranchWorkflowConfigServiceTest`, `UserPermissionScopeTest`). A green `test` run says almost nothing
  about a change; exercise the affected endpoint or page directly.
- File uploads are served from `/uploads/**` (also proxied at `/api/uploads/**`), permitted without auth
  at the Spring Security layer — treat anything under `app.upload-dir` as effectively public.
- The repo root and `frontend/frontend/` hold a lot of non-build clutter: one-off scripts
  (`Inspect*.java`, `Verify*.java`, `*.class`, `frontend/frontend/fix*.js`), captured logs
  (`backend-run.log`, `frontend-dev.log`), and `restore-points/` and `copied-live/` snapshot directories.
  None of it is part of the build — don't treat any of it as a reference implementation, and prefer the
  live source over anything in `copied-live/` or `restore-points/`, which are stale copies.
- `docs/superpowers/plans/` and `docs/superpowers/specs/` hold dated design docs for past features (e.g.
  lead bulk import, quotation post-approval flow) — useful background if you're touching one of those
  areas, but not a source of truth for current behavior; check the live code first.
- Live domain is `https://erp.svlpackaging.com`, and it's already the fallback default in code (backend
  `application.properties`'s `app.frontend.url`, frontend `utils/api.js`'s axios `baseURL`) — a fresh
  build with no env vars set still points at production, not localhost. Root `.gitignore` has a `.env.*`
  wildcard, so **any** dotfile named `.env.<something>` is excluded from git, including
  `frontend/frontend/.env.production` (real, has the intentional prod `VITE_API_URL`) — if you add another
  checked-in env template, name it without a leading `.env.` prefix (e.g. this repo's
  `backend/backend/env.production.example`) or it silently won't be committed. Backend `.env` and frontend
  `.env` (no suffix) are local-dev-only and never leave the machine that made them — editing them has zero
  effect on any deployed server.
