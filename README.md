# StudyAI

Next.js 14 (App Router) + TypeScript + Tailwind CSS + shadcn/ui.
Status: UI plus teacher login, database and student code entry. Gemini, the exam link and timer, and marking come next.
Teacher "My exams" reads from the database. The other screens still show sample data from `src/lib/mock-data.ts`.

## Set up Supabase (once)

1. Create a project at https://supabase.com (free plan is fine).
2. Copy `.env.example` to `.env.local` and fill in the Project URL and anon key
   (Project Settings -> API).
3. In the Supabase SQL Editor, paste and run `supabase/schema.sql`.
4. Authentication -> Providers -> Email: for development, turn **off** "Confirm email"
   so new accounts can sign in straight away. If you keep it on, add
   `http://localhost:3000/auth/callback` under Authentication -> URL Configuration -> Redirect URLs.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000 (it redirects to the login page).

## Screens

| Route | Screen |
|---|---|
| `/` | Student log in (serial number + password) |
| `/register` | Student creates an account and gets a 12-character serial number |
| `/dashboard` | Student's list of exams taken (score shows after the teacher releases it) |
| `/teacher` | Teacher's list of exams |
| `/teacher/exams/new` | Upload material, choose question types and numbers |
| `/teacher/exams/ID/review` | Review questions, time limit, questions per student |
| `/teacher/exams/ID/share` | Open the exam, copy the general link, see who is taking it |
| `/teacher/exams/ID/results` | Ranked results, outstanding students, retry, release results |
| `/e/CODE` | General link students open: serial + password, confirm name, network test, unique link and code |
| `/x/TOKEN` | Unique link: type the code (2 minutes) |
| `/x/TOKEN/exam` | The exam |

## Project layout

- `src/app` pages and layouts
- `src/components/ui` shadcn/ui components (button, card, input, table, tabs, ...)
- `src/components` StudyAI components (header, question cards, answer area, ...)
- `src/lib/mock-data.ts` sample data to replace later

To add more shadcn components later: `npx shadcn@latest add dialog` (config is in `components.json`).


## How students work

Students make one account (real name + password) and get a 12-character serial number. The teacher shares ONE
general link per exam. At that link the student logs in with serial + password, confirms their name, passes a
network test, and gets a unique link and a code. They have 2 minutes to open the link in the same browser and type the code.
One serial can take an exam once. If something goes wrong the teacher presses "Retry" on the results page.

Each student gets their own fixed set of questions from the pool (set "Questions per student" on the review page).
Leaving the page or copy/paste: first time a warning, second time the exam closes. Refreshing: the last 5 questions and
all later ones are reshuffled (same questions, new order and option order), up to 3 times; the 4th closes the exam.
Exam pages read the database through server code using `SUPABASE_SERVICE_ROLE_KEY`, so students never get direct database access.

## Database

Run in the Supabase SQL Editor, once each, in this order: `schema.sql`, `002_teachers_only_student_codes.sql`, `005_student_accounts.sql`, `006_ai_usage.sql`, `007_exam_entries.sql`, `008_exam_closes_at.sql`. Skip any you already ran.


## Where to put your API keys

1. In the project folder (next to `package.json`) copy `.env.example` to a new file named `.env.local`.
2. Open `.env.local` and replace each `YOUR-...` with the real value:
   - `GEMINI_API_KEY`: aistudio.google.com -> Get API key (main AI).
   - `GROQ_API_KEY`: console.groq.com -> API Keys (backup, free, no card).
   - `OPENROUTER_API_KEY`: openrouter.ai -> Keys (second backup, optional). Pick any model it lists and set `OPENROUTER_MODEL` to its id (for example `openai/gpt-4o-mini`); OpenRouter is pay-as-you-go per model, so check its pricing page.
   - Supabase values: Supabase project -> Project settings -> API.
3. Stop the server (Ctrl+C) and run `pnpm dev` again.
4. On Vercel, add the same names and values under Project -> Settings -> Environment Variables, then redeploy.

How the backup works: questions are written by Gemini first. If Gemini is slow (over 45 seconds), busy, or out of its free limit, the app tries Groq, then OpenRouter, automatically. The terminal prints which one answered, for example `[backup-ai] groq (...) answered in 3.2s`. A key you leave as `YOUR-...` is simply skipped.
Reading scanned PDFs and photos still uses Gemini only.

## Token meter (top of the teacher pages)

Run `supabase/006_ai_usage.sql` once. After that, every AI request is counted.
- "AI tokens today" is the total used today (Nigerian time) by all AIs together.
- Each AI shows how many tokens are left of its limit. Groq's limit defaults to 200,000 a day. For Gemini and OpenRouter, set `GEMINI_TOKEN_BUDGET` / `OPENROUTER_TOKEN_BUDGET` in `.env.local` to a monthly cap if you want one (OpenRouter bills per token, so this is really a spending guard, not a free-tier limit). Without a number it only shows what was used.
- While the AI writes questions, a "+N used" counter climbs as each part finishes.
- It counts only this app's use of the keys. Using the same key elsewhere is not included.
