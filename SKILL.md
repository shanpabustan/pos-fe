---
name: pos-admin-modern-ui
description: Use when building or reworking the POS, web admin or admin console UI: modern styling, sidebar navigation, and permission-based hiding of modules, menus, pages and actions.
---

# POS + Web Admin + Admin Console: Modern UI/UX Skill

This skill covers three surfaces of a multi-tenant POS + MMS SaaS (Go Fiber backend, Next.js frontend):

| Surface | Who uses it | Design priority |
|---|---|---|
| **POS** | Cashiers, store staff | Speed, touch, few taps, works offline |
| **Web Admin** | Tenant owners and managers (catalog, pricing, inventory, reports) | Clarity, data density, fast forms |
| **Admin Console** | Platform operators (tenants, plans, system settings) | Control, auditability, safety |

All three share one design system (tokens and primitives). Each has its own layout shell.

---

## 1. Core rule: permissions decide what exists

**Never show a "Not authorized" screen in normal navigation.** If the user lacks a permission, the module, sidebar item, page, tab, button or column **is not rendered at all**.

### 1.1 Permission model (frontend)

- On login or refresh, the backend returns the user's effective permissions for the current tenant and branch, for example:
  ```json
  { "user": {...}, "tenant_id": "...", "branch_id": "...",
    "permissions": ["pos.sale.create", "pos.sale.void", "catalog.product.view", "catalog.product.edit", "report.sales.view"] }
  ```
- Permission keys follow `module.resource.action` (`view`, `create`, `edit`, `delete`, `approve`, `export`).
- Store them in one place (an auth context or store) as a `Set<string>` for O(1) checks.
- Derive everything from the permission list. Don't hardcode role names (`if role === 'admin'`) in components.

### 1.2 Single source of truth: the navigation registry

Define modules, sidebar items and routes once, each with its required permission(s):

```ts
// config/navigation.ts
export type NavItem = {
  key: string;
  label: string;
  href?: string;
  icon?: LucideIcon;
  anyOf?: string[];   // visible if user has ANY of these
  allOf?: string[];   // visible only if user has ALL of these
  children?: NavItem[];
};

export const adminNav: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', href: '/admin', icon: LayoutDashboard, anyOf: ['dashboard.view'] },
  { key: 'catalog', label: 'Catalog', icon: Package, children: [
    { key: 'products', label: 'Products', href: '/admin/catalog/products', anyOf: ['catalog.product.view'] },
    { key: 'pricing',  label: 'Pricing',  href: '/admin/catalog/pricing',  anyOf: ['catalog.price.view'] },
  ]},
  { key: 'inventory', label: 'Inventory', icon: Boxes, children: [
    { key: 'stock', label: 'Stock', href: '/admin/inventory/stock', anyOf: ['inventory.stock.view'] },
    { key: 'transfers', label: 'Transfers', href: '/admin/inventory/transfers', anyOf: ['inventory.transfer.view'] },
  ]},
  { key: 'reports', label: 'Reports', href: '/admin/reports', icon: BarChart3, anyOf: ['report.sales.view', 'report.inventory.view'] },
];
```

Filter it recursively. **A parent group with no visible children disappears too.**

```ts
export function can(perms: Set<string>, item: { anyOf?: string[]; allOf?: string[] }) {
  if (item.allOf && !item.allOf.every(p => perms.has(p))) return false;
  if (item.anyOf && !item.anyOf.some(p => perms.has(p))) return false;
  return true;
}

export function filterNav(items: NavItem[], perms: Set<string>): NavItem[] {
  return items.flatMap(item => {
    if (!can(perms, item)) return [];
    if (item.children) {
      const children = filterNav(item.children, perms);
      if (children.length === 0 && !item.href) return [];
      return [{ ...item, children }];
    }
    return [item];
  });
}
```

The same registry drives the sidebar, the command palette (⌘K), breadcrumbs, the mobile bottom nav and the route guard, so they never disagree.

### 1.3 Element-level gating

```tsx
export function Can({ anyOf, allOf, children }: { anyOf?: string[]; allOf?: string[]; children: React.ReactNode }) {
  const { permissions } = useAuth();
  return can(permissions, { anyOf, allOf }) ? <>{children}</> : null;
}

// usage
<Can anyOf={['catalog.product.create']}><Button>Add product</Button></Can>
```

