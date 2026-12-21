---
name: NextHire AI
description: Approved desktop landing and dashboard with charcoal navigation, illuminated career artwork, spectrum highlights and mint actions.
colors:
  canvas: "#131417"
  navigation: "#1E1F26"
  toolbar: "#000000"
  panel: "#1C1D23"
  inset: "#252730"
  active: "#484B56"
  rule: "#454854"
  ink: "#FFFFFF"
  secondary: "#C3C6D3"
  primary: "#47CF73"
  action-ink: "#07120A"
  input: "#101115"
  link: "#65DFFF"
  cyan: "#12DDEC"
  yellow: "#FFE15C"
  violet: "#D699FF"
  interview: "#4BEF96"
  interview-ink: "#091B12"
  error: "#FF969E"
typography:
  display:
    fontFamily: "Montserrat Variable, sans-serif"
    fontWeight: 900
    fontSize: "4.51vw"
    lineHeight: 1.3
    letterSpacing: "-0.035em"
  greeting:
    fontFamily: "Montserrat Variable, sans-serif"
    fontWeight: 900
    fontSize: "3.26vw"
    lineHeight: 1.22
    letterSpacing: "-0.04em"
  body:
    fontFamily: "Lato, sans-serif"
    fontWeight: 400
    fontSize: "1rem"
    lineHeight: 1.45
rounded:
  button: "5px"
  panel: "8px"
  banner: "12px"
spacing:
  small: "8px"
  normal: "16px"
  gutter: "24px"
  section: "48px"
components:
  primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.action-ink}"
    rounded: "{rounded.button}"
    padding: "0.55em 1.1em"
  secondary:
    backgroundColor: "{colors.inset}"
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
    padding: "0.55em 1.1em"
  danger:
    backgroundColor: "{colors.inset}"
    textColor: "{colors.error}"
    rounded: "{rounded.button}"
  interview-shortcut:
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "0.3rem"
  search:
    backgroundColor: "{colors.inset}"
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
    height: "2.72rem"
  field:
    backgroundColor: "{colors.input}"
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
    padding: "0.62em"
  tabs:
    backgroundColor: "{colors.navigation}"
    textColor: "{colors.secondary}"
  status-interview:
    backgroundColor: "{colors.interview}"
    textColor: "{colors.interview-ink}"
    rounded: "{rounded.button}"
    padding: "0.21em 0.7em"
  metric:
    rounded: "{rounded.panel}"
    padding: "1.05vw 1.48vw 0.8vw"
  stripe:
    textColor: "{colors.ink}"
    typography: "{typography.display}"
---

# NextHire AI design system

## Overview

**Creative North Star** — The career montage

**Approved visual direction.** The [landing page](.impeccable/mocks/home.png) and [dashboard](.impeccable/mocks/dashboard.png) at 1672 × 941 supersede the indigo and paper proposal. The same dark navigation surrounds a dramatic introduction and a practical workspace. The tilted application, resume and interview sheets connect the two views. The outlined N belongs beside the NextHire AI name.

