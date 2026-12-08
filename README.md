# POS / MMS Frontend

Back Office, POS terminal and kitchen display for the POS/MMS Go API, built on this template. Design brief: [Frontend-Build.md](Frontend-Build.md).

| App | Route | Notes |
|---|---|---|
| Back Office | `/dashboard` and every section in the sidebar | Permission- and module-driven navigation from `/auth/me` |
| POS terminal | `/pos` | Device pairing, shift, sell, payments, offline outbox, X/Z readings, receipts |
| Kitchen display | `/kds` | Station board, polled every 4 s |

**Setup:** put `API_BASE_URL` (the Go API origin), optional `API_PREFIX` (default `/api/v1`) and `ENCRYPTION_KEY` (`openssl rand -base64 32`) in `.env.local`, then `npm run dev`. Sign in at `/login`.

**How it fits together**

- `app/api/auth/*` and `app/api/private/[...path]` are the only way the browser reaches the Go API. Tokens live in encrypted httpOnly cookies; the proxy attaches the bearer token, forwards `Idempotency-Key` / `X-Terminal-ID`, and refreshes an expired access token once, transparently.
- `shared/api` is the typed client (envelope unwrapping, `ApiError`, idempotency) and TanStack Query hooks. `shared/auth` holds the session, `Gate` / `AccessGuard`, and the location scope.
- `shared/screens` is a config-driven screen framework (`ResourceScreen`, `RecordForm`, document pattern). Most Back Office pages are one entry in `app/(private)/_screens/resources.tsx`; custom ones are in `_screens/custom/`. Routes are resolved by `app/(private)/[...slug]` through `_screens/registry.tsx`.
- `shared/pos` + `shared/offline` are the POS state, sync engine and local store. `OfflineStore` has an IndexedDB implementation today and is shaped so the Electron SQLite bridge (`window.pos.db`) can replace it.

**Adding a Back Office page:** add a config (or component) in `_screens`, register it in `registry.tsx`, add it to `shared/layout/navigation.ts`, and for a new top-level section add its prefix to `PRIVATE_PAGE_PREFIXES` in `proxy.ts`.

**Also in this repo**

