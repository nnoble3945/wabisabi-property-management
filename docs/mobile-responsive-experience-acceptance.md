# Mobile-responsive experience — implementation and acceptance

## Objective

Make WabiSabi Property Management comfortable to navigate and operate on
iPhone Safari and other narrow mobile browsers without replacing the current
Next.js / React web app. This is an isolated UI/UX story; it does not close
the separately active US23 financial management story.

Azure Boards story number was not supplied in this conversation. Link the
work item to the draft PR when its ID is available.

## Implementation

- At desktop widths (851px and up), the left navigation stays visible
  while scrolling the portfolio or property details. It occupies the viewport
  height, is sticky to the top, and has no separate scroll bar.
- Below 851px, the sidebar returns to normal document flow with its
  interactive mobile menu; it does not trap scrolling or overlay page content.
- Converted `Sidebar` to an interactive client component with a mobile
  Menu/Close toggle; its `aria-expanded` and `aria-controls` values reflect
  menu state. Closing via Escape returns focus to the toggle; navigation
  closes the menu. Desktop links remain available.
- Added a skip-to-content link and `main-content` destinations to the
  portfolio and property-detail pages.
- At narrow widths, the portfolio financial six-column table presents
  readable cards with labeled value, principal, equity, LTV, source/date,
  and debt-status information. The original desktop table is retained.
- At narrow widths, valuation history presents individual cards with
  the same Edit and Delete actions as the desktop table. Both views share
  the existing `ValuationEditForm` and backend APIs; no duplicate save path
  or new financial behavior.
- Inputs and buttons use touch-sized controls and minimum 16px input
  text on phone layouts to avoid unintended Safari input zoom.
- The valuation trend and portfolio forecast charts can scroll within
  their individual regions, not the entire page. Mobile-only swipe
  guidance and focusable chart regions support touch and keyboard.
- Form grids, financial cards, mortgage details, and property layouts
  reflow at phone widths.
- No database migration, new dependencies, server endpoints or PWA setup.

## Automated checks

```powershell
node --test tests/mobile-experience.test.mjs
npm run check
npm run build
```

The mobile tests are source-level regression checks, not substitutes for
real browser and device testing. No database data is modified by these tests.

## Mobile acceptance checklist

- [ ] On a **real iPhone**, open the Azure Dev site in Safari and complete
      Microsoft Entra sign-in; no unexpected redirect loops.
- [ ] At widths 320, 375/390, and 430 pixels, navigation has a visible,
      touch-friendly **Menu** button and accessible links.
- [ ] Mobile menu opens/closes on tap and shows only currently available
      routes as actionable links; planned features remain disabled.
- [ ] Menu closes when navigating, supports Escape on keyboard, returns
      focus to its trigger, and has the correct expanded state.
- [ ] The skip link moves keyboard focus/navigation to main content.
- [ ] Desktop sidebar remains visible and usable at widths over 850px.
- [ ] On a long desktop Portfolio Overview or property page, scroll to the
      bottom and confirm the sidebar never moves, scrolls independently, or
      obscures the content. Main page scrolling works normally.
- [ ] At 850px wide or narrower, the sidebar and opened mobile menu flow with
      the page and remain navigable without a fixed or clipped sidebar.
- [ ] **Portfolio Overview** property list and financial summary cards
      fit portrait without horizontal scrolling of the overall page.
- [ ] Portfolio finance values/debt/equity/LTV are readable in mobile
      cards; labels and missing/stale-data notices are preserved.
- [ ] Forecast opens, scenario/horizon and property-rate controls work
      on iPhone, and the 20-year chart scrolls within its own region.
- [ ] Property profile, mortgage summary and existing mortgage editor
      fit narrow screens. Add/Edit mortgage and cancel/save operations
      still work and persisted values are correct.
- [ ] Valuation history is presented as readable mobile cards, with
      Edit and Delete accessible by touch. Cancel retains the original,
      Save updates one record, Delete still confirms before removal.
- [ ] New property, edit property, and record value estimate forms work
      with native iOS date/numeric keyboards and do not zoom excessively.
- [ ] In landscape and tablet views, no controls become inaccessible.
- [ ] No unintended horizontal scroll of the whole page; chart scrolling
      is intentional and limited to chart regions.
- [ ] No new JavaScript exceptions, hydration errors, or layout regressions
      on desktop in Chrome/Edge.
- [ ] Full `npm run check`, `npm run build`, and Azure DevOps CI pass.
- [ ] Merge and deploy via the existing manual Azure Dev pipeline, then
      repeat sign-in, navigation, and edit workflow smoke tests on iPhone.

## Out of scope

- Native iOS application, App Store publication, PWA install/offline
  support, push notifications.
- Mobile-specific financial calculations or any change to valuation,
  mortgage, equity, cash-flow or other business logic.
- New Azure resources or costs.
