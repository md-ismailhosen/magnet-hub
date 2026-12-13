**Status**: Approved
**Created**: 2026-12-07
**Mode**: Full-stack MVP
**Approval**: User-approved (2026-12-07)

## 1. Project Overview

MagnetHub is a premium, responsive online learning and digital course-selling platform with the tagline “Connect · Freelance · Grow.” It helps learners discover, purchase, and study practical courses across freelancing, CPA/affiliate marketing, digital marketing, AI automation, WordPress, Meta Ads, and SEO.

The proposed MVP uses React + Vite with JavaScript ES6+ and Supabase for authentication, database, and file storage. It supports email/password accounts, course discovery and learning, Stripe test-mode checkout, and reusable UI components. The visual direction may take broad inspiration from allinonefreelancing.com, but MagnetHub will have its own original layout, copy, and visual identity.

**Logo requirement**: Use only the exact user-supplied image at `public/images/magnethub-logo.png` (workspace-relative `magnethub/public/images/magnethub-logo.png`). Preserve its original aspect ratio, colors, and lettering; do not redraw, recolor, crop, distort, or substitute it. The asset is not yet confirmed present, so it must be supplied before implementation can complete.

## 2. Goals & Scope

- Present a polished, trustworthy course storefront that works across desktop and mobile.
- Make it easy to browse the specified topics, understand a course, and begin enrollment.
- Provide email/password sign-in and a learner area for purchased courses and lesson progress.
- Process purchases using Stripe in test mode; confirm enrollment only from verified payment events.
- Let an authorized administrator manage the initial MagnetHub course and lesson catalog.
- Keep secrets and environment-specific service configuration out of source control.

**MVP boundaries**: A single MagnetHub-operated course catalog, not an open multi-vendor marketplace. Instructor self-service, subscriptions, certificates, community features, live classes, and production payment activation are out of scope unless added in a later approved plan. Admin analytics are included using Recharts. No specific course prices, descriptions, or media were supplied; these should be entered by an administrator rather than invented as authoritative catalog content.

## 3. Users & Core Journeys

- **Visitor**: Explore the home page and catalog, filter by the supplied learning topics, and view course details.
- **Learner**: Create an account or sign in with email/password, complete Stripe test-mode checkout, access enrolled courses, view lessons, and track progress.
- **Administrator**: Sign in with an authorized account, manage courses and lessons, and review basic course, enrollment, and revenue analytics.

Primary journey: Home → course catalog → course detail → sign in or create account → test checkout → verified purchase/enrollment → learner dashboard → course lesson and progress.

## 4. Functional Requirements

- **Public experience**: Original MagnetHub landing page, navigation, topic discovery, course catalog, course detail, FAQ/help and sign-in entry points.
- **Discovery**: Search/filter by course topic and show consistent course summaries, level/duration when provided, and clear calls to action.
- **Accounts**: Supabase Auth email/password registration, sign-in, and sign-out. Configure the Supabase project URL and client key through environment configuration.
- **Checkout**: Create Stripe Checkout sessions through a secure Supabase Edge Function in Stripe test mode. Handle verified Stripe webhook events idempotently; do not trust a browser redirect alone as proof of payment.
- **Enrollment and learning**: Display purchased courses and available lessons; store per-learner lesson progress.
- **Catalog administration**: Restrict course/lesson create, edit, publish, and media-reference management to authorized administrators; show basic administrative analytics with Recharts.
- **Forms and validation**: Use React Hook Form with Zod schemas for accessible client-side form handling and validation; validate sensitive mutations again in server-side functions.
- **Reusable architecture**: Organize shared UI primitives and feature components so storefront, learner, and admin experiences reuse consistent patterns.
- **Responsive and accessible UI**: Keyboard-operable navigation and forms, clear focus states, semantic structure, and appropriately labeled controls.

## 5. Architecture & Services

- **Frontend**: React + Vite, JavaScript ES6+, with React Router DOM for navigation.
- **Styling and components**: Tailwind CSS and DaisyUI; build reusable components for navigation, course cards, forms, dashboards, and admin views.
- **Interaction and icons**: Framer Motion for restrained transitions and Lucide React for consistent iconography.
- **Forms and schemas**: React Hook Form and Zod for forms and validation.
- **Backend as a service**: Supabase Auth for email/password sign-in, Supabase database for application records, and Supabase Storage for course images and learning assets.
- **Secure payment operations**: Supabase Edge Functions provide server-side Stripe Checkout session creation and webhook handling; Stripe secrets never enter the browser bundle.
- **Admin analytics**: Recharts for course, enrollment, and test-mode sales summaries, based on authorized and appropriately aggregated data.

The React application uses the Supabase client with public project configuration from environment variables. Protect all user-specific records and storage objects with Supabase Row Level Security and storage policies. Keep service-role and Stripe secrets in Supabase server-side secrets; never expose them in Vite `VITE_*` variables.

## 6. Design System & UI

**Component Library**: DaisyUI (Tailwind CSS)

