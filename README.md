# סולמות ונחשים · Snakes&Ladders

A browser Snakes & Ladders game: one player against an AI, with an old-school board-game look.

**Play:** https://mayabarak2004.github.io/SnakesAndLadders/

## Features
- Splash screen with instructions, nickname login (Firebase anonymous auth), easy / medium / hard levels.
- 100-square board on desktop, 20-square board on phones (screen narrower than 700px).
- 3 rerolls per side: after rolling you see where you'd land and may roll again.
  The AI uses rerolls randomly (easy), to dodge snakes (medium) or optimally via dynamic programming (hard).
- Score: win = 500 + speed bonus (up to 500, relative to the board's expected number of turns) + 50 per unused reroll; loss = up to 400 for progress.
- One top-10 leaderboard per level; your rank is shown even if you're not in the top 10.
- Private game history per player.

## Structure
| File | What it does |
|---|---|
| `index.html` | All screens |
| `css/style.css` | Styling |
| `js/main.js` | Screens, board drawing, animations, game flow |
| `js/game.js` | Pure game rules, AI, scoring |
| `js/boards.js` | Snake / ladder layouts per board size and level |
| `js/firebase.js` | Auth, history, leaderboards (Firestore) |
| `js/firebase-config.js` | Firebase web config (public) |
| `firestore.rules` | Security rules — paste into Firebase Console → Firestore → Rules |

## Firestore data
- `users/{uid}` – nickname (private)
- `users/{uid}/games/{id}` – game history (private)
- `leaderboards/{easy|medium|hard}/scores/{id}` – leaderboard entries (readable by signed-in players)

## Run locally
```bash
python3 -m http.server 8000
```
Then open http://localhost:8000. Add `?fast` to the URL to speed up animations.
