//! Shared visual language for the desktop shell.
//!
//! "Clinic daylight": quiet paper and slate surfaces, one deep teal accent for
//! the current context, and enough density for a receptionist to scan a day
//! without losing the meaning of a colour. No per-screen theme logic; every
//! module inherits these tokens.

use egui::{
    Color32, CornerRadius, FontFamily, FontId, Margin, Stroke, TextStyle, Vec2,
    style::{Selection, WidgetVisuals},
};

fn rgb(r: u8, g: u8, b: u8) -> Color32 {
    Color32::from_rgb(r, g, b)
}

use std::sync::atomic::{AtomicBool, Ordering};

static DARK_MODE: AtomicBool = AtomicBool::new(false);

pub fn set_dark_mode(dark: bool) {
    DARK_MODE.store(dark, Ordering::Relaxed);
}

pub fn is_dark() -> bool {
    DARK_MODE.load(Ordering::Relaxed)
}

pub fn ink() -> Color32 {
    if is_dark() {
        rgb(232, 238, 240)
    } else {
        rgb(0, 0, 0)
    }
}

pub fn muted() -> Color32 {
    if is_dark() {
        rgb(150, 168, 172)
    } else {
        rgb(70, 70, 70)
    }
}

pub fn paper() -> Color32 {
    if is_dark() {
        rgb(22, 28, 30)
    } else {
        rgb(243, 243, 243)
    }
}

pub fn panel() -> Color32 {
    if is_dark() {
        rgb(30, 38, 40)
    } else {
        rgb(226, 226, 226)
    }
}

pub fn surface() -> Color32 {
    if is_dark() {
        rgb(35, 46, 48)
    } else {
        rgb(255, 255, 255)
    }
}

pub fn surface_hover() -> Color32 {
    if is_dark() {
        rgb(48, 69, 70)
    } else {
        rgb(204, 220, 240)
    }
}

pub fn surface_active() -> Color32 {
    if is_dark() {
        rgb(58, 84, 82)
    } else {
        rgb(170, 196, 230)
    }
}

pub fn extreme() -> Color32 {
    if is_dark() {
        rgb(25, 34, 36)
    } else {
        rgb(255, 255, 255)
    }
}

pub fn line() -> Color32 {
    if is_dark() {
        rgb(52, 64, 68)
    } else {
        rgb(140, 140, 140)
    }
}

pub fn teal() -> Color32 {
    if is_dark() {
        rgb(70, 185, 175)
    } else {
        rgb(0, 96, 170)
    }
}

/// Navigation chrome: a deep blue-green that gives the shell a clear spine.
pub fn nav() -> Color32 {
    if is_dark() {
        rgb(18, 35, 40)
    } else {
        rgb(212, 208, 200)
    }
}

/// Warm saffron used sparingly for attention and primary context.
pub fn accent() -> Color32 {
    if is_dark() {
        rgb(232, 174, 82)
    } else {
        rgb(183, 111, 35)
    }
}

pub fn nav_text() -> Color32 {
    if is_dark() {
        rgb(228, 238, 236)
    } else {
        rgb(0, 0, 0)
    }
}

pub fn success() -> Color32 {
    if is_dark() {
        rgb(80, 170, 120)
    } else {
        rgb(47, 109, 83)
    }
}

pub fn danger() -> Color32 {
    if is_dark() {
        rgb(210, 90, 80)
    } else {
        rgb(163, 48, 43)
    }
}

pub fn warning() -> Color32 {
    if is_dark() {
        rgb(210, 160, 60)
    } else {
        rgb(138, 90, 18)
    }
}

pub fn info() -> Color32 {
    if is_dark() {
        rgb(90, 145, 200)
    } else {
        rgb(48, 92, 145)
    }
}

/// Quiet, distinguishable hues for provider lanes on the scheduling board.
pub fn provider_palette() -> [Color32; 6] {
    [
        rgb(15, 111, 108),
        rgb(48, 92, 145),
        rgb(112, 84, 145),
        rgb(160, 106, 40),
        rgb(47, 109, 83),
        rgb(151, 76, 86),
    ]
}

/// Soft blockout colours, still legible when text sits on top of them.
pub fn hold_palette() -> [Color32; 6] {
    [
        rgb(236, 202, 120),
        rgb(176, 201, 227),
        rgb(183, 215, 188),
        rgb(224, 187, 197),
        rgb(172, 211, 205),
        rgb(216, 221, 222),
    ]
}

/// Light status fills for the legacy grid and board block outlines.
pub fn status_fill(status: od_domain::AppointmentStatus) -> Color32 {
    use od_domain::AppointmentStatus as S;
    match status {
        S::Scheduled => rgb(221, 234, 240),
        S::Complete => rgb(220, 235, 225),
        S::Broken => rgb(244, 222, 220),
        S::Planned => rgb(234, 237, 237),
        S::Unscheduled => rgb(245, 233, 209),
        S::UnschedList => rgb(237, 234, 224),
        S::Asap => rgb(248, 224, 199),
        S::PtNote => rgb(246, 239, 199),
        S::PtNoteCompleted => rgb(223, 235, 219),
    }
}

/// Consistent heading treatment for major work surfaces.
pub fn section_heading(ui: &mut egui::Ui, title: &str, description: Option<&str>) {
    ui.horizontal(|ui| {
        ui.label(egui::RichText::new(title).size(18.0).strong().color(ink()));
        if let Some(description) = description {
            ui.label(egui::RichText::new(description).small().color(muted()));
        }
    });
    ui.add_space(3.0);
    ui.separator();
}

