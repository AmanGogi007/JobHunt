-- ============================================================
-- AI Job Hunt Agent - Full Database Schema
-- Run via: supabase db push  OR  paste into Supabase SQL editor
-- ============================================================

-- Enable required extensions
create extension if not exists "uuid-ossp";
create extension if not exists vector;
create extension if not exists pg_trgm; -- for full-text search

-- ============================================================
-- PROFILES (extends auth.users)
-- ============================================================
create table public.profiles (
  id              uuid references auth.users(id) on delete cascade primary key,
  email           text unique not null,
  full_name       text,
  avatar_url      text,
  -- Job search preferences
  target_roles    text[]    default '{}',       -- ["Software Engineer", "Full Stack Dev"]
  target_locations text[]   default '{}',       -- ["Remote", "San Francisco, CA"]
  experience_years int      default 0,
  min_salary      int,                          -- USD per year
  max_salary      int,
  job_types       text[]    default '{"full-time"}', -- full-time | part-time | contract | internship
  remote_preference text    default 'any',      -- remote | hybrid | onsite | any
  -- Notification preferences
  email_notifications boolean default true,
  notify_min_score    int     default 70,       -- only notify if score >= this
  -- Metadata
  onboarding_complete boolean default false,
  created_at      timestamptz default now(),
  updated_at      timestamptz default now()
);

-- ============================================================
-- RESUMES
-- ============================================================
create table public.resumes (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid references public.profiles(id) on delete cascade not null,
  file_name   text not null,
  file_url    text not null,            -- Supabase Storage signed URL
  raw_text    text,                     -- Plain text extracted from PDF
  embedding   vector(768),              -- Gemini text-embedding-004 (768-dim)
  skills      text[]  default '{}',     -- Extracted skill keywords
  experience  jsonb   default '[]',     -- [{title, company, duration, description}]
  education   jsonb   default '[]',     -- [{degree, institution, year}]
  is_primary  boolean default false,
  version     int     default 1,
  created_at  timestamptz default now()
);

-- Ensure only one primary resume per user
create unique index resumes_primary_unique 
  on public.resumes(user_id) where is_primary = true;

-- ============================================================
-- JOBS
-- ============================================================
create table public.jobs (
  id            uuid primary key default uuid_generate_v4(),
  external_id   text unique not null,         -- Source-prefixed ID (adzuna_12345)
  title         text not null,
  company       text not null,
  company_logo  text,
  location      text,
  remote        boolean default false,
  job_type      text default 'full-time',
  description   text,
  requirements  text[] default '{}',          -- Extracted must-have requirements
  skills_wanted text[] default '{}',          -- Extracted skills from JD
  salary_min    int,
  salary_max    int,
  salary_currency text default 'USD',
  source        text not null,                -- 'adzuna' | 'jsearch' | 'remoteok' | 'hn'
  source_url    text not null,
  apply_url     text,
  posted_at     timestamptz,
  expires_at    timestamptz,
  embedding     vector(768),                  -- Gemini embedding of job description
  created_at    timestamptz default now()
);

-- Full-text search index on jobs
create index jobs_title_company_idx on public.jobs using gin(
  to_tsvector('english', title || ' ' || company || ' ' || coalesce(description, ''))
);

-- ============================================================
-- JOB MATCHES (per user, per job)
-- ============================================================
create table public.job_matches (
  id              uuid primary key default uuid_generate_v4(),
  user_id         uuid references public.profiles(id) on delete cascade not null,
  job_id          uuid references public.jobs(id) on delete cascade not null,
  resume_id       uuid references public.resumes(id) on delete set null,
  -- Scoring
  match_score     int check (match_score between 0 and 100),
  vector_score    float,                     -- Raw cosine similarity
  keyword_score   int,                       -- Keyword overlap %
  match_reasons   jsonb default '{}',        -- {strengths: [], gaps: [], skills_matched: []}
  -- Kanban stage
  stage           text default 'new'         -- new | saved | applied | interview | offer | rejected
    check (stage in ('new','saved','applied','interview','offer','rejected')),
  -- Application materials
  tailored_resume_url text,                  -- Supabase Storage URL
  cover_letter_url    text,                  -- Supabase Storage URL
  -- Tracking
  applied_at      timestamptz,
  follow_up_at    timestamptz,
  interview_date  timestamptz,
  notes           text,
  is_starred      boolean default false,
  is_archived     boolean default false,
  created_at      timestamptz default now(),
  updated_at      timestamptz default now(),
  unique(user_id, job_id)
);

