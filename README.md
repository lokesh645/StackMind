# STACKMIND

> **AI-powered code review workspace for developers who care about code quality.**

[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=flat-square&logo=react)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-5.3-646CFF?style=flat-square&logo=vite)](https://vitejs.dev)
[![Node.js](https://img.shields.io/badge/Node.js-22-339933?style=flat-square&logo=node.js)](https://nodejs.org)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=flat-square&logo=mongodb)](https://www.mongodb.com)
[![Gemini](https://img.shields.io/badge/Google-Gemini%203.5-4285F4?style=flat-square&logo=google)](https://ai.google.dev)

---

## Overview

STACKMIND is a full-stack code review platform that routes submitted code through Google's Gemini model (`gemini-3.5-flash-lite` by default) and returns a structured, section-based analysis covering bugs, complexity, security, testing, and more. Reviews and user accounts are stored in MongoDB (with an optional local JSON file mode strictly for local development).

The AI pipeline uses a three-tier fallback chain:

1. **Primary:** Google Gemini via `@google/generative-ai` (30-second timeout)
2. **Backup:** OpenRouter via `openrouter/free` (45-second timeout)
3. **Final safety net:** Built-in static heuristic analyzer when live AI providers fail or are unconfigured

**Core use cases:**

- Performing structured AI-driven code reviews before pull requests
- Practicing technical interviews with Interview Mode explanations and follow-up questions
- Tracking code quality across saved per-user review history
- Visualizing algorithmic complexity with an interactive SVG growth graph

---

## Features

### Code Review Engine
- Submit code in 16 supported languages
- Structured 13-section output (+ 2 Interview Mode sections): TL;DR Summary, Code Understanding, Risk Hotspots, Bugs / Issues, Time & Space Complexity, Optimization Suggestions, Code Quality Review, Testing Recommendations, Conventions Alignment, Change Walkthrough, Edge Cases, Improved Code, Final Verdict
- **Interview Mode** — adds Interview Explanation and Follow-up Questions
- **Focus Areas** — tailor reviews toward Security, Performance, Testing, Readability, or Architecture
- Custom review instructions (up to 2,000 characters) and project context notes (up to 3,000 characters)
- File upload support across all 16 languages (500 KB limit) with extension-based language detection

### Language Intelligence
- Real-time client-side language detection from code content using weighted basic and strong pattern signatures
- Auto-switches the editor language on high-confidence matches (debounced at 450 ms) unless manually locked
- Server-side language mismatch check — independently detects submitted code language and returns HTTP 422 on mismatch (allowing compatible supersets such as JavaScript in TypeScript or C in C++)
- Inline Monaco editor diagnostics for mismatches and ambiguous snippets

### Complexity Visualizer
- Parses AI-generated complexity output into `time` and `space` dimensions
- Renders an SVG growth curve graph comparing current vs. projected optimized complexity
- Log-scaled projection bars for input sizes n = 10, 100, 1,000, 10,000
- Code signal inspection: non-empty line count, loop count, nested loops, recursion, and auxiliary data structures

### Authentication & User Management
- JWT-based authentication (7-day default lifetime)
- Password hashing with bcrypt (12 salt rounds) via Mongoose pre-save hook
- Profile update endpoint with current password verification when changing passwords
- Auth state persisted in React Context and verified via `/api/auth/me`

### Review History & Dashboard
- Paginated per-user review history (`page` and `limit`, up to 100 per page)
- Full review detail page showing submitted code, saved context, and structured sections
- Per-user delete scoping (`_id` + `userId`)
- Dashboard summary stats and recent reviews list

### Persistence Modes
| Mode | Environment | Storage |
|---|---|---|
| **MongoDB** | Required when `NODE_ENV=production`; optional in dev | MongoDB Atlas / self-hosted MongoDB |
| **Local file** | Development only (`USE_LOCAL_STORE=true` or missing `MONGODB_URI`) | `backend/data/local-db.json` |

In `NODE_ENV=production`, `USE_LOCAL_STORE=true` is rejected at startup and the backend never falls back silently to local JSON storage. Fresh MongoDB databases require no manual seed records; collections and indexes initialize automatically at startup.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend framework** | React 18, Vite 5 |
| **Styling** | Tailwind CSS 3 |
| **Routing** | React Router DOM v6 |
| **Code editor** | Monaco Editor (`@monaco-editor/react`) |
| **HTTP client** | Axios (90-second timeout, JWT interceptor) |
| **Animations & UI** | Framer Motion, Lucide React, react-hot-toast, react-syntax-highlighter |
| **Backend framework** | Node.js 22, Express 4 |
| **Database** | MongoDB with Mongoose 8 |
| **Authentication** | `jsonwebtoken`, `bcryptjs` |
| **AI Provider (primary)** | Google Gemini (`gemini-3.5-flash-lite` default) via `@google/generative-ai` |
| **AI Provider (backup)** | OpenRouter (`openrouter/free` default) |
| **Rate limiting & logging** | `express-rate-limit`, `morgan` |
| **Deployment** | Vercel (frontend), Render (backend), MongoDB Atlas (database) |

---

## Architecture & Workflow

```
Browser
  └── Axios (JWT Bearer header attached by interceptor, 90 s timeout)
        └── POST /api/review
              └── rate limiter (10 req / min per IP)
              └── JWT middleware → attaches req.user
              └── reviewController
                    ├── Input validation (code length, field types)
                    ├── Server-side language detection (mismatch → HTTP 422)
                    └── geminiService.analyzeCode()
                          ├── Primary: callGemini() → Google Generative AI SDK (30 s timeout)
                          ├── Backup: callOpenRouter() → OpenRouter REST API (45 s timeout)
                          └── Safety net: fallbackAnalysis() → static heuristics
                    └── Persist review → MongoDB (production) or local JSON (dev only)
                    └── HTTP 201 with structured review object
```

---

## Folder Structure

```
STACKMIND/
├── backend/
│   ├── controllers/
│   │   ├── authController.js         # signup, login, getMe, updateProfile
│   │   ├── historyController.js      # getHistory, getReviewById, deleteReview
│   │   └── reviewController.js       # createReview (validation, language check, AI + save)
│   ├── middleware/
│   │   ├── auth.js                   # JWT protect middleware
│   │   └── errorHandler.js           # Centralized Mongoose / JWT / HTTP error handler
│   ├── models/
│   │   ├── User.js                   # User schema (unique email index, bcrypt hook)
│   │   └── Review.js                 # Review schema (userId + createdAt index, auto-title hook)
│   ├── routes/
│   │   ├── auth.js                   # /api/auth/*
│   │   ├── review.js                 # /api/review
│   │   └── history.js                # /api/history/*
│   ├── services/
│   │   ├── geminiService.js          # Gemini → OpenRouter → static fallback chain
│   │   └── localStore.js             # Local JSON store (development only)
│   ├── utils/
│   │   ├── languageDetection.js      # Server-side language detection
│   │   └── startupValidation.js      # Env validation & error credential redaction
│   ├── tests/                        # Node.js built-in test suite
│   ├── .env.example
│   └── server.js                     # Express app, DB connection, CORS, rate limiters
│
├── frontend/
│   ├── src/
│   │   ├── components/               # AnalyzingLoader, CodeEditor, CodeSnippet, ComplexityVisualizer, Layout, ReviewOutput
│   │   ├── pages/                    # Landing, Login, Signup, Dashboard, Review, History, ReviewDetail, Profile
│   │   ├── services/                 # api.js, authService.js, reviewService.js
│   │   └── utils/                    # AuthContext.jsx, complexity.js, languages.js
│   ├── .env.example
│   ├── vercel.json                   # SPA rewrite rule for Vercel
│   ├── vite.config.js
│   └── tailwind.config.js
│
├── package.json                      # Root helper scripts
├── start-dev.ps1                     # PowerShell launcher for backend + frontend
└── .gitignore
```

---

## Local Development Setup

### Prerequisites

- **Node.js** 22 LTS (recommended for production parity with Render)
- **npm** 10+
- Optional for live AI reviews:
  - A **Google Gemini API key** from [Google AI Studio](https://aistudio.google.com/app/apikey)
  - An **OpenRouter API key** from [OpenRouter](https://openrouter.ai)
- Optional for local MongoDB mode: a **MongoDB Atlas** URI (otherwise set `USE_LOCAL_STORE=true` for local development)

### 1. Clone Your Repository

```bash
git clone <your-repository-url>
cd <your-project-folder>
```

### 2. Install Dependencies

```bash
npm run install:all
```

Or install each package independently:

```bash
cd backend && npm install
cd ../frontend && npm install
```

### 3. Configure Environment Variables

Copy the example files (never commit your `.env` files):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

On Windows PowerShell:

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Update `backend/.env` with your own values (for local file-backed mode without Atlas, uncomment `USE_LOCAL_STORE=true` and provide a `JWT_SECRET`).

### 4. Run in Development

```bash
# Run both servers (Windows PowerShell)
npm run dev:all

# Or run separately in two terminals
npm run dev:backend   # http://localhost:5000
npm run dev:frontend  # http://localhost:5173
```

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Required in Dev | Required in Prod | Description |
|---|---|---|---|
| `PORT` | No (default `5000`) | Supplied by Render | HTTP port the Express server binds to |
| `NODE_ENV` | No (`development`) | Yes (`production`) | Enables strict production startup validation |
| `MONGODB_URI` | No* | Yes | MongoDB Atlas connection string |
| `USE_LOCAL_STORE` | No | **Must NOT be `true`** | `true` enables local `backend/data/local-db.json` in dev only |
| `JWT_SECRET` | Recommended | Yes (32+ chars) | Strong, non-placeholder secret used to sign/verify JWTs |
| `JWT_EXPIRE` | No (default `7d`) | No (default `7d`) | JWT expiration window |
| `GEMINI_API_KEY` | Optional** | Recommended** | Primary AI provider key |
| `GEMINI_MODEL` | No | No | Defaults to `gemini-3.5-flash-lite` |
| `OPENROUTER_API_KEY` | Optional** | Optional** | Secondary AI fallback key |
| `OPENROUTER_MODEL` | No | No | Defaults to `openrouter/free` |
| `CLIENT_URL` | No (`http://localhost:5173`) | Yes | Comma-separated allowed CORS origins (e.g., Vercel URL) |

\* In development, omitting `MONGODB_URI` or setting `USE_LOCAL_STORE=true` uses `backend/data/local-db.json`. In production, `MONGODB_URI` is strictly required.  
\*\* Without `GEMINI_API_KEY` or `OPENROUTER_API_KEY`, reviews fall back to the built-in static analyzer.

Generate a strong `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### Frontend (`frontend/.env`)

| Variable | Required | Description |
|---|---|---|
| `VITE_API_URL` | Yes in prod | Backend API base URL **including `/api`** (e.g., `https://your-backend.onrender.com/api`). Defaults to `/api` in dev via Vite proxy. |

---

## Production Deployment (Independent Accounts)

### 1. Database — MongoDB Atlas

1. Create a MongoDB Atlas project and cluster (M0 Free Tier works).
2. Create a database user with `readWrite` privileges on your database.
3. Under **Network Access**, allow your Render service's outbound IP addresses (or `0.0.0.0/0` if using dynamic Render egress IPs).
4. Copy the driver connection string (`mongodb+srv://...`) and include a database name (e.g., `/stackmind?retryWrites=true&w=majority`).
5. No manual collections or seed records are required; Mongoose automatically creates the `users` and `reviews` collections and indexes on startup.

### 2. Backend — Render

Create a new **Web Service** connected to your repository:

- **Root Directory:** `backend`
- **Runtime:** `Node` (Node.js 22 via `engines.node` in `backend/package.json`)
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`

Configure these **Render Environment Variables**:

- `NODE_ENV` = `production`
- `MONGODB_URI` = your MongoDB Atlas connection string
- `JWT_SECRET` = strong random secret (at least 32 characters)
- `JWT_EXPIRE` = `7d`
- `CLIENT_URL` = your Vercel frontend origin (e.g., `https://your-app.vercel.app`)
- `GEMINI_API_KEY` = your Google AI Studio key
- `GEMINI_MODEL` = `gemini-3.5-flash-lite`
- `OPENROUTER_API_KEY` = your OpenRouter key
- `OPENROUTER_MODEL` = `openrouter/free`

Do **not** set `USE_LOCAL_STORE=true` in production; startup validation rejects it. Render automatically sets `PORT`.

### 3. Frontend — Vercel

Create a new **Vercel Project** connected to your repository:

- **Root Directory:** `frontend`
- **Framework Preset:** `Vite`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

Configure this **Vercel Environment Variable**:

- `VITE_API_URL` = `https://<your-render-service>.onrender.com/api` (must include the `/api` suffix)

`frontend/vercel.json` rewrites all routes to `/index.html`, ensuring client-side React Router URLs work on direct browser refresh.

### 4. Final CORS Sync

Once Vercel provides your production domain, ensure `CLIENT_URL` in Render matches that exact origin (comma-separated if you also attach a custom domain) and redeploy the Render service if you updated `CLIENT_URL` after deployment.

---

## API Endpoints

All endpoints are prefixed with `/api`. Protected routes require `Authorization: Bearer <token>`.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Server health check and persistence mode |
| `POST` | `/api/auth/signup` | Public | Register a new user |
| `POST` | `/api/auth/login` | Public | Authenticate user and receive JWT |
| `GET` | `/api/auth/me` | Protected | Fetch current user profile |
| `PUT` | `/api/auth/profile` | Protected | Update name, email, or password |
| `POST` | `/api/review` | Protected | Analyze code (rate-limited: 10 req/min) |
| `GET` | `/api/history` | Protected | Paginated review list (`page`, `limit`) |
| `GET` | `/api/history/:id` | Protected | Fetch single review details |
| `DELETE` | `/api/history/:id` | Protected | Delete a user-owned review |

---

## Verification & Testing

Run backend automated tests:

```bash
cd backend
npm test
```

Run frontend production build:

```bash
cd frontend
npm run build
```

---

## Security Notes

- Passwords are hashed with `bcryptjs` (12 salt rounds) and excluded from default Mongoose queries (`select: false`).
- Production startup blocks missing/weak/placeholder `JWT_SECRET`, missing/invalid `MONGODB_URI`, missing/invalid `CLIENT_URL`, and `USE_LOCAL_STORE=true`.
- MongoDB and AI provider errors redact credentials and API keys before logging.
- Rate limiting protects `/api` (100 req / 15 min per IP, excluding `/api/health`) and `/api/review` (10 req / min per IP).
- Request bodies are limited to 2 MB at Express level and 50,000 characters for submitted code.