[CodePen](https://codepen.io/) informs the dark shell, moving highlights, bold type, thin gradient frames and scroll effects. Keep NextHire AI's own content and artwork. The landing composition is a full-width, dimly lit career montage. The dashboard condenses it into a short welcome banner so a person can check a deadline or start practicing immediately.

**Key characteristics**

- Charcoal navigation and a black search toolbar frame both views.
- Narrow spectrum bands run behind heavy white headings.
- Mint buttons mark the next action.

## Colors

Use the named colors above for the primary surfaces. White sits on charcoal. Reserve black for the toolbar and text on mint actions. Use cyan for links and applications, yellow for the selected tab and interviews, violet for resume results and mint for readiness. Pair labeled statuses with distinct fills. Leave unavailable metrics unscored. The lightest spectrum colors serve as short decorative strips behind white headings with dark separation around the letterforms.

The artwork moves from mustard light at left through burgundy and violet to emerald at right. Keep forms, tables, descriptions and dates on dark, steady backgrounds. The error color accompanies a specific recovery instruction.

## Typography

- Use the heavy, mixed-case Montserrat face for the lockup, statements, numbers and panel headings. Match the broad white strokes of the approved previews. Body copy, buttons, table rows and navigation use Lato. Both families are served locally.
- At reference scale the hero type is approximately 76 px with 98 px between baselines. Preserve the three authored lines. The dashboard greeting is about 56 px. Supporting copy is 25–27 px, panel titles 26 px, metrics 40 px, navigation 20–21 px and metadata 16–18 px. Scale with available width and use comfortable minimums on phones.
- Use tabular numbers for data and a single compact monospaced caption beneath Try Interview. Keep long company names and job titles readable by wrapping.

## Layout

The reference rail occupies 225 px of 1672 px, with 22–28 px side insets. It stays put as content scrolls. A black toolbar carries search on the left and account actions on the right. Use a 4 px spacing base, with 8 px for close relationships, 16 px for controls, 24 px between regions and 48 px between groups.

**Landing.** The toolbar is about 95 px high. The full-bleed artwork begins immediately below it and is about half as high as it is wide. Center the three-line headline slightly left of the artwork midpoint. Place the animation toggle at the upper right. The stepped summary overlaps the lower edge by about half its height. Continue the page with short demonstrations, visible links to the tools and a dashboard preview.

**Dashboard.** Use an 86 px toolbar and a 58 px tab row. Inset the banner and data by about 22 px. At reference size the banner is about 290 px tall. Its right half carries the three overlapping sheets. Follow with four equal linked metrics and a 2:1 split between recent applications and upcoming events. Keep titles, statuses and dates aligned.

**Adaptation.** Scale the desktop layout through laptop sizes. At 980 px and below, move the rail into a keyboard-accessible drawer and allow tabs to scroll locally. At 760 px and below, use two metric columns and stack the lists. At 540 px and below, place the banner artwork beneath the reminder, move each job title below its company and expand search on focus. Keep the three landing lines intact down to 320 CSS px. Also check larger text and long names.

**Dashboard details.** Pair Overview with a house, Applications with a briefcase, Practice history with a rising bar chart and Career readiness with a target. Use a calendar for the interview count. On desktop, reserve roughly 39%, 38% and 23% of the application list for company, role and status. Separate each date from its event with a vertical rule.

## Elevation & Depth

Use a muted background wash to keep the text in front of the slanted panels. Table hierarchy comes from dark surfaces and fine rules. Reserve shadows for floating controls, overlays, drawers and the overlapping hero summary. Keep user data on flat surfaces.

### Motion

The rainbow band runs behind each line from mint through cyan, blue, purple and rose to yellow. Introduce lines in quick succession. Slowly cycle the outline of Try Interview and the stepped summary. Give the montage a restrained drift, bring small career-themed cubes into view below the fold and reveal content on approach. The dashboard keeps a quiet animated sheen and a moving active-tab indicator.

Use roughly 160–220 ms for hover, focus-adjacent color changes and route transitions, and 300–450 ms for entrances. Keep focus immediate. Never delay access until a reveal ends. Honor system reduced motion. Keep the persistent Reduce Animations switch in Settings only and apply it across the app, including the landing page. Disable looping, parallax, scrolling effects and movement when reduced.

## Shapes

Use small corner radii, square color badges, rounded avatar circles, thin divider lines and clean outline icons. The lead summary alone gets the stepped rectangular frame. Account actions use solid fills. Reserve gradient outlines for the interview shortcut and the landing-page accent elements.

## Components

- **Navigation.** The wordmark returns home. Highlight the current sidebar destination with a full slate fill. Underline the current dashboard tab in yellow. Show text labels beside meaningful icons.
- **Search.** A magnifier, plain-language placeholder and information control share the dark field. Search tools and local records. Support Enter, Escape and a keyboard shortcut.
- **Actions.** Use mint for starting practice, creating a profile or adding a job. Secondary buttons use slate. Hover changes lightness and press gives brief feedback. Keep visible focus rings, adequate contrast and 44 px touch targets.
- **Metrics and tables.** Give each metric one thin color band, an outline icon, a number and a label. Make a whole row easy to open by keyboard or touch. Include the status in words. Show a date block beside each upcoming item.
- **Forms.** Give fields persistent labels, explicit errors and a clear way to cancel. Restore focus on closing dialogs. Preserve draft answers through question changes. Explain local storage and sample data before users rely on results.

## Do's and Don'ts

### Do

- **Do** keep the landing page and dashboard visually continuous, including the search bar, rail, green buttons and gradient accents.
- **Do** aim for WCAG 2.2 AA with semantic landmarks, accessible dialogs, visible focus, 4.5:1 text contrast and 3:1 for large text and meaningful control edges.
- **Do** distinguish demo records and local practice feedback from live account data and AI results.

### Don't

- **Don't** embed the mockup as the interface. Keep text selectable, inputs editable and controls functional.
- **Don't** carry the previous paper surface, apricot connector, lavender panels or lime marker into these screens.
- **Don't** obscure important information behind hover, animate working text or infer the likelihood of a job offer from a practice score.
