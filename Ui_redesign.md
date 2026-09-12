# UI_redesign.md — CloudERP Design Instructions

these are binding design rules for this project. follow them for every screen, component, and redesign pass. adapted from apple's human interface guidelines for a school ERP web app.

---

## 1. principles (apply to every decision)

- **purpose** — every screen exists for one core task (mark attendance, view fees, post grades). cut anything not serving it.
- **agency** — never trap a user in a flow. every modal/wizard needs a visible close/back. destructive actions (delete student, remove fee record) are reversible or double-confirmed.
- **responsibility** — this handles student data (grades, attendance, fees, contact info). be explicit about what's shown/exported, who can see it (role-based views: admin / teacher / parent / student).
- **familiarity** — use patterns people already know from common ERPs/dashboards: left sidebar nav, top bar with search+profile, table views with filters. don't invent novel interaction patterns for standard CRUD.
- **flexibility** — must work on low-end android phones (teachers/parents) and desktop (admin office). mobile-first for parent/student views, desktop-first for admin/teacher data-entry views.
- **simplicity** — one primary action per screen. forms show only required fields by default; advanced fields behind "more options."
- **craft** — consistent spacing, consistent button styles, no mismatched icon sets.
- **delight** — minimal. this is a utility tool for schools, not a consumer app. delight = fast load, clear confirmation states, zero dead ends. no gimmicks.

---

## 2. color

- define a **semantic color system**, not just decorative colors. minimum set:
  - `bg-primary`, `bg-secondary`, `bg-tertiary` (surface hierarchy — page / card / nested card)
  - `text-primary`, `text-secondary`, `text-tertiary`, `text-placeholder`
  - `accent` (brand color — used for primary buttons, active nav item, links only)
  - `success`, `warning`, `danger`, `info` (attendance present/absent, fee paid/due, alerts)
  - `separator` (borders/dividers — never reuse as text color)
- **never use the same color for two different meanings.** if accent blue = "interactive," don't also use it to style static headings.
- must support **light and dark mode** from day one — define both variants for every token above, don't hardcode hex in components.
- provide sufficient contrast — test with WCAG AA minimum (4.4.5:1 for body text). admin/teacher screens will be used in bright staffrooms and on cheap screens.
- fee-status and attendance colors (green/red/amber) must NOT be the only signal — always pair with a text label or icon (colorblind users).
- keep accent color usage sparing: 1 primary action per screen gets the accent-filled button; everything else is neutral/outline.

## 3. typography

- pick **one typeface family** for the whole system (system font stack: -apple-system/San Francisco equivalent on iOS, Roboto/system default on Android/web — i.e. just use the OS-native font stack, don't ship a custom webfont for a school ERP).
- define a **type scale** (mirror Apple's text-style approach) and use it everywhere, no ad hoc font-sizes:
  | style | use | approx size |
  |---|---|---|
  | Large Title | dashboard page title | 28–31px |
  | Title | section headers | 20–22px |
  | Headline | card titles, table headers | 15–17px |
  | Body | default text, form inputs | 14–16px |
  | Subhead/Footnote | metadata, timestamps, helper text | 12–13px |
  | Caption | tags, badges | 11px |
- avoid thin/light font weights anywhere — use Regular/Medium/Semibold/Bold only. thin weights are hard to read on cheap phone screens in sunlight (real condition for parents checking the app outdoors).
- body text minimum 14px on mobile, never below 11px anywhere (matches Apple's iOS minimum).
- maintain consistent hierarchy: don't let a table header font-size exceed a section title.
- support text scaling gracefully — if the OS/browser font size is bumped up, layout should not break (no fixed-height text containers for names/labels that can wrap).

## 4. layout & structure

- role-based shell:
  - **admin**: sidebar nav (Dashboard, Students, Staff, Fees, Attendance, Reports, Settings) + top bar (search, notifications, profile).
  - **teacher**: simplified nav (My Classes, Attendance, Grades, Announcements).
  - **parent/student**: mobile-first, bottom tab bar (Home, Attendance, Fees, Report Card, Messages) not sidebar.
- use card-based grouping for related data (student profile card, fee summary card) — background hierarchy via `bg-secondary`/`bg-tertiary`, not heavy borders everywhere.
- tables: sticky header row, zebra striping using `bg-secondary` for alternating rows, row-level actions on hover/tap (not always-visible icon clutter).
- forms: label above field, inline validation, error text in `danger` color directly under the field (not just a red border).
- consistent 8px spacing grid (8/16/24/32) for all padding/margins.

## 5. accessibility & inclusion

- every icon-only button needs a text label or tooltip/aria-label — teachers are not all tech-fluent.
- support Telugu + English (and Hindi if needed) — don't hardcode English strings in components; use a strings/i18n table from the start.
- touch targets minimum 44x44px on mobile (attendance-marking is a frequent, fast, thumb-driven action).
- maintain visible focus states for keyboard nav (admin desktop users will tab through forms).

## 6. feedback & states

- every async action (save grade, mark attendance, submit fee payment) needs: loading state → success confirmation (toast/inline) → error state with retry.
- empty states (no students yet, no fee records) get a short explanation + a clear next action, not a blank table.
- destructive actions (delete/remove) always show a confirm dialog naming exactly what will be removed.

## 7. don'ts

- don't invent custom color meanings school-to-school — the palette above is fixed system-wide.
- don't use decorative animation on data screens (fee tables, attendance grids) — motion only for state transitions (page load, modal open/close), kept short (~200ms).
- don't design admin-only power features (bulk import, report generation) mobile-first — those stay desktop-first, simplified/read-only on mobile.
- don't let delight/branding override clarity — this is not a decorated at any point be so "iOS-esque" it stops being a Windows/Android-usable school office tool.

---

*agent instruction: when implementing or redesigning any ERP screen, check the component against sections 2–6 above before finalizing. flag any deviation with a one-line reason.*