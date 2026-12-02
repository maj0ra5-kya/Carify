---
name: Onyx Corsa
colors:
  surface: '#151313'
  surface-dim: '#151313'
  surface-bright: '#3b3838'
  surface-container-lowest: '#0f0e0e'
  surface-container-low: '#1d1b1b'
  surface-container: '#211f1f'
  surface-container-high: '#2c2929'
  surface-container-highest: '#373434'
  on-surface: '#e7e1e1'
  on-surface-variant: '#e3bdc1'
  inverse-surface: '#e7e1e1'
  inverse-on-surface: '#323030'
  outline: '#aa888c'
  outline-variant: '#5b4043'
  surface-tint: '#ffb2bb'
  primary: '#ffb2bb'
  on-primary: '#670022'
  primary-container: '#ff4f76'
  on-primary-container: '#5a001d'
  inverse-primary: '#bd0345'
  secondary: '#ffb785'
  on-secondary: '#502400'
  secondary-container: '#f17b00'
  on-secondary-container: '#542600'
  tertiary: '#35dcd8'
  on-tertiary: '#003736'
  tertiary-container: '#00a19e'
  on-tertiary-container: '#00302e'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#ffd9dd'
  primary-fixed-dim: '#ffb2bb'
  on-primary-fixed: '#400012'
  on-primary-fixed-variant: '#910033'
  secondary-fixed: '#ffdcc6'
  secondary-fixed-dim: '#ffb785'
  on-secondary-fixed: '#301400'
  on-secondary-fixed-variant: '#723600'
  tertiary-fixed: '#5ef8f4'
  tertiary-fixed-dim: '#35dcd8'
  on-tertiary-fixed: '#00201f'
  on-tertiary-fixed-variant: '#00504e'
  background: '#151313'
  on-background: '#e7e1e1'
  surface-variant: '#373434'
typography:
  display:
    fontFamily: Roboto Flex
    fontSize: 44px
    fontWeight: '700'
    lineHeight: 48px
  headline-lg:
    fontFamily: Roboto Flex
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 36px
  headline-md:
    fontFamily: Roboto Flex
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 28px
  headline-sm:
    fontFamily: Roboto Flex
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 24px
  metric-xl:
    fontFamily: Roboto Flex
    fontSize: 40px
    fontWeight: '700'
    lineHeight: 44px
  metric-md:
    fontFamily: Roboto Flex
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 32px
  title-md:
    fontFamily: Roboto Flex
    fontSize: 17px
    fontWeight: '600'
    lineHeight: 22px
  body-lg:
    fontFamily: Roboto Flex
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Roboto Flex
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Roboto Flex
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 18px
  label-lg:
    fontFamily: Roboto Flex
    fontSize: 13px
    fontWeight: '600'
    lineHeight: 16px
  label-md:
    fontFamily: Roboto Flex
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
  label-technical:
    fontFamily: Roboto Flex
    fontSize: 10px
    fontWeight: '700'
    lineHeight: 12px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-sm: 0.75rem
  margin: 1rem
  margin-tablet: 2rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

This design system channels the refined, high-performance spirit of Italian grand touring into a mobile-first digital cockpit. Tailored for dedicated vehicle owners and performance enthusiasts, the interface conveys precision, technical mastery, and athletic speed. It delivers an immediate feeling of control and diagnostic clarity, transforming routine car maintenance into an engaging, high-end ownership ritual.

The visual direction fuses **High-Contrast Digital Cockpit** architecture with **Tactile Precision**. Deep onyx foundations eliminate peripheral distractions, allowing telemetry data, diagnostic metrics, and status badges to slice through with vibrant luminescence. Crisp structural boundaries, micro-borders, and disciplined typography recall bespoke physical switchgear and instrument clusters found in Italian hypercars.

## Colors

The palette operates on pure dark-mode dynamics:

- **Primary (`#FF4571`)**: High-intensity racing crimson. Reserved for mission-critical actions, active telemetry states, primary conversion targets, and live diagnostic alerts.
- **On Primary (`#280A0F`)**: Deep carbon-wine tint ensuring optimal legibility across active primary CTA surfaces.
- **Primary Soft (`#461921`)**: Muted ruby container tone for selected segment states, glowing chip backgrounds, and alert card underlays.
- **Secondary (`#F27B00`)**: Tachometer amber. Handles pending maintenance, mechanical reminders, torque/pressure indicators, and active warnings.
- **Tertiary (`#28D5D1`)**: Electric cyan. Highlights fluid levels, electrical telemetry, hybrid/EV dynamics, and eco-efficiency metrics.
- **Background (`#060606`)**: Pure abyssal onyx base canvas to maximize display contrast and eliminate bezel perception.
- **Surface (`#1B1919`)**: Primary cockpit card fill, offering separation from canvas with a subtle warm graphite warmth.
- **Surface 2 (`#232020`)**: Elevated modules, modal sheets, and inset telemetry readouts.
- **Ink (`#FAF7F7`)**: Crisp white primary text and headline values.
- **Ink 2 (`#B2ACAD`)**: Secondary metadata, technical subheads, and inactive icons.
- **Line (`#2D2929`)**: Chiseled container borders, structural partition rules, and track guides.
- **Inverse (`#41141D`)**: Inverted container base for high-visibility dynamic badges.
- **Status States**: Success (`#61DF84`), Warning (`#FFC047`), and Danger (`#FF676F`).

