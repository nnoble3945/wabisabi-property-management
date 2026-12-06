# One-time UI theme and language review

Scope: WabiSabi Portfolio, property details, financial overview, maintenance
register, and global responsive styling. Applied on branch
`feature/maintenance-task-register` before maintenance functional acceptance.

## Instructions reviewed

- Repository `AGENTS.md` (read directly from this feature branch), especially
  guidance to use direct titles, clear actions, functional information density,
  and preserve accessibility and technical explanations.
- Installed **AI Language & Experience Standards** skill, including UX and
  language anti-pattern references, technical writing guidance, and the
  editorial checklist.

`AGENTS.md` is currently a portable general guidance file, not a
WabiSabi-specific specification. It was read and followed, **not modified**.

## Theme changes

- Deep sidebar evergreen: `#172B22`; active navigation: `#2E543F`.
- Primary accent and links: `#2B6548`; hover/press: `#1F4A36`.
- Supporting sage surfaces: `#E9F3EB`; page background: `#F5F8F4`.
- Chart property-value line uses forest green; equity uses an olive green
  (`#5B7B36`); mortgage principal uses gray with a dashed line/legend so
  differences are not conveyed only by color.
- Buttons, focus rings, links, data table fills, inputs, and informational
  notices use coordinated green/neutral shades instead of blue.
- Error/destructive red and warning amber remain differentiated.

Computed WCAG contrast checks against the intended backgrounds:

| Pair | Ratio |
| --- | ---: |
| `#2B6548` / white (primary text/links) | 6.87:1 |
| White / `#2E543F` (active navigation) | 7.97:1 |
| `#C2D3C5` / `#172B22` (sidebar links) | 9.55:1 |
| `#5B7B36` / white (equity line/legend) | 4.85:1 |

Contrast checks do not substitute for visual browser verification of focus,
hover, disabled states, and all device sizes.

## One-time language/experience check

**Updated:**
- Portfolio heading is simply `Portfolio`. Removed a generic introductory
  sentence and redundant eyebrow.
- Removed repeated descriptions under `Property portfolio`, the maintenance
  page, the maintenance register, and property-profile management sections.
- Replaced the vague cash-flow placeholder with `Not available yet`.
- Simplified Add property, Add mortgage, and Add task action labels.
- Removed repeated `Secure personal portfolio workspace` footer copy, which
  duplicated branding and implied an unverified security claim.
- Clarified that portfolio values and balances are manually recorded and
  equity is estimated.

**Intentionally retained:**
- Missing mortgage/valuation notices, partial-total coverage, equity and loan
  forecast assumptions, source dates, and prospective property treatment.
- Form labels, amount units, due-date indicators, empty states, validation and
  error recovery instructions.
- Status differentiation for completed, overdue, cancelled and blocked tasks.
- Existing mobile navigation behavior and desktop sticky sidebar.

## Verification

`tests/theme-language.test.mjs` adds five source/contrast regressions.
All five passed in a focused code-level run using the connected repository
content. Full `npm run check`, `npm run build`, authenticated browser
testing and deployment smoke testing **have not yet been run by the assistant**.

## Manual acceptance before merge

- [ ] Review Portfolio, Maintenance and property details on desktop and mobile.
- [ ] Verify forest-green header/navigation, links, buttons, selection/focus
      states, table and financial-card surfaces.
- [ ] Confirm chart lines and legend remain visually distinguishable.
- [ ] Confirm warnings/error statuses remain amber/red and are readable.
- [ ] Check data labels, valuation and equity caveats, empty states, and form
      submission errors are still clear.
- [ ] Run `npm run check`, `npm run build`, and a local Chrome/mobile smoke test.
- [ ] Merge PR only after maintenance function testing and checks pass.
