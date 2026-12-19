# Phase Two — Restaurant Platform Setup

Maison Royale is a portfolio/demo tenant for a reusable restaurant platform. Do not use real customer information until a real restaurant owner has authorised the deployment and its privacy/operational details have been agreed.

## Architecture

- Existing React + Vite website remains the customer-facing frontend.
- Supabase PostgreSQL stores restaurant settings, menu categories/items, orders, reservations, and staff memberships.
- Supabase Auth will authenticate restaurant staff.
- Vercel server-side functions will validate public order and reservation submissions.
- Row Level Security (RLS) isolates records by restaurant membership.
- Restaurant branding and contact details live in the `restaurants` record, not hard-coded into the application.

## Database migration

Apply the SQL file in `supabase/migrations/202612190001_initial_restaurant_platform.sql` to a **new, empty Supabase project** using the Supabase SQL Editor or the Supabase CLI.

The migration creates the initial schema and RLS policies. It intentionally does not create public insert/read policies for orders or reservations. Those operations must be implemented through trusted server-side endpoints that validate input and calculate prices from the database; never trust prices supplied by the browser.

Before applying this migration to an existing database, review it and take a backup. It is designed as an initial migration, not a general-purpose upgrade script.

## Required environment variables

Frontend (public values; protected by RLS):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Server-side only:
- `SUPABASE_SERVICE_ROLE_KEY`

Never place the service-role key in a `VITE_*` variable, frontend code, GitHub, screenshots, or client-side storage. Add secrets in Vercel Project Settings → Environment Variables. Keep local secrets in an ignored `.env.local` file.

## First setup sequence

1. Create a new Supabase project for the demo.
2. Choose a region with good latency for the intended audience.
3. Apply the initial migration.
4. Add the Supabase URL and anon key to the Vercel project.
5. Add the service-role key only as a server-side Vercel environment variable.
6. Create the first staff account and assign it to the Maison Royale demo restaurant.
7. Add clearly labelled sample menu data.
8. Implement and test server-side order/reservation endpoints before enabling public submissions.

## Important demo limitations

Until the remaining steps are implemented and tested:
- The current public website forms are not connected to this database.
- No real order or reservation is being stored by this migration alone.
- No payment processor is connected.
- The schema is a foundation, not a claim that the platform is production-ready.
