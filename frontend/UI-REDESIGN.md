# Afagh UI/UX redesign

## Product direction

A Persian, RTL service workspace built around choosing a service, reviewing the next action, and following a request to completion. The public website and authenticated panels now share a forest green identity, mint surfaces, warm lime highlights, local Vazirmatn typography, and an intentional dark palette. The existing logo, role permissions, API routes, wallet rules, and order conversations remain integrated.

## Before and after

| Previous friction | Implemented change | Purpose |
| --- | --- | --- |
| A long introduction placed service selection below several sections. | Search in the hero, category shortcuts, then the service catalog. | Start with the visitor's task. |
| Every service category used the same icon. | Name-based service icons and consistent category cards. | Make categories easier to scan. |
| The customer home showed an unused conversation pane before a selection. | Personal overview, request counts, next actions, searchable orders, and useful shortcuts. | Give the empty space a purpose and explain what needs attention. |
| Clicking a category immediately created an order. | Native radio selection, a persistent summary, and an explicit submit button. | Let users review and change their choice without creating requests. |
| Public service tables required horizontal scrolling on phones. | Searchable category cards with individual prices and category filters. | Make discovery practical on a narrow screen. |
| Navigation and content had similar gray surfaces. | Distinct forest sidebar, lime active navigation, grouped sections, and contextual support. | Keep location and the next destination clear. |
| Login explained several account details in a dense paragraph. | Focused phone form, separate brand panel, visible progress, and concise help text. | Reduce the effort of starting a session. |
| The first-run loading check inserted a full-height block above the page. | A fixed, accessible loading overlay. | Prevent a full-screen layout jump while startup resolves. |

## Foundations

- Light canvas: `#f6f8f7`; text: `#1a2f27`; brand: `#185b45`; interactive accent: `#147052`.
- Sidebar: `#112f28`; active navigation: `#d8eda4`; mint: `#e8f3e9`.
- Dark canvas: `#0e1916`; surface: `#16241e`; text: `#e9f2eb`; accent: `#8cdeae`.
- Existing semantic RGB variables power both Tailwind utilities and custom components. No runtime UI library or remote fonts were added.
- Regular controls are 44px high; mobile navigation uses safe-area padding. Keyboard focus and reduced-motion preferences are retained.
- Layouts adapt at 1200, 1024, 768, and 380px. Forms and cards use intrinsic widths; tables retain local scrolling where a real table is needed.

## Main user flow

1. Discover a service on the homepage or service directory.
2. Sign in with a normalized Iranian mobile number and OTP. Persian and Arabic digits and pasted `+98` numbers are accepted.
3. Search categories, select one, review the summary, and explicitly create the request.
4. Follow the existing operator acceptance, conversation, invoice, wallet payment, and delivery flow.
5. Return to the overview to find active or archived requests and see which need a payment or delivery review.

On phones, the selected category and submit action stay visible above the bottom navigation. On larger screens, the summary remains beside the category grid. A category selection sends no mutation. A failed submission retains the selected category and allows another attempt. The existing `serviceTypeId` and empty initial description are sent to the same create endpoint. Chats still open using `/app?order=<id>`.

## Code map

- `src/app/globals.css`: semantic theme and shared primitives.
- `src/app/experience.css`: responsive public website, workspace frame, overview, selection flow, and login presentation.
- `src/components/marketing/HomeExperience.tsx`: public homepage and explicitly labelled illustrative request preview.
- `src/components/marketing/ServiceDirectory.tsx`: public service search, category filters, and prices.
- `src/lib/servicePresentation.ts`: shared Persian search normalization and service icons.
- `src/components/Shell.tsx`: role-based navigation and common workspace frame.
- `src/app/app/page.tsx`: customer overview and existing embedded conversations.
- `src/app/app/new/page.tsx`: category review and explicit request submission.

## Browser verification

The broad review passed 148 layout checks across 49 route variants. The final production preview passed 37 focused layout checks and all 24 interaction scenarios. The preview was checked at 360, 390, 768, 1024, and 1440px with light and dark themes. `npm run build` and TypeScript validation passed. The final focused report contains no unhandled API fixtures.

The repeatable checks use synthetic fixtures and intercept all browser API calls. They do not submit requests, send messages, pay invoices, or update users on a live backend. Browser dependencies can be resolved through `PLAYWRIGHT_PATH`; Chrome is required.

Run a preview with `API_PROXY_TARGET=http://127.0.0.1:8011` on port 3001, then run:

```bash
UI_REVIEW_FIXTURE_PORT=8011 UI_REVIEW_BASE_URL=http://127.0.0.1:3001 node scripts/ui-review.cjs
UI_REVIEW_BASE_URL=http://127.0.0.1:3001 node scripts/ui-interactions.cjs
```

The layout review owns the temporary fixture server. To run the interactions separately, start the same synthetic fixture handler on port 8011 first. `UI_REVIEW_CASES` and `UI_INTERACTION_CASES` accept comma-separated names for focused reruns. Reports and screenshots are ignored under `.ui-review/`.

Checks cover document overflow, RTL, runtime errors, accessible control names, all existing role panels, desktop/mobile light and dark themes, navigation focus, search, no results, retry, explicit request submission, conversations, vault sharing, invoice/payment UI, operator acceptance, Persian calendar, support, and keyboard OTP entry. These checks do not verify production deployment, live SMS, file storage, financial execution, or Socket.IO transport.