- **POS sign-in** is per device: pair with a one-time code (`/api/device-auth/pair`, the device key lives in an httpOnly cookie), then cashiers sign in with employee code + PIN (`/devices/login`) or email + password. Offline, PINs are checked against an encrypted roster (`shared/pos/roster.ts`, argon2id via `hash-wasm`). A supervisor override (`shared/pos/override.tsx`) uses the same PIN login and keeps the supervisor's token in memory for one action.
- **Platform Console** at `/console` (own cookies, own shell, own role gating in `shared/console/store.ts`): tenants, provision wizard, plans, support sessions ("act as tenant" via a postMessage hand-off to `/support/handoff`), terminals and pairing, admins, audit. Set `NEXT_PUBLIC_BACKOFFICE_URL` and `NEXT_PUBLIC_CONSOLE_ORIGIN` if the console and Back Office are on different origins.
- **Three API entry points:** `/api/private/*` (tenant session), `/api/device/*` (device key), `/api/platform/*` (console session). `api()` picks one from the path prefix (`/devices/…`, `/platform/…`).
- **Theme:** white surfaces with a blue primary in OKLCH (`--color-brand` is Tailwind's blue-500; text on white uses `--color-brand-fg`, blue-700, for contrast). Touch components for the POS and KDS are in `shared/ui/pos.tsx`; Button has `lg` / `xl` touch sizes.

**Permissions decide what exists** (see `SKILL.md`). There is no "not authorized" screen: `filterNav` (in `shared/layout/navigation.ts`) drops every page, group and module the user can't use, and the sidebar, the ⌘K palette and the landing page (`/`) all read that one filtered list. `AccessGuard` sends someone who opens a forbidden page to their first permitted page (or to `/account` if they have none), `Gate` hides buttons and sections, and a 403 refetches permissions with a small toast. The backend still enforces everything.

**Not built yet:** the Electron shell (`pos-desktop`, which would also supply second-monitor placement for the customer display and ESC/POS printing), QR *scanning* for pairing (the code can be typed; the Back Office shows a QR), and TOTP for console admins (open question 7). Field names for endpoints the guide doesn't spell out are best guesses: check them against `docs/postman` in the backend repo.

---

# Bakawan Next.js Frontend Template

A ready-to-build starting point for Bakawan enterprise apps, on **Next.js 16**, **React 19**, **Tailwind CSS v4** and **TypeScript**. It ships with:

- **Route groups** for public, sign-in and signed-in pages, with an auth gate in `proxy.ts`.
- **A server-side API layer** that talks to either the backend directly or the API gateway, switched by one environment variable.
- **The unified component library**: 42 components built from the UI/UX team's Figma specs, documented with live examples at `/components`.

Clone it, rename it, and start on your features instead of setup. The **View Boilerplate** button on the homepage has a short in-app version of this guide.

---

## Table of Contents

1. [Getting Started](#getting-started)
2. [Environment Variables](#environment-variables)
3. [Project Structure](#project-structure)
4. [Routing and Access Control](#routing-and-access-control)
5. [Component Library](#component-library)
6. [Styling: Tokens, Fonts and `cn()`](#styling-tokens-fonts-and-cn)
7. [Calling APIs](#calling-apis)
8. [Layout Components](#layout-components)
9. [Icons](#icons)
10. [Recipes](#recipes)
11. [Code Conventions](#code-conventions)
12. [Docker](#docker)
13. [AGENTS.md and CLAUDE.md](#agentsmd-and-claudemd)

---

## Getting Started

**Requires Node.js 20.9 or later.**

```bash
git clone <repository-url> my-app
cd my-app
npm install

# .env only holds placeholders. Put real values in .env.local (gitignored).
touch .env.local      # then fill it in: see Environment Variables

npm run dev           # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Production build. Also type-checks and fails on TypeScript errors |
| `npm run start` | Runs the production build |
| `npm run lint` | ESLint (Next.js + TypeScript rules) |
| `npx tsc --noEmit` | Type-check only, without building |

Worth a look once it's running:

- `/components`: the component library docs.
- `/dashboard`: the signed-in layout (sidebar, header, cards).
- `/staff`: tables, filters, dialogs and validated forms.
- `/profile`: profile settings with an avatar picker (open it from the user menu).

---

## Environment Variables

Next.js loads `.env` first, then `.env.local` overrides it. `.env` is committed and must only contain placeholders; real values go in `.env.local`, which is gitignored. None of these variables use the `NEXT_PUBLIC_` prefix, so none are sent to the browser.

`ENVIRONMENT_USER` picks the API mode, which decides which other variables you need:

| Variable | Needed in | Description |
|---|---|---|
| `ENVIRONMENT_USER` | Both | `backend` (default) or `gateway`. Selects the `ApiWrapper` implementation. |
| `ENCRYPTION_KEY` | Both | Encrypts the `auth_token` cookie (AES-256-GCM). Must be 32 random bytes, base64-encoded: `openssl rand -base64 32` |
| `API_BASE_URL` | Backend | Upstream backend domain, e.g. `https://api.your-domain.com` |
| `API_BASE_URL_PUBLIC` | Backend | Path appended for endpoints with `isPublic: true` |
| `API_BASE_URL_PRIVATE` | Backend | Path appended for endpoints with `isPublic: false` |
| `GATEWAY_API_URL` | Gateway | The single URL every gateway request is POSTed to |
| `APP_SEAL` | Gateway | Sent as a header and used as the HMAC key for request signatures |
| `APP_CODE` | Gateway | Sent as the `appCode` header to identify this app |

> **Note:** `services/helper/encryption.ts` reads `ENCRYPTION_KEY`. If your `.env` still lists `ENCRYPTION_SECRET`, rename it; the old name isn't read anywhere.

---

## Project Structure

Code lives next to the route that uses it, and moves to `shared/` only once a second feature needs it.

```
my-app/
├── app/
│   ├── (auth)/                 Sign-in flow
│   │   └── featureOne/         Placeholder; there is no login page yet (add yours here)
│   ├── (private)/              Signed-in area: sidebar + header layout
│   │   ├── dashboard/          Example dashboard: stats, applications table, timeline
│   │   ├── staff/              Example feature: staff directory with add / view / remove
│   │   ├── ui-test/            Redirects to /components (old playground)
│   │   └── error-handler/      404 and "stay tuned" examples
│   ├── (public)/               Pages anyone can open: not-found
│   ├── (docs)/components/      The component library docs (/components)
│   ├── api/                    Route handlers: the browser's only way to the backend
│   │   ├── auth/  public/  private/
│   ├── globals.css             Tailwind v4 theme: design tokens, global CSS
│   ├── layout.tsx              Root layout: app font + <ToastContainer />
│   └── page.tsx                Homepage
├── shared/
│   ├── ui/                     Unified components (Button, Table, Dialog…)
│   ├── layout/                 AppShell, Sidebar, navigation.ts, SiteHeader
│   ├── lib/cn.ts               Class name helper (tailwind-merge)
│   └── fonts.ts                App font: Inter by default
├── services/
│   ├── api/                    ApiEndpoint, ApiWrapper (+ .backend / .gateway / .shared), ApiHelper
│   └── helper/encryption.ts    Encrypts / decrypts the auth cookie
├── hooks/useApi.ts             Client-side fetch to your own /api routes
├── proxy.ts                    Auth gate for private pages and APIs
├── mockData.ts                 Sample data for the example pages, until real APIs are wired up
├── Dockerfile, nginx_config/   Production container
└── AGENTS.md, CLAUDE.md        Instructions for AI coding assistants
```

### Feature folder pattern

```
app/(private)/<feature>/
├── components/   UI used only by this feature
├── hooks/        State and data logic (useSomething.ts)
├── models/       Types and interfaces
├── services/     Typed API calls for this feature (optional)
└── page.tsx      The route itself
```

### Where does my code go?

| I'm adding… | Put it in |
|---|---|
| A signed-in page | `app/(private)/<feature>/page.tsx`, **and** add its path to `proxy.ts` (see below) |
| A component for one feature | `<feature>/components/` |
| A component for several features | `shared/ui/` (check the component library first) |
| A hook or types for one feature | `<feature>/hooks/`, `<feature>/models/` |
| A backend endpoint | `services/api/ApiEndpoint.ts` + a route handler in `app/api/` |

Don't promote early: the same code in two places is cheaper than the wrong shared abstraction.

---

## Routing and Access Control

Folders in parentheses are **route groups**: they organize pages and give each group its own `layout.tsx` without adding to the URL.

| Group | Used for | Example routes |
|---|---|---|
| `(public)` | Pages anyone can open | `/not-found` |
| `(auth)` | Sign-in flow (no login page yet) | `/featureOne` |
| `(private)` | The signed-in app (sidebar + header) | `/dashboard`, `/staff` |
| `(docs)` | Component library | `/components` |

### `proxy.ts` is the only auth check

Next.js 16 renamed middleware to **proxy**. `proxy.ts` runs before every request and is the single source of truth for access control. Layouts don't check auth.

- **Pages:** a path is private only if it's listed in `PRIVATE_PAGE_PREFIXES`. A visitor without the `auth_token` cookie gets the 401 page (`app/(private)/unauthorized`), shown inside the app shell, and the URL stays the same.
- **API routes** follow their folder:

| Path | Access |
|---|---|
| `/api/auth/*` | Open (sign-in endpoints) |
| `/api/public/*` | Open |
| `/api/private/*` (and any other `/api` path) | Needs `auth_token`. Otherwise `401` with `retCode: "104"`, which `useApi()` turns into a redirect to `/unauthorized` |

> **Warning:** a new page under `app/(private)/` is **public** until you add its path to `PRIVATE_PAGE_PREFIXES`. Today the list only contains `/staff`, so `/dashboard` is open. (There's no login page to set the `auth_token` cookie yet, so protecting `/dashboard` now would lock the homepage's "Explore Template" link out.)

```ts
// proxy.ts
const PRIVATE_PAGE_PREFIXES = ["/staff", "/dashboard", "/reports"];
```

Server Functions (`"use server"`) aren't covered by the proxy's matcher. The template has none; if you add one, check auth inside it.

---

## Component Library

Open **`/components`** for the full docs. Each page has a live preview, the real source of every example, a props table and do/don't guidelines. The search box in the header (press `/` or ⌘K / Ctrl+K) finds any component.

| Category | Components |
|---|---|
| Foundations | Icons, Theme Toggle, Typography |
| Actions | Button, Icon Button |
| Forms | Calendar, Checkbox, Date Picker, Input (with Field and Textarea), Input OTP, Phone Input, Radio Group, Rich Text Editor, Search Input, Time Picker, Toggle |
| Navigation | Breadcrumb, Header, Pagination, Profile Card, Profile Settings, Stepper, Tabs |
| Data Display | Approval Stage, Avatar, Badge, Check Indicator, Details Card, Draggable Card, Empty State, Meta Bar, Readiness, Status Badge, Table, Timeline |
| Feedback | Alert Icon, Callout, Toast, Upload Progress |
| Overlays | Alert Dialog, Confirm Dialog, Dialog |

Import each from its own file in `shared/ui/`:

```tsx
import { Button } from "@/shared/ui/Button";
import { Field } from "@/shared/ui/Field";
import { Input } from "@/shared/ui/Input";
import { useAppToast } from "@/shared/ui/ToastContainer";
```

What they have in common:

- **Built from the Figma specs.** Colors were sampled from the design files and live as tokens in `globals.css`.
- **Accessible by default.** Keyboard support, focus handling, screen-reader labels and WCAG AA text contrast are built in. Dialogs use the native `<dialog>` element; toasts and the user menu use the native popover API, so nothing can clip or cover them.
- **`className` is for layout** (margin, width). To change colors or sizes, ask the UI/UX team for a variant instead of overriding.

### Toasts

`<ToastContainer />` is mounted once in `app/layout.tsx`. From any Client Component:

```tsx
const toast = useAppToast();
toast.success("Changes saved successfully.");
toast.error("Something went wrong. Please try again."); // stays 6s instead of 4s
```

### Status screens

`NotFound`, `Unauthorized` and `ComingSoon` (all built on `StatusScreen`) cover 404, 401 and "under construction" pages. Pass `fullPage` outside the app shell; inside it they fill the content area and use an `h2`, since the header already provides the page's `h1`.

### Adding a component to the docs

1. Build it in `shared/ui/YourComponent.tsx`.
2. Add demos in `app/(docs)/components/_demos/` and register them in `_demos/index.ts`. The Code tab shows each demo file's real source.
3. Write the doc page in `_docs/your-component.tsx` and add it to `_docs/index.ts`.
4. Add an entry to `_lib/registry.ts` with its `category` (plus optional search `keywords`). The sidebar, overview, search and page routes all read from the registry.

---

## Styling: Tokens, Fonts and `cn()`

**Design tokens** are defined in the `@theme` block of `app/globals.css`, which turns them into Tailwind classes. Use them instead of hex values:

| Token | Classes | Used for |
|---|---|---|
| `--color-brand`, `-hover`, `-subtle` | `bg-brand`, `text-brand`, `bg-brand-subtle` | Primary green |
| `--color-danger`, `-hover`, `-subtle` | `bg-danger`, `text-danger` | Destructive actions |
| `--color-text-50` … `-900` | `text-text-500`, `bg-text-100` | Grays |
| `--color-input-border`, `--color-field-muted` | `border-input-border` | Form controls |

Status colors (warning, danger, success, info) are shared through `shared/ui/tones.ts`.

**Dark mode:** `globals.css` redefines the color tokens under a `.dark` class on `<html>`, so components switch automatically. Use `bg-surface` (cards) and `bg-canvas` (pages) instead of `bg-white`, and `text-brand-fg` for green text; `bg-brand` stays readable with white text in both themes. `ThemeToggle` and `useTheme()` (`shared/lib/theme.ts`) switch and remember the theme; an inline script in `app/layout.tsx` applies it before first paint.

**Font:** the app uses Inter, self-hosted at build time through `next/font`. The spec also allows Poppins and Geist; to switch the whole app, change one line in `shared/fonts.ts`:

```ts
export const appFont = inter; // or poppins, or geist
```

**`cn()`** (`shared/lib/cn.ts`) joins class names and resolves Tailwind conflicts with `tailwind-merge`, so a later class reliably wins (`px-0` over `px-3.5`). Use it whenever you combine classes conditionally.

---

## Calling APIs

The browser never talks to the backend directly. It calls your own `/api` routes, which run on the server, so backend URLs, keys and tokens stay private.

```
YourForm.tsx → useYourHook() → useApi().request("/api/auth/login")
  → app/api/auth/login/route.ts → apiRequest("REGISTER-LOGIN")
  → ApiWrapper.ts → backend or gateway implementation → upstream API
```

### `services/api/`

| File | Responsibility |
|---|---|
| `ApiEndpoint.ts` | Registry of every endpoint: path, method, `apiCode`, `isPublic`, `requireAuth` |
| `ApiWrapper.ts` | Exports `apiRequest()`, choosing the backend or gateway implementation from `ENVIRONMENT_USER` |
| `ApiWrapper.backend.ts` | Calls `API_BASE_URL` + the public or private path directly |
| `ApiWrapper.gateway.ts` | Wraps every call in the gateway envelope and signs it |
| `ApiWrapper.shared.ts` | Shared helpers: reads and decrypts the `auth_token` cookie, reads env vars |
| `ApiHelper.ts` | `BackendApiResponse<T>`, `ApiError`, `handleRouteError()`, `getErrorMessage()` |

`apiRequest()` uses `next/headers`, so it only runs on the server: in route handlers, Server Components or Server Actions.

### Backend mode

- URL = `API_BASE_URL` + (`API_BASE_URL_PUBLIC` or `API_BASE_URL_PRIVATE`, from `isPublic`) + `path`.
- `:param` placeholders in `path` are filled from `options.params`; `options.query` becomes the query string.
- When `requireAuth` is true, it reads the `auth_token` cookie, decrypts it and sends `Authorization: Bearer <token>`.

### Gateway mode

- Every request is POSTed to `GATEWAY_API_URL`, whatever the endpoint's `method`.
- The body is wrapped as `{ apiCode, pathParams, queryParams, body }`. `:param` values from `path` become the ordered `pathParams` array.
- Requests are signed: `X-Signature` = Base64(HMAC-SHA256(key `APP_SEAL`, `"${timestamp}:${payload}"`)), with `X-Timestamp`, `appSeal` and `appCode` headers.
- The gateway's response is normalized into the same `BackendApiResponse<T>` shape as backend mode, so calling code never branches on the mode.

### `useApi()` on the client

```ts
const { request } = useApi();
const res = await request<LoginResponse>("/api/auth/login", {
  method: "POST",
  body: JSON.stringify({ staff_id: staffId }),
});
```

It sends cookies, redirects to `/unauthorized` on a `401` or `retCode: "104"`, and throws an `ApiError` for any other non-OK response, so you can `catch` it and show a toast.

---

## Layout Components

The signed-in area (`app/(private)/layout.tsx`) renders everything through `AppShell`, so pages only render their own content.

| File | What it does |
|---|---|
| `navigation.ts` | **The single source for the app's navigation.** Sidebar sections and items, plus each page's header title and breadcrumb. |
| `AppShell.tsx` | Sidebar + `AppHeader` (title, breadcrumb, notifications, user menu) + content area, with a "Skip to content" link. |
| `Sidebar.tsx` | A 64px icon rail that expands to 224px over the content while hovered (or while it has keyboard focus). Groups with `children` open as submenus. |
| `SiteHeader.tsx` | Homepage and `/components` header. `overlay` makes it transparent over the hero until the page scrolls; `search` holds the docs search. |

Add a page to the menu:

```ts
// shared/layout/navigation.ts
{
  title: "Management",
  items: [
    { label: "Staff", icon: Users, href: "/staff" },
    { label: "Reports", icon: FileText, href: "/reports" }, // ← new
  ],
},
```

The header title becomes "Reports" and the breadcrumb "Management › Reports" automatically. Items can group `children` instead of having an `href`.

---

## Icons

Use **`lucide-react`** for every icon. Don't add another icon library. Browse and copy imports at `/components/icons`, or at [lucide.dev/icons](https://lucide.dev/icons/).

```tsx
import { Mail } from "lucide-react";
import { Icon } from "@/shared/ui/Icon";

<Icon icon={Mail} size="md" tone="muted" />
```

Inside `Button` and `IconButton`, pass the bare icon (`leftIcon={<Plus />}`); the button sizes it. Icons next to text are hidden from screen readers automatically; give a meaningful standalone icon a `label`.

When config or data needs an icon, store the component itself, not a string, as `navigation.ts` and `mockData.ts` do:

```tsx
{ label: "Dashboard", icon: LayoutDashboard, href: "/dashboard" }
```

---

## Recipes

### Create a new feature

1. Pick the route group: `(private)` for signed-in features, `(public)` for open pages, `(auth)` for sign-in steps.
2. Create `app/(private)/<feature>/page.tsx` using the feature folder pattern above.
3. **If it's private, add its path to `PRIVATE_PAGE_PREFIXES` in `proxy.ts`.**
4. Build the UI from `shared/ui/` components first.
5. Add it to `shared/layout/navigation.ts`. That puts it in the sidebar and gives it its header title and breadcrumb.
6. Use `app/(private)/dashboard` and `app/(private)/staff` as references: they show tables with filters, search and pagination, dialogs, forms with validation, and confirmations.

### Add a backend endpoint

1. **Register it** in `services/api/ApiEndpoint.ts`:

   ```ts
   "GET-STAFF-LIST": {
     path: "/staff",
     apiCode: "GET-STAFF-LIST",
     isPublic: false,
     method: "GET",
     requireAuth: true,
   },
   ```

2. **Expose it** with a thin route handler. Put it under `app/api/private/` if it needs a signed-in user:

   ```ts
   // app/api/private/staff/route.ts
   import { NextResponse } from "next/server";
   import { handleRouteError } from "@/services/api/ApiHelper";
   import { apiRequest } from "@/services/api/ApiWrapper";

   export async function GET() {
     try {
       const result = await apiRequest<never, Staff[]>("GET-STAFF-LIST");
       return NextResponse.json(result.data, { status: result.status });
     } catch (error) {
       return handleRouteError(error);
     }
   }
   ```

   `handleRouteError()` returns the right status code and clears the `auth_token` cookie when the backend reports an expired session (`retCode: "104"`).

3. **Call it** from a Client Component through `useApi()`:

   ```ts
   const { request } = useApi();
   const toast = useAppToast();

   try {
     const res = await request<Staff[]>("/api/private/staff");
     setStaff(res.data);
   } catch (err) {
     toast.error(getErrorMessage(err));
   }
   ```

   A Server Component can skip steps 2–3 and call `apiRequest()` directly.

We keep one `route.ts` per concern instead of a single catch-all proxy route. That keeps the API surface visible in the `app/api` tree and leaves room for per-endpoint validation and response shaping. The shared logic already lives in `ApiWrapper`.

---

## Code Conventions

- **TypeScript everywhere.** Avoid `any`; use proper types or generics.
- **Only `services/api/` talks to the backend.** Don't call the backend with `fetch` from components or route handlers; use `apiRequest()` on the server and `useApi()` on the client.
- **Route handlers stay thin:** read the request, call `apiRequest()`, return, and pass errors to `handleRouteError()`.
- **Style with tokens and `cn()`**, not hex values or string concatenation.
- **Use the component library** before writing a new component, and `lucide-react` for icons.
- **Prefix hooks with `use`** (`useStaff`, `useProfile`).
- **Check the Next.js 16 docs** in `node_modules/next/dist/docs/` before using a Next.js API. Several APIs changed from earlier versions (for example, `params` is now a Promise, and middleware is now `proxy.ts`).

---

## Docker

The `Dockerfile` builds the app on `node:20-alpine` and runs it behind Nginx in a single container.

```bash
docker build -t my-app .
docker run -p 16002:16002 my-app
```

Next.js listens on `PORT` (3000) inside the container; Nginx listens on the exposed port (16002). To bake in SSL certificates and the config in `nginx_config/`, uncomment the marked lines in the Dockerfile, or mount certificates at runtime with `-v /path/to/certs:/etc/nginx/ssl`.

---

## AGENTS.md and CLAUDE.md

| File | Purpose |
|---|---|
| `AGENTS.md` | Instructions for AI coding assistants. It warns that this is Next.js 16 and tells them to read the bundled docs in `node_modules/next/dist/docs/` before writing code. |
| `CLAUDE.md` | Loads `AGENTS.md` for Claude Code, so both tools follow the same rules. |

Add project-specific rules to `AGENTS.md` so every assistant picks them up.
