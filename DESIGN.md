---
name: Oakspan Systems Agency HQ
description: An office-first pixel-art woodland headquarters with readable working rooms.
colors:
  game-bg: "#101c16"
  game-panel: "#192b20"
  game-inset: "#122219"
  game-raised: "#283e2b"
  game-line: "#40533b"
  game-line-strong: "#82936b"
  game-text: "#f2ecd8"
  game-muted: "#bdc7a7"
  game-mint: "#b4d88b"
  game-gold: "#e8c078"
  game-cyan: "#a8d5a0"
  game-mauve: "#c5ce99"
  game-red: "#f0ac92"
  game-positive-bg: "#253d28"
  game-attention-bg: "#433722"
  game-danger-bg: "#462e25"
  game-focus: "#f3d794"
  game-on-accent: "#172719"
  game-timber: "#765234"
  game-timber-dark: "#382c20"
  game-timber-light: "#ad8450"
  demo-paper: "#fffef9"
  demo-ground: "#f5f3eb"
  demo-canvas: "#f6f4ec"
  demo-forest: "#183e31"
  demo-ink: "#243c31"
  demo-muted: "#637064"
  demo-border: "#d9ded1"
  demo-lime: "#d9ed93"
typography:
  display:
    fontFamily: "'Pixelify Sans Variable', 'Pixelify Sans', sans-serif"
    fontSize: "32px"
    fontWeight: 550
    lineHeight: 1.15
    letterSpacing: "0"
  headline:
    fontFamily: "'Pixelify Sans Variable', 'Pixelify Sans', sans-serif"
    fontSize: "23px"
    fontWeight: 550
    lineHeight: 1.25
    letterSpacing: "0"
  body:
    fontFamily: "'Manrope Variable', Manrope, sans-serif"
    fontSize: "13px"
    lineHeight: 1.65
  button:
    fontFamily: "'Manrope Variable', Manrope, sans-serif"
    fontSize: "12px"
    fontWeight: 750
    lineHeight: 1.6
  field:
    fontFamily: "'Manrope Variable', Manrope, sans-serif"
    fontSize: "13px"
    fontWeight: 450
    lineHeight: 1.6
  badge:
    fontFamily: "'Manrope Variable', Manrope, sans-serif"
    fontSize: "11px"
    fontWeight: 750
    lineHeight: 1.6
  code:
    fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace"
    fontSize: "13px"
rounded:
  square: "0"
  control: "2px"
  panel: "3px"
  demo-control: "6px"
  demo-panel: "12px"
spacing:
  small: "8px"
  medium: "16px"
  inset: "20px"
  large: "24px"
  shell: "28px"
components:
  button-primary:
    backgroundColor: "{colors.game-mint}"
    textColor: "{colors.game-on-accent}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "10px 14px"
  button-primary-hover:
    backgroundColor: "{colors.game-text}"
  button-secondary:
    backgroundColor: "{colors.game-inset}"
    textColor: "{colors.game-text}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "10px 14px"
  button-secondary-hover:
    backgroundColor: "{colors.game-raised}"
  button-danger:
    backgroundColor: "{colors.game-red}"
    textColor: "{colors.game-bg}"
    rounded: "{rounded.control}"
    padding: "10px 14px"
  field:
    backgroundColor: "{colors.game-inset}"
    textColor: "{colors.game-text}"
    typography: "{typography.field}"
    rounded: "{rounded.control}"
    padding: "10px 12px"
  nav-active:
    backgroundColor: "{colors.game-panel}"
    textColor: "{colors.game-mint}"
    rounded: "{rounded.square}"
    padding: "8px 13px"
  badge:
    backgroundColor: "{colors.game-raised}"
    textColor: "{colors.game-text}"
    typography: "{typography.badge}"
    rounded: "{rounded.control}"
    padding: "3px 8px"
  game-panel:
    backgroundColor: "{colors.game-panel}"
    rounded: "{rounded.panel}"
---

# Design System: Oakspan Systems Agency HQ

## Overview

**Creative North Star: "The Woodland Agency Office"**

The internal agency is an office-first pixel-art business-management game. A cutaway building, furnished rooms, and agent characters make the office the primary destination; a compact resource HUD and mission ledger frame it rather than replacing it with a conventional dashboard.

Deep evergreen work surfaces, oak-and-bark architectural trim, fern and amber accents, Pixelify headings, and parchment-tinted Manrope copy connect the woodland building to its entered workspaces. Original raster trees form a canopy behind the rooftop sign, not a replacement for the office. The world represents real saved business records: room entry never spends money, and character presence does not imply autonomous work. Scout is the implemented research worker; other characters represent manual workspaces.

