-- ============================================================
-- AI Job Agent — Supabase Schema
-- Run this in your Supabase SQL editor (Dashboard > SQL Editor)
-- ============================================================

-- Enable UUID extension
create extension if not exists "pgcrypto";

-- ── User profiles ─────────────────────────────────────────────────────────────
create table if not exists user_profiles (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references auth.users(id) on delete cascade not null unique,
  master_cv_json jsonb default '{}',
  skills        text[] default '{}',
  target_roles  text[] default '{}',
  location      text default '',
  years_experience int default 0,
  updated_at    timestamptz default now()
);

-- ── Writing samples (Ghost Writer mode) ──────────────────────────────────────
create table if not exists writing_samples (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users(id) on delete cascade not null,
  content    text not null,
  label      text default '',
  created_at timestamptz default now()
);

-- ── Jobs ──────────────────────────────────────────────────────────────────────
create table if not exists jobs (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null,
  company            text not null,
  location           text default '',
  description        text not null,
  source             text not null,
  url                text not null,
  match_score        float,
  missing_keywords   text[] default '{}',
  matching_keywords  text[] default '{}',
  scraped_at         timestamptz default now()
);

create index if not exists jobs_match_score_idx on jobs(match_score desc);

-- ── Applications ──────────────────────────────────────────────────────────────
create type if not exists app_status as enum (
  'scraped','saved','applied','phone_screen',
  'interview','offer','rejected','ghosted'
);

create table if not exists applications (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid references auth.users(id) on delete cascade not null,
  job_id            uuid references jobs(id) on delete cascade not null,
  status            app_status default 'saved',
  keyword_gap_count int default 0,
  notes             text default '',
  applied_at        timestamptz,
  updated_at        timestamptz default now(),
  unique(user_id, job_id)
);

-- ── Generated documents ───────────────────────────────────────────────────────
create table if not exists documents (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid references applications(id) on delete cascade not null,
  type           text not null,    -- 'cv' | 'cover_letter'
  storage_url    text not null,
  content_text   text default '',
  generated_at   timestamptz default now()
);

-- ── Interviews ────────────────────────────────────────────────────────────────
create table if not exists interviews (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid references applications(id) on delete cascade not null,
  scheduled_at   timestamptz,
  stage          text default '',
  prep_questions jsonb default '[]',
  created_at     timestamptz default now()
);

-- ── Email events (inbox sync) ─────────────────────────────────────────────────
create table if not exists email_events (
  id                uuid primary key default gen_random_uuid(),
  application_id    uuid references applications(id) on delete cascade not null,
  email_subject     text not null,
  email_from        text not null,
  detected_status   app_status not null,
  gmail_message_id  text default '',
  received_at       timestamptz default now()
);

-- ── Row Level Security ────────────────────────────────────────────────────────
alter table user_profiles   enable row level security;
alter table writing_samples enable row level security;
alter table applications    enable row level security;
alter table documents       enable row level security;
alter table interviews      enable row level security;
alter table email_events    enable row level security;

-- Users can only read/write their own data
create policy "own profile"    on user_profiles   for all using (auth.uid() = user_id);
create policy "own samples"    on writing_samples for all using (auth.uid() = user_id);
create policy "own apps"       on applications    for all using (auth.uid() = user_id);
create policy "own docs"       on documents       for all
  using (application_id in (select id from applications where user_id = auth.uid()));
create policy "own interviews" on interviews      for all
  using (application_id in (select id from applications where user_id = auth.uid()));
create policy "own emails"     on email_events    for all
  using (application_id in (select id from applications where user_id = auth.uid()));

-- Jobs are readable by all authenticated users
alter table jobs enable row level security;
create policy "jobs readable" on jobs for select using (auth.role() = 'authenticated');
create policy "jobs insertable by service" on jobs for insert with check (true);
