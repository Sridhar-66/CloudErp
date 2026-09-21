# Cloud ERP: UI Design Brief (for coding agents)

**Goal:** A colorful, modern, friendly-but-professional school ERP. **Blue is the dominant brand color.** Other colors are used purposefully to tell modules and states apart. Built with **Tailwind CSS only** (no custom CSS except design tokens in `globals.css`).

**Hard rules for agents**

- Change UI only (JSX, classes, layout). Do NOT touch state, handlers, API calls, or data logic.
- Use only the tokens and patterns below. Do not invent new colors, radii, or shadows.
- Reuse shared components (`Card`, `Button`, `Badge`, `StatCard`, `DataTable`, `Drawer`, `PageHeader`) instead of repeating class strings.

---

## 1. Color System

### Brand (blue is the major color)

| Role            | Tailwind                                         | Use                                                     |
| --------------- | ------------------------------------------------ | ------------------------------------------------------- |
| Primary         | `blue-600` (hover `blue-700`, active `blue-800`) | Primary buttons, links, active nav, focus rings         |
| Primary soft    | `blue-50` / `blue-100`                           | Selected rows, active nav bg, info banners, hover tints |
| Primary deep    | `blue-900` / `slate-900`                         | Sidebar background, headings on hero panels             |
| Accent gradient | `from-blue-600 to-indigo-600`                    | Hero banners, primary KPI card, login side panel        |

### Neutrals

- Page background: `slate-50`
- Cards/panels: `white` with `border border-slate-200`
- Body text: `slate-700`; headings: `slate-900`; muted text: `slate-500`
- Dividers: `slate-200`

### Status colors

| State   | Background / Text / Ring                                |
| ------- | ------------------------------------------------------- |
| Success | `emerald-50` / `emerald-700` / `emerald-200`            |
| Warning | `amber-50` / `amber-700` / `amber-200`                  |
| Danger  | `rose-50` / `rose-700` / `rose-200` (solid: `rose-600`) |
| Info    | `sky-50` / `sky-700` / `sky-200`                        |
| Neutral | `slate-100` / `slate-700` / `slate-200`                 |

### Module accent colors (colorful, but always paired with the blue shell)

Each module gets one accent used for its sidebar icon chip, page header icon, and KPI card tint. The rest of the page stays blue/neutral.

| Module       | Accent    | Module     | Accent    |
| ------------ | --------- | ---------- | --------- |
| Dashboard    | `blue`    | Library    | `violet`  |
| Admissions   | `indigo`  | Notices    | `amber`   |
| Attendance   | `emerald` | Placements | `fuchsia` |
| Fees         | `orange`  | Timetable  | `cyan`    |
| Exams        | `rose`    | Transport  | `yellow`  |
| Hostel       | `teal`    | Users      | `slate`   |
| HR & Payroll | `sky`     |            |           |

Icon chip pattern: `bg-{accent}-100 text-{accent}-600 rounded-lg p-2`.
Tailwind can't see dynamically built class names, so define the module map as full literal strings (e.g. `'bg-emerald-100 text-emerald-600'`) in one `modules.ts` file.

---

## 2. Typography

- Font: **Inter** (via `next/font/google`), fallback `system-ui`.
- Numbers (fees, totals, counts, roll numbers): `font-mono tabular-nums` or Inter with `tabular-nums`. Numbers must align in tables.
- Page title: `text-2xl font-bold tracking-tight text-slate-900`
- Section title: `text-lg font-semibold text-slate-900`
- Body: `text-sm text-slate-700`
- Table header: `text-xs font-semibold uppercase tracking-wide text-slate-500`
- Muted/help text: `text-xs text-slate-500`

---

## 3. Layout

- **Sidebar:** dark blue (`bg-slate-900` or `bg-blue-950`), 256px expanded / 72px collapsed, collapsible. Active item: `bg-blue-600 text-white rounded-lg`; inactive: `text-slate-300 hover:bg-white/10`. Each item has its module-colored icon chip.
- **Top bar:** `h-16 bg-white border-b border-slate-200`, contains page search, notifications, user avatar menu.
- **Content area:** `bg-slate-50`, `p-4 md:p-6`, max width `max-w-[1600px]` for wide tables.
- **Page header:** icon chip + title + subtitle on the left, primary action button on the right.
- Fully responsive: sidebar becomes an off-canvas drawer below `lg`; tables scroll horizontally in `overflow-x-auto`.

---

## 4. Components

**Card:** `bg-white rounded-xl border border-slate-200 shadow-sm p-5`

**Buttons** (`rounded-lg px-4 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2`)

