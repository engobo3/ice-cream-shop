# CLAUDE.md — Ice Cream Shop

Project context for any Claude instance working in this repo. Read this first.

## What this is

A POS + back-office platform for an ice cream shop in **Kinshasa, DRC**. UI is **French**. Stack:

- **React 19** + **TypeScript** + **Vite 7**
- **Firebase** (Firestore, Auth, Functions, Storage, AI/Google backend) — project: `ice-cream-shop-7ebac`
- **react-router-dom v7** for routing, **Zod 4** for schemas
- **Vitest 4** + React Testing Library + jsdom for unit tests; **Playwright** for e2e

## Money convention (CRITICAL)

**All monetary values are stored as integer CENTS.** `price: 500` means $5.00. Never use floats for money. Schemas enforce `z.number().int().nonnegative()`. Multiply/divide by 100 only at display/input boundaries.

## Routes & roles

Four layouts, role-gated by [ProtectedRoute](src/components/ProtectedRoute.tsx). Roles escalate: `customer < employee < manager < admin`.

- `/` — [CustomerLayout](src/layouts/CustomerLayout.tsx): home, menu, about, cart, login/signup, payment-success
- `/employee/*` — [EmployeeLayout](src/layouts/EmployeeLayout.tsx): pos, orders (kitchen), buyer, hours
- `/manager/*` — [ManagerLayout](src/layouts/ManagerLayout.tsx): dashboard, store, accounting, warehouse, pos, schedule, buyer, payroll, orders, predictions
- `/admin/*` — [AdminLayout](src/layouts/AdminLayout.tsx): stores, users, predictions, settings
- `/board` — public order board (no auth, no layout)

Route table lives in [src/App.tsx](src/App.tsx). Provider order: `AuthProvider > UserProvider > SaleProvider > CartProvider`.

## Domain model

Defined in [src/models/Schemas.ts](src/models/Schemas.ts) — single source of truth via Zod. Key entities:

- **Flavor** — menu item (cornet/pot/sachet)
- **InventoryBatch** + **InventoryEvent** — FIFO stock tracking with audit log
- **Order** — items + totals + payment + status (`PENDING_PAYMENT → PAID → PREPARING → READY_FOR_PICKUP → COMPLETED`, plus `CANCELLED`; `FULFILLED` is a legacy alias for `READY_FOR_PICKUP`, never write it)
- **UserProfile** — role + loyalty (Bronze/Silver/Gold) + clock state + monthly salary
- **Expense** + **CashMovement** — accounting
- **Shift** — schedule assignments (`YYYY-MM-DD` date strings)

When adding fields, update the Zod schema first; types are inferred via `z.infer`.

## Services layer

All Firestore access goes through [src/services/](src/services/) — never call Firestore directly from components. Available services:

- `OrderService`, `FlavorService`, `InventoryService`, `ShiftService`, `TimeLogService`, `PredictionService`

Each has a matching `__tests__/` file.

## TypeScript config gotchas

- **`verbatimModuleSyntax: true`** — type-only imports MUST use `import type { Foo } from '...'`. Mixing values and types in one import will fail the build.
- **Test files are excluded from app types** ([tsconfig.app.json:28](tsconfig.app.json:28) excludes `src/**/__tests__/**` and `src/test/**`). The app build does not see test code.
- Build is `tsc -b && vite build` (project references).

## Vitest 4.x with `globals: true` (CRITICAL)

**Do NOT import test APIs from vitest.** This will throw "No test suite found":

```ts
// WRONG
import { describe, it, expect, beforeEach } from 'vitest';
```

```ts
// RIGHT — use as globals
import { vi } from 'vitest'; // only `vi` is safe to import
```

`describe`, `it`, `expect`, `beforeEach`, `afterEach`, `beforeAll`, `afterAll` are all global.

## Test infrastructure

- Global Firebase mocks live in [src/test/setup.ts](src/test/setup.ts) — uses `vi.hoisted()` + `vi.mock` so every test runs with mocked Firestore/Auth automatically.
- Mock references are exposed on `globalThis` and re-exported via [src/test/firebaseMocks.ts](src/test/firebaseMocks.ts) — import from there to assert on calls.
- Factory functions for domain objects: [src/test/fixtures.ts](src/test/fixtures.ts) (`createFlavor`, `createOrder`, `createCartItem`, `createUserProfile`, `createTimeLog`, `createInventoryBatch`, `createShift`).
- `alert` and `confirm` are stubbed globally (confirm returns `true`).

## Environment & payments

- Firebase web config comes from `VITE_FIREBASE_*` env vars (copy `.env.example` to `.env.local`). The app throws at startup if they are missing; CI reads them from GitHub Actions *variables*.
- `VITE_USE_CLOUD_ORDER_FN=true` routes POS and web orders through the Cloud Functions (`createPosOrder`, `createWebOrder`) and enables online payment (`initiatePayment` → `confirmSimulatedPayment` or provider webhook). With it unset, customers order at the counter.
- `PAYMENT_PROVIDER` on the functions selects `simulated` (default, no money moves) or `flutterwave`. Do not enable online checkout in production while the provider is `simulated`.
- `settleOrderAsPaid` in [functions/index.js](functions/index.js) is the only code that writes `PAID`. See [ONBOARDING.md](ONBOARDING.md) §12b for the full flow.

## Commands

```bash
npm run dev          # vite dev server
npm run build        # tsc -b && vite build
npm run lint         # eslint
npm run typecheck    # tsc -b --noEmit
npm test             # vitest watch
npm run test:run     # vitest single run
npm run test:ci      # verbose reporter (used in CI)
npm run test:coverage
npm run test:e2e     # playwright
```

## CI/CD

[.github/workflows/ci.yml](.github/workflows/ci.yml):

1. Runs on push/PR to `main`, Node 18 + 20 matrix
2. `npm ci` → lint → typecheck (`tsc -b --noEmit`) → vitest run → build
3. On push to `main`, deploys `dist/` to Firebase Hosting (`ice-cream-shop-7ebac`, channel `live`) via `FIREBASE_SERVICE_ACCOUNT` secret

If you break the build, deploy is skipped.

## Conventions

- French copy in UI strings, error messages, and seed data. Keep code identifiers in English.
- Don't introduce a service-layer abstraction for a one-off Firestore read — colocate if it's only used once.
- Schemas in [Schemas.ts](src/models/Schemas.ts) are the contract. Don't define parallel TS types elsewhere.
- New routes go in [src/App.tsx](src/App.tsx) inside the correct role-gated block.
