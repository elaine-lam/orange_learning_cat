# Supabase migration notes

The live database migration was applied to the new Tokyo project on 2026-12-21.

## Project target
- Supabase project ref: `xvmkzmoicbscwvawrkpw`
- API origin: `https://xvmkzmoicbscwvawrkpw.supabase.co`
- Browser key: publishable key only (stored in `src/config.js` and `assets/js/legacy-auth.js`).

## Data retained
- Original question bank: 599 enabled questions, private to the seeded owner.
- Imported attempts: 69 records, copied into owner learning history and the legacy-sync event stream.
- Imported custom questions: 3, kept in a separate private bank.
- Imported learning notes: 8, copied into owner-scoped `member_learning_notes`.
- Diagnostic bank: 30 enabled questions.
- The original imported source tables remain in place as a protected reference.

## Application data model
- `member_profiles`: approved user and owner/member role.
- `study_banks`: private/shared banks.
- `bank_questions`: questions belonging to a bank.
- `member_attempts`: per-user practice events with incremental sync cursor.
- `legacy_pwa_events`: owner-only v6 event stream.
- `member_learning_notes`: owner-scoped imported learning notes.
- `nihongo_private.member_api`: authenticated v7 API gateway.
- `nihongo_private.legacy_sync`: owner-only v6 sync gateway.
- Public RPC wrappers: `nihongo_member_api` and `nihongo_pwa_sync`.

## Security model
- RLS is enabled on all exposed public tables.
- Direct table grants to `anon` and `authenticated` are revoked; no RLS policies are intentional because app data access is through the narrowly-scoped authenticated RPC gateways only.
- The private schema is not intended to be exposed through PostgREST.
- RPCs require `auth.uid()`; the v6 RPC additionally checks the owner role.
- Do not add a service-role/secret key to frontend files or GitHub.
- Owner is bootstrapped from the first confirmed account in the fresh destination project. Future members must first be created and email-confirmed in Supabase Auth, then approved by the owner in app settings.

## Operational notes
- The SQL migration in `supabase/migrations/202612210001_restore_member_and_owner_learning_apis.sql` records the database objects, data seeding, grants and RPC definitions applied to the live destination project. It is designed to be rerunnable on a fresh destination database containing the imported source tables.
- Supabase security advisor still reports leaked-password protection disabled. Enable it in Supabase Auth password security settings.
- RLS-without-policy advisor notices are expected under the RPC-only access model; verify grants and function permissions before adding any direct table access.

## Migration 202612210002: v6 feature parity (applied 2026-12-22 as `v6_feature_parity`)
- Adds `options`, `explanation` and `category` to `bank_questions` and backfills the owner's original bank from `public.questions`.
- Copies v6-page answers (`legacy_pwa_events`) into `member_attempts`. The copy is one-way; re-run the file to bring over newer v6 answers.
- Updates `member_api`: `questions` returns the new fields and `put_questions` accepts `options` and `explanation`.
- Result on the live project: 599 questions with a category and explanation, 592 with wrong options; `member_attempts` unchanged at 77.
- Safe to re-run, but it overwrites options, explanations and categories of the original bank with the values in `public.questions`.
- Question edits made in the app change `bank_questions` only. The v6 page reads `public.questions` and keeps showing the original text; re-running this file would overwrite edited options and explanations of the original bank.
