# Jitensha N3 (自転車 × JLPT N3)

Ride through Japan on a smart trainer while studying for the JLPT N3. Jitensha N3 is a browser game: you pedal along a 3D route, the trainer's resistance follows the hills, and every few hundred metres a Japanese question stops you. Get it wrong and you're sent on an off-road detour with extra resistance.

It is built for a **Wahoo KICKR** trainer and a **Zwift Click** controller, but **Sim Mode** lets you play everything at a desk with no hardware.

## Getting started

You need [Node.js](https://nodejs.org/) 20.19+ or 22.12+.

```bash
npm install
npm run dev -- --port 5173
```

Open <http://localhost:5173>, pick a route and press **Start Ride**. Sim Mode is on by default, with sliders for power and cadence during the ride.

### Connecting hardware

Use Chrome or Edge on a desktop. Web Bluetooth is not available in every browser, and it only works on `localhost` or over HTTPS.

1. Wake the trainer and controller, and close any other app connected to them (such as Zwift).
2. Click **Connect Wahoo Kickr** and/or **Connect Zwift Click** and choose the device. Either one works without the other.
3. If something doesn't connect, open **BLE Log** in the top bar to see what happened.

The trainer connection uses the standard Bluetooth FTMS service, so other FTMS trainers may work, but the KICKR is the one it is written for.

## How to play

| Action | Zwift Click | Keyboard |
| --- | --- | --- |
| Shift gear (1–24) | ▲ / ▼ | `↑` / `↓` |
| Answer A / B | ▲ once / twice | `1` / `2` |
| Answer C / D | ▼ once / twice | `3` / `4` |
| Continue after an answer | Any button | `↑`, `↓` or `Esc` |
| Quit to the route menu | – | `Esc` |

- **Questions** cover kanji, vocabulary, grammar and reading. The ride pauses while you answer, and you get an explanation afterwards.
- **Correct answers** earn XP and build a streak bonus.
- **Wrong answers** trigger a 200–260 m detour (gravel, mud, cobbles or headwind) that adds 2.5–3.5% to the grade, plus extra rolling resistance.

## Routes

| Route | Distance | Grade | Question every |
| --- | --- | --- | --- |
| Shimanami Kaido (しまなみ海道) | 6.0 km | -4.5% to +6% | 400 m |
| Hakone Touge (箱根峠) | 12.9 km | -6.5% to +9.5% | 600 m |
| Kyoto Bamboo & Shrines (京都・嵐山〜伏見) | 7.5 km | -3.5% to +5% | 550 m |

## Development

Built with React, TypeScript, Vite, Tailwind CSS and three.js. The 3D world is generated in code, with no model or image files.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build for production |
| `npm run lint` | Run Oxlint |
| `npm run preview` | Serve the production build locally |

Where to look first:

- [`src/App.tsx`](src/App.tsx): game state, ride loop and controls
- [`src/data/`](src/data/): routes and the question bank
- [`src/scene/`](src/scene/): the 3D world; start with `stages.ts` to change scenery
- [`src/ble/`](src/ble/): trainer and controller Bluetooth drivers
- [`src/utils/physics.ts`](src/utils/physics.ts): speed and trainer grade calculations

See [AGENTS.md](AGENTS.md) for the full architecture map and conventions, and [TODO.md](TODO.md) for planned work.
