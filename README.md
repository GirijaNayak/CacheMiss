# CacheMiss

> **Common answers are hot in cache. Dig for the rare ones.**

**CacheMiss** is a daily, browser-based rarity trivia game for software engineers. Given open-ended engineering prompts and a 25-second timer per round, obvious answers only scratch the surface — you score big by triggering a cache miss and naming the rarest valid answer down the stack.

---

## Core Features

- **Daily Mode (7 Deterministic UTC Prompts):**
  - Plays 7 prompts per UTC day (`YYYY-MM-DD`) across three selectable tracks: **All / Mixed**, **Web & Frontend**, and **Systems & Infra**.
  - 25-second countdown per prompt with unlimited guesses until one valid answer locks in (or press `Esc` to skip).
  - Automatic `localStorage` session persistence and daily streak tracking (`cachemiss_daily_*`, `cachemiss_streak`).
- **7-Tier Stack Depth Scoring:**

| Tier Key | Display Name | Points | Description |
| :--- | :--- | :---: | :--- |
| `miss` | `Syntax Error` | 0 | Time expired or skipped |
| `common` | `Surface / UI` | 10 | Obvious, most common answer |
| `hn_bait` | `HN Bait` | 15 | Cliché "obscure" answer devs use to flex (e.g. `Bogosort`, `418`, `Brainfuck`) |
| `uncommon` | `Middleware` | 30 | Solid working-engineer answer |
| `rare` | `Kernel` | 60 | Deeper CS / systems knowledge |
| `deep_cut` | `Assembly` | 85 | Specialist or historical pull |
| `root_cause` | `Root Cause` | 100 | Ultra-rare valid answer |

- **3-Layer Answer Validation Pipeline (`POST /api/validate`):**
  1. **Exact & Alias Match:** Case-insensitive, punctuation-tolerant normalization against curated canonical answers and aliases.
  2. **Fuzzy Typo Match (`fastest-levenshtein`):** Accepts Levenshtein distance `<= 1` (for inputs `>= 4` chars) and `<= 2` (for inputs `>= 8` chars) with safeguards against short/numeric collisions.
  3. **LLM Fallback Judge (`gemini-2.5-flash`):** When `GEMINI_API_KEY` is set, evaluates unrecognized answers in strict JSON mode, awards `Root Cause (100 pts)` on acceptance, and optionally logs to Supabase `pending_answers`. Gracefully skips Layer 3 with a clear status flag if `GEMINI_API_KEY` is omitted.
- **Post-Game Deep Cuts & Share Grid:**
  - Round-by-round breakdown with expandable **Deep Cuts You Missed** drawers showcasing 3 `Assembly` / `Root Cause` answers and 1-sentence technical explanations for every prompt.
  - One-click spoiler-free emoji grid copy (`CacheMiss #N | Score/700`).
- **Merge Conflict (Real-Time Multiplayer):**
  - 4-character room codes (`/multiplayer` & `/multiplayer/[roomCode]`) powered by **Supabase Realtime** Presence & Broadcast.
  - 2–8 players share a prompt with a 15-second turn clock, 3 lives each, and strict no-repeat answer enforcement — last engineer standing wins.
  - Includes an offline **`+ Practice Bot`** mode when Supabase environment variables are not configured.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router, TypeScript, `src/` directory)
- **Styling & Icons:** Tailwind CSS v4, `lucide-react`, `Inter` & `JetBrains Mono` (`next/font/google`)
- **Validation & Fuzzy Matching:** `fastest-levenshtein`, `@google/genai` (`gemini-2.5-flash`)
- **Realtime & Persistence:** `@supabase/supabase-js` + PostgreSQL schema (with complete local JSON/in-memory fallback)

---

## Local Quick Start

The entire solo **Daily Run** game (all 14 curated topics, 30+ answers each) and the **Merge Conflict** `+ Practice Bot` mode work out of the box with **zero environment variables**:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser and click **Start Daily Run**.

---

## Optional Cloud Upgrades (Gemini AI Judge & Live Multiplayer)

1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Fill in the optional credentials you want to enable:
   - **`GEMINI_API_KEY`** — Enables Layer 3 validation via `gemini-2.5-flash` for obscure valid answers outside the curated dataset.
   - **`NEXT_PUBLIC_SUPABASE_URL`** & **`NEXT_PUBLIC_SUPABASE_ANON_KEY`** — Enables live cross-browser **Merge Conflict** multiplayer rooms via Supabase Realtime.
   - **`SUPABASE_SERVICE_ROLE_KEY`** *(optional server-side)* — Used by `/api/validate` to record `submissions` and `pending_answers`.
3. If using Supabase PostgreSQL persistence, run [`src/supabase/schema.sql`](src/supabase/schema.sql) in your Supabase SQL Editor.

---

## Project Structure

```text
src/
├── app/
│   ├── layout.tsx               # Fonts, metadata, dark IDE root
│   ├── page.tsx                 # Landing + Daily Run game container
│   ├── globals.css              # Tailwind v4 + custom animations (shake, pulse)
│   ├── multiplayer/
│   │   ├── page.tsx             # Create / Join Merge Conflict room lobby
│   │   └── [roomCode]/page.tsx  # Live Merge Conflict game room
│   └── api/
│       └── validate/route.ts    # 3-layer validation endpoint
├── components/
│   ├── Header.tsx               # CacheMiss brand, track switcher, modal trigger
│   ├── GameBoard.tsx            # Timer bar, prompt card, input, feedback toast
│   ├── StackMeter.tsx           # Vertical stack depth meter (UI -> Root Cause)
│   ├── RoundReveal.tsx          # Post-answer tier badge + explanation reveal
│   ├── SummaryScreen.tsx        # Score, streak, Deep Cuts drawer, Share button
│   └── HowToPlayModal.tsx       # Rules & 7-tier scoring table
├── data/
│   └── prompts.ts               # 14 curated engineering prompts (30+ answers each)
├── lib/
│   ├── scoring.ts               # Tier metadata, colors, emojis, share formatter
│   ├── validator.ts             # Layer 1 & 2 normalization + fuzzy matching
│   ├── daily.ts                 # UTC deterministic selector + localStorage state
│   └── supabase.ts              # Safe null-fallback Supabase client helpers
└── supabase/
    └── schema.sql               # PostgreSQL schema for prompts, answers, logs
```
