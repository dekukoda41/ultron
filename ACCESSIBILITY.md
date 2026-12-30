# Accessibility

ULTRON aims to be usable with a keyboard, a pointer and assistive technology, in English, French and Arabic (RTL).
This file records what the project does today, how to test it, and where gaps remain.

## Current practices

- **Keyboard access**: all primary actions are native buttons or links. Modal dialogs trap focus, close with Escape,
  and restore focus to the trigger. Nested dialogs share a single topmost handler. The sidebar drawer closes with Escape
  and makes the closed drawer inert.
- **Semantic structure**: landmarks (`header`, `nav`, `main`, footer), labelled form fields, breadcrumb navigation,
  and descriptive button labels. Model selection uses an ARIA combobox/listbox pattern with arrow, Home/End and Enter
  support.
- **Focus visibility**: interactive controls have visible focus rings in both themes. The landing page uses a skip link.
- **Direction and language**: Arabic switches the interface to `dir="rtl"`; layout uses logical CSS properties.
- **Motion**: animations and smooth scrolling respect `prefers-reduced-motion`. Status messages are announced through
  polite live regions where practical.
- **Colour**: both the website and desktop palettes were adjusted for WCAG AA text and focus contrast (deep signal red for primary controls, tuned muted text, cyan focus rings, distinct light/dark tokens). Contrast is reviewed when tokens change, but has not been exhaustively audited on every screen.
- **Website**: landing pages and docs use one `h1` per page, localized 404 pages with `noindex`, a focus-trapped mobile navigation drawer that closes on Escape/outside click/resize, RTL logical properties and self-hosted subset fonts. Build validation enforces links, fragments, metadata and accessibility-adjacent structural rules.

## Known limitations

- No independent WCAG audit has been completed yet. Treat this document as a description of intent and current
  practice, not a certification.
- Some long-running operations (planning, applying) report progress through text rather than a full ARIA progress
  widget.
- Inline-edited filenames and dense data tables are usable from the keyboard, but screen-reader ergonomics could be
  improved.
- The desktop app is not yet tested with every OS screen reader (Orca, Narrator, VoiceOver).

## Reporting an accessibility issue

Open a GitHub issue labelled `accessibility` with the screen reader or input method, operating system, language and
theme. If the report contains anything sensitive, follow [SECURITY.md](SECURITY.md) instead.

## Manual checks for contributors

1. Navigate each changed screen with Tab and Shift+Tab only; activate controls with Enter and Space.
2. Open and close every dialog with Escape; confirm focus returns to the trigger.
3. Switch to Arabic from the header and check that no control is clipped or unreachable.
4. Enable reduced motion at the OS level and confirm no content depends on animation.
5. Run a browser or accessibility tree inspection on changed UI; attach findings to the pull request when relevant.