- Primary: `bg-blue-600 text-white hover:bg-blue-700`
- Secondary: `bg-white text-slate-700 border border-slate-300 hover:bg-slate-50`
- Ghost: `text-blue-600 hover:bg-blue-50`
- Danger: `bg-rose-600 text-white hover:bg-rose-700`
- Label buttons with the action ("Add Student", "Collect Fee"), never just "Submit".

**Badges:** `rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset` + status colors above.

**Inputs:** `rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20`. Labels above the field: `text-sm font-medium text-slate-700`. Errors: `text-xs text-rose-600` under the field.

**Stat/KPI card:** white card with a module-colored icon chip, big number (`text-2xl font-bold tabular-nums`), label, and a trend pill (green up / rose down). The first KPI on the dashboard may use the blue gradient with white text.

**Tables (`DataTable`)**

- Wrapper: card with `overflow-hidden`; header row `bg-slate-50`; rows `border-b border-slate-100 hover:bg-blue-50/50`; selected row `bg-blue-50`.
- Toolbar above the table: search input, filter selects, and the primary action. Sticky on scroll.
- Pagination footer with page size select.
- Empty state: a small friendly icon (Lucide), one line of text, one action button.

**Drawer / Modal**

- Create and edit forms open in a right-side drawer (`w-full sm:w-[480px]`, slide-in transition, `bg-white shadow-xl`).
- Modals are for confirmations only (delete, cancel, irreversible actions), centered, `max-w-md rounded-2xl`, with a `rose` confirm button.

**Toasts:** top-right, white card with a colored left border (emerald/rose/amber/sky) and an icon.

---

## 5. Motion (keep it subtle)

- Default transition: `transition duration-150 ease-out`.
- Drawer: `transition-transform duration-300 ease-out`.
- Cards may lift slightly on hover when clickable: `hover:-translate-y-0.5 hover:shadow-md`.
- Loading: **skeleton placeholders** (`animate-pulse bg-slate-200 rounded`), not blocking spinners. A small inline spinner inside a button while submitting is fine.
- Respect `motion-reduce:transition-none`.

---

## 6. Charts (Recharts, or whatever is already installed)

- Series colors in order: `#2563eb` (blue-600), `#6366f1` (indigo-500), `#0ea5e9` (sky-500), `#10b981` (emerald-500), `#f59e0b` (amber-500), `#f43f5e` (rose-500).
- Bars/areas get a small radius (`4`) on top corners. Area charts use a soft gradient fill from the series color to transparent.
- Gridlines `#e2e8f0` (slate-200), dashed. No chart junk. Tooltips are white cards with `shadow-md`, `rounded-lg`, numbers in `tabular-nums`.
- Add a sparkline to each dashboard KPI card where trend data exists.

---

## 7. Navigation

- Sidebar is the primary nav. Add a **Ctrl/Cmd+K command palette** (search modules and common actions) as an enhancement.
- Breadcrumbs above the page title in `text-sm text-slate-500`, last item `text-slate-900`.

---

## 8. Accessibility & quality

- Text/background contrast at least 4.5:1 (never `slate-400` text for essential content on white).
- Visible focus rings on every interactive element.
- Buttons and icon-only controls have `aria-label`s. Tap targets at least 40px on mobile.
- Status is never conveyed by color alone (add text or an icon).

---

## 9. Banned

- Dark/neon "cockpit" theme, chartreuse, and magenta
- Random hex colors and inline styles (use Tailwind tokens)
- Generic "Submit" button labels
- Modals for normal create/edit forms (use the drawer)
- Custom one-off shadows; use only `shadow-sm`, `shadow-md`, `shadow-xl`
- Rewriting business logic while restyling

---

## 10. Tailwind setup

**Tailwind v4 (`globals.css`)**

```css
@import "tailwindcss";

@theme {
  --font-sans: var(--font-inter), system-ui, sans-serif;
  --color-brand-50: #eff6ff;
  --color-brand-100: #dbeafe;
  --color-brand-500: #3b82f6;
  --color-brand-600: #2563eb;
  --color-brand-700: #1d4ed8;
  --color-brand-900: #1e3a8a;
}

body {
  @apply bg-slate-50 text-slate-700 antialiased;
}
```

**Tailwind v3:** put the same values under `theme.extend.colors.brand` and `theme.extend.fontFamily.sans` in `tailwind.config.js`.

Use `blue-*` directly in components; `brand-*` exists so the whole palette can be re-themed from one place later.

---

## 11. Definition of done (per page)

- Uses the shared shell, `PageHeader`, and shared components
- Matches the module accent and the blue-led palette
- Responsive at 375px, 768px, and 1280px
- No changes to logic, props, or data flow
- No leftover dark-theme or neon classes