create index job_matches_user_stage_idx on public.job_matches(user_id, stage);
create index job_matches_score_idx on public.job_matches(user_id, match_score desc);

-- ============================================================
-- NOTIFICATIONS
-- ============================================================
create table public.notifications (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid references public.profiles(id) on delete cascade not null,
  type        text not null,    -- 'new_match' | 'high_score' | 'follow_up_reminder' | 'agent_complete'
  title       text not null,
  body        text,
  job_id      uuid references public.jobs(id) on delete cascade,
  match_id    uuid references public.job_matches(id) on delete cascade,
  action_url  text,
  read        boolean default false,
  email_sent  boolean default false,
  created_at  timestamptz default now()
);

create index notifications_user_unread_idx on public.notifications(user_id, read, created_at desc);

-- ============================================================
-- AGENT RUNS (audit log for every agent execution)
-- ============================================================
create table public.agent_runs (
  id            uuid primary key default uuid_generate_v4(),
  user_id       uuid references public.profiles(id) on delete cascade,
  agent_name    text not null,   -- 'job-finder' | 'job-matcher' | 'resume-tailor' | 'cover-letter' | 'notification'
  trigger       text default 'cron', -- 'cron' | 'manual' | 'api'
  status        text default 'running'  -- 'running' | 'success' | 'failed' | 'partial'
    check (status in ('running','success','failed','partial')),
  input         jsonb default '{}',
  output        jsonb default '{}',
  error         text,
  jobs_found    int default 0,
  jobs_matched  int default 0,
  duration_ms   int,
  started_at    timestamptz default now(),
  completed_at  timestamptz
);

-- ============================================================
-- PROMPT TEMPLATES (stored prompts for AI agents)
-- ============================================================
create table public.prompt_templates (
  id          uuid primary key default uuid_generate_v4(),
  name        text unique not null,   -- 'job_matching' | 'resume_tailor' | 'cover_letter'
  version     int default 1,
  template    text not null,
  variables   text[] default '{}',   -- Expected interpolation variables
  is_active   boolean default true,
  created_at  timestamptz default now()
);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
alter table public.profiles           enable row level security;
alter table public.resumes            enable row level security;
alter table public.job_matches        enable row level security;
alter table public.notifications      enable row level security;
alter table public.agent_runs         enable row level security;
alter table public.prompt_templates   enable row level security;

-- Jobs are publicly readable (no RLS needed, but add anyway for safety)
alter table public.jobs               enable row level security;

-- Profiles
create policy "profiles_own" on public.profiles for all
  using (auth.uid() = id) with check (auth.uid() = id);

-- Resumes
create policy "resumes_own" on public.resumes for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Jobs - anyone authenticated can read
create policy "jobs_read" on public.jobs for select
  using (auth.role() = 'authenticated');

-- Service role can insert/update jobs (from agents)
create policy "jobs_service_write" on public.jobs for all
  using (auth.role() = 'service_role');

-- Job matches
create policy "matches_own" on public.job_matches for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Service role can write matches
create policy "matches_service_write" on public.job_matches for all
  using (auth.role() = 'service_role');

-- Notifications
create policy "notifications_own" on public.notifications for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Agent runs
create policy "agent_runs_own" on public.agent_runs for select
  using (auth.uid() = user_id);
create policy "agent_runs_service" on public.agent_runs for all
  using (auth.role() = 'service_role');

-- Prompt templates - read-only for authenticated users
create policy "prompts_read" on public.prompt_templates for select
  using (auth.role() = 'authenticated');

-- ============================================================
-- STORAGE BUCKETS
-- ============================================================
insert into storage.buckets (id, name, public)
values 
  ('resumes', 'resumes', false),
  ('tailored-resumes', 'tailored-resumes', false),
  ('cover-letters', 'cover-letters', false)
on conflict (id) do nothing;