- Use `<Can>` for buttons, tabs, table columns, row actions, bulk actions, dashboard widgets and form sections.
- Hide, don't disable, when the user can never perform the action. Disable (with a tooltip saying why) only when the action is *temporarily* unavailable, for example "Select items to void" or "Shift is closed".
- If hiding leaves a toolbar, card or tab bar empty, hide the container too.

### 1.4 Route protection without "Not authorized" pages

- In Next.js `middleware.ts` or the layout: if the user opens a route they lack permission for (an old link or a typed URL), **redirect to their first permitted page** (or render the standard 404). Don't show an authorization error.
- Compute the landing page from the filtered registry: the first visible `href`. A cashier lands on POS, and an inventory clerk lands on Stock.
- If the user has **no** permitted pages in a surface, send them to a neutral account page ("Your account has no modules assigned. Contact your administrator."). This is the only place such a message appears.

### 1.5 Backend still enforces everything

Hiding UI is UX, not security. Every Fiber endpoint keeps its permission middleware:

```go
app.Post("/api/sales/:id/void", RequirePerm("pos.sale.void"), h.VoidSale)
```

- The frontend treats a `403` as a stale session: refetch permissions, re-filter the UI, and show a small toast ("Your access changed"), not a full-page error.
- Refetch permissions when the tenant or branch is switched, and periodically or on focus for long POS sessions.
- Permissions are scoped by tenant and branch. Switching branch can change what is visible.

---

## 2. Shared design system

Define tokens as CSS variables (`:root` and `.dark`) mapped into Tailwind. Build primitives once (shadcn/ui or Radix-based) with `cva` variants.

- **Spacing:** 4px scale `4 8 12 16 24 32 48`.
- **Radius:** `6 / 10 / 14 / full`, with inner radius smaller than outer.
- **Type:** Inter or Geist. Body is 14px in Admin and Console, 16–18px on POS. Use tabular numerals (`font-variant-numeric: tabular-nums`) for all money, quantities and tables.
- **Color:** tinted neutrals for most surfaces plus one brand accent. Semantic success, warning, danger and info each get solid, subtle and text variants. Support light and dark mode, with POS defaulting to a high-contrast light theme.
- **Elevation:** at most flat, card and overlay. Use a 1px border plus a soft shadow.
- **Icons:** Lucide only, 16/20/24.
- **Motion:** 120–200ms ease-out, respecting `prefers-reduced-motion`.
- **Money:** format through one helper that uses the tenant currency and locale (for example PHP `₱1,234.50`). Never format inline.

---

## 3. Sidebar (Web Admin and Admin Console)

- Collapsible: 260px expanded, 64px icon rail collapsed. Remember the state per user (localStorage, wrapped in try/catch).
- Structure: tenant/branch switcher at the top, then the permission-filtered nav groups, then the user menu at the bottom (profile, theme, logout).
- Groups with a small uppercase label, items with an icon and label, and at most two levels of nesting.
- Active item: an accent-tinted background plus an accent left indicator or text. Show hover state, visible focus ring and full keyboard navigation.
- The collapsed rail shows tooltips on hover, and groups open as flyouts.
- Below 1024px the sidebar becomes an off-canvas drawer (sheet) opened by a menu button.
- Optional badges (pending approvals, low stock) render only if the user can see that module.
- Add a ⌘K command palette built from the same filtered registry.

---

## 4. POS interface

The POS is a tool used hundreds of times a day. Optimize for speed and error prevention.

**Layout (landscape tablet or desktop):**
- **Left (~60–65%):** search bar (barcode/SKU/name, always focused), category chips, and a product grid of large tiles (image or initials, name, price, stock badge).
- **Right (~35–40%):** the cart: line items (name, qty stepper, price, line total), customer selector, discounts, a totals block (subtotal, discount, tax/VAT, **grand total large and bold**), and a full-width **Pay** button at the bottom.
- **Top bar:** branch, register, cashier, shift status, online/offline indicator and sync queue count.
- **Portrait or phone:** the product grid is full-screen with a sticky cart summary bar ("3 items · ₱450.00 → Review") that opens the cart as a bottom sheet.

