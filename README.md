# MagnetHub

Responsive course storefront and learner/admin experience built with React, Vite, Tailwind CSS, DaisyUI, Firebase Authentication, Firebase Analytics, and Supabase.

## Source layout

- `src/pages/` contains the home, course details, admin dashboard, and shared informational pages.
- `src/components/common/` holds reusable UI components; `src/components/layout/` holds the application shell styles.
- `src/context/` contains authentication state, and `src/services/` contains course/admin data access.
- `src/lib/` contains shared integrations such as the Supabase client; `src/data/` and `src/assets/` hold local content and assets.
- `src/App.jsx` coordinates the application and routes; `src/main.jsx` and `src/index.css` remain the entry point and global styles.

## Local development

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

The Supabase public browser variables in `.env.example` enable database access and email/password authentication. Firebase browser configuration is used for Analytics only and is not server credentials. Account creation, login, logout, and password reset use Supabase Auth, so existing Firebase users must create/reset their credentials in Supabase before signing in. Analytics records public-page views only and omits pages with query strings, hashes, or account/admin/checkout routes. Set `VITE_SITE_URL` to the production origin so the build emits a sitemap with correct absolute URLs.

## Supabase setup

Install and authenticate with the Supabase CLI, link the project, then apply the schema:

```powershell
supabase login
supabase link --project-ref <project-ref>
supabase db push
supabase functions deploy create-checkout-session
supabase functions deploy stripe-webhook --no-verify-jwt
```

For browser data access, set `VITE_SUPABASE_URL` and either `VITE_SUPABASE_ANON_KEY` or `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local`, then restart Vite. Use only the project's public anon/publishable key; never put a service-role or secret key in a `VITE_*` variable. In Supabase Auth URL Configuration, set the site URL and allow the app's `/dashboard` and `/reset-password` redirect URLs for each deployed origin and local development.

Configure these server-side function secrets (never add them to `.env.local` or client code):

```powershell
supabase secrets set STRIPE_SECRET_KEY=<stripe-test-secret>
supabase secrets set STRIPE_WEBHOOK_SIGNING_SECRET=<stripe-webhook-secret>
supabase secrets set APP_BASE_URL=http://localhost:5173
```

Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Do not expose the service-role key. Configure Stripe to send `checkout.session.completed` and `checkout.session.async_payment_succeeded` events to the deployed `stripe-webhook` function URL.

New users receive a learner profile through the database trigger. After creating the first account, grant administrator access from the Supabase SQL editor using a trusted operator session:

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = '<administrator-email>');
```

The migrations create the schema, Row Level Security policies, and private/public storage buckets. Community post uploads use the private `blog-media` bucket; existing `community-media` objects remain supported. Public users can read media only when attached to a published post, while authors can upload to their own folder and admins can manage all blog media. Core records include profiles, courses, course modules, lessons, enrollments, lesson progress, blog posts/categories, reviews, notifications, and site settings. `student_courses`, `payments`, and `reviews` are secured, synchronized records backed by the existing enrollment, checkout, and review flows; manual payment submissions remain in `course_enrollments`, and Stripe checkout records remain in `orders`. Students can read only their own enrollment/payment records, while only active admins can review payments, manage courses, or change account roles. Payment screenshots are private and readable only by admins.

The schema intentionally contains no course seed data. Admins add real course and lesson content through the UI. Checkout requires a published course with a positive price in the smallest currency unit. The browser uses only the Supabase anon key; keep service-role keys exclusively in trusted server-side functions.

## Exact brand asset

Place the exact user-provided logo at `public/images/magnethub-logo.png`. The application references this path without recreating, recoloring, cropping, or substituting the image. Until the file is supplied, the interface indicates that the logo asset is pending.