-- Storage policies
create policy "Users manage own resumes" on storage.objects for all
  using (bucket_id = 'resumes' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Users read own tailored" on storage.objects for select
  using (bucket_id = 'tailored-resumes' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Users read own cover letters" on storage.objects for select
  using (bucket_id = 'cover-letters' and auth.uid()::text = (storage.foldername(name))[1]);

create policy "Service writes tailored" on storage.objects for insert
  using (bucket_id in ('tailored-resumes', 'cover-letters') and auth.role() = 'service_role');


-- ============================================================
-- HELPER FUNCTIONS
-- ============================================================

-- Auto-update updated_at
create or replace function public.handle_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.handle_updated_at();

create trigger matches_updated_at before update on public.job_matches
  for each row execute function public.handle_updated_at();

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$

begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Vector similarity search function
create or replace function public.match_jobs_for_resume(
  resume_embedding vector(768),
  match_threshold float default 0.7,
  match_count int default 50
)
returns table (
  id uuid,
  title text,
  company text,
  location text,
  remote boolean,
  description text,
  source_url text,
  posted_at timestamptz,
  similarity float
)
language sql stable as $$
  select
    j.id,
    j.title,
    j.company,
    j.location,
    j.remote,
    j.description,
    j.source_url,
    j.posted_at,
    1 - (j.embedding <=> resume_embedding) as similarity
  from public.jobs j
  where 
    j.embedding is not null
    and 1 - (j.embedding <=> resume_embedding) > match_threshold
  order by j.embedding <=> resume_embedding
  limit match_count;
$$;

-- ============================================================
-- SEED PROMPT TEMPLATES
-- ============================================================
insert into public.prompt_templates (name, version, template, variables) values
(
  'job_matching',
  1,
  'You are an expert recruiter and ATS system. Analyze the match between this resume and job posting.

RESUME:
{{resume_text}}

JOB POSTING:
Title: {{job_title}}
Company: {{job_company}}
Description: {{job_description}}

Respond ONLY with valid JSON in this exact format:
{
  "score": <integer 0-100>,
  "keyword_score": <integer 0-100>,
  "strengths": ["<strength 1>", "<strength 2>", "<strength 3>"],
  "gaps": ["<gap 1>", "<gap 2>"],
  "skills_matched": ["<skill 1>", "<skill 2>"],
  "skills_missing": ["<skill 1>"],
  "recommendation": "<one sentence recommendation>"
}

Score guidelines: 90-100=exceptional fit, 70-89=strong match, 50-69=moderate, below 50=poor match.',
  '{"resume_text","job_title","job_company","job_description"}'
),
(
  'resume_tailor',
  1,
  'You are an expert resume writer and career coach. Tailor this resume for the specific job posting.

ORIGINAL RESUME:
{{resume_text}}

TARGET JOB:
Title: {{job_title}}
Company: {{job_company}}
Description: {{job_description}}
Required Skills: {{required_skills}}

INSTRUCTIONS:
1. Reorder and emphasize experiences most relevant to this role
2. Incorporate exact keywords from the job description naturally
3. Quantify achievements where possible (use [X%] or [N units] placeholders if needed)
4. Keep the same factual information - do not fabricate or embellish
5. Output clean Markdown formatted resume

Output ONLY the tailored resume in Markdown format, starting with the candidate name as an H1.',
  '{"resume_text","job_title","job_company","job_description","required_skills"}'
),
(
  'cover_letter',
  1,
  'You are an expert cover letter writer. Write a compelling, personalized cover letter.

TAILORED RESUME SUMMARY:
{{resume_text}}

TARGET JOB:
Title: {{job_title}}
Company: {{job_company}}
Location: {{job_location}}
Description: {{job_description}}

CANDIDATE NAME: {{candidate_name}}

INSTRUCTIONS:
1. Open with a compelling hook related to the company or role
2. Connect 2-3 specific experiences to the job requirements
3. Show genuine enthusiasm for the company (research their mission/products)
4. Keep it to 3-4 paragraphs, under 400 words
5. Professional but personable tone
6. End with a confident call to action

Output ONLY the cover letter in Markdown format.',
  '{"resume_text","job_title","job_company","job_location","job_description","candidate_name"}'
)
on conflict (name) do nothing;
