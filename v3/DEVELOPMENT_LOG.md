# Development log

## 14–15 December 2026 · V3 first slice

### Sources and baseline

- Inspected the three supplied ZIP archives and the subsequently attached `ARCHITECTURE_V3.md`. The implementation base is the more recent `Cloud Sync Dev/app`, not the four-file GitHub `main` build.
- Compared Git blob hashes: the uploaded base Researcher HTML and Panel Studio CSS equal GitHub `main`; the participant HTML and Panel Studio JS differ. All four cloud-integration app files differ from `main`.
- GitHub `flat-form-v3-integration` was created from `main` (`95c5878962ff0b609c17d02b28a216e538d5b509`). `main` was not changed.
- Original `Flat-Form` Supabase project (`osxbcdatnqrjkhnjljow`) remains empty: 0 public tables, 0 Auth users, 0 storage buckets. Its existing `public.rls_auto_enable()` is executable by anon/authenticated and appears in security warnings; no production permissions were changed.

### Development project and code

- Supabase branching was unavailable on the current plan. The owner organization quoted $0/month for a separate project, so `Flat-Form-Dev` (`tlgxhjybpwgfzavfornc`, Mumbai `ap-south-1`) was created. Both V3 migrations applied there.
- Added researcher allowlisting, Google-identity participant binding, researcher-assigned immutable private packages, optimistic draft revisions, append-only submissions, minimal receipts, researcher-only evidence, researcher-authorized reopening, and an audit trail.
- Replaced code-only cloud access with the V3 authenticated adapter. Legacy anonymous-code cloud mode is disabled in the V3 build. Standalone mode remains available with no `cloud-config.js`.
- Task 1B cloud packages now use neutral IDs. Original ID, target/distractor role, and excluded-lookalike metadata remain in a researcher-only answer key. Cloud publishing rejects stages whose gated assets are not yet protected by server-side release rules.
- Added server validation for schema version, registered pseudonym, allowed stage keys, and immutability of task metadata in submitted draft state. Submission retry keys prevent duplicate revisions.
- Reopening restores editable task flags and progress while preserving the submitted snapshot. The scope is the whole assignment; stage-specific reopening remains a future decision.

### Verification

- Applied both SQL migrations successfully to `Flat-Form-Dev`; all eight new public tables report RLS enabled.
- Synthetic SQL role tests: anon direct table read denied; unknown Google identity denied; participant B denied participant A's assignment, package object, and draft save; participant A could bind to the registered email and save a draft with revision checking; participant A lost package, draft, and revision reads after submission but received a status-only receipt; researcher could read evidence and answer key, reopen, and see revisions preserved. A retry with the same submission key returned the original revision. Three synthetic submission revisions were created across reopen tests.
- State-integrity probes denied a wrong pseudonym, injected tray, unknown stage, and participant self-authorization; a valid dynamic draft and submission succeeded.
- Browser offline Task 1B suite: 100 passed, 0 failed, including PNG export and finished-arrangement reopening. Existing cloud-off unit suite: 13 passed, 0 failed. V3 participant and researcher smoke checks: 4/4 and 3/3 passed. V3 adapter unit test passed. JavaScript syntax checks passed. Secret scan passed (10 files, no secret keys).
- Security advisor on the development project flags the 14 authenticated V3 `SECURITY DEFINER` RPCs because they are callable by signed-in users. This is expected for the deliberately exposed guarded RPCs, but warrants a final privilege review before any production migration. There are no anonymous V3 definer warnings.

### Open work and limits

- Actual Google OAuth redirect and direct HTTP API tests with signed JWTs were not run; the role tests used synthetic Auth rows and SQL role/JWT impersonation.
- 15 December: corrected the Researcher Console so Google sign-in appears on the opening Participants screen without selecting a participant. V3 now checks the provider setting before redirecting and shows an authorization state for the signed-in Google account. A browser check confirmed the button and the provider-disabled message. The development Auth settings endpoint returned `external.google: false`, so real Google OAuth is blocked until the provider is configured with Google OAuth credentials and an allowed redirect URL. The local test copy contains only the development URL and public publishable key; it is not committed to GitHub.
- The synthetic storage object was metadata-only; private package upload/download bytes were exercised by the adapter mock, not against live Storage.
- Cloud attachment/PNG uploads and verified manifest checksums are not implemented; the pre-existing local PNG export remains intact. Continuous interaction capture, visual checkpoints, replay, timelapse export, and the Transcript Analysis connector are designed but not implemented.
- Cloud drafts do not yet have the V3 IndexedDB write queue or offline retry recovery. Existing manual JSON saves remain available. The complete cloud flow is limited to Task 1B plus optional pre/post tests; Stage 1A is explicitly unfinished in the supplied package builder.
- The dev project contains only synthetic Auth users, participants, one assignment, and test revisions. No real participant data was used. No merge or deployment occurred.

## 18 December 2026 · OAuth guard and participant-guide framework

- Found that the first migration treated a linked Google identity as sufficient even when the current session was created with a password. A synthetic SQL role/JWT test confirmed that such a session could read a submitted-status receipt. Applied `20261215_v3_oauth_session_guard.sql` to `Flat-Form-Dev`: participant RPCs and private package reads now require both a Google identity and an `amr` OAuth method in the current signed session.
- Verified on the development database using synthetic claims: password method denied by `v3_receipt`; OAuth method returned the status-only receipt. In a rolled-back active-assignment transaction, `v3_can_read_package` returned false for password and true for OAuth. The assignment remains submitted. No production schema was changed.
- Created `docs/PARTICIPANT_GUIDE_FRAMEWORK.md` after inspecting the actual Participant and Panel Studio code and current CLO help pages. It maps the assigned stage flow, progressive references, Panel Studio controls, Task 1B restrictions, Stage 2 construction input, and a neutral CLO practice sequence. The document is a discussion draft with screenshot placeholders and protocol questions.
- Rechecked the development Auth settings endpoint: `external.google` was still false on 18 December. A real Google redirect and participant browser session remain untested. A synthetic researcher email/password Auth grant succeeded earlier, but direct signed HTTP API tests and storage byte transfer remain open.
