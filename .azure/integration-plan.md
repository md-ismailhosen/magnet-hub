# MagnetHub Integration Status

## Frontend

- React + Vite with JavaScript, Tailwind CSS, DaisyUI, React Router, Framer Motion, Lucide React, React Hook Form, and Zod.
- Local development: `npm run dev`; production build: `npm run build`.
- Catalog uses Supabase when configured and clearly labeled sample catalog data otherwise.
- Supabase Auth powers email/password sign-up, sign-in, and sign-out.
- Authenticated learner dashboard, lesson progress, administrator course/lesson forms, and Recharts sales view are wired to Supabase.
- Checkout is initiated through the `create-checkout-session` Edge Function; the success route does not grant access.
- The exact `public/images/magnethub-logo.png` is referenced without a replacement. The asset has not been supplied yet.

## Supabase

- Migration: `supabase/migrations/20261207191551_initial_magnethub.sql`
- Auth profile creation, schema, RLS policies, payment fulfillment RPC, and storage buckets/policies are defined in the migration.
- Edge Functions:
  - `supabase/functions/create-checkout-session/index.ts`
  - `supabase/functions/stripe-webhook/index.ts`
- Function JWT settings are in `supabase/config.toml`; the webhook uses Stripe signature verification instead of Supabase JWT auth.
- Required browser environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- Required server-side secrets: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SIGNING_SECRET`, and `APP_BASE_URL`. Never expose the Supabase service-role key in client configuration.

## Remaining external setup

- No Supabase project is linked and no live service credentials are present in this workspace.
- Apply the SQL migration, deploy the Edge Functions, configure Stripe test webhooks/secrets, and add course content using the documented setup steps before live account, checkout, admin, and storage flows can be exercised.
- The exact user-provided logo file must be placed at `public/images/magnethub-logo.png`.
