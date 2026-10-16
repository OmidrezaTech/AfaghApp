# Frontend audit and visual system

## Existing stack

- Next.js 14 App Router, React 18, TypeScript; server-rendered public pages and client-side authenticated panels.
- Tailwind CSS 3 and semantic RGB CSS variables, local Vazirmatn fonts, custom stroke SVG icons.
- Native inputs and tables; no form, table, or general UI component library.
- react-multi-date-picker for Persian dates; CSS transitions for animation.
- Zustand persisted authentication, Socket.IO updates, shared toast/presence stores.

## Scope reviewed before implementation

Public homepage, about/contact, service catalog/detail/pricing, blog/category/article; OTP login, operator registration and approval; customer conversations/order creation/order detail/vault/history/wallet; operator availability/jobs/wallet; institute dashboard/team/contracts/attendance; support conversations/complaints; admin dashboard/users/staff/institutes/orders/payments/rates/blog/announcements/settings/arbitration.

## Audit findings

- Existing semantic tokens provided a useful base, but the presentation mixed very heavy headings, tiny metadata, oversized rounded cards, dark-only colors and floating actions.
- Desktop lacked a persistent page context header. Sidebar groups and mobile drawers used different visual patterns; active descendants could overlap.
- `.label` was used throughout forms without a corresponding CSS definition. Many visible labels were not associated with their controls.
- Global focus resets removed keyboard outlines. Modal panels lacked consistent focus trapping, restoration and background isolation.
- Tables mixed padding and hover states. Filters were sometimes styled as status badges. Financial and team tables needed local scrolling and consistent density.
- API failures in several main views appeared as empty results or an indefinite spinner.
- RTL was declared correctly, with useful direction-aware SVGs and Persian date formatting. Mixed-direction values, mobile grids, dialog heights, and control overflow needed attention.
- Reusable opportunities: page headers, metric tiles, filter navigation, status pills, loading/error states, pagination and dialogs.

## Implemented direction

Quiet slate canvas, white surfaces, restrained indigo for interaction, semantic status colors, a 4px spacing rhythm, 38px controls, compact border-separated tables, medium-weight Persian typography and an intentional dark palette. Extend existing Tailwind classes and SVG assets; add no runtime UI dependencies. Preserve API payloads, role navigation, authorization behavior and business rules.

## Maintenance

Tokens and primitive classes live in `src/app/globals.css`. Tailwind utilities consume the same tokens. Shared React primitives live in `src/components/ui.tsx`; `Dialog.tsx` owns modal keyboard and focus behavior. `RequestCard.tsx` shares the request presentation between operators and institute managers. Financial values continue to use existing formatting helpers. Page-specific data and actions remain in their existing routes.

## Verification

- Reviewed 49 route variants, including public pages, authentication, all five role panels, and the missing-page state. Public content was reviewed with synthetic server data during the development preview.
- Production build and TypeScript checks passed. No runtime UI dependencies were added.
- Production browser review passed 103 layout checks: all 37 authenticated routes at 1440px and 390px; representative screens at 360px, 768px, and 1024px; desktop/mobile dark mode; and four final operator/institute request-layout checks.
- Checks cover document overflow, RTL direction, browser runtime errors, and accessible names for visible controls. Screenshots were inspected for spacing, typography, table scrolling, mixed-direction values and surface consistency.
- Fifteen synthetic browser interaction scenarios passed: mobile drawer focus trapping/restoration/Escape, saved theme, user filters/pagination/no results, dashboard error/retry, order creation, chat and vault sharing, wallet payment, operator availability/acceptance, invoice creation, admin chat modal, Persian calendar keyboard opening/date selection, institute tabs, mobile support chat, OTP keyboard submission, and wallet validation.
- An AST-based comparison of all 148 existing client API calls found no changed paths or arguments. Existing role navigation, protected layouts, backend code, and authentication contracts were retained.

Repeatable browser checks are in `scripts/ui-review.cjs` and `scripts/ui-interactions.cjs`. They require a local preview on port 3100, Chrome, and Playwright (resolvable normally or through `PLAYWRIGHT_PATH`). The route review starts a temporary synthetic server on port 8000; use `UI_REVIEW_AUTH_ONLY=1` when checking a production preview with its existing backend configuration. Use `UI_REVIEW_CASES` for a comma-separated subset of routes. Reports and screenshots are written to the ignored `.ui-review/` directory. All browser API requests are intercepted; the scripts never send mutations to a live backend.

Validation used synthetic data. Live backend integration, uploaded-file persistence, financial execution, and the Socket.IO transport were not exercised against a real service. These require an integration environment; their existing frontend contracts and handlers were preserved.
