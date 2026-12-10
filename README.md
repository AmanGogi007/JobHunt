# 🎯 JobHunt AI — Autonomous Job Hunting Agent

> An end-to-end AI-powered job hunting platform that finds, scores, tailors, and tracks your job applications — fully automated with Google Gemini, Supabase, and LangGraph.

[![Next.js](https://img.shields.io/badge/Next.js-16.2-black?logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue?logo=typescript)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL+pgvector-green?logo=supabase)](https://supabase.com)
[![Gemini](https://img.shields.io/badge/Google-Gemini%201.5-orange?logo=google)](https://ai.google.dev)
[![Turborepo](https://img.shields.io/badge/Turborepo-monorepo-EF4444?logo=turborepo)](https://turbo.build)

---

## 🌟 Features

| Feature | Details |
|---------|---------|
| **🤖 AI Job Matching** | Vector similarity search (pgvector) + Gemini 1.5 Flash scoring gives every job a 0-100 match score against your resume |
| **📄 Resume Tailoring** | One-click Gemini Pro resume customization per job description — exported as Markdown |
| **✉️ Cover Letter Gen** | Personalized cover letters generated automatically from your tailored resume |
| **📋 Kanban Tracker** | Drag-and-drop application board: New → Saved → Applied → Interview → Offer → Rejected |
| **🔔 Email Alerts** | Resend email notifications for high-scoring matches (configurable threshold) |
| **⏰ Automated Cron** | GitHub Actions runs the agent pipeline every 6 hours — fully hands-free |
| **🔐 Secure by Design** | RLS-enforced Supabase, security headers (CSP/HSTS/X-Frame-Options), IDOR-protected APIs |

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    GitHub Actions (6h cron)                  │
└────────────────────────┬────────────────────────────────────┘
                         │ triggers
                         ▼
┌─────────────────────────────────────────────────────────────┐
│              LangGraph Orchestrator (packages/agents)        │
│                                                             │
│  Job Finder  →  Job Matcher  →  Notification Agent          │
│  (Adzuna/RemoteOK APIs + Gemini embeddings)                  │
└──────────────────────────────┬──────────────────────────────┘
                               │ reads/writes
                               ▼
┌─────────────────────────────────────────────────────────────┐
│              Supabase (PostgreSQL + pgvector + Auth)         │
│  profiles · resumes · jobs · job_matches · notifications     │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                Next.js 16 App (apps/web)                     │
│  Dashboard · Job Explorer · Resume Center · Kanban Board     │
└─────────────────────────────────────────────────────────────┘
```

---

## 🚀 Quick Start

### Prerequisites
- Node.js ≥ 20
- A [Supabase](https://supabase.com) project
- A [Google AI Studio](https://ai.google.dev) Gemini API key

### 1. Clone & Install

```bash
git clone https://github.com/AmanGogi007/JobHunt.git
cd JobHunt
npm install
```

### 2. Configure Environment

```bash
cp apps/web/.env.example apps/web/.env.local
```

Fill in `apps/web/.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

GEMINI_API_KEY=your-gemini-api-key

ADZUNA_APP_ID=your-adzuna-app-id
ADZUNA_API_KEY=your-adzuna-api-key

RESEND_API_KEY=your-resend-api-key
RESEND_FROM_EMAIL=noreply@yourdomain.com

NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 3. Set Up Database

In the Supabase SQL editor, run:

```bash
# Paste the contents of:
supabase/migrations/001_initial_schema.sql
```

Or push using the Supabase CLI:

```bash
npx supabase db push
```

### 4. Run Development Server

```bash
npm run dev
# → http://localhost:3000
```

---

## 📁 Project Structure

```
JobHunt/
├── apps/
│   └── web/                    # Next.js 16 App Router
│       ├── app/
│       │   ├── (auth)/         # Login, Register, Onboarding
│       │   ├── api/            # Secure REST API routes
│       │   ├── dashboard/      # Stats + recent matches
│       │   ├── jobs/           # Job explorer + detail
│       │   ├── resume/         # Resume management
│       │   ├── applications/   # Kanban board
│       │   └── settings/       # User preferences
│       ├── components/         # Shared UI components
│       └── lib/supabase/       # Server + client Supabase helpers
│
├── packages/
│   └── agents/                 # LangGraph agent pipeline
│       └── src/
│           ├── agents/         # job-finder, job-matcher, resume-tailor, etc.
│           ├── lib/            # Gemini client, Supabase service client
│           └── orchestrator.ts # Main LangGraph pipeline
│
├── supabase/
│   └── migrations/             # Full database schema with RLS + pgvector
│
├── .github/
│   └── workflows/
│       ├── job-agent.yml       # 6-hour automated cron
│       └── ci.yml              # PR lint + type-check
│
└── docs/                       # Architecture & design documents
```

---

## 🔐 Security

This project implements multiple layers of security:

- **Row Level Security (RLS)** — all Supabase tables enforce user-scoped access
- **IDOR Protection** — every API route verifies resource ownership before acting
- **Security Headers** — CSP, HSTS, X-Frame-Options, X-Content-Type-Options
- **File Upload Hardening** — MIME type + magic bytes validation, filename sanitization, size limits, private storage with signed URLs
- **No Shell Injection** — agent orchestration uses in-process imports, not `exec()`/`child_process`
- **Open Redirect Prevention** — `next` param in OAuth callback is validated as a relative path
- **Error Sanitization** — internal errors are never leaked to API responses

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 16 (App Router), TypeScript, Tailwind CSS v4 |
| Auth | Supabase Auth (Email + Google OAuth) |
| Database | Supabase PostgreSQL + `pgvector` extension |
| AI | Google Gemini 1.5 Flash/Pro, `text-embedding-004` |
| Agents | LangGraph.js orchestration |
| Storage | Supabase Storage (private buckets) |
| Email | Resend API |
| Job APIs | Adzuna, RemoteOK |
| Monorepo | Turborepo |
| Deployment | Vercel (web) + GitHub Actions (cron) |

---

## 📄 License

MIT — free to use, fork, and showcase.

Local QA note: branch-aware git flow test.

Second QA line: pushes to the open PR branch.
