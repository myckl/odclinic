# odclinic UI and Figma integration rules

This document is the implementation contract for agents integrating Figma
designs into odclinic.

## Current direction (supersedes older rules below)

The product UI is moving to a web client in `ui/` (React + TypeScript + Vite),
chosen over the egui rewrite because the classic Open Dental menu bar, sharp
calendar and draggable schedule grid are easier to get right in the DOM:

- `ui/src/index.css`: classic chrome tokens (`--face`, `--select`, `--grid`).
- `ui/src/components/MenuBar.tsx`: Radix Menubar, classic File/Schedule/... menus.
- `ui/src/components/MiniCalendar.tsx`: sharp month grid with a Today button.
- `ui/src/components/AppointmentGrid.tsx`: DayPilot Lite React `DayPilotCalendar`
  (Apache-2.0), resource columns, 10-minute cells, drag-move and resize.
- `ui/src/data/demo.ts`: demo data only. Not yet connected to the Rust backend.

Bridge (`crates/od-desktop`, Tauri 2):

- Commands: `app_info`, `list_operatories`, `list_appointments(date)`,
  `search_patients(query)`, `move_appointment(request)`. Add new commands to
  `generate_handler!` in `main.rs` and mirror the DTO shape in `ui/src/api.ts`.
- `move_appointment` follows the egui schedule board order: feature and
  permission gate, `AppointmentChange` history snapshot, `Store::upsert_appointment`,
  then a `SecurityEvent` audit entry. Do not skip any step.
- Run against demo data: `npm run build` in `ui/`, then `cargo run -p od-desktop --release`.
  Set `ODCLINIC_DB_URL` (and `ODCLINIC_ALLOW_OD_WRITES=1` to write) to use MySQL.
- Developer loop: `npm run dev` in `ui/` (port 5173) and `cargo run -p od-desktop`
  in debug mode, which loads the dev server.
- The web client's `api.ts` falls back to demo data when opened in a plain browser.

Rules for the web client:

- Run `npm run dev` inside `ui/` for development; `npx tsc -b` and `npx vite build` must pass.
- Do not commit `ui/node_modules` or `ui/dist`.
- All data must come from the Rust backend (Tauri commands wrapping `Store`).
  Do not write SQL or connect to MySQL from TypeScript.
- Keep OD workflows and permissions in Rust; the UI only renders and dispatches actions.

The rules below describe the older egui implementation. It remains in
`crates/od-gui` until the web client reaches parity, then it is removed.

Do not assume a web stack for the egui code path: that code is still a Rust
native desktop application.

## 1. Design system structure

### Token definitions

The central visual tokens live in:

- `crates/od-gui/src/theme.rs`

Tokens are Rust functions returning `egui::Color32`, not JSON, CSS variables,
or a design-token package:

```rust
pub fn paper() -> Color32 { ... }
pub fn panel() -> Color32 { ... }
pub fn ink() -> Color32 { ... }
pub fn muted() -> Color32 { ... }
pub fn teal() -> Color32 { ... }
pub fn nav() -> Color32 { ... }
pub fn accent() -> Color32 { ... }
pub fn surface() -> Color32 { ... }
pub fn surface_hover() -> Color32 { ... }
pub fn surface_active() -> Color32 { ... }
pub fn line() -> Color32 { ... }
```

Theme state is held in an atomic dark-mode flag:

```rust
static DARK_MODE: AtomicBool = AtomicBool::new(false);

pub fn apply(ctx: &egui::Context, dark: bool) { ... }
```

Typography and global spacing are applied through `egui::Style` in
`theme::apply`:

```rust
style.text_styles = [...].into();
style.spacing.item_spacing = Vec2::new(8.0, 6.0);
style.spacing.button_padding = Vec2::new(16.0, 7.0);
style.spacing.interact_size = Vec2::new(36.0, 26.0);
```

There is no token transformation system. Figma variables must be translated
manually into the Rust token functions and `egui::Style` values. If a design
introduces a new semantic color, add a named token to `theme.rs`; do not
scatter new RGB literals across screens.

Existing tokens have semantic roles:

- `paper`: primary application/window background.
- `panel`: elevated work surface.
- `surface`: controls and table surfaces.
- `nav` / `nav_text`: navigation chrome.
- `teal`: primary brand/action color.
- `accent`: attention and active-context accent.
- `success`, `warning`, `danger`, `info`: status semantics.
- `line`: borders and dividers.

Dark mode tokens must remain readable in both modes. Never use a light-only
fill with a dark-mode text color. Prefer semantic tokens over raw
`Color32::from_rgb(...)`.

### Token rules for Figma

When adapting a Figma design:

1. Extract colors by semantic role, not by individual layer.
2. Map typography to existing `TextStyle` roles first:
   `Small`, `Body`, `Button`, `Heading`, and `Monospace`.
3. Convert Figma spacing into `egui::Vec2`, `Margin`, `desired_width`,
   `min_size`, or explicit layout sizes.
4. Preserve light/dark behavior even when the Figma file shows only one mode.
5. Record any new token in `theme.rs` and add a focused token test when it
   changes contrast or status semantics.

## 2. Component library

