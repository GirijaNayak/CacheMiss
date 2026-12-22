-- CacheMiss PostgreSQL Schema for Supabase
-- Run this in your Supabase SQL Editor if you want cloud persistence & LLM answer curation.

create extension if not exists "pgcrypto";

create table if not exists public.prompts (
  id text primary key,
  track text not null check (track in ('web', 'systems', 'general')),
  question text not null,
  hint text,
  created_at timestamptz not null default now()
);

create table if not exists public.answers (
  id uuid primary key default gen_random_uuid(),
  prompt_id text not null references public.prompts(id) on delete cascade,
  canonical text not null,
  aliases text[] not null default '{}',
  tier text not null check (tier in ('common', 'hn_bait', 'uncommon', 'rare', 'deep_cut', 'root_cause')),
  explanation text not null,
  created_at timestamptz not null default now(),
  unique (prompt_id, canonical)
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  prompt_id text not null,
  utc_date date not null default (now() at time zone 'utc')::date,
  track text not null check (track in ('all', 'web', 'systems', 'general')),
  raw_input text not null,
  canonical text,
  tier text not null check (tier in ('miss', 'common', 'hn_bait', 'uncommon', 'rare', 'deep_cut', 'root_cause')),
  points integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.pending_answers (
  id uuid primary key default gen_random_uuid(),
  prompt_id text not null,
  raw_input text not null,
  canonical_name text not null,
  explanation text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create index if not exists idx_answers_prompt_id on public.answers(prompt_id);
create index if not exists idx_submissions_prompt_date on public.submissions(prompt_id, utc_date);
create index if not exists idx_pending_answers_status on public.pending_answers(status);

-- Row Level Security
alter table public.prompts enable row level security;
alter table public.answers enable row level security;
alter table public.submissions enable row level security;
alter table public.pending_answers enable row level security;

create policy "Public read prompts" on public.prompts
  for select using (true);

create policy "Public read answers" on public.answers
  for select using (true);

create policy "Public insert submissions" on public.submissions
  for insert with check (true);

create policy "Public insert pending_answers" on public.pending_answers
  for insert with check (true);