**Key Characteristics:**
- Pixel-art office architecture is the primary navigation.
- Evergreen and moss surfaces with fern, lichen, amber, and warm oak accents.
- Pixel display typography paired with readable operational text.
- Square rooms, near-square controls, and structural floor dividers.
- Text-labeled resources, missions, and states grounded in saved work.

This refresh records the approved implemented world in `src/game.css`, `src/office.css`, and `src/OfficeBuilding.tsx`, with inherited controls from `src/styles.css`. Frontmatter is normative for extracted values, not a claim that every value is a global CSS token. Internal tokens are scoped to `.game-shell`; its aliases translate shared business widgets. The separate light `/demo` domain retains the root stylesheet and is not reskinned as the game.

## Colors

### Primary
- **Game mint** is the fern primary-action color, identifying level progress, positive states, and selected utility navigation; **game-on-accent** is its dark action text.
- **Game cyan**, retained as an internal token name, is now a pale fern green for links and secondary interaction cues.

### Secondary
- **Game gold** is warm amber for mission rewards, prerequisites, and attention states.
- **Game mauve**, retained as an internal token name, is now pale lichen in the room-accent vocabulary, not a universal primary action.
- **Game red** identifies destructive actions and error states. Dedicated positive, attention, and danger backgrounds retain readable paired text.

### Neutral
- **Game background**, **inset**, **panel**, and **raised** create evergreen and pine work surfaces. **Line** and **line-strong** separate controls. **Timber**, **timber-dark**, and **timber-light** give the architecture warm oak beams, bark insets, and lighter trim.
- **Game text** is parchment-tinted; **muted** is a readable moss-tinted secondary label. **Game focus** is the amber keyboard outline, distinct from fern selection.
- The demo-prefixed frontmatter entries describe the separate light domain: forest header, warm canvas and paper, green ink, muted copy, fine borders, and lime accents. They are not internal game tokens.

**The Scope Rule.** Keep the office palette inside the game shell; preserve the separate light fictional-client demo.

## Typography

**Display Font:** locally bundled Pixelify Sans Variable, with Pixelify Sans and sans-serif fallbacks. Office lintels and architectural labels use their explicit Pixelify Sans Variable stack.

**Body Font:** locally bundled Manrope Variable, with Manrope and sans-serif fallbacks. Business copy, form controls, and resource numbers remain readable rather than pixelating all text.

**Command Font:** the local setup command uses the system monospace stack in the frontmatter code role. This is a functional code treatment, not another brand display font. Per-component pixel sizes are intentional optical sizing, not one universal heading scale.

Headings use the frontmatter display and headline roles. The office view title is (30px), becoming (27px) at (600px); entered-room titles are (35px), becoming (30px). Room lintels use weight (500), `clamp(14px, 1.15vw, 18px)`, and line height (1.1), becoming (18px) on mobile. HUD level text is (22px), weight (550), becoming (20px). Supporting labels commonly use (10–12px); numeric resources use tabular numerals.

The separate demo uses Manrope throughout. Its story heading is (40px), weight (650), line height (1.22), with (35px), (32px), and (33px) overrides at (1180px), (900px), and (700px). It is not the game's display role.

## Layout

The shell stacks a top line, resource HUD, wrapping utility navigation, and centered main area capped at (1720px), with (22px 28px 32px) main padding. The agency view pairs a flexible office with a (288px) ledger and (22px) gap. At widths at least (1500px), the ledger is (310px) with a (26px) gap; at most (1100px), it is (260px) with a (16px) gap. Entered workstations cap at (1340px).

The building has three named floors: Strategy, Studio, and Records. Each uses a (24px) floor-marker column and three room columns; Archive spans two columns. Room scenes use a (12 / 7) aspect ratio; the wide Archive uses (24 / 7). Actual PNG room scenery and character sprites are decorative layers, rendered pixelated, with accessible room names and descriptions on the button.

The rooftop reserves (116px), or (108px) at (700px) and below, for the decorative pixel-rendered `/game/forest-canopy.png` background. The raster repeats horizontally within the roof bounds, behind the opaque oak sign and roof fixtures; it never overlays room controls.

At (850px), the office/ledger stack, the ledger becomes two columns, the HUD becomes three columns, and room summaries stack. At (700px), office rooms become a single column within each floor, floor markers narrow to (18px), and Archive returns to the normal scene ratio without its mirrored extension. At (600px), the ledger becomes one column, the HUD level spans a two-column resource grid, and utility navigation wraps with approximately three items per row. Main padding becomes (19px 14px 28px). Buttons retain (44px) minimum height; fields become (46px) high with (16px) text; forms stack.

The light demo has its own (1340px) content cap and story/form grid, stacking at (700px). Its canvas and composition remain separate from office navigation.

