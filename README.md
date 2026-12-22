<div align="center">

# CacheMiss

**Daily rarity trivia for software engineers — common answers are hot in cache; obscure answers score deeper down the stack.**

[![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Supabase Realtime](https://img.shields.io/badge/Supabase-Realtime-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Gemini 3.5 Flash-Lite](https://img.shields.io/badge/Gemini_3.5-Flash--Lite-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![MIT License](https://img.shields.io/badge/License-MIT-F0883E?style=for-the-badge)](#roadmap--license)

<p>
  <a href="#overview">Overview</a> &middot;
  <a href="#architecture">Architecture</a> &middot;
  <a href="#scoring-engine">Scoring Engine</a> &middot;
  <a href="#api-reference">API Reference</a> &middot;
  <a href="#self-hosting">Self-Hosting</a> &middot;
  <a href="#contributing">Contributing</a>
</p>

</div>

---

## Overview

**CacheMiss** is a timed engineering trivia engine built on Next.js 15 App Router. Players answer 7 deterministically selected prompts per UTC day under a 25-second frame clock, scoring progressively higher as they move from surface-level answers to rare systems knowledge. The entire solo experience and local multiplayer practice mode run with zero external configuration, while optional Supabase and Gemini 3.5 Flash-Lite integrations unlock live multiplayer rooms and LLM-assisted answer judging.

| Capability | Implementation |
| :--- | :--- |
| **Daily Run Engine** | Deterministic UTC-seeded prompt selection (`YYYY-MM-DD`) across four tracks (`All SWE`, `Web & Frontend`, `Systems & Infra`, and `General CS` for beginner-friendly CS & everyday tech), 25-second per-frame timer, and `localStorage` streak persistence. |
| **3-Layer Validation Pipeline** | Sub-20ms local exact/alias lookup and `fastest-levenshtein` fuzzy matching in front of an optional `gemini-3.5-flash-lite` structured JSON judge at `POST /api/validate`. |
| **Merge Conflict Multiplayer** | 4-character private rooms (`/multiplayer/[roomCode]`) over Supabase Realtime Presence and Broadcast with selectable `SWE` or `General CS` decks, 15-second turn clock, 3 lives per player, duplicate rejection, and an offline `+ Practice Bot` fallback. |
| **Zero-Signup Architecture** | Instant entry with keyboard-first input (`Enter` submits/advances, `Esc` skips), spoiler-free share grid generation, and expandable post-game *Deep Cuts* technical explanations. |

---

## Architecture

Every answer submission passes through a deterministic 3-layer validation pipeline in [`src/lib/validator.ts`](src/lib/validator.ts) and [`src/app/api/validate/route.ts`](src/app/api/validate/route.ts). Local exact, alias, and typo checks resolve synchronously before any external network call is attempted.

```mermaid
flowchart TD
    A["Client Submission: POST /api/validate"] --> B["normalizeAnswer: lowercase, trim, collapse whitespace, strip wrapper punctuation"]
    B --> C{"Layer 1: Exact match on canonical or aliases?"}
    C -- "Yes" --> D["Return ValidResult (layer: 1, curated tier points)"]
    C -- "No" --> E{"Layer 2: len >= 4, non-numeric, Levenshtein <= 1 or <= 2 if len >= 8?"}
    E -- "Yes" --> F["Return ValidResult (layer: 2, matchedViaFuzzy: true)"]
    E -- "No" --> G{"GEMINI_API_KEY configured?"}
    G -- "No" --> H["Graceful Fallback: isValid: false, layer: none, llmSkipped: true"]
    G -- "Yes" --> I["Layer 3: gemini-3.5-flash-lite strict JSON evaluation"]
    I -- "is_valid: true" --> J["Assign tier: root_cause (100 pts)"]
    J --> K{"Supabase configured?"}
    K -- "Yes" --> L["Insert into pending_answers & submissions"]
    K -- "No" --> M["Return ValidResult (layer: 3)"]
    L --> M
    I -- "is_valid: false" --> N["Return isValid: false with rejectionReason"]
```

> [!NOTE]
> Short inputs (`< 4` characters) and purely numeric inputs (such as 3-digit HTTP status codes like `404` or `418`) bypass Layer 2 fuzzy matching so `404` never accidentally matches `403` or `405`.

---

## Scoring Engine

Scoring tiers are defined in [`src/lib/scoring.ts`](src/lib/scoring.ts) and mirror descending layers of a production call stack. Each daily run spans 7 rounds for a maximum possible score of **700 points**.

| Tier Key | Display Label | Points | Share Grid Tile | Role |
| :--- | :--- | :---: | :---: | :--- |
| `miss` | `Syntax Error` | `0` | `🟥` | Time expired (`25s`) or round skipped via `Esc` |
| `common` | `Surface / UI` | `10` | `⬜` | Obvious, high-frequency answer hot in cache |
| `hn_bait` | `HN Bait` | `15` | `🟨` | Anti-gaming trap tier for cliché "obscure" picks (*Bogosort*, *418 I'm a teapot*, *Brainfuck*) |
| `uncommon` | `Middleware` | `30` | `🟦` | Solid working-engineer answer |
| `rare` | `Kernel` | `60` | `🟩` | Deeper computer science or systems knowledge |
| `deep_cut` | `Assembly` | `85` | `🟪` | Specialist or historical pull |
| `root_cause` | `Root Cause` | `100` | `🟧` | Ultra-rare valid answer (also awarded to novel Layer 3 AI-verified answers) |

`formatShareText` generates a spoiler-free summary card suitable for chat or social feeds:

> ```text
> CacheMiss #14 | 485/700
> 🟩🟪🟦🟨🟧⬜🟦
> https://cachemiss.dev
> ```

---

## API Reference

### `POST /api/validate`

Validates a player's answer against a prompt from [`src/data/prompts.ts`](src/data/prompts.ts).

#### Request Body

```json
{
  "promptId": "sorting-algorithms",
  "rawInput": "Smoothsort"
}
```

#### Response Payload (Layer 1 / Layer 2 Match)

```json
{
  "isValid": true,
  "layer": 1,
  "canonical": "Smoothsort",
  "tier": "root_cause",
  "points": 100,
  "explanation": "Dijkstra's Leonardo-heap variant of heapsort that achieves O(n) on nearly sorted inputs.",
  "rejectionReason": null,
  "matchedViaFuzzy": false
}
```

<details>
<summary>Extended Response Examples (Layer 3 Gemini Accept / Reject, Graceful Fallback, and Error Codes)</summary>

**Layer 3 Accepted Match (`GEMINI_API_KEY` configured)**
```json
{
  "isValid": true,
  "layer": 3,
  "canonical": "Flashsort",
  "tier": "root_cause",
  "points": 100,
  "explanation": "Distribution sorting algorithm running in O(n) expected time using minimal auxiliary memory.",
  "rejectionReason": null,
  "llmSkipped": false
}
```

**Layer 3 Rejection (`GEMINI_API_KEY` configured)**
```json
{
  "isValid": false,
  "layer": 3,
  "canonical": null,
  "tier": null,
  "points": 0,
  "explanation": null,
  "rejectionReason": "200 OK is a 2xx success status code, not a 4xx client error.",
  "llmSkipped": false
}
```

**Graceful Degraded Miss (`GEMINI_API_KEY` unset)**
```json
{
  "isValid": false,
  "layer": "none",
  "canonical": null,
  "tier": null,
  "points": 0,
  "explanation": null,
  "rejectionReason": "\"Flashsort\" isn't recognized for this prompt — try a different term.",
  "llmSkipped": true
}
```

**HTTP Error Responses**
- `400 Bad Request`: `{ "error": "promptId is required" }` or `{ "error": "Invalid request payload" }`
- `404 Not Found`: `{ "error": "Unknown promptId: <id>" }`

</details>

---

## Data Layer & Graceful Degradation

CacheMiss isolates external dependencies behind null-safe guards in [`src/lib/supabase.ts`](src/lib/supabase.ts) and [`src/app/api/validate/route.ts`](src/app/api/validate/route.ts), allowing full offline/local gameplay without credentials.

| Feature | Zero-Config Local Mode (`npm run dev`) | Full Cloud Mode (Supabase + Gemini) |
| :--- | :--- | :--- |
| **Solo Daily Run** | Full 21-prompt dataset (7 Web, 7 Systems, 7 General CS) in [`src/data/prompts.ts`](src/data/prompts.ts); progress persisted to `localStorage` | Identical client UX with server-side `submissions` logging |
| **Answer Validation** | Layer 1 exact/alias + Layer 2 `fastest-levenshtein` (`llmSkipped: true` on miss) | Layers 1 & 2 plus Layer 3 `gemini-3.5-flash-lite` structured JSON judging |
| **Novel Answer Logging** | Skipped cleanly without errors | Accepted Layer 3 answers queued in `pending_answers` (`status = 'pending'`) |
| **Merge Conflict Multiplayer** | Inspectable lobby & room UI with local `+ Practice Bot` opponent | Live 2–8 player rooms via Supabase Realtime Presence & Broadcast (`room:<CODE>`) |

<details>
<summary>Database Schema (<code>src/supabase/schema.sql</code>) & Browser Storage Keys</summary>

### PostgreSQL Tables (`src/supabase/schema.sql`)

| Table | Purpose |
| :--- | :--- |
| `public.prompts` | Stores prompt metadata (`id`, `track` in `'web' \| 'systems' \| 'general'`, `question`, `hint`). |
| `public.answers` | Stores curated answers (`prompt_id`, `canonical`, `aliases[]`, `tier`, `explanation`) with `(prompt_id, canonical)` uniqueness. |
| `public.submissions` | Logs submitted answers (`prompt_id`, `utc_date`, `track`, `raw_input`, `canonical`, `tier`, `points`). |
| `public.pending_answers` | Queues Layer 3 AI-verified answers (`prompt_id`, `raw_input`, `canonical_name`, `explanation`, `status` in `'pending' \| 'approved' \| 'rejected'`). |

### Browser Storage Keys

| Storage | Key | Purpose |
| :--- | :--- | :--- |
| `localStorage` | `cachemiss_daily_YYYY-MM-DD_track` | Saves `DailySessionState` (round history, current index, total score) per UTC date and track. |
| `localStorage` | `cachemiss_streak` | Tracks `currentStreak`, `bestStreak`, `lastCompletedUtcDate`, and `gamesPlayed`. |
| `sessionStorage` | `cachemiss_mp_name` | Stores the player's display name for Merge Conflict rooms. |
| `sessionStorage` | `cachemiss_mp_host_<ROOMCODE>` | Marks room host state for the generated 4-character room code. |
| `sessionStorage` | `cachemiss_mp_deck_<ROOMCODE>` | Stores the selected Merge Conflict deck (`swe` or `general`). |

</details>

---

## Self-Hosting

### Prerequisites

- **Node.js** `20+` (verified on `v22.14.0`)
- **npm** `10+`

### Local Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000` to start playing immediately. To validate linting and production compilation locally:

```bash
npm run lint
npm run build
```

> [!TIP]
> No `.env.local` file or API keys are required to run the full 7-round **Daily Run**, **Deep Cuts**, or the **Merge Conflict** `+ Practice Bot` locally.

### Environment Variables

Copy `.env.example` to `.env.local` to enable optional cloud features:

| Variable | Required | Scope | Fallback Behavior |
| :--- | :---: | :--- | :--- |
| `GEMINI_API_KEY` | No | Server (`/api/validate`) | Skips Layer 3 LLM judge and returns `llmSkipped: true` with Layer 1/2 result |
| `NEXT_PUBLIC_SUPABASE_URL` | No | Client & Server | `getSupabaseClient()` returns `null`; multiplayer runs in local inspectable/bot mode |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | No | Client & Server | `isSupabaseConfigured` evaluates to `false`; disables Realtime sync cleanly |
| `SUPABASE_SERVICE_ROLE_KEY` | No | Server (`/api/validate`) | Falls back to `NEXT_PUBLIC_SUPABASE_ANON_KEY` for server inserts if set, else skips DB logging |

### Database Setup & Production Deployment

1. **Database Setup (Optional):** In your Supabase project, open the **SQL Editor** and execute [`src/supabase/schema.sql`](src/supabase/schema.sql) to create tables, indexes, and Row Level Security policies.
2. **Production Deployment (Vercel):** Import the repository into Vercel, add any desired environment variables from the table above in **Project Settings -> Environment Variables**, and deploy with default Next.js build settings (`npm run build`).

---

## Repository Structure

```text
src/
├── app/
│   ├── api/
│   │   └── validate/
│   │       └── route.ts             # 3-layer validation endpoint
│   ├── multiplayer/
│   │   ├── [roomCode]/
│   │   │   └── page.tsx             # Live Merge Conflict game room
│   │   └── page.tsx                 # Create / join multiplayer lobby
│   ├── favicon.ico                  # Application icon asset
│   ├── globals.css                  # Tailwind v4 theme & animations
│   ├── layout.tsx                   # Fonts, metadata, dark root
│   └── page.tsx                     # Landing & Daily Run controller
├── components/
│   ├── GameBoard.tsx                # Countdown timer, input, shake feedback
│   ├── Header.tsx                   # Brand bar, track tabs, navigation
│   ├── HowToPlayModal.tsx           # Rules & 7-tier scoring modal
│   ├── RoundReveal.tsx              # Post-answer tier & explanation card
│   ├── StackMeter.tsx               # Vertical call-stack depth indicator
│   └── SummaryScreen.tsx            # Score breakdown, Deep Cuts, Share
├── data/
│   └── prompts.ts                   # 21 curated trivia prompts (Web, Systems, General CS)
├── lib/
│   ├── daily.ts                     # Deterministic UTC selector & storage
│   ├── scoring.ts                   # Tier definitions, ranks, share formatter
│   ├── supabase.ts                  # Null-safe Supabase client factories
│   └── validator.ts                 # Normalization & Levenshtein matching
└── supabase/
    └── schema.sql                   # PostgreSQL tables, indexes, RLS policies
```

---

## Contributing

New prompts are curated in [`src/data/prompts.ts`](src/data/prompts.ts). Each prompt targets **25–35 valid answers** distributed across all six valid tiers (`common`, `hn_bait`, `uncommon`, `rare`, `deep_cut`, `root_cause`), including at least 3 `deep_cut` / `root_cause` entries for the post-game *Deep Cuts* drawer and at least 2 `hn_bait` cliché entries.

<details>
<summary>Prompt Schema & Authoring Example (<code>src/data/prompts.ts</code>)</summary>

```ts
import type { TriviaPrompt } from "@/data/prompts";

const examplePrompt: TriviaPrompt = {
  id: "sorting-algorithms",
  topic: "Sorting algorithms",
  track: "systems", // "web" | "systems" | "general"
  question: "Name a sorting algorithm.",
  hint: "Comparison-based, non-comparison, external, or esoteric.",
  answers: [
    {
      canonical: "Bubble Sort",
      aliases: ["bubblesort", "sinking sort"],
      tier: "common",
      explanation: "Repeatedly swaps adjacent out-of-order elements in O(n^2) time.",
    },
    {
      canonical: "Bogosort",
      aliases: ["bogo sort", "permutation sort"],
      tier: "hn_bait",
      explanation: "Shuffles elements at random until sorted, yielding O((n+1)!) expected time.",
    },
    {
      canonical: "Smoothsort",
      aliases: ["smooth sort"],
      tier: "root_cause",
      explanation: "Dijkstra's Leonardo-heap variant of heapsort that achieves O(n) on nearly sorted inputs.",
    },
  ],
};
```

</details>

Before opening a pull request, run ESLint and the Next.js production build locally:

```bash
npm run lint && npm run build
```

---

## Roadmap & License

### Roadmap

- [x] Deterministic UTC Daily Run engine across `All SWE`, `Web`, `Systems`, and `General CS` tracks
- [x] 21 curated prompts (7 Web, 7 Systems, 7 General CS) with 30+ tiered answers and explanations each
- [x] 3-layer validation pipeline (`Exact/Alias` -> `fastest-levenshtein` -> `gemini-3.5-flash-lite`)
- [x] Real-time Merge Conflict multiplayer via Supabase Realtime + offline `+ Practice Bot`
- [ ] Dynamic rarity tier recalibration driven by aggregated `submissions` frequency
- [ ] Daily global percentile histograms and track leaderboards
- [ ] Custom community prompt packs and shareable challenge links
- [ ] Dedicated keyboard-shortcut cheat-sheet overlay (`?`)

### License

Distributed under the **MIT License**.