**Brand**: MagnetHub; tagline “Connect · Freelance · Grow.” Use the exact provided logo image as-is and preserve its intrinsic aspect ratio. Derive supporting brand colors from the supplied image once it is available; do not alter the logo to match a newly invented palette.

**Visual direction**: Premium, modern learning storefront with strong typography, generous spacing, clear course-card hierarchy, restrained accent color, and confident editorial photography/illustration only where licensed or supplied. Use original MagnetHub compositions and copy; the reference site is inspiration only, not a template to reproduce.

**Key screens**:

- Landing page with hero, topic links, featured courses, platform value proposition, and clear catalog/sign-in calls to action.
- Course catalog with topic filters, search, responsive course cards, and useful empty/loading/error states.
- Course detail with learning outcomes, lesson/course information, price when configured, and enrollment action.
- Email/password sign-in and registration forms with validation and clear feedback.
- Learner dashboard with enrolled courses, progress, and continue-learning actions.
- Course learning view with lesson navigation, lesson content/media, and progress controls.
- Administrator course/lesson management screens and Recharts analytics, protected by Supabase authorization policies.

## 7. Data Model

- **Profile**: Supabase Auth user ID, display name, application role, created/updated timestamps, account status. Credentials remain managed by Supabase Auth.
- **Course**: ID, title, summary, description, topic/category, publication status, price/currency, optional image/media references, timestamps.
- **Lesson**: ID, course ID, title, ordering, content/media reference, publication status.
- **Order/Payment**: ID, learner ID, course ID, amount/currency, Stripe session/payment identifiers, payment status, timestamps; store no card data.
- **Enrollment**: ID, learner ID, course ID, source order ID, enrollment status, created timestamp.
- **LessonProgress**: ID, learner ID, lesson ID, completion/progress state, updated timestamp.

Store course media and images in Supabase Storage with access policies appropriate to public catalog assets versus enrolled-only learning content. Apply Supabase Row Level Security to user profiles, enrollments, progress, and administrator-managed records. Keep payment/event identifiers unique where needed to support idempotent fulfillment.

## 8. API & Integrations

Use Supabase client queries for the catalog and authenticated application data, with Row Level Security enforcing the data boundary. Supabase Auth manages registration, sign-in, sign-out, and current-user state. Use Supabase Edge Functions for:

- Creating Stripe Checkout sessions after validating the signed-in user and requested course.
- Receiving Stripe webhooks, validating signatures, and performing idempotent payment/enrollment updates.
- Any privileged operation that must use a server-side secret.

Admin analytics should query authorized aggregate data; do not expose service-role credentials or unrestricted payment records to the client.

Stripe runs in test mode for this MVP. Keep the secret key and webhook signing secret in Supabase Edge Function secrets; validate webhook signatures, handle retries idempotently, and use Stripe-hosted checkout so the platform does not handle card numbers. Store only payment references and status needed for enrollment and support.

Configure the Supabase project URL and publishable/anon client key using Vite environment configuration; configure Stripe secrets only in Supabase server-side secrets. Provide placeholder names/values in local environment examples; never commit live credentials.

## 9. Security, Privacy & Operations

- Delegate password handling and sessions to Supabase Auth; never store or log plaintext passwords.
- Protect authenticated routes in the UI for usability, and enforce real authorization with Supabase Row Level Security and Edge Function checks.
- Keep the Supabase service-role key and Stripe secrets exclusively server-side; the browser may use only the public client key.
- Validate request bodies and ownership on every enrollment/progress/media operation; protect authentication and checkout operations from abuse.
- Verify Stripe webhook signatures and make fulfillment safe to retry.
- Apply Supabase Storage policies; expose only intentional public catalog assets and protect learner-only media.
- Keep production secrets in Supabase server-side configuration and local secrets in ignored environment files.
- Avoid collecting unnecessary personal data and avoid storing payment-card data.

## 10. Delivery & Acceptance Criteria

1. Establish the MagnetHub responsive shell, reusable Tailwind/DaisyUI components, routes, and form patterns; integrate the supplied logo only after confirming the exact file is present.
2. Configure Supabase Auth, database tables/policies, and Storage buckets/policies for catalog, learner, and admin workflows.
3. Implement Stripe test-mode checkout and verified, idempotent webhook-based enrollment using Supabase Edge Functions.
4. Wire storefront, learner, and admin experiences to Supabase; complete progress tracking and Recharts analytics.
5. Validate responsive layouts, accessibility basics, validation and error states, Row Level Security boundaries, and end-to-end test-mode purchase behavior.

**Acceptance criteria**:

- All seven requested topic areas are discoverable in the catalog.
- A visitor can create a Supabase email/password account, sign in, and sign out.
- A learner can complete a Stripe test-mode purchase and receives access only after a verified payment event.
- Enrolled courses and lesson progress are associated with the signed-in learner.
- An administrator can manage course and lesson records and view basic Recharts analytics; learners cannot perform administrator actions.
- The exact supplied logo is displayed without alteration when provided; no replacement logo is used.
- The web experience is usable on mobile and desktop; reusable components are used; privileged Supabase and Stripe secrets are not exposed in client code or committed files.
