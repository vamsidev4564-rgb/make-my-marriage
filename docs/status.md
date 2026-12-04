# Project Status

**Last updated:** 4 December 2026 · **Current milestone:** Core wedding workspace and event-planning MVP in progress

## Built so far

| Area | Status | What is available |
| --- | --- | --- |
| Public homepage | Complete | Marketing homepage with entry points into planning and sign-in. |
| Development setup | Complete | Separate Next.js and FastAPI apps, local MongoDB setup, environment examples, and Compass connection guidance. |
| Sign-in | Complete for the current MVP | Email one-time codes, session cookies, sign-out, and configurable SMTP delivery. Local development can display a development-only code when SMTP is not configured. |
| Wedding workspace | Complete for the current MVP | Create a wedding workspace, view its overview dashboard, see the date countdown, and invite a partner with a private link that expires after seven days. The invitee must sign in with the invited email address. |
| Event management | Complete for the current MVP | Add, list, edit, and remove celebrations with a date, optional start time, venue, and notes. Events are ordered by date, separated into upcoming and past events, and upcoming celebrations appear on the overview dashboard. All event operations require active membership in that wedding. |
| Guest list and manual RSVP tracking | Complete for the current MVP | Add and remove guests, optionally store an email, search and filter the list, and update each guest’s status as awaiting, attending, or declined. The dashboard shows guest totals. Access is limited to active wedding members. |
| Guest-list reliability and browser access | Fixed | The API allows browser CORS requests for RSVP updates and guest removal. If the initial guest-list load fails, the page shows a retry action and prevents adding against an incomplete list. |

## Verification completed

- Frontend ESLint: passed with `npm run lint`.
- Frontend TypeScript check: passed with `npx tsc --noEmit`.
- Event API checks: confirmed input normalization and route registration; handler smoke checks against an in-memory fake database passed for create, list ordering, update, removal, invalid names, and non-member denial.
- API configuration check: confirmed the local web origin is allowed to use `PATCH` and `DELETE`.
- Manual API integration flow: verified email-code sign-in, wedding creation, guest creation and removal, RSVP updates and totals, duplicate-email rejection, and access restrictions for non-members. The check used a temporary database that was removed afterward.

There is not yet a dedicated automated test suite in the repository. MongoDB-backed integration checks and a live HTTP CORS preflight could not be run in the current environment because local socket access is restricted.

## Not built yet

- Wedding event and schedule management.
- Task assignment and progress tracking.
- Invitations for guests and guest-submitted RSVP links. RSVP status is currently updated manually by a workspace member.
- Family-member roles and permissions beyond the two-owner partner invitation.
- Budget and expense tracking, vendors, and shopping lists.
- Photo and video gallery, public wedding website, notifications, and activity history.

## Recommended next milestone

Build **task management** next: let workspace members create tasks, assign them to one of the two owners, set due dates, and track them as to do, in progress, or complete. Tasks should be optionally linked to an event so each celebration can have its own preparation checklist. This builds on the event schedule and gives couples a practical way to coordinate work.

## Running locally

See the [README](../README.md) for frontend, API, and local MongoDB startup instructions. Keep real `.env` files and credentials out of Git.
