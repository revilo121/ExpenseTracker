# ExpenseTracker

A simple monthly expense tracker, built for everyday use on a phone or computer.

- Add an expense in a few taps: amount, category, date, optional note
- See the month's total, a colour bar by category, and how much budget is left
- Keep a list of monthly bills (Meralco, water, PLDT…) with due dates; see what's paid, due soon, or overdue, and mark a bill paid in one tap
- Scan a bill: take a photo and the amount due, due date and biller are read on the phone (free, offline-capable OCR with Tesseract.js) for you to check and save
- A calendar of the month behind a Calendar tab on the side: opens as a floating panel (the page stays usable), each day shaded by spending, bill due dates marked; tap a day to see its expenses
- Statistics (floating button): spending per month as a stacked chart by category with the average, summary tiles, a tap-for-details month view, and a category table; 6 or 12 months
- Browse past months, delete mistakes
- A step-by-step guide on first visit (reopen anytime with the Guide button), and gentle animations that turn off when the device asks for reduced motion
- Each person signs in with email and password; data syncs across devices

Built with React + Vite, with [Supabase](https://supabase.com) (free tier) for login and the database. Hosted on GitHub Pages.

## One-time setup

### 1. Create the Supabase project
1. Sign up at [supabase.com](https://supabase.com) and create a new project (the free plan is plenty).
2. Open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql), and click **Run**. This creates the tables and the security rules that keep each person's data private. The script is safe to run again: after an update that changes it, paste and run the whole file again.
3. Open **Project Settings → API** and note the **Project URL** and the **anon public** key.
4. Optional: under **Authentication → Sign In / Providers → Email**, turn off **Confirm email** if you don't want new accounts to need an email confirmation.

### 2. Run it locally
```bash
npm install
cp .env.example .env.local   # then paste your Project URL and anon key into it
npm run dev
```

### 3. Put it online (GitHub Pages)
1. In this repo on GitHub: **Settings → Secrets and variables → Actions → New repository secret**. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Push to `main`. The site appears at `https://<your-username>.github.io/ExpenseTracker/`.
4. In Supabase, **Authentication → URL Configuration**: set **Site URL** to that address so confirmation emails link back to it.

The anon key is safe to ship in a public site: what it can do is limited by the row-level security rules in `schema.sql`.

## Scripts
| Command | What it does |
| --- | --- |
| `npm run dev` | Start the local dev server |
| `npm test` | Run the unit tests |
| `npm run build` | Build the production site into `dist/` |

## Project layout
```
src/
  App.jsx       session handling: setup notice, sign-in, or tracker
  Auth.jsx      sign in / create account
  Tracker.jsx   the monthly view: totals, add form, breakdown, list
  Bills.jsx     monthly bills with due dates and paid status
  Calendar.jsx  month calendar of daily spending and bill due dates
  Stats.jsx     statistics: monthly chart, averages, category table
  ScanBill.jsx  photo a bill, read it with OCR, review and save
  billScan.js   finds the biller, amount due and due date in OCR text (tested)
  Guide.jsx     the step-by-step tour
  motion.js     count-up, confetti, and other animation helpers
  lib.js        categories, money and date helpers (tested in lib.test.js)
  supabase.js   Supabase client from env vars
supabase/schema.sql   tables + row-level security
```
