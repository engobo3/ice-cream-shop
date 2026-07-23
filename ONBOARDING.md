# Ice Cream Shop — Onboarding Guide

Welcome! This document is written for someone who is learning web development and has just joined this project. It explains **what this app is**, **the tools it uses and why**, **how the code is organized**, and **how a single user action flows from a click all the way to the database**.

If anything here is unclear, that is a bug in this document — please update it.

---

## 1. What is this project?

This is a **point-of-sale (POS) and operations platform** for an ice cream shop located in Kinshasa, DRC. The UI is in French. It is used by four different kinds of people, and each one sees a different version of the app:

| Role | What they do in the app |
|------|--------------------------|
| **Customer** | Browse the menu, place an order, follow it on a public order board |
| **Employee** | Take orders at the register (POS), prepare them in the kitchen, clock in/out, receive deliveries |
| **Manager** | View dashboards, accounting, payroll, schedules, predictions, manage the warehouse |
| **Admin** | Manage stores, users, app settings |

There is no real money handling in code yet — payments today are recorded as `CASH` or `CARD` after the cashier confirms them in person.

> **Money rule:** All monetary amounts in the codebase are stored as **integers in cents** (so 12.50 USD is `1250`). This avoids floating-point bugs (e.g., `0.1 + 0.2 !== 0.3` in JavaScript).

---

## 2. The tech stack — and *why* each piece exists

If you are new to web development, the number of tools can feel overwhelming. Here is what each one does and why we picked it. You can ignore the rest and come back later.

