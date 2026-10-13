# Sunsea Mobile App — Requirements & Gap Analysis

**Date:** 2026-10-08
**Scope of this document:** What exists today across `backend/`, `frontend/`, and `sunsea_mobile/`, and exactly what still needs to be built — on the backend and in the Flutter app — to make the mobile app production-ready.

---

## 1. System Overview

| Layer | Stack | Status |
|---|---|---|
| `backend/` | Node.js + Express 5 + TypeScript + Prisma (PostgreSQL) + Socket.IO | Mature, full ERP backend (~70+ DB models, 50+ route modules) |
| `frontend/` | React 19 + TypeScript + Vite, Redux Toolkit + TanStack Query, Socket.IO client | Mature, full-featured web client mirroring the entire backend |
| `sunsea_mobile/` | Flutter (Dart) | Early scaffold — UI mockup for a narrow "field sales rep" app, mostly **not wired to real data** |

The backend is a complete plastics-manufacturing ERP: masters, inventory, production planning, sales (quotation → order → invoice → dispatch → returns), purchasing, full double-entry accounting, payroll/HR, and delivery-route planning.

The mobile app's apparent purpose is different and narrower: a **field sales rep companion app** — view assigned customers, see cash-in-hand, record collections, mark "not paid" follow-ups. It is **not** meant to replicate the whole ERP (production, accounting, payroll, etc. have no mobile use case today).

---

## 2. Current State of `sunsea_mobile`

### Working (hits real backend)
- `POST /auth/login` — login, with client-side role gate (only "Sales Representative"-type roles allowed in)
- `GET /employees/me` — profile data (with fallback to `/profile`, then a hardcoded stub)

### Broken — calling endpoints that don't exist in the backend
- `GET /sales-reps/my-customers` → 404 (no `sales-reps` module exists in `backend/src`). Falls back to hardcoded sample data (`CustomerModel.sanjayAssignedCustomers`).
- `GET /sales-reps/:repId/in-hand-balance` (repId hardcoded to a sample UUID) → 404. Falls back to hardcoded `InHandBalanceModel.sanjayDefault`.

### UI-complete but not persisting anything
- Record Collection (bottom sheet on Customer Details) — shows a success dialog, **no API call**
- Customer Not Paid / follow-up (reason, date, remarks) — **no API call**
- Forgot Password — fake `Future.delayed`, **no API call**
- Collection Summary (daily/weekly/monthly charts) — 100% hardcoded numbers

### Infrastructure gaps
- No token persistence (`shared_preferences` / secure storage) — every app restart forces re-login
- No `.env` / `--dart-define` config — API host/port is a hardcoded LAN IP in `ApiConstants`, must be hand-edited per developer machine
- No state management package (Provider/Riverpod/Bloc) — only ad hoc `ChangeNotifier` on the login screen
- No Socket.IO client, no push notifications (FCM/APNs) — the app can't get realtime updates the way the web frontend does
- No offline support / local caching
- No permission (RBAC) system — only a single crude role string check, vs. the backend's granular `module.action` permission model

---

## 3. Backend Work Required (blocking — do this first)

The mobile app's core screens are built against an API that **does not exist**. Two options per item: build new endpoints, or rewire the app onto existing equivalents. Recommended approach noted.

| Needed capability | Mobile currently calls | Backend reality | Recommendation |
|---|---|---|---|
| List customers assigned to a sales rep | `GET /sales-reps/my-customers` | No such route. Closest: `/routes/rep/:id` (route/stop planning), `/customers` (generic list), `Customer` has no direct "assigned rep" field confirmed — needs checking/adding (e.g. `sourceEmployeeId` exists on `SalesOrder`, not `Customer`) | Add a real `GET /sales-reps/:id/customers` (or extend `/routes/rep/:id`) that returns customers tied to a rep via route assignment or a new `assignedRepId` field on `Customer` |
| Rep's in-hand cash balance | `GET /sales-reps/:repId/in-hand-balance` | No such route or model. Nothing tracks a rep's running cash-in-hand today | New feature: needs a ledger/model tracking cash collected minus cash remitted, scoped per employee |
| Record a payment collection in the field | None (not called) | Closest existing models: `SalesInvoicePayment`, `GrnInvoicePayment`, `Voucher` (receipt voucher) — none designed for ad-hoc field collection against a customer's running balance | New endpoint: `POST /sales-reps/collections` (or `POST /customers/:id/collections`) that creates a receipt-voucher-equivalent record, updates `Customer.outstandingAmount`, and updates the rep's in-hand balance |
| "Not paid" / follow-up logging | None (not called) | No equivalent model exists | New endpoint + model: `POST /customers/:id/follow-ups` (reason, next-visit date, remarks) |
| Password reset (OTP) | Fake delay only | Full OTP flow exists: `/auth/password-reset/send-otp`, `/verify-otp`, `/reset-otp` | Just wire the existing endpoints — no backend work needed |
| Token refresh for long-lived mobile sessions | Single `accessToken`, no refresh token | Login only returns one JWT + `accessTokenExpiresAt`, no refresh-token endpoint | Either accept re-login on expiry, or add a refresh-token flow (bigger change, affects web too) |
| Live location / route tracking | Not implemented | `/routes` module exists for route/stop planning (`PATCH /routes/stop/:id/status`) but no GPS-ping endpoint; frontend's "live sales map" is currently simulated, not real | If real GPS tracking is wanted, add a `POST /routes/rep/:id/location` ping endpoint + storage, and a read endpoint for the web map |
| Realtime updates on mobile | Not implemented | Backend broadcasts everything via Socket.IO (`customer:created`, `voucher:created`, etc.), open CORS (`origin: "*"`) | Mobile can reuse the same Socket.IO events once a client is added; consider scoping/rooms per rep instead of broadcasting everything to everyone |
| Push notifications (e.g. new customer assigned, follow-up due) | Not implemented | No FCM/APNs integration anywhere in backend | New: integrate Firebase Cloud Messaging, store device tokens per `Employee`/`User`, trigger sends on relevant events |

