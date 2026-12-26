# Jitensha N3 (自転車 × JLPT N3) — Project Steering

## Overview
Browser-based cycling + JLPT N3 Japanese learning game targeting a **Wahoo KICKR** smart trainer (Web Bluetooth FTMS) and **Zwift Click** controller, with a built-in **Sim Mode** for desk testing without hardware.

## Tech Stack & Commands
- **Stack**: Vite + React 19 + TypeScript + Tailwind CSS v4 (`@tailwindcss/vite`) + `three` + `lucide-react`
- **Build check**: `npm run build` (`tsc -b && vite build`)
- **Dev server**: `npm run dev -- --port 5173` (Web Bluetooth requires `localhost` or HTTPS in Chrome/Edge)

## Architecture Map
- `src/types/game.ts` — Core types (`JapanRoute`, `RouteSegment`, `JlptQuestion`, `DetourState`, `GamePhase`, `RideStats`).
- `src/ble/wahooKickr.ts` — Web Bluetooth FTMS (`0x1826`) driver: reads Indoor Bike Data (`0x2AD2`), writes Simulation Parameters (`0x11`) to Control Point (`0x2AD9`).
- `src/ble/zwiftClick.ts` — Web Bluetooth Zwift Click driver (`00000001-19ca-4651-86e5-fa29dcdd09d1`): handles both unencrypted `"RideOn"` and encrypted ECDH P-256 + HKDF-SHA256 + AES-256-CCM/CTR sessions.
- `src/data/routes.ts` — Japan cycling routes (`shimanami`, `hakone`, `kyoto`) with varied gradient segments and elevation profile helpers.
- `src/data/jlptN3Questions.ts` — JLPT N3 question bank (Kanji, Vocabulary, Grammar, Reading) and `DETOUR_PRESETS`.
- `src/utils/physics.ts` — Road cycling power-to-speed solver and KICKR target grade calculation (`routeGrade + detourExtra + gearOffset`).
- `src/components/JapanRoadCanvas.tsx` — Thin React wrapper that feeds ride state to the 3D scene each frame (paused during quizzes).
- `src/components/RideCallouts.tsx` — Landmark announcement and final-500 m countdown.
- `src/scene/` — three.js world, purely visual (never feeds physics or the KICKR). Everything is generated in code; there are no model or image files.
  - `stages.ts` — **Start here to change scenery.** Per-route zones (one per `RouteSegment`: bends, terrain, planting), bridges, landmarks, and time-of-day moods.
  - `path.ts` — Road centreline: bends from the zones, height from `getSmoothedGradeAtDistance` × `VERTICAL_SCALE`.
  - `terrain.ts` / `chunks.ts` — Ground height, and 100 m world slices streamed in ahead of the rider.
  - `props.ts` / `landmarks.ts` / `builder.ts` — Roadside objects and bespoke landmarks, built from merged shapes.
  - `materials.ts` / `textures.ts` / `sky.ts` / `particles.ts` / `cockpit.ts` — Shaders, generated textures, sky and Fuji, petals and confetti, handlebars.
  - `RideScene.ts` — Camera, streaming, detour surface, finish roll-out, adaptive resolution.
- `src/components/ElevationMinimap.tsx` — SVG route elevation profile with quiz checkpoint pins.
- `src/components/QuizOverlay.tsx` — Full-screen (`fixed inset-0`) bike-readable JLPT N3 quiz overlay.
- `src/App.tsx` — Main game state, 100ms ride loop, BLE orchestration, Sim Mode controls, and keyboard shortcuts.

## General Conventions
- Always run `npm run build` after code changes to verify TypeScript types and production bundling.
- Keep Sim Mode and keyboard fallbacks (`↑`/`↓`, `1–4`, `Esc`) working alongside real Web Bluetooth hardware so every feature can be tested at a desk.