### Frontend
- **[React 19](https://react.dev)** — a library for building UIs out of small reusable pieces called **components**. A component is just a function that returns HTML-like markup (JSX).
- **[TypeScript](https://www.typescriptlang.org)** — JavaScript with types. It tells you at *write time* if you are passing a number where a string is expected. It does not change what runs in the browser; it just catches bugs early.
- **[Vite](https://vitejs.dev)** — the dev server and build tool. When you save a file, Vite reloads only the part of the page that changed (this is called **HMR**, Hot Module Replacement). For production, Vite bundles everything into optimized files.
- **[React Router](https://reactrouter.com)** — handles which page to show based on the URL. `/menu` shows the menu, `/manager/dashboard` shows the dashboard, etc.

### Data & backend
- **[Firebase](https://firebase.google.com)** — Google's "backend in a box." We use three parts of it:
  - **Firestore** — a NoSQL database. Instead of tables and rows, you have **collections** (like folders) full of **documents** (like JSON files). Example: `flavors/abc123` is a document for one flavor.
  - **Firebase Auth** — handles user sign-up, sign-in, passwords, sessions.
  - **Cloud Functions** — server-side code that runs when something happens (e.g., when an order is created). Lives in [functions/](functions/).
- **[Zod](https://zod.dev)** — a validation library. We define what a `Flavor` looks like *once* (in [src/models](src/models)), and Zod both checks data at runtime and gives TypeScript types automatically. Schemas live in [src/models](src/models).

### Testing
- **[Vitest](https://vitest.dev)** — the test runner. Like Jest but built for Vite.
- **[React Testing Library](https://testing-library.com/docs/react-testing-library/intro/)** — lets us write tests that interact with components the way a user would (clicking, typing).
- **[Playwright](https://playwright.dev)** — end-to-end tests that drive a real browser.

### Tooling
- **ESLint** — catches style and bug-prone patterns ("this variable is unused", "missing dependency in useEffect").
- **html5-qrcode / react-qr-code** — QR codes for the customer-facing order board.

---

## 3. Quick start

```bash
# 1. install dependencies (only the first time, or after pulling new code that changed package.json)
npm install

# 2. set up Firebase config — copy the template and fill in real values
cp .env.example .env.local
# then edit .env.local with values from the Firebase Console
# (Project Settings → General → "Your apps")

# 3. run the app locally — opens at http://localhost:5173
npm run dev

# run the tests once
npm run test:run

# run the tests in watch mode (re-runs on save)
npm test

# check that TypeScript is happy
npm run typecheck

# check that ESLint is happy
npm run lint

# build for production
npm run build
```

If `npm run dev` throws `Missing required environment variable`, you skipped step 2 — copy [.env.example](.env.example) to `.env.local` and fill it in. `.env.local` is gitignored; never commit secrets.

---

## 4. Project structure — a tour of `src/`

```
src/
├── assets/          static images, icons (currently empty)
├── components/      reusable UI pieces (buttons, cards, modals, navbar, Toaster, ErrorBoundary)
├── context/         shared state available across the whole app (incl. ToastContext)
├── hooks/           reusable stateful logic — e.g., useCheckoutFlow, useShiftClose
├── layouts/         the "frame" around pages — different per role
├── models/          Zod schemas that define what our data looks like
├── pages/           one file per route (Home, POS, Admin, etc.)
├── services/        the code that talks to Firestore
├── styles/          CSS
├── test/            test setup, mocks, fixtures
└── utils/           small helpers
```

### Hooks vs. Services vs. Contexts — why three different things?

This trips up newcomers. The distinction:

- **Service** — *no React, no state*. A plain TypeScript module that talks to Firestore (`OrderService.createOrder(...)`). Same code works in a Node script or a test.
- **Context** — *React, shared state*. State that many components need (current user, cart, active sale, toast queue). One `useContext` per topic.
- **Hook** — *React, local-ish state with logic*. A reusable bundle of `useState` + callbacks for one screen's behavior. Example: [useCheckoutFlow](src/hooks/useCheckoutFlow.ts) owns the cart→tendered→change→processing state machine and calls `OrderService` underneath. A hook is "private state with public functions."

Rule of thumb: if a page's component file is getting big, look for state + callbacks that belong together — that's a hook. If two pages need the same state, that's a context.

### Components vs. Pages — what's the difference?

- A **page** is a whole screen the user navigates to. It owns the URL. Example: [src/pages/POS.tsx](src/pages/POS.tsx) is the cashier's checkout screen at `/employee/pos`.
- A **component** is a small reusable piece that lives *inside* a page. Example: [src/components/FlavorCard.tsx](src/components/FlavorCard.tsx) is one card showing one flavor — the menu page renders many of them in a grid.

A good rule of thumb: if you find yourself copy-pasting JSX between two pages, that's a sign it should be a component.

### Services — why a separate layer?

A **service** is a plain TypeScript module (no React) that handles one domain. For example, [src/services/OrderService.ts](src/services/OrderService.ts) knows how to create orders, update their status, and subscribe to them. The reason this is separate from components is:

1. **Components stay readable.** A component should describe *what to show*, not *how to read from Firestore*.
2. **Logic gets reused.** If three pages need to fetch orders, they all call `OrderService` instead of duplicating the Firestore query.
3. **Easier to test.** You can test the service without rendering React at all.

Today's services:

| Service | Responsibility |
|---------|----------------|
| [OrderService](src/services/OrderService.ts) | Create/update/subscribe to orders |
| [FlavorService](src/services/FlavorService.ts) | CRUD on the menu (flavors) |
| [InventoryService](src/services/InventoryService.ts) | Warehouse stock — batch tracking, audits, FIFO |
| [ShiftService](src/services/ShiftService.ts) | Employee shifts & schedules |
| [TimeLogService](src/services/TimeLogService.ts) | Clock-in / clock-out / lunch logs |
| [PredictionService](src/services/PredictionService.ts) | AI demand & staffing predictions |

### Contexts — shared state

A **React Context** is how you make a piece of state available to many components without passing it down through every level. We have four:

| Context | What it holds | Used for |
|---------|---------------|----------|
| [AuthContext](src/context/AuthContext.tsx) | The currently logged-in Firebase user, or `null` | Knowing who's logged in everywhere |
| [UserContext](src/context/UserContext.tsx) | The user's *profile* document (role, points, tier, clock state) | Role-based routing, loyalty display |
| [CartContext](src/context/CartContext.tsx) | The customer's shopping cart (items, totals) | Menu page adds items, Cart page shows them |
| [SaleContext](src/context/SaleContext.tsx) | Whether there's an active store-wide sale | Showing discount banners, applying discount at checkout |

> **Why two user contexts (`AuthContext` and `UserContext`)?** `AuthContext` only knows whether someone is signed in (Firebase Auth). `UserContext` loads the matching document from the `users/` Firestore collection and gives you the *profile* (role, points). Auth is "who", profile is "what permissions and data they have."

### Layouts — different "frames" per role

A **layout** is the persistent shell around a page (navbar, sidebar, footer). Customers, employees, managers, and admins each get a different layout. They live in [src/layouts](src/layouts).

---

## 5. How a request flows through the app

Let's trace **what happens when a cashier clicks "Submit Order"** at the POS. This is the most important diagram in this document.

```
 ┌────────────────────────────────────────────────────────────────────┐
 │ 1. The cashier clicks the Submit button in POS.tsx                 │
 └───────────────────────────────┬────────────────────────────────────┘
                                 │
                                 ▼
 ┌────────────────────────────────────────────────────────────────────┐
 │ 2. POS.tsx calls OrderService.createOrder({...})                   │
 │    (a function in src/services/OrderService.ts)                    │
 └───────────────────────────────┬────────────────────────────────────┘
                                 │
                                 ▼
 ┌────────────────────────────────────────────────────────────────────┐
 │ 3. OrderService validates the data with a Zod schema               │
 │    (from src/models). Bad data is rejected here.                   │
 └───────────────────────────────┬────────────────────────────────────┘
                                 │
                                 ▼
 ┌────────────────────────────────────────────────────────────────────┐
 │ 4. OrderService writes a document to the `orders` collection       │
 │    in Firestore. Firestore checks `firestore.rules` to decide      │
 │    whether the write is allowed.                                   │
 └───────────────────────────────┬────────────────────────────────────┘
                                 │
                                 ▼
 ┌────────────────────────────────────────────────────────────────────┐
 │ 5. The KitchenOrders page (open on a different screen) has an      │
 │    active subscription. Firestore pushes the new doc to it, and    │
 │    the kitchen instantly sees the order.                           │
 └────────────────────────────────────────────────────────────────────┘
```

The two most important ideas here:

1. **Components don't talk to Firestore directly. They talk to a service. The service talks to Firestore.** This is a layering rule we want to keep tight.
2. **Firestore is realtime.** When you "subscribe" to a query, Firebase keeps a WebSocket open and pushes updates to your app the moment a document changes. That's how the kitchen sees orders without refreshing.

---

## 6. The data model

These are the main Firestore collections. Each row is one collection; the second column shows what one document in it looks like (informally).

| Collection | One document is... |
|------------|--------------------|
| `flavors` | A menu item: `{ name, priceInCents, active, imageUrl, ... }` |
| `orders` | One order: `{ items[], totalInCents, paymentMethod, status, createdAt, ... }` |
| `users` | A user profile: `{ role, points, tier, displayName, ... }` |
| `inventory_batches` | One delivery of stock for FIFO tracking |
| `inventory_events` | Audit trail of every stock change |
| `shifts` / `schedule` | Employee shift assignments |
| `time_logs` | Clock-in/out records |
| `cash_movements` | Payouts, refunds, register movements |
| `expenses` | Accounting line items |
| `procurement_logs` | Buyer/receiving activity |
| `ai_insights`, `ai_recommendations` | Cached AI outputs |

The authoritative shape of each one lives in [src/models](src/models) as a Zod schema.

---

## 7. Auth and roles — who can do what?

There are **two places** that enforce permissions:

1. **In the browser** ([ProtectedRoute](src/components/ProtectedRoute.tsx)) — hides UI from people who shouldn't see it. This is for UX, not security. A determined user can bypass it by editing JavaScript in the browser.
2. **In Firestore Rules** ([firestore.rules](firestore.rules)) — actually rejects unauthorized writes/reads on the server. **This is the real security.**

Both must agree. If you add a new "managers can edit X" feature, you have to update *both* `ProtectedRoute` usage *and* `firestore.rules`.

---

## 8. Testing — what we test and why

The project uses **Vitest** with the `globals: true` option. There is one important quirk you need to know:

> **Do not import test functions in test files.**
> ```ts
> // ❌ WRONG — causes "No test suite found" error
> import { describe, it, expect } from 'vitest';
>
> // ✅ RIGHT — describe/it/expect are global
> // (only `vi` for mocking needs to be imported)
> import { vi } from 'vitest';
> ```

Test types in this project:

- **Unit tests** — for services and small components. Example: [src/components/__tests__/FlavorCard.test.tsx](src/components/__tests__).
- **Context tests** — verify state updates correctly. Example: [src/context/__tests__](src/context/__tests__).
- **End-to-end (Playwright)** — drive a real browser. Run with `npm run test:e2e`.

Firebase is **mocked globally** in [src/test/setup.ts](src/test/setup.ts) so tests never hit a real database. Test data factories live in `src/test/fixtures.ts`.

---

## 9. "Where do I look first?" — common tasks

| I want to... | Start here |
|--------------|-----------|
| Add a new page | Create file in [src/pages](src/pages), add a `lazy()` import + `<Suspense>` route in [src/App.tsx](src/App.tsx) |
| Add a button somewhere | Find the page in [src/pages](src/pages) |
| Change how an order is created | [OrderService.ts](src/services/OrderService.ts) |
| Change what fields an order has | [src/models](src/models) — update the Zod schema |
| Add a new permission rule | [firestore.rules](firestore.rules) **and** [ProtectedRoute](src/components/ProtectedRoute.tsx) usage |
| Add a new collection | Define schema in [src/models](src/models), create a service for it in [src/services](src/services), add rules in [firestore.rules](firestore.rules) |
| Style something | CSS lives in [src/styles](src/styles) |
| Mock something in a test | See [src/test/setup.ts](src/test/setup.ts) for the pattern |

---

## 10. Mini-glossary for newcomers

- **JSX** — HTML-like syntax inside JavaScript. `<Button>Click me</Button>`.
- **Component** — a function returning JSX.
- **Props** — the inputs to a component, passed like HTML attributes.
- **State** — data that changes over time, owned by a component (`useState`) or shared (`useContext`).
- **Hook** — a function whose name starts with `use`. They are how components access state, lifecycle, and context.
- **Context** — a way to share state without passing it through every level of components.
- **Service** — a non-React module that owns one domain (orders, inventory, etc.).
- **Schema** — a description of what data should look like. We use Zod schemas.
- **Firestore** — the database. Documents in collections.
- **Subscription** — a live connection where Firestore pushes data changes to you.
- **HMR (Hot Module Replacement)** — the dev server reloading only the changed file.

---

## 11. House rules

A few conventions specific to this codebase. Following them saves review cycles.

1. **All money is in cents (integers).** Never store `12.50`. Store `1250`.
2. **UI text is in French** (this shop is in Kinshasa). Code identifiers stay in English.
3. **Components don't import `firebase/firestore` directly.** Go through a service.
4. **Every Firestore field that comes from outside should pass a Zod schema before being trusted.**
5. **Vitest globals only** — do not import `describe/it/expect` (see section 8).
6. **`verbatimModuleSyntax` is on** — use `import type { Foo }` for type-only imports, not `import { Foo }`.
7. **No `alert()` or `window.confirm()` for normal user feedback.** Use [`useToast()`](src/context/ToastContext.tsx) — `toast.success(...)`, `toast.error(...)`, `toast.info(...)`. Reserve `window.confirm` for irreversible actions where the user truly needs to stop and think.
8. **Inventory-deducting orders use [`OrderService.createOrder`](src/services/OrderService.ts)** (transactional). Pending/web orders that don't deduct stock yet use `createOrderClientSide`. Don't write Firestore batches/updates from components — push it into a service.

---

## 12. Order paths — client transaction vs. Cloud Function

There are two order entry points (POS sales and customer web orders), each with two implementations selectable by the same env flag.

### POS sales (in-person, immediate inventory deduction)

| Path | Where it runs | Behavior |
|------|---------------|----------|
| **Client transaction** (default) | Browser, via [`OrderService.createOrder`](src/services/OrderService.ts) | Firestore `runTransaction` from the client SDK. Correct against benign clients, but **trusts client-supplied totals and item prices**. Has a known race: new batches arriving between pre-read and tx commit are invisible (Web SDK can't query inside a transaction). |
| **Cloud Function** | Server, via [`OrderService.createOrderViaFunction`](src/services/OrderService.ts) → [`functions/index.js:createPosOrder`](functions/index.js) | Server fetches authoritative flavor prices, applies the active sale, generates the order number atomically, and deducts FIFO inventory — none of which the client can tamper with. |

### Customer web orders (pickup, PENDING_PAYMENT, loyalty points)

| Path | Where it runs | Behavior |
|------|---------------|----------|
| **Client fallback** (functions off) | [`Cart.tsx`](src/pages/Cart.tsx) + [`OrderService.createOrderClientSide`](src/services/OrderService.ts) | Creates a PENDING_PAYMENT order with **no** point manipulation. Payment is collected at the counter (staff use `markOrderPaid`). Redemption/points require the server path. |
| **Cloud Function** | Server, via [`OrderService.createWebOrderViaFunction`](src/services/OrderService.ts) → [`functions/index.js:createWebOrder`](functions/index.js) | One transaction validates prices, optionally redeems 50 points → $5 off, and writes the PENDING_PAYMENT order. Points are **awarded on payment, not creation** (see §12b). "Use my points" is intent-only until checkout. |

### 12b. Payment — how an order gets PAID

Creating an order does **not** pay for it. A web order starts `PENDING_PAYMENT` and only reaches `PAID` through the server settlement layer. This closes the old dead-end where the site said "confirmed" but no money moved and the kitchen never saw the order.

```
Cart → createWebOrder (PENDING_PAYMENT)
     → initiatePayment(orderId)          // server derives amount from the order
        ├─ mode 'simulated' → app shows "confirm on your phone"
        │                     → confirmSimulatedPayment(orderId) → PAID
        └─ mode 'redirect'  → hosted payment page (real provider)
                              → provider webhook → PAID
```

- **`settleOrderAsPaid`** ([functions/index.js](functions/index.js)) is the *only* code that writes `PAID`. It is idempotent (webhook retries are safe), awards loyalty points (1 pt/$) in the same transaction, and refuses to resurrect a `CANCELLED` order (flags it for manual reconciliation instead).
- **`markOrderPaid`** — staff-only, for pay-at-counter.
- **`cancelOrderAndRefund`** — returns redeemed points and reverses awarded points atomically. The client [`OrderDetails`](src/pages/OrderDetails.tsx) cancel button uses this when functions are on.
- **`PAYMENT_PROVIDER`** env var picks the processor: `simulated` (default, no credentials — the full demo works) or `flutterwave` (hosted page + signature-verified webhook). **Recommended production provider for DRC: FlexPay** (one API for M-Pesa / Orange Money / Airtel Money in USD + CDF); pawaPay is a clean-docs alternative. The provider lives entirely behind `initiatePayment` + the webhook, so switching is a functions-only change — no client edits.

> **Security:** the webhook never trusts its own payload — it re-verifies the transaction server-to-server, checks that the verified transaction's `tx_ref` matches the order, and checks amount+currency before settling. Web orders can **only** be created by `createWebOrder` (the admin SDK), never by the client — so prices, discounts, and points are always server-authoritative. As a consequence, **online checkout requires `VITE_USE_CLOUD_ORDER_FN=true`**; with it off, customers order at the counter.

> **Known limitations (follow-ups):**
> - **Order-number collision under high concurrency.** `orderNumber` is `count(today's orders) + 1` inside the transaction; Firestore doesn't predicate-lock query results, so two checkouts in the same instant can mint the same number. Low impact (display only). Proper fix: an atomic `counters/{date}` document.
> - **`initiatePayment` is not fully idempotent** for the redirect provider — tapping "Payer" twice can open two hosted-payment sessions (same `tx_ref`). `settleOrderAsPaid` is idempotent so the order can't be double-*settled*, but a customer could in theory pay twice; reconcile via the payments ledger.
> - **No inventory restock or money refund on cancel** — `cancelOrderAndRefund` reverses loyalty points only. Web pickup orders don't reserve inventory, so this matters only if POS cancellation is added later.

### The flag

`VITE_USE_CLOUD_ORDER_FN` controls **both** order paths simultaneously:

- **Unset / `false`** — both client paths (no functions required).
- **`true`** — both cloud functions (both must be deployed).

### Cutover steps

1. **Deploy the functions:**
   ```bash
   cd functions && npm install   # only the first time
   cd .. && firebase deploy --only functions
   ```
2. **Smoke-test** while the flag is still off — verify orders land in Firestore correctly (`source: 'pos'`/`'web'`, `totalPrice`, point deltas), and run a `simulated` payment end-to-end (order → `initiatePayment` → `confirmSimulatedPayment` → `PAID` + points awarded).
3. **Flip the flag** in `.env.local`: `VITE_USE_CLOUD_ORDER_FN=true`. Restart `npm run dev`.
4. **Watch a few real orders** through both flows. If anything is off, flip the flag back to `false` — no deploy needed, the client paths resume.
5. **Once stable**, the client-side `OrderService.createOrder` and `createOrderClientSide` can be removed as a follow-up PR. They stay for now as no-redeploy rollback.

### Why have both?

Order migrations touch real money. A feature flag gives us a rollback that doesn't require waiting for a deploy: if a cloud function misbehaves on a busy Saturday, flip one env var, reload, and the previous path takes over.

---

## 13. Code splitting — how the bundle is loaded

Every page in [src/App.tsx](src/App.tsx) is imported with `React.lazy()`, which means Vite emits each page as its own file that is only downloaded when the user navigates to it. A small `<Suspense fallback={<PageSpinner />}>` wrapper around each route shows a spinner while the chunk loads.

**Why it matters:** A customer browsing the menu never downloads the 400KB accounting spreadsheet or the 20KB smart predictions page. The initial load for any role group is just the bootstrap chunk (~186KB gzip: ~59KB) plus their own page.

**When you add a page:**
```tsx
// 1. Add a lazy import at the top of App.tsx
const MyPage = lazy(() => import('./pages/MyPage'));

// 2. Add the route wrapped in Suspense
<Route path="mypage" element={<Suspense fallback={<PageSpinner />}><MyPage /></Suspense>} />
```

Layouts, providers, and small shared components (ErrorBoundary, Toaster, etc.) stay as static imports because they are needed the moment the app boots.

---

## 14. Order lifecycle — the status pipeline

Orders move through a linear pipeline with one terminal branch:

```
PENDING_PAYMENT ─► PAID ─► PREPARING ─► READY_FOR_PICKUP ─► COMPLETED
        └────────────┘
               ▼
           CANCELLED
```

Each transition stamps a timestamp on the order document:

| Status            | Set by         | Timestamp field |
|-------------------|----------------|-----------------|
| `PENDING_PAYMENT` | Web cart       | (none — uses `timestamp`) |
| `PAID`            | POS / payment callback | `paidAt` |
| `PREPARING`       | Kitchen — "Démarrer" button | `preparingAt` |
| `READY_FOR_PICKUP`| Kitchen — "Prêt!" button | `readyAt` |
| `COMPLETED`       | Kitchen — "Récupéré" button | `completedAt` |
| `CANCELLED`       | Customer self-serve OR staff | `cancelledAt` (+ optional `cancelReason`) |

> **Legacy note:** Orders written before this pipeline existed use the old `FULFILLED` status. The UI treats `FULFILLED === READY_FOR_PICKUP` everywhere (filters, badges, timeline). Don't write `FULFILLED` from new code — use `READY_FOR_PICKUP`.

### Who can change status?

Encoded in [firestore.rules](firestore.rules):

- **Staff (employee/manager/admin)** — can advance any order through any status, but cannot edit `items` or `totalPrice`.
- **Customers** — can cancel their own order only while it's still `PENDING_PAYMENT` or `PAID`. Once the kitchen starts preparing, the rule rejects the write.

### Service helpers

[OrderService](src/services/OrderService.ts) exposes one helper per transition:

```ts
OrderService.markPreparing(orderId);   // PAID → PREPARING + preparingAt
OrderService.markReady(orderId);       // PREPARING → READY_FOR_PICKUP + readyAt
OrderService.markCompleted(orderId);   // READY_FOR_PICKUP → COMPLETED + completedAt
OrderService.cancelOrder(orderId, reason?); // → CANCELLED + cancelledAt
```

Don't write `updateStatus(id, 'PREPARING')` directly — the helpers also stamp the matching timestamp so the customer timeline renders correctly.

---

## 15. Customer order tracking — "Mes commandes"

Two routes, both under the customer layout:

- **`/orders`** ([MyOrders.tsx](src/pages/MyOrders.tsx)) — live list of the signed-in user's orders, newest first, with a status chip per order. Uses `OrderService.subscribeUserOrders(uid, ...)`.
- **`/orders/:id`** ([OrderDetails.tsx](src/pages/OrderDetails.tsx)) — detail page with a 4-stage timeline (Commande reçue → En préparation → Prête → Récupérée), each ticked off as the kitchen advances the order. Includes:
  - **Annuler la commande** button — only shown while the order is cancellable per the rules above.
  - **Recommander** button — clones the order's items into the cart and navigates to `/cart`.

The subscribe-and-render pattern means the customer sees the status change live as the kitchen clicks "Démarrer" / "Prêt!" / "Récupéré".

> **Firestore index:** `subscribeUserOrders` requires a composite index on `(userId asc, timestamp desc)`. The first time you load `/orders` on a fresh project, Firebase will log a console error with a one-click link to create it.

---

## 16. Idle auto-logout

Mounted once in App.tsx via [IdleLogoutSentinel](src/components/IdleLogoutSentinel.tsx), which wraps the [useIdleLogout](src/hooks/useIdleLogout.ts) hook.

| Role     | Idle threshold |
|----------|----------------|
| Customer | 30 minutes     |
| Employee | 60 minutes     |
| Manager  | 60 minutes     |
| Admin    | 60 minutes     |

When the user is idle past the threshold, a toast warns them: *"Déconnexion automatique dans 60 secondes — bougez la souris pour rester connecté."* Any mouse/keyboard/touch/scroll event resets both timers. If 60 seconds elapse without input, the hook calls `logout()` and navigates to `/login`.

The hook is a no-op while signed out. Staff thresholds are longer because a cashier may step away from the POS mid-shift; customers logging out faster is a security tradeoff worth making.

If you ever need to tune these numbers, edit `IDLE_MINUTES_BY_ROLE` in [useIdleLogout.ts](src/hooks/useIdleLogout.ts). For per-environment tuning, promote them to env vars.

---

## 17. Where to ask questions

- Project memory and conventions: `MEMORY.md` (in the Claude project directory)
- Architecture decisions you find unclear: open a discussion or annotate this file
- Firebase project: `ice-cream-shop-7ebac`

---

*Last updated: 2026-07-10. If something here drifts from the code, fix the doc in the same PR as the code change.*
