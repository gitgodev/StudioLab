# Reference Material

This folder holds research references only. Nothing here is product source code.

## Rules

- **Never commit raw BandLab account pages.** The `window.fromAPI` payload contains personal data (email, birthday, profile IDs, linked accounts).
- Store sanitized snapshots in `reference/snapshots/` with a header noting the source URL, capture date, and app version.
- Use `reference/raw/` for unsanitized captures locally, and exclude it from version control.
- Do not copy BandLab markup, styles, scripts, images, fonts, sounds, or copy text into `apps/` or `packages/`.
- Do not execute scripts from saved pages.
- Record findings as short notes and product requirements in `docs/BUILD_REFERENCE.md`.

## Sanitizing a saved HTML page

1. Open the HTML as plain text — do not load it in a browser with network access.
2. Remove the inline script that assigns `window.fromAPI` (or replace the whole object with `window.fromAPI = {}`).
3. Search for and remove emails, usernames, account IDs, profile URLs, and tracking parameters.
4. Keep only the structure relevant to research: meta tags, shell components, and navigation layout notes.
5. Save as `reference/snapshots/bandlab-home-YYYY-MM-DD.sanitized.html`.
