# Make My Marriage

Make My Marriage is a wedding coordination platform. Product and technical documents are kept in [`docs/`](docs/).

## Current feature slice

The repository contains separate Next.js and FastAPI applications. The current working product flow supports email-code sign-in, wedding workspace creation, a private overview dashboard, a seven-day partner invitation link, wedding event scheduling, and a shared guest list with manual RSVP tracking. The API also exposes a health check at `/api/v1/health`.

See [the project status](docs/status.md) for completed work, verification results, and the recommended next milestone.

## Prerequisites

- Node.js 20.9 or newer and npm
- Python 3.11 or newer

## Run the frontend

In PowerShell, from the repository root:

```powershell
Set-Location apps/web
npm.cmd install
npm.cmd run dev
```

Open <http://localhost:3000>. Select **Start Planning** to sign in and create a wedding workspace. The frontend API URL is configured in `apps/web/.env.example`.

## Run the backend

In a second PowerShell window, from the repository root:

```powershell
Set-Location apps/api
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
if (-not (Test-Path -LiteralPath '.env')) { Copy-Item -LiteralPath '.env.example' -Destination '.env' }
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

The health check is available at <http://localhost:8000/api/v1/health>, and FastAPI's interactive API page is at <http://localhost:8000/docs>.

The workspace flow needs MongoDB. This checkout includes a local-only MongoDB Community Server runtime, ignored by Git, with data in `.local-mongodb/data`. Start it from `apps/api` before starting the API, and keep that terminal open while developing:

```powershell
.\start-local-mongodb.ps1
```

Compass can connect with `mongodb://127.0.0.1:27017`. The API uses the same URI; set `MONGODB_URI` in `apps/api/.env` to use another instance. The API reads its settings from that file; see `apps/api/.env.example` for the available options.

In local development, when SMTP is not configured, the sign-in response includes a development-only code and the frontend displays it. Production requires SMTP settings and an `AUTH_HASH_KEY` with at least 32 characters so codes are delivered and verified securely. Partner invitations are created as private links that can be copied and shared; the invitee must sign in using the address the link was sent to. Keep real environment files and secrets out of Git.

## Project layout

```text
apps/web/   Next.js App Router frontend
apps/api/   FastAPI application
docs/       Product and technical documents
```