**Interaction rules:**
- Touch targets at least 48px, with tiles of 96–140px.
- Barcode scan adds the item instantly, with a subtle flash or sound and the line highlighted.
- Keyboard shortcuts for desktop registers (F-keys or a hint row): search, qty, discount, hold, pay.
- Payment screen: a big amount due, quick-tender buttons (exact, ₱100, ₱500, ₱1000), split tender, change shown large, then Print or Send receipt.
- Destructive actions (void, remove line, refund) need confirmation, and are **rendered only with permission** (`pos.sale.void`, `pos.refund.create`). Manager override, if supported, shows as a separate "Request override" action only for users who have that flow.
- Discount, price-override and open-price controls appear only for users with those permissions.
- **Offline:** a clear but calm offline banner, sales keep working, a queued-sync counter is shown, and nothing blocks checkout.
- Hold or park carts, with resume from a list.
- Never block the cart with modals for non-critical info; use toasts.

---

## 5. Web Admin (tenant back office)

- **Shell:** sidebar + top bar (breadcrumbs, global search, branch switcher, notifications, user menu) + content with a max width of ~1280–1440px.
- **Page header pattern:** title, short description, primary action on the right (gated with `<Can>`), and tabs below if needed.
- **Data tables:** sticky header, search and filter bar with removable filter chips, sortable columns, right-aligned tabular numbers, row hover actions (gated), bulk-action bar on selection, pagination or virtual scroll, column visibility toggle, saved views. On mobile, rows become cards.
- **Forms:** labels above fields, sections in cards, two columns on desktop and one on mobile, inline validation, sticky Save/Cancel footer, an unsaved-changes guard. Fields the user may view but not edit render read-only, not disabled-grey.
- **Dashboard:** KPI stat cards (value, delta, sparkline), then charts, then recent-activity lists. Widgets the user lacks permission for are not rendered, and the grid reflows.
- **States:** skeleton loaders that match the layout, empty states with an illustration-free icon, one sentence and a primary action (if permitted), errors with retry.

---

## 6. Admin Console (platform operators)

- Visually distinct from the tenant Admin (for example a different accent or an "Admin Console" environment label in the sidebar header), so operators always know they are acting platform-wide.
- Modules: Tenants, Plans and Billing, Users and Roles, Feature flags, Audit log, System health. All are permission-filtered by the same registry mechanism.
- **Role and permission editor:** a matrix of modules (rows) by actions (columns) with checkboxes, module-level "select all", search, and a diff preview before saving.
- **Dangerous actions** (suspend tenant, delete, reset): a danger-styled section at the bottom of the page, with confirmation that requires typing the tenant name, and an audit entry.
- "Impersonate / view as tenant" (if offered) shows a persistent colored banner with an exit button.
- Audit log: filterable table showing who, what, when, before/after values.

---

## 7. Accessibility and quality bar

- Contrast at least 4.5:1 for text and 3:1 for UI borders and icons. Visible `:focus-visible` rings.
- Semantic HTML (`nav`, `main`, `button`, `label`), and focus trapped in dialogs and sheets.
- Never rely on color alone (stock status uses icon plus text).
- No layout shift. Reserve space for images and async data.
- Responsive at 375, 768, 1024, 1280 and 1440px.

---

## 8. How to apply this to an existing codebase

1. **Audit:** find every "Not authorized" / "Access denied" / 403 page or component, every hardcoded role check, and how the sidebar is built today.
2. **Centralize:** create or extend the navigation registry and the `can()`, `filterNav()`, `<Can>` and `useAuth()` helpers. Make sure the login/me endpoint returns effective permissions.
3. **Replace:** swap unauthorized screens for hidden elements plus a redirect to the first permitted route. Replace role checks with permission checks.
4. **Restyle:** introduce tokens, then primitives, then the shells (sidebar, top bar, POS layout), then the pages.
5. **Verify** with at least three test users (cashier, store manager, platform admin): each sees only their modules, has no dead links or empty groups, gets redirected when deep-linking to a forbidden route, and the backend still returns 403 when the API is called directly.

## 9. Final checklist

- [ ] No "Not authorized" screen reachable through normal navigation
- [ ] Sidebar, palette, breadcrumbs and routes all come from one filtered registry
- [ ] Empty groups, toolbars and tabs are hidden
- [ ] Landing page is the user's first permitted page
- [ ] Backend enforces every permission, and the frontend handles 403 by refreshing permissions
- [ ] POS: grand total and Pay always visible, 48px+ targets, scan-first, works offline
- [ ] Admin: tables, forms and states follow the patterns above
- [ ] Console: visually distinct, dangerous actions guarded and audited
- [ ] Light and dark mode, all breakpoints, keyboard accessible