## Typography

The typography utilizes the adaptable and modern **Roboto Flex** font family across all roles, from headlines and speedometers to technical data and UI labels.

- **Display & Metrics**: Set in Roboto Flex with bold weights and tight leading. Numbers and abbreviations inherit tabular figures to avoid layout jitter during live diagnostic updates.
- **Body & Controls**: Roboto Flex provides crisp legibility in dark environments. Tracking on `label-technical` is expanded (+0.05em to +0.08em) and rendered in uppercase to simulate instrument labels.

## Layout & Spacing

The layout model is anchored on an 8pt spatial grid with a 4pt baseline for micro-alignments:

- **Mobile Canvas**: Follows a 4-column fluid layout with `16px` outer margins and `12px` to `16px` gutters. Content blocks stretch edge-to-edge with internal padding to mimic modular dash screens.
- **Tablet / In-Car Displays**: Transitions to an 8-column layout with `32px` margins and `16px` gutters, accommodating split-view vehicle diagrams on the left and service timelines on the right.
- **Rhythm**: Element clusters rely on `space-xs` (4px) and `space-sm` (8px). Structural cards and diagnostic modules isolate via `space-md` (16px) or `space-lg` (24px).

## Elevation & Depth

Visual hierarchy uses a calibrated blend of **chiseled micro-borders**, **tonal stacking**, and **targeted neon aura**:

- **Ground (Base Canvas)**: `#060606` hosts background graphics, full-bleed vehicle renders, and deep grid lines.
- **Level 1 (Cards & Dashboard Panels)**: `#1B1919` framed with a 1px solid border of `#2D2929`. Shadows are bypassed in favor of crisp structural boundary contrast.
- **Level 2 (Active Cards & Floating Sheets)**: `#232020` elevated with a 1px solid border of `#2D2929` and a localized downward falloff: `0 8px 24px rgba(0, 0, 0, 0.7)`.
- **Neon Luminescence (Focus & Critical Events)**: Interactive or emergency elements project an ambient colored glow:
  - Primary button / Active status: `0 0 16px rgba(255, 69, 113, 0.35)`
  - Warning notification: `0 0 16px rgba(242, 123, 0, 0.3)`
  - EV / Diagnostic focus: `0 0 16px rgba(40, 213, 209, 0.3)`

## Shapes

The design system maintains a balanced **Rounded (`2`)** geometry that evokes engineered interior modules rather than generic soft bubbles.

- **Cards & Data Modules**: Defined by an 8px (`0.5rem`) corner radius, creating an angled, chassis-like container frame.
- **Primary Buttons & Sliders**: 8px (`0.5rem`) for standard touch triggers; select telemetry capsules and pill badges scale up to 16px–24px.
- **Modal Sheets & Overlays**: Top-edge radii are rounded to 16px (`1rem`) to clearly demark layered elevation over the cockpit view.

## Components

### Buttons
- **Primary**: Solid `#FF4571` background, `#280A0F` typography (Roboto Flex SemiBold), 8px radius. Height: 48px. Includes ambient crimson glow on touch states.
- **Secondary**: `#232020` background, 1px solid `#2D2929` border, `#FAF7F7` text. Active touch introduces a `#FF4571` border highlight.
- **Ghost / Technical**: Transparent surface with `#B2ACAD` text and 24px Material Symbols Outlined icons.

### Diagnostic Cards & Gauges
- **Base Card**: Container built from `#1B1919`, 1px border in `#2D2929`, 16px padding.
- **Metric Modules**: Roboto Flex numerical values paired with small-caps Geist labels (`label-technical`) in `#B2ACAD`.
- **Vehicle Status Bar**: Progress bars utilize `#232020` track with dynamic fill in `#FF4571` (service due), `#F27B00` (inspection upcoming), or `#28D5D1` (fluids nominal).

### Chips & Filter Tabs
- **Default Chip**: Height: 32px. `#1B1919` background, `#2D2929` stroke, `#B2ACAD` label.
- **Active Filter**: `#461921` background with 1px `#FF4571` stroke and `#FAF7F7` text.

### Inputs & Selectors
- **Input Fields**: Height: 48px. Surface `#1B1919`, stroke `#2D2929`, text `#FAF7F7`, placeholder `#B2ACAD`. Focused state transitions stroke to `#FF4571` accompanied by a 2px outer aura.
- **Checkboxes & Radios**: 20px `#1B1919` boxes with 1px `#2D2929` stroke. Checked state replaces fill with `#FF4571` and renders a `#280A0F` check glyph.

### Lists & Service Logs
- **Log Rows**: Separated by 1px horizontal `#2D2929` hairline dividers. Leading icon container in `#232020`, title in `#FAF7F7` Roboto Flex 14px, timestamp in `#B2ACAD` Roboto Flex 13px, trailing cost or mileage in `#FAF7F7` Roboto Flex 16px.

### Specialized Component: Vehicle Telemetry Badge
- **Capsule**: `#41141D` inverse fill, `#FF4571` typography, accompanied by a pulsing 6px `#FF4571` live tracking dot for vehicle Bluetooth OBD-II link status.