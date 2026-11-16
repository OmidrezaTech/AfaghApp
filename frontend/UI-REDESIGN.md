# Afagh: adaptive workspaces, reports and motion

The approved forest green homepage, customer overview, login, logo and light/dark palette are restored. The improved messenger remains available inside each request. Customer, operator and institute workspaces use a persistent right sidebar on desktop and bottom navigation on phones and tablets. Admin and support use a searchable sidebar on desktop and a side drawer on compact screens. The public website uses an ordinary desktop header and a compact side drawer. The final bottom tab opens Profile as a full page, containing all permitted destinations and account controls.

## Navigation and layout

The customer dock is ordered in RTL as **Dashboard → Documents → Request → Wallet → My Profile**. Request remains the center destination and uses the same unfilled icon treatment as Documents. Home is labelled Dashboard. Other roles retain permission-filtered destinations. Desktop navigation begins at 1200px for devices with hover and a fine pointer, preserving the bottom dock on large touch tablets. The customer sidebar includes a New request action. Admin/support have no bottom dock at any size; their compact header opens a full-height, scrollable side drawer. Sidebar groups expand automatically for the current destination, and staff can search permitted destinations. Profile remains the hub for additional destinations and account controls.

The public website has a horizontal header on desktop and a right-side drawer on phones and tablets. Service and blog labels and their chevrons form a single disclosure control. Each dropdown begins with an index link followed by its categories; keyboard opening and Escape focus restoration are supported. The compact drawer uses the shared dialog's focus trap, backdrop dismissal, Escape handling and focus restoration. Desktop dropdowns close on outside clicks, Escape and navigation. There is no public bottom dock.

The current page title appears once, beneath the Afagh brand in the shared app header. Redundant body titles and their background icons are hidden. Detail views register their title and parent destination through `WorkspaceHeader`; back actions sit to the right of the brand. Conversation headers retain participant information while returning to the list uses the app header. Wallet receipt back navigation preserves the entered amount. Public article content headings remain visible.

The full-width **My requests** panel uses larger headings, 14–15px request titles, readable metadata and more generous rows. Mobile prices sit below the request information to preserve room for text. The panel fills the available workspace height for short or empty lists and grows with longer lists. The document bank uses the same segmented `FilterTabs` control as the dashboard for Important texts / Important files, including counts and keyboard button behavior. Greeting copy, KPI cards, the guide card, shortcut cards, content creation buttons and the header's profile shortcut remain removed. Request creation remains available in the center dock item on compact screens and the sidebar on desktop. Existing conversations, drafts, file previews, invoices, wallet payments and complaint handling remain integrated.

### Request selection and text size

Request selection uses compact category rows with a readable name and short description. The separate summary box, progress roadmap, base-price labels and in-body dashboard back link have been removed. Selecting a category only updates the selection; the explicit submit button creates the request and keeps error/retry behavior.

The reading scale is 16px for body text, 15px for secondary text, 13px for compact labels and 12px for minor metadata. Previous small pixel declarations and Tailwind utilities have been increased throughout app and public screens. Navigation, forms and tables keep responsive wrapping and horizontal table scrolling where needed.

### Floating actions and wallet charging

The document bank's **Send to operator** action is fixed at the lower left, above the dock. **Charge wallet** uses the same floating placement and links to `/app/wallet/charge`.

The separate charge page uses the existing card-to-card/receipt method, as requested:

1. Enter an amount in toman. Persian digits and grouped amounts are normalized before submission.
2. View an active deposit card, make the transfer, and choose a receipt image or PDF.
3. Explicitly submit the amount and receipt to the existing `/api/wallet/charges` endpoint.
4. Display the actual pending-review acknowledgement. A receipt submission does not automatically credit the displayed balance.

Invalid amounts and missing receipts are handled before upload. Missing destination cards block submission. A failed submission retains the amount and receipt for another attempt. Changing the amount clears the old receipt. No online gateway, financial execution rules or database schema were added.

`workspaceNavigation.ts` still supplies permission-filtered app destinations. Profile retains account editing, loading/save retry, locked identity fields, professional sections and sign-out. The message composer and floating actions reserve space above the dock and safe-area inset; `visualViewport` adaptation remains active.

## Motion

Motion is implemented with CSS, Web Animations and IntersectionObserver, with no new runtime dependencies.

| Interaction | Purpose and timing |
| --- | --- |
| Dock selection | The indicator moves between destinations in 280 ms, starting from its current visual position when interrupted. |
| Navigation | A short 140 ms content cross-fade avoids a hard cut; tabs do not slide entire pages. |
| Account/details panels | Bottom sheets enter in 300 ms and exit in 160 ms before unmounting. |
| Homepage | Staggered hero arrival, an illustrated request preview, and one-time section/card reveals on scroll. |
| Buttons and service selection | Short press feedback and restrained hover elevation. |
| Messenger | A 200 ms entrance is applied to a new message; existing history is not replayed. Attachment previews and menus use a short entrance. |
| Reduced motion | Spatial effects and smooth scrolling are disabled. Pending reveals are made visible immediately if the system preference changes. |

Animations do not change financial state, fabricate message receipts or move numbers while they are being read. The UI and content remain usable without motion.

## Foundations and files

- Forest brand: `#185b45`; mint: `#e8f3e9`; lime: `#d8eda4`.
- Light canvas: `#f6f8f7`; dark canvas: `#0e1916`.
- Local Vazirmatn type, semantic theme variables, shared SVG icons and existing role permissions.
- The original committed logo/PWA assets are restored; the discarded blue variant is not used.

Key files:

- `src/components/BottomNav.tsx`: shared responsive dock and moving indicator.
- `src/components/Shell.tsx`: adaptive navigation, workspace header and compact staff drawer.
- `src/components/WorkspaceHeader.tsx`: detail title and back-action registration.
- `src/components/marketing/ServiceJourney.tsx`: controlled homepage walkthrough and detailed product sections.
- `src/components/WorkspaceSidebar.tsx`: role-filtered destinations, expandable groups, staff search and account actions.
- `src/app/workspace.css`: desktop sidebar, compact staff navigation and report styles.
- `src/components/TrendChart.tsx`: responsive count/income charts and keyboard-accessible details.
- `src/lib/workspaceNavigation.ts`: shared role and permission filtering.
- `src/components/WorkspaceMenu.tsx`: profile destinations.
- `src/app/profile/page.tsx`: profile hub, account editor and professional sections.
- `src/app/account.css`: dock, dashboard, account, floating actions and charge flow.
- `src/components/WalletTopUp.tsx`: dedicated amount/card/receipt flow.
- `src/app/app/wallet/charge/page.tsx`: charge route.
- `src/components/marketing/chrome.tsx`: public website navigation.
- `src/components/MotionExperience.tsx`: viewport adaptation, progressive scroll reveals and route cross-fades.
- `src/components/Dialog.tsx`: focus management and retained exit state.
- `src/app/dock.css`: dock, full-width workspace, bottom panels and composer clearance.
- `src/app/motion.css`: motion vocabulary and reduced-motion overrides.
- `src/components/messenger/*`: inbox and shared message composer.

The attached Appllama design skill informed navigation and motion behavior. Its native-specific stack and simulator workflow were adapted to the existing Next.js browser application; no React Native migration or native frame-rate certification is claimed.

## Landing explanation

The homepage includes a four-stage interactive walkthrough for service selection, operator chat, invoices and delivery. Each chapter can be selected directly. Playback advances only while the scene is visible and the document is active, stops after one cycle, and has a nearby pause/replay control. Reduced-motion preference disables automatic playback and spatial effects. Scene transitions animate opacity and translation; financial data in the actual app never animates as illustration.

Additional sections explain reusable documents and the separate customer, operator and institute workflows. Their illustrations use semantic colors and existing SVG icons. No image or animation runtime dependency was added.

## Startup and client bundle

Static benefits, document/role explanations, statistics and FAQ are rendered by server components (`HomeSections` and `HomeDetails`) and passed into the interactive homepage as children. Search and the four-stage walkthrough remain client components. The static sections and native FAQ remain readable with client JavaScript disabled.

Public marketing content is no longer covered by the installation-check spinner while `/api/setup/status` is pending. Login/account routes still wait, and an unfinished installation still redirects to setup. A route change aborts the obsolete check. `scripts/startup-review.cjs` holds setup responses to verify these paths and also checks server-rendered content with JavaScript disabled; all API writes are intercepted.

In the same production build configuration, the unique root-layout plus homepage JavaScript assets decreased from 391,686 to 381,859 raw bytes (117,251 to 115,403 gzip bytes). This measures initial JavaScript size, not a page-load latency percentage. The production build/typecheck, four startup cases and seven focused landing/navigation/login/motion scenarios passed after this change.

## Message previews

`GET /api/orders/mine` includes optional `lastMessage`, `lastMessageAt` and `lastMessageSenderId`. A batched query is scoped to the signed-in user's orders. System-message previews use generic labels. Operators receive no preview for delivered, completed or disputed conversations, matching existing access restrictions. Customer responses continue to omit commission and operator share fields. No database migration is required.

## Reports and realistic accounts

The operator overview presents availability and four summary cards before the performance report and incoming requests. The dependency-free SVG report separates count bars from completed-income curves, gives each metric its own scale, provides time-range filters and a clamped date/value tooltip, and supports pointer, touch and arrow-key inspection. A screen-reader table exposes the same values. Sparse labels and measured chart width keep compact layouts readable. Admin's active/completed donut is derived from current order counts; no historical series is invented.

The isolated PostgreSQL environment supplies five accounts: customer, independent operator, institute member, institute manager/operator and administrator. They have ordinary presentation names, four current requests, 36 completed jobs over six months, conversations, invoices and ledger entries. Institute membership, a commission contract and attendance records are included. The seed is idempotent, preserves changed balances and removes only known old fixture labels. Development notices are unpublished; local OTP mode remains explicit in configuration.

Wallet balance helpers each issue one aggregate query. Institute proceeds resolve `Institute.manager_id` rather than treating an institute ID as a user ID. `app.scripts.check_demo` validates roles, balances, query count and this payout destination on the real demo PostgreSQL database; its verification writes are rolled back.

## Verification

The production Docker build and TypeScript validation passed. The latest revision passed 150 layout checks. All 51 interaction scenarios were verified across the full and focused runs, including header back navigation, receipt amount preservation, unified public menus and the homepage walkthrough. Its 12-second full-motion recording was inspected, and automatic playback, pause/replay and reduced-motion behavior passed. Browser suites cover desktop, tablet and phone layouts, light/dark samples, public navigation, role-filtered navigation, staff search/drawer controls, reduced motion, chart metric switching and keyboard details, vault tabs, receipt validation/retry and existing order workflows. Fixture-driven browser checks intercept mutations and never submit payments or messages to a live backend. Separate read-only browser/API checks exercise all five actual local accounts and capture the screenshots used in the nine-page Persian guide.

The four-service production-mode demo uses a separate PostgreSQL database and volumes, with SMS disabled. API and authenticated Socket.IO transport are proxied through the frontend. The layout script owns a temporary fixture server for server-rendered public content; point a separate review frontend's `API_PROXY_TARGET` at that fixture server.

```bash
NEXT_DIST_DIR=.next-review API_PROXY_TARGET=http://127.0.0.1:8011 npm run dev -- --hostname 127.0.0.1 --port 3002
UI_REVIEW_FIXTURE_PORT=8011 UI_REVIEW_BASE_URL=http://127.0.0.1:3002 node scripts/ui-review.cjs
UI_REVIEW_BASE_URL=http://127.0.0.1:3002 node scripts/ui-interactions.cjs
UI_REVIEW_BASE_URL=http://127.0.0.1:3002 node scripts/startup-review.cjs
```

The layout script owns a temporary fixture server for public server-rendered content. To run interaction checks separately, start the exported `fixture` handler on port 8011. Chrome and Playwright are required; `PLAYWRIGHT_PATH` can resolve an existing installation. Reports, screenshots and videos are ignored under `.ui-review/`.

`UI_REVIEW_CASES` and `UI_INTERACTION_CASES` select checks by name. Focused interaction runs save `focused-interactions.json` separately. `UI_REVIEW_MOTION=1 UI_REVIEW_VIDEO=1` enables full-motion capture when Playwright's FFmpeg is installed. The motion checks sample intermediate indicator positions, verify sheet entrance/exit and runtime reduced-motion handling. These are browser checks, not a native-device performance guarantee.