There is no separate component package or Storybook. UI components are
Rust functions and local layout blocks.

### Main UI locations

- `crates/od-gui/src/app.rs`: main application state, module screens,
  patient workspace, dialogs, registry, reports and forms.
- `crates/od-gui/src/app/shell.rs`: menu bar, active-patient banner,
  patient picker and shell actions.
- `crates/od-gui/src/app/schedule_board.rs`: agenda board, pin board,
  calendar, waiting room and recall sidebar.
- `crates/od-gui/src/app/preferences.rs`: preferences window.
- `crates/od-gui/src/app/definitions.rs`: definitions/display-field screens.
- `crates/od-gui/src/app/eservices.rs`: eServices screens.
- `crates/od-gui/src/app/lab_inventory.rs`: laboratory and inventory screens.
- `crates/od-gui/src/theme.rs`: global visual primitives and `AppWindow`.

The reusable floating-window wrapper is `theme::AppWindow`:

```rust
theme::AppWindow::new("Patient registry")
    .open(&mut self.registry_open)
    .resizable(true)
    .default_width(700.0)
    .show(ctx, |ui| {
        // screen contents
    });
```

`AppWindow` constrains windows to the viewport and enables vertical scrolling.
New dialogs must use it unless there is a specific reason not to.

### Component architecture

The architecture is immediate-mode egui:

- state lives on `OdApp` or a screen-specific state struct;
- each frame reconstructs the UI from current state;
- interactions mutate local state or emit actions;
- persistence goes through the `Store` trait, never directly from view code
  into ad hoc SQL;
- audit and permissions remain in the existing application/domain paths.

Existing reusable patterns include:

```rust
egui::Frame::new()
    .fill(theme::panel())
    .stroke(egui::Stroke::new(1.0, theme::line()))
    .corner_radius(egui::CornerRadius::same(8))
    .inner_margin(egui::Margin::same(12))
    .show(ui, |ui| { ... });
```

For dense data:

```rust
egui::ScrollArea::vertical()
    .id_salt("stable_screen_id")
    .auto_shrink([false, true])
    .show(ui, |ui| { ... });
```

For fixed work surfaces:

```rust
ui.allocate_ui_with_layout(
    Vec2::new(width, height),
    Layout::top_down(Align::Min),
    |ui| { ... },
);
```

Do not introduce a web component library or HTML/CSS component abstraction.
If a pattern appears in three or more screens, create a Rust helper in
`theme.rs` or a focused `app/*.rs` module.

## 3. Frameworks and libraries

### UI framework

- `eframe = "0.37.0"`
- `egui = "0.37.0"`
- Rust edition 2024

The GUI entry point is `crates/od-gui/src/lib.rs`:

```rust
mod app;
mod theme;

pub use app::run;
```

`crates/od-gui/src/app.rs::run` creates the native `eframe` window and calls
`theme::apply`.

### Styling

Styling is entirely Rust/egui:

- `egui::Style`
- `egui::Visuals`
- `egui::Frame`
- `egui::Stroke`
- `egui::CornerRadius`
- `egui::Margin`
- `egui::RichText`

There are no CSS files, CSS modules, styled components, Tailwind, Sass,
Bootstrap, or browser stylesheets.

### Build system

Cargo is the build system. The workspace is defined in `Cargo.toml`:

```toml
[workspace]
members = ["crates/*"]
resolver = "3"
```

The main crates are:

- `od-domain`: shared domain types, feature keys, permissions-facing values.
- `od-core`: business logic, reports, forms, audits and calculations.
- `od-db`: `Store` abstraction, DemoStore and MySQL implementation.
- `od-gui`: native UI.
- root `src/main.rs`: application binary entry.

Use:

```powershell
cargo check --workspace --all-targets
cargo test --workspace
cargo build --release --workspace
```

Do not run blanket `cargo fmt`; keep formatting changes scoped.

## 4. Asset management

There is no frontend asset pipeline, `public/` directory, image manifest,
video pipeline, CDN, Vite config, or web bundler.

The UI currently uses:

- text and Unicode symbols for module icons;
- egui painter primitives for dots, borders, calendar marks and status
  indicators;
- system fonts through egui/eframe;
- generated PDF/HTML output through `od-core`, not bundled web assets.

Images are intentionally out of scope in the current frontend. Do not add a
remote CDN dependency for a Figma export. If an asset becomes necessary:

1. store it under a deliberate repository path such as
   `crates/od-gui/assets/`;
2. document licensing and provenance;
3. load it through a Rust/egui-compatible path;
4. avoid network-dependent runtime behavior;
5. verify release packaging includes it.

Do not copy Figma export URLs into runtime code. Do not introduce base64 image
blobs into Rust source.

## 5. Icon system

There is no SVG icon library or icon import pipeline.

Module icons are currently Unicode strings in
`crates/od-domain/src/lib.rs`:

```rust
pub fn icon(self) -> &'static str {
    match self {
        Module::Appointments => "📅",
        Module::Family => "👤",
        Module::Account => "💳",
        Module::TreatmentPlan => "🦷",
        Module::Chart => "📋",
        Module::Reports => "📊",
        Module::Setup => "⚙",
    }
}
```

