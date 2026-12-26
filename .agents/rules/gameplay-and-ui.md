---
description: Rules for cycling gameplay mechanics, JLPT N3 quiz UX, and first-person canvas rendering
---

# Gameplay, Quiz UX & Canvas Steering

## Virtual Gearing vs. Quiz Input
- **Riding (`phase === 'riding'`)**: Zwift Click `+` / `-` shifts virtual gears (`1–24`, default `12`).
- **Quiz (`phase === 'quiz'`)**: Virtual gear shifting **must be paused/locked**. Zwift Click `+` / `-` selects one of 4 answers using a `480ms` double-click window:
  - `1× Up (+)` → Choice **A** (`0`)
  - `2× Up (+)` → Choice **B** (`1`)
  - `1× Down (-)` → Choice **C** (`2`)
  - `2× Down (-)` → Choice **D** (`3`)

## Off-Road Detour Punishment
- Answering incorrectly triggers a random `DETOUR_PRESETS` off-road detour (`200m–260m`) with a temporary grade spike (`+5.5%` to `+8.0%`) and higher `Crr` sent to the KICKR and physics engine until the rider completes the detour distance and rejoins the main route.

## UI & Navigation
- **Full-Screen Quiz**: `QuizOverlay.tsx` uses `fixed inset-0 z-40` with large, high-contrast typography (`text-2xl` to `text-5xl`) so it is easily readable from a turbo trainer.
- **Escape Key**: Pressing `Esc` from `riding`, `quiz`, or `finished` must clear any active quiz timer/state and return to the route selection menu (`phase === 'menu'`).

## First-Person POV Canvas (`JapanRoadCanvas.tsx`)
- Render a real 3D world (`src/scene/`, three.js) whose climbs follow the route's own grades. Heights are exaggerated by `VERTICAL_SCALE`; this is visual only and must never affect resistance or speed.
- The camera moves at true speed (metres along the route) in the left lane, gliding between the 10 Hz game ticks.
- Road heading must stay within ±75° so the terrain lookup in `path.ts` stays valid.
- Keep the last ~260 m straight so the finish gate is visible to ride towards.
- Cockpit at bottom-center must be a **Mountain Bike (MTB)** setup: wide riser handlebars, lock-on grips, angled brake levers, thumb shifter pods, chunky stem, and knobby front tire with subtle cadence sway and detour vibration.
- Include varied Japanese roadside props (vending machines, sakura trees, stone lanterns, red torii pillars, machiya houses, road signs, bridge towers/lampposts, bamboo, cedars).
