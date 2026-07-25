# Plan: Improve `CLAUDE.md`

## Context

A root `CLAUDE.md` already exists at `C:\Users\asus\OneDrive\Desktop\MedPing\CLAUDE.md`, and a local companion lives at `medping/CLAUDE.md`. Together they cover commands, multi-tenancy, the reminder system, the auth model, the API surface, validation, and known gaps. The `/init` slash command asks me to either create a new one or **suggest improvements** to what is there.

After reading the existing root file against the actual code, the existing document is largely accurate but it has drifted from several recent additions the codebase has gained. The fix is targeted edits to the root `CLAUDE.md` only — I will not create a second file. The companion `medping/CLAUDE.md` already references the root as canonical and is not in scope for this round.

## Gaps found by reading the code

1. **`lib/with-clinic.ts` is missing from the architecture section.** This is a major new abstraction: `withClinic(handler, { body?: ZodSchema })` replaces the manual `let clinic = null; try { clinic = await getCurrentClinic(); if (!clinic) return 401; }` dance in every protected route handler. `getValidatedBody<T>(request)` retrieves the parsed Zod result. Used by 11 API routes today (appointments, dashboard, doctors, patients, settings, usage, etc.) and is now the canonical way to write a protected route.

2. **Double-submit CSRF protection is missing from the security section.** Beyond the Origin/Sec-Fetch-Site check that `middleware.ts` already does, the app now has its own `lib/csrf.ts` (HMAC-signed tokens, timing-safe compare) and a `GET /api/csrf` endpoint that issues tokens via a non-HttpOnly cookie. The header is `x-csrf-token`. This is the second defense layer — clients must call `/api/csrf` first, then send the same token in the header on mutating requests.

3. **`lib/events.ts` is missing from the architecture section.** A structured event bus with typed event names (`appointment.created`, `reminder.sent`, `subscription.upgraded`, etc.). The in-process listener logs to `console` in dev/prod and is the foundation for Sentry breadcrumbs / warehouse ingestion. Currently 16 event types are emitted from `lib/reminders.ts`, the appointment create flow, and elsewhere.

4. **Sentry is configured but undocumented.** Three config files exist at the project root (`sentry.client.config.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`). The "Known Gaps" section lists a TODO for Sentry integration; the configs suggest that work is in flight but not yet wired into the deps.

5. **Public availability endpoint is undocumented.** `app/api/public/availability/route.ts` is a separate public endpoint that returns `bookedSlots` for a doctor on a date — it is consumed by the booking UI to grey out slots but is missing from the API endpoints list.

6. **Subscription plan numbers and enforcement state are out of date.** The "Subscription Plans" section says "STARTER ($19/mo, 500 appts, 3 doctors)" and "Currently stored on `Clinic.subscriptionPlan` but enforcement is not fully implemented." Both are wrong against the current code: `lib/subscription.ts` defines `FREE = 50 appts/1 doctor`, `STARTER = 500 appts/3 doctors`, `PRO = unlimited` (the prices are not in code, only the limits). Enforcement is now wired into `/api/appointments` POST and `/api/public/book/[clinicSlug]` POST — the "should be added" line is stale.

7. **Stale tech-stack details.** The tech stack list omits Sentry, @supabase/supabase-js, and date-fns/date-fns-tz even though they appear in `package.json` dependencies.

8. **`hooks/` directory is empty** but the section "API Endpoints" still says hooks/ is in scope. (Already absent from the file I read — no fix needed; just verifying.)

9. **The `prisma/schema.prisma` enums are slightly different from the prose.** `AppointmentStatus` is `PENDING | CONFIRMED | RESCHEDULED | CANCELLED | COMPLETED | NO_SHOW` (RESCHEDULED position differs from the arrow flow shown), and the prose says `PENDING → CONFIRMED → COMPLETED | NO_SHOW | CANCELLED | RESCHEDULED` — fine as a flow description but worth a one-line clarification that the enum order in the file is the source of truth.

10. **AGENTS.md duplication.** The Next.js 16 warning lives in `medping/AGENTS.md`. The root `CLAUDE.md` repeats it almost verbatim. Not a defect — both are useful in their respective contexts — but worth noting that the root file is the canonical place, and `AGENTS.md` is the local reminder.

