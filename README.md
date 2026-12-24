# CricketScore Pro

A professional, easy-to-use cricket live scoring web app. Create a match, type the
opening batters' and bowler's names, then score ball by ball with big buttons — the
score, overs, run rates, partnership, scorecards, commentary and result all update
automatically. There is no playing XI to enter upfront: each new batter's name is
typed when someone gets out, and each new bowler's name when the bowler changes.

## Features

- **Dashboard** — total / live / completed / upcoming match counts, live matches,
  upcoming fixtures and recent results.
- **Create match** — team names and colours, format (T10 / T20 / ODI / Test / Custom),
  overs per innings, venue, date, toss winner and decision. No player names are asked
  for here.
- **Names as players come in** — type the two openers and the opening bowler when an
  innings starts; when a batter gets out, type the new batter's name in the wicket
  dialog; when the bowler changes, type the new bowler's name (previous bowlers are
  offered as quick-pick chips, and typing a previous bowler's name reuses their
  figures). An innings ends at the standard 10 wickets.
- **Free-hit rule per match** — turn free hits **ON** or **OFF** when creating a match,
  and change it any time in match Settings:
  - *ON:* a no-ball gives a free hit on the next ball. Only a run out can dismiss the
    batter, and a wide carries the free hit over to the following ball.
  - *OFF:* a no-ball is just 1 extra run. The next ball is completely normal and every
    dismissal counts — for matches played without a free-hit rule.
- **Ball-by-ball scoring** — runs 0–6, Wide, No Ball, Bye, Leg Bye and Penalty (each
  with an extra-runs selector), and wickets: Bowled, Caught, LBW, Run Out, Stumped,
  Hit Wicket and Retired Out, including dismissals off wides and no-balls.
  - Wides and no-balls do not count as legal deliveries; byes and leg byes do.
  - Automatic strike rotation (including at the end of an over), over completion with
    a new-bowler prompt, innings change with target, and result calculation
    (win by runs / wickets, or a tie).
  - **Undo last ball** restores the complete previous match state.
  - **Manual correction** to fix the score, wickets or overs if a ball was mis-scored.
  - Live current run rate, required run rate, runs needed, partnership, this-over and
    last-balls strips, and a ball-by-ball commentary feed.
- **Scorecards** — batting (runs, balls, 4s, 6s, strike rate, dismissal, striker
  marked) for everyone who has batted, bowling (overs, maidens, runs, wickets,
  economy, extras) and extras breakdown, for both innings.
- **Match history** — search and filter by status, open any match, delete matches.
- **Players** — add, edit and delete player profiles (team and role), with batting and
  bowling statistics aggregated automatically from scored matches.
- **Result screen** — winner and margin, top scorer, best bowler, total fours, sixes
  and wickets, and a manually selected Man of the Match.
- **Public live view** — one tap hides the scoring pad so the live score can be shown
  to spectators without the controls.
- Dark navy + emerald theme, fully responsive for mobile, tablet and desktop.

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

Production build:

```bash
npm run build
npm start
```

## Deploy to Vercel

1. Push this repository to GitHub.
2. In [Vercel](https://vercel.com), choose **Add New → Project** and import the
   GitHub repository.
3. Keep the default settings (Framework Preset: **Next.js**) and click **Deploy**.
   No environment variables are needed.

Every push to the main branch will then redeploy automatically.

## Data storage

Matches, players and every ball are currently saved in the browser's `localStorage`,
so scores persist on the device used for scoring with no account or database setup.
The scoring logic lives in `lib/engine.js` as pure functions that take a match object
and return a new one, so a shared database (for example Postgres or MongoDB) and
real-time sync can be added later by replacing the storage layer in `app/page.jsx`
without changing the engine.

## Notes

- Test format is played as a two-innings match with configurable overs per innings.
- A bowler cannot normally bowl consecutive overs; the scorer is prompted for a new
  bowler at the end of each over (with an override for casual matches).

## Tech stack

Next.js (App Router) · React · plain CSS · localStorage persistence.
