# BLOODSTRIKE: ZERO HOUR

## Project Structure

```
bloodstrike-project/
├── public/
│   └── index.html          # React app entry point
├── src/
│   ├── index.js            # React root
│   ├── App.js              # App wrapper
│   └── BloodStrikeGame.jsx # Main game component
├── bloodstrike-mobile.html # Standalone mobile version
├── package.json
└── README.md
```

## Run the React App (Desktop)

```bash
npm install
npm start
```
Then open http://localhost:3000

## Controls (Desktop)
- **WASD** — Move
- **Mouse** — Aim
- **Hold Left Click** — Fire
- **R** — Reload

## Mobile Version
Just open `bloodstrike-mobile.html` in any phone browser.
- Tilt phone **HORIZONTALLY** (landscape) to play
- Left joystick — Move
- Drag right side — Aim
- FIRE button — Shoot
- RLD button — Reload

## Enemy Types
| Enemy    | Color  | Behavior              |
|----------|--------|-----------------------|
| SOLDIER  | Red    | Balanced, shoots at range |
| RUSHER   | Orange | Fast melee attacker   |
| HEAVY    | Purple | Slow tank, heavy damage |
| SNIPER   | Teal   | Stays back, high damage |