When integrating Figma icons:

- prefer a small, licensed icon set compatible with native packaging;
- map icons to semantic Rust names, not Figma layer IDs;
- keep icons visually secondary to labels;
- provide a text/accessible label for every icon-only action;
- do not add emoji replacements for a Figma icon without checking dark-mode
  legibility and font availability.

There is currently no icon naming convention beyond the `Module::icon`
match. If a real icon system is introduced, use stable snake_case semantic
names and centralize them in one Rust module.

## 6. Styling approach

### Global styles

Global styling is applied once at startup and again when the Dark Mode feature
toggle changes:

```rust
let dark = self.features.enabled(FeatureKey::DarkMode);
if self.theme_dark != Some(dark) {
    theme::apply(ui.ctx(), dark);
    self.theme_dark = Some(dark);
}
```

Screen code should not replace global `Visuals` or mutate unrelated global
spacing. Use semantic theme functions and local `Frame`/layout choices.

### Responsive behavior

This is a desktop-native app, not a browser-responsive app. Adaptation is
implemented with:

- `Panel::left` and `Panel::top`;
- `ScrollArea::vertical` and `ScrollArea::horizontal`;
- explicit minimum widths/heights;
- `allocate_ui_with_layout`;
- `AppWindow::constrain_to`;
- agenda column widths derived from available space;
- intentional horizontal scrolling for dense agenda/picker tables.

Every new dense screen must answer:

1. What happens below the minimum width?
2. Where does vertical scrolling occur?
3. Can the primary action still be reached?
4. Are long labels wrapped or given a bounded region?
5. Are all columns divided and visually distinguishable?

Never rely on a child widget silently expanding beyond its parent. Fixed-width
tables must be inside a horizontal `ScrollArea`; dialogs must use
`AppWindow`; calendar cells must fit the actual sidebar width.

### Accessibility and readability

- Maintain contrast in both dark and light modes.
- Never use a light fill with a light foreground.
- Do not communicate status with color alone; include text or an icon label.
- Keep actions sentence case and explicit.
- Use `RichText` for hierarchy, not arbitrary font-size changes everywhere.
- Preserve keyboard focus and egui interaction semantics.

## 7. Project structure and feature organization

The repository is a Cargo workspace:

```text
odclinic/
├── src/main.rs
├── crates/
│   ├── od-domain/       # types, enums, feature keys
│   ├── od-core/         # business logic and generated forms/reports
│   ├── od-db/           # Store, MySQL, DemoStore, live tests
│   └── od-gui/          # app state and native screens
├── scripts/              # PowerShell build/live-test helpers
├── FRONTEND_REWRITE.md
├── README.md
└── RELEASE_NOTES.md
```

The GUI is organized by workflow rather than by a web-style component tree:

- shared shell in `app/shell.rs`;
- schedule workflow in `app/schedule_board.rs`;
- focused supporting workflows in `app/preferences.rs`,
  `app/definitions.rs`, `app/eservices.rs`, and `app/lab_inventory.rs`;
- larger screens and dialogs remain in `app.rs`.

Feature organization is domain-first:

1. add or reuse a `FeatureKey` in `od-domain`;
2. give it a stable config string and default;
3. gate navigation and screen composition in `od-gui`;
4. enforce permissions separately from feature visibility;
5. keep writes behind the existing `Store` and write-policy gates;
6. add DemoStore and live MySQL coverage where persistence changes;
7. document the toggle in `README.md`.

Feature toggles are persisted as simple text at the user's application
settings path. They are not Figma variants and should not be replaced by
design-only flags.

## Figma MCP integration workflow

When a Figma file or node is supplied:

1. Parse the file key and node ID; never guess a node ID.
2. Create a Figma file session before using file tools.
3. Read the design context and screenshot as reference, not as final code.
4. Inspect the existing Rust screen and reuse `theme.rs` tokens.
5. Translate Figma components into Rust/egui helpers or screen functions.
6. Preserve Store calls, feature gates, permissions, audit behavior and
   individual-patient domain rules.
7. Implement one workflow at a time: shell, agenda, patient workspace,
   dialogs, then settings.
8. Check both Dark Mode and light mode.
9. Run workspace tests and a GUI smoke check.
10. Update `FRONTEND_REWRITE.md` when a migration phase is completed.

Figma Code Connect does not have a Rust/egui target in this repository. Do not
create a fake React mapping. If Code Connect is requested, document the
mapping manually in this file or a screen-specific design note with:

- Figma node name and ID;
- Rust module/function;
- semantic token mapping;
- supported states and feature gates;
- known deviations caused by native egui behavior.

## What not to do

- Do not introduce React, Vue, CSS, Tailwind, Vite, or a webview merely to
  consume a Figma export.
- Do not replace OD 24_3 field names with Figma layer names.
- Do not put SQL or MySQL credentials in UI code.
- Do not bypass `Store`, permissions, audit, or feature toggles.
- Do not use family/guarantor grouping or cross-patient allocation.
- Do not hard-code new colors in individual screens when a semantic theme
  token applies.
- Do not treat generated screenshot/reference nodes as production assets.