## Edits to apply to `C:\Users\asus\OneDrive\Desktop\MedPing\CLAUDE.md`

1. **Add a new subsection under "Security & Infrastructure"** titled "CSRF (double-submit)" describing `lib/csrf.ts` and `app/api/csrf/route.ts` — HMAC-signed token, `x-csrf-token` header, `medping-csrf` cookie, requires `NEXTAUTH_SECRET >= 32 chars`. Note that this is layered on top of the existing middleware checks.

2. **Add a "Route handler wrapper" subsection** under "Architecture" (or under the Auth subsection) describing `withClinic()` from `lib/with-clinic.ts`:
   - `withClinic(handler, { body?: ZodSchema })` — resolves the clinic (cached), returns 401 if unauthenticated, runs the handler with `{ clinic, params, route }`, wraps thrown errors via `createErrorResponse` with the clinic id baked in, optionally validates the JSON body and enforces `Content-Type: application/json`.
   - `getValidatedBody<T>(request)` — retrieves the Zod-parsed body the wrapper stashed on the request.
   - The multi-tenant filter rule applies as before: every Prisma query in the handler must include `clinicId: clinic.id`.

3. **Add a one-line mention of the `events.ts` structured event bus** under "Architecture" — fixed-shape `AppEvent` union, in-process listener, no PII, intended substrate for Sentry/warehouse ingestion.

4. **Add a one-line mention of Sentry configs** (3 files at `medping/` root) to the "Tech Stack" or to the "Known Gaps" section. Move the "Sentry TODO" line from Known Gaps into the active tech-stack listing since the configs exist.

5. **Add `GET /api/public/availability` to the "Other API Endpoints" list** with the parameters (`?doctorId=&date=`).

6. **Update "Subscription Plans" section:**
   - Replace prices (which are not in code) with the actual limits: `FREE = 50 appts/mo, 1 doctor`, `STARTER = 500 appts/mo, 3 doctors`, `PRO = unlimited`.
   - Update enforcement line: "Enforced in `/api/doctors` POST, `/api/appointments` POST, and `/api/public/book/[clinicSlug]` POST."

7. **Add Sentry, @supabase/supabase-js, date-fns, date-fns-tz to the Tech Stack list** to match `package.json`.

8. **Add `lib/events.ts` to the "Components"-style source map** (or whichever section lists the lib files). The current "External Integrations" section already lists the service clients; `events.ts` is in a different category.

9. **No changes** to the multi-tenant filter rule, the reminder system explanation, the auth flow, the cron endpoint, or the public booking flow — those are still accurate.

## Critical files

- `C:\Users\asus\OneDrive\Desktop\MedPing\CLAUDE.md` — the only file to edit.
- Read-only references (not edited, used for verification):
  - `medping/lib/with-clinic.ts`, `medping/lib/csrf.ts`, `medping/lib/events.ts`
  - `medping/app/api/csrf/route.ts`, `medping/app/api/public/availability/route.ts`
  - `medping/sentry.client.config.ts`, `medping/sentry.server.config.ts`, `medping/sentry.edge.config.ts`
  - `medping/lib/subscription.ts`, `medping/prisma/schema.prisma`, `medping/middleware.ts`
  - `medping/medping/CLAUDE.md` (companion — verify it still references the root as canonical after edits).

## What I will NOT change

- The companion `medping/CLAUDE.md` is already well-scoped to day-to-day work inside the app and explicitly defers to the root for project-wide architecture. Adding the new abstractions (withClinic, csrf, events) there too would be useful but is out of scope for this `/init` round.
- The "Critical: Next.js Version Warning" section is duplicated between root `CLAUDE.md` and `medping/AGENTS.md`. That duplication is intentional (different audiences) — leave it.
- The "Known Gaps" section is otherwise accurate and the Sentry TODO move (point 4 above) is the only change there.

## Verification

After applying the edits:
- Re-read the updated root `CLAUDE.md` end-to-end and confirm there are no contradictions with the actual code (`lib/subscription.ts`, `middleware.ts`, `app/api/csrf/route.ts`, `lib/with-clinic.ts`, `lib/events.ts`).
- Confirm the companion `medping/CLAUDE.md` still makes sense — it should, since it points to the root as canonical for architecture descriptions.
- No tests, no builds, no runtime checks needed — this is a documentation-only change.