/// Apply the design tokens to every egui style (light and dark).
pub fn apply(ctx: &egui::Context, dark: bool) {
    set_dark_mode(dark);
    ctx.all_styles_mut(|style| {
        style.text_styles = [
            (
                TextStyle::Small,
                FontId::new(11.0, FontFamily::Proportional),
            ),
            (TextStyle::Body, FontId::new(13.0, FontFamily::Proportional)),
            (
                TextStyle::Button,
                FontId::new(13.0, FontFamily::Proportional),
            ),
            (
                TextStyle::Monospace,
                FontId::new(12.0, FontFamily::Monospace),
            ),
            (
                TextStyle::Heading,
                FontId::new(19.0, FontFamily::Proportional),
            ),
        ]
        .into();

        // Classic OD density: tight rows, small padding, square controls.
        style.spacing.item_spacing = Vec2::new(5.0, 3.0);
        style.spacing.window_margin = Margin::same(8);
        style.spacing.button_padding = Vec2::new(8.0, 2.0);
        style.spacing.interact_size = Vec2::new(30.0, 20.0);
        style.spacing.extra_text_line_spacing = 1.0;

        let visuals = &mut style.visuals;
        visuals.dark_mode = dark;
        visuals.override_text_color = Some(ink());
        visuals.weak_text_color = Some(muted());
        visuals.hyperlink_color = teal();
        visuals.faint_bg_color = if dark {
            rgb(31, 43, 45)
        } else {
            rgb(232, 239, 238)
        };
        visuals.extreme_bg_color = extreme();
        visuals.text_edit_bg_color = Some(surface());
        visuals.code_bg_color = if dark {
            rgb(30, 43, 45)
        } else {
            rgb(229, 237, 236)
        };
        visuals.warn_fg_color = warning();
        visuals.error_fg_color = danger();
        visuals.panel_fill = panel();
        visuals.window_fill = paper();
        visuals.window_stroke = Stroke::new(1.0, line());
        visuals.window_shadow = egui::Shadow {
            offset: [0, 0],
            blur: 0,
            spread: 0,
            color: Color32::TRANSPARENT,
        };
        visuals.window_corner_radius = CornerRadius::same(0);
        visuals.menu_corner_radius = CornerRadius::same(0);

        let stroke = |color| Stroke::new(1.0, color);
        visuals.widgets.noninteractive = WidgetVisuals {
            bg_fill: panel(),
            weak_bg_fill: panel(),
            bg_stroke: stroke(line()),
            corner_radius: CornerRadius::same(0),
            fg_stroke: stroke(ink()),
            expansion: 0.0,
        };
        visuals.widgets.inactive = WidgetVisuals {
            bg_fill: panel(),
            weak_bg_fill: panel(),
            bg_stroke: stroke(line()),
            corner_radius: CornerRadius::same(0),
            fg_stroke: stroke(ink()),
            expansion: 0.0,
        };
        visuals.widgets.hovered = WidgetVisuals {
            bg_fill: surface_hover(),
            weak_bg_fill: surface_hover(),
            bg_stroke: stroke(teal()),
            corner_radius: CornerRadius::same(0),
            fg_stroke: stroke(ink()),
            expansion: 0.0,
        };
        visuals.widgets.active = WidgetVisuals {
            bg_fill: surface_active(),
            weak_bg_fill: surface_active(),
            bg_stroke: stroke(teal()),
            corner_radius: CornerRadius::same(0),
            fg_stroke: stroke(ink()),
            expansion: 0.0,
        };
        visuals.widgets.open = visuals.widgets.hovered;
        visuals.selection = Selection {
            bg_fill: surface_active(),
            stroke: stroke(teal()),
        };
    });
}

/// A floating dialog that always stays inside the native viewport.
///
/// egui keeps an oversized window partly visible but lets its body run past
/// the app window, where lower buttons cannot be clicked. Bounding the frame
/// to the viewport and making the body scrollable keeps every control
/// reachable on short or narrow displays.
pub struct AppWindow<'a> {
    inner: egui::Window<'a>,
}

impl<'a> AppWindow<'a> {
    pub fn new(title: impl Into<egui::WidgetText>) -> Self {
        Self {
            inner: egui::Window::new(title),
        }
    }

    pub fn open(mut self, open: &'a mut bool) -> Self {
        self.inner = self.inner.open(open);
        self
    }

    pub fn resizable(mut self, resizable: impl Into<egui::Vec2b>) -> Self {
        self.inner = self.inner.resizable(resizable);
        self
    }

    pub fn default_width(mut self, width: f32) -> Self {
        self.inner = self.inner.default_width(width);
        self
    }

    pub fn default_height(mut self, height: f32) -> Self {
        self.inner = self.inner.default_height(height);
        self
    }

    pub fn anchor(mut self, align: egui::Align2, offset: impl Into<Vec2>) -> Self {
        self.inner = self.inner.anchor(align, offset);
        self
    }

    pub fn collapsible(mut self, collapsible: bool) -> Self {
        self.inner = self.inner.collapsible(collapsible);
        self
    }

    pub fn title_bar(mut self, title_bar: bool) -> Self {
        self.inner = self.inner.title_bar(title_bar);
        self
    }

    pub fn show<R>(
        self,
        ctx: &egui::Context,
        add_contents: impl FnOnce(&mut egui::Ui) -> R,
    ) -> Option<egui::InnerResponse<Option<R>>> {
        let rect = ctx.content_rect();
        let max_size = (rect.size() - Vec2::splat(24.0)).max(Vec2::new(280.0, 180.0));
        self.inner
            .constrain_to(rect)
            .max_size(max_size)
            .vscroll(true)
            .show(ctx, add_contents)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokens_are_light_and_legible() {
        assert!(ink().r() < 60 && ink().g() < 80);
        assert!(teal().r() < 40 && teal().g() > 90);
        assert!(paper().r() > 230);
        assert!(success().g() > success().r());
    }
}
