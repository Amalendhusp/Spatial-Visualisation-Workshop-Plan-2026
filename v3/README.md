# Flat↔Form V3 development slice

This directory is the development implementation based on the uploaded Cloud Sync Dev application, with V3 integration in `app/v3-cloud.js` and three SQL migrations. It belongs on GitHub branch `flat-form-v3-integration`; GitHub `main` and the original standalone builds remain untouched.

## Run the standalone application

Serve `app/` on a local HTTP server and open `participant-page_3.html` or `flat-form-console_11_1_11.html`. Leave `cloud-config.js` absent. The original JSON package import/export, Panel Studio, research tasks, and PNG export remain available. The legacy code-only Supabase mode is disabled in this V3 build.

## V3 development cloud setup

1. Apply the SQL migrations in filename order to an isolated Supabase development project. They have been applied to `Flat-Form-Dev` (`tlgxhjybpwgfzavfornc`), not the original `Flat-Form` project.
2. Configure Google sign-in and allowed redirect URLs in that development project's Auth settings. The actual Google OAuth redirect has not yet been exercised.
3. Create a synthetic researcher Auth account, then provision its UUID in `public.v3_researchers` using an administrator connection. Only an existing researcher can authorize another researcher through `v3_authorize_researcher`; public self-registration is intentionally unavailable.
4. Copy `app/cloud-config.example.js` to `app/cloud-config.js` and fill in only the development URL, publishable key, and development participant URL. Do not commit the filled configuration or any secret key.
5. In the Researcher Console, add a synthetic participant with the exact Google account email, configure Task 1B, and publish. The participant opens the assignment link and signs in with that Google account. All cloud calls require an authenticated session.

The Researcher Console now shows **Sign in with Google** on its opening Participants screen when V3 cloud configuration is present. The offline build shows an Offline mode notice. A separate local test copy is in `../flat-form-v3-researcher-test/app/` with only the development project's public URL and publishable key. On 15 December 2026, the development project's public Auth settings reported `external.google: false`; the sign-in button therefore reports that the Google provider must be enabled, and a real OAuth redirect cannot yet be tested. Do not use a real participant account for development testing.

The researcher answer key is stored in `v3_assignment_keys`. Participant packages use neutral panel IDs and omit target/distractor roles, stage build metadata, solution images, and gated stage assets. Publishing currently accepts Task 1B with optional pre/post tests. Other assigned stages must use the existing standalone JSON path until their asset release rules are implemented.

## Scope and status

The first migration creates the authorization, assignment, private package, draft, submission, audit, and replay placeholder schema. The second validates participant state and prevents static task data or pseudonyms from being overwritten in drafts. Submissions are append-only revisions. Reopening restores an editable draft and preserves earlier revisions.

No production database migration, main-branch merge, or deployment has occurred. The actual OAuth redirect, storage byte transfer, browser-to-Supabase end-to-end flow, attached-file upload, and full-stage cloud support remain to be tested or implemented before real participants are enrolled. See `DEVELOPMENT_LOG.md` and `docs/REPLAY_AND_ANALYSIS.md`.

The discussion draft for an illustrated participant guide and CLO familiarisation is `docs/PARTICIPANT_GUIDE_FRAMEWORK.md`. It separates neutral tool practice from assessed tasks and flags the study-protocol decisions needed before participant wording is final.
