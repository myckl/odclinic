# Native frontend rewrite

## Direction

The Rust domain, Store API, permissions, audit behavior, feature settings and
OD 24_3 MySQL compatibility remain unchanged. The frontend is being replaced
as a presentation layer, not by rewriting clinical or accounting behavior.

The target is a professional native clinic application:

- fixed shell geometry with no uncontrolled child overflow;
- high-contrast type and accessible focus states;
- explicit work surfaces and dividers;
- patient context always visible but visually subordinate to the current task;
- agenda columns with stable widths, clear lanes and intentional scrolling;
- reusable cards, toolbars, tabs, empty states and validation surfaces;
- feature toggles controlling navigation and screen composition, not only
  individual buttons.

## Migration order

1. **Shell and design tokens** — navigation rail, top bar, patient context,
   content frame, typography and status language.
2. **Agenda** — fixed time gutter, explicit provider/operatory divisions,
   horizontal scrolling at narrow widths and responsive sidebar behavior.
3. **Patient workspace** — searchable patient list, demographics, chart and
   account panels with consistent spacing and readable forms.
4. **Dialogs and forms** — shared field rows, validation, action footers and
   keyboard navigation.
5. **Settings/customization** — module visibility, screen composition and
   per-user workspace preferences.
6. **Migration cleanup** — remove obsolete shell paths after each screen has
   parity coverage.

## Current pass

The shell now has a blue-green navigation spine, saffron attention accent,
active-patient context card and wider workspace rail. The agenda work surface
now scrolls instead of clipping fixed-width columns, and its header/body lanes
have visible vertical divisions and alternating column surfaces.

This document is intentionally a living migration contract: behavior changes
belong in domain/backend tests, while visual changes belong in the frontend
screen being migrated.