**Decision needed from the team:** is "sales rep collections" the permanent, intentional scope of the mobile app, or should it eventually grow toward other ERP modules (dispatch confirmation, stock check, approvals on the go, etc.)? This materially changes the backend roadmap below.

---

## 4. Mobile App Work Required

### 4.1 Foundation / infrastructure (do before more features)
- [ ] Add secure token storage (`flutter_secure_storage`) + auto re-login / "remember session" handling
- [ ] Add environment config via `--dart-define` or a `.env`-style config (no more hardcoded LAN IP in `ApiConstants`)
- [ ] Pick and adopt a state management approach (Riverpod or Bloc recommended over raw `ChangeNotifier` as screen count grows)
- [ ] Add proper error/loading/empty states consistently (currently falls back silently to mock data on API failure — fine for a demo, dangerous in production since a rep could act on stale fake numbers without knowing the backend call failed)
- [ ] Remove hardcoded login credentials (`sanjay` / `Sanjay@123`) and hardcoded rep ID before any real release

### 4.2 Core feature completion (depends on backend work in §3)
- [ ] Wire customer list to real assigned-customers endpoint once it exists
- [ ] Wire in-hand balance to real endpoint once it exists
- [ ] Wire "Record Collection" bottom sheet to a real create-collection API call, with success/error handling
- [ ] Wire "Not Paid / follow-up" form to a real API call
- [ ] Replace hardcoded Collection Summary charts with real aggregated data from backend
- [ ] Wire Forgot Password screen to the existing OTP backend flow (`send-otp` → `verify-otp` → `reset-otp`)
- [ ] Handle forced password change (`mustChangePw`) the way the web app does

### 4.3 Parity / nice-to-have features (only if scope expands beyond collections)
- [ ] Socket.IO client for realtime updates (new customer assigned, balance changed, etc.)
- [ ] Push notifications (FCM) for follow-up reminders / new assignments
- [ ] GPS location sharing if live rep tracking is wanted (matches the frontend's currently-simulated live sales map)
- [ ] Permission-aware UI if reps ever get varied permission sets instead of one fixed role
- [ ] Offline queueing for collections recorded with no signal (sync when back online)

---

## 5. Suggested Build Order

1. **Backend**: decide and build the missing endpoints in §3 (customers-by-rep, in-hand balance, record-collection, follow-up). This unblocks everything else.
2. **Mobile foundation**: token persistence, env config, remove hardcoded test data/IDs.
3. **Wire existing screens** to real data (customers, balance, collection, follow-up, forgot-password).
4. **Validate end-to-end** with a real rep account and real customers in a staging environment.
5. **Only then** consider realtime/push/offline/GPS — these are genuine new scope, not bug fixes.

---

## 6. Open Questions for Stakeholders
- Is the mobile app permanently scoped to "sales rep collections," or will it grow to cover dispatch confirmation, stock checks, approvals, etc.?
- Who owns/approves the new backend data model for "in-hand cash balance" and "field collections" — does it need to integrate with the existing accounting module (vouchers/ledgers) for audit consistency, or can it be a simpler standalone log?
- Is real GPS tracking of sales reps actually wanted (compliance/privacy implications), or should the live map stay simulated/manual check-in based?
- Push notifications: is there an existing Firebase project for this org, or does one need to be created?