## Elevation & Depth

Depth is architectural rather than floating-card elevation: dark evergreen inset regions, pixel-art furniture and character layers, a (5px) oak building frame, (7px) timber floor separators, and adjoining room bays. Bark-dark floor markers, a timber roof sign, and an oak foundation ground the forest setting. Game panels use fine borders without resting box shadows. No glass or ambient card-shadow system is implemented.

Shared interactive color transitions are (160ms ease). Office-room backgrounds and threshold opacity use (140ms ease-out). Hover brightens the threshold and subtly mixes the room accent into the panel; rooms do not lift or scale. The global reduced-motion query removes transitions and animations and restores automatic scrolling; office-specific reduced-motion rules also remove room and threshold transitions.

## Shapes

Office rooms and utility navigation are square. Business buttons, fields, badges, and success messages have (2px) corners; panels and notices use (3px). State lights and HUD progress bars are square-edged. Building frames, lintels, plaques, floor markers, and the roof sign provide a consistent constructed silhouette.

The demo deliberately keeps softer (6px) action corners, (5px) fields, and (12px) panels. Those shapes do not describe internal rooms.

## Components

### Buttons

Fern primary actions use dark accent text; the inherited lime variant is translated to the same treatment. Secondary actions use an inset fill, strong border, and parchment-tinted text. Destructive actions use game red with dark background text. All use (44px) minimum height, (10px 14px) padding, weight (750), and (2px) corners. Primary and destructive hover become game text; secondary hover becomes raised with a pale-fern border. Disabled actions retain opacity (0.48) and a not-allowed cursor. No distinct pressed transform is implemented.

General keyboard focus is a (3px) game-focus outline with (4px) offset. Text actions remain pale fern with parchment-text hover and the inherited underline treatment.

### Chips

Noninteractive badges use raised/light-text, positive-background/mint, attention-background/gold, or danger-background/red pairs. They have (3px 8px) base padding, (11px) type, and (2px) corners; dense record lists retain local size overrides. They have no invented hover or pressed behavior.

### Cards / Containers

Game panels are dark bordered worksurfaces with (3px) corners. Headers use (17px 18px) padding and bodies (0 20px 20px); mobile headers use (16px) and bodies (0 16px 18px). Shared business panels keep their own internal layout. Mission rewards are gold, progress is mint, and real activity records appear in the feed rather than decorative simulated chatter.

### Inputs / Fields

Fields use inset backgrounds, strong borders, light text, mint carets, and muted placeholders. Hover borders become cyan. Keyboard focus uses a (2px) game-focus outline, (3px) offset, and matching border. Base padding is inherited as (10px 12px), with the shared (700px) mobile padding override of (10px). Game mobile sizing is finalized at (600px). Textareas retain vertical resizing and a (95px) minimum height. Checkboxes are (20px) with mint accents. Error notices carry explanatory text; no separate invalid-field skin is implemented.

### Navigation

The building is primary navigation: each room is a semantic button named “Enter [room]”, with a descriptive accessible summary. Utility navigation is a wrapping horizontal strip with (44px) targets, muted default labels, raised/light hover, and a bordered panel/mint active state. It stays visible and wraps on mobile rather than becoming the former rail drawer.

### Signature Office Rooms and HUD

Each room combines an accent-colored Pixelify lintel, pixel scene and character, threshold line, and plaque with agent name, textual state, count, and Enter action. Hover/focus reveals “workspace” beside Enter, except at the compact desktop breakpoint (701–1050px); mobile displays it. Room focus uses a (3px) room-accent outline with (3px) offset. Decorative images are hidden from assistive technology; the button retains the full description.

The HUD uses separated resource cells, tabular values, a Pixelify level label, and a square (6px) mint progress meter. XP represents distinct current saved milestones, not email volume or fictional requests. Characters and room labels do not imply live sending, payments, revenue, or deployment.

## Do's and Don'ts

### Do:
- **Do** keep the pixel office as the primary destination and make rooms keyboard-operable.
- **Do** pair Pixelify headings with Manrope business text and visible field labels.
- **Do** preserve textual state labels and derive progress from saved milestones.
- **Do** preserve mobile room stacking, large targets, visible focus, and reduced-motion behavior.
- **Do** keep the light demo visually separate from the game shell.

### Don't:
- **Don't** replace the woodland pixel headquarters with a conventional forest-and-cream dashboard.
- **Don't** replace the architectural room system with rounded paper cards carrying game labels.
- **Don't** imply autonomous workers or financial activity that the backend does not implement.
- **Don't** spend resources on room entry or award XP for email volume or fictional requests.
- **Don't** assume game-shell custom properties exist on the document root.
