# Jitensha N3 (自転車 × JLPT N3) — Project Steering

## Overview
Browser-based cycling + JLPT N3 Japanese learning game targeting a **Wahoo KICKR** smart trainer (Web Bluetooth FTMS) and **Zwift Click** controller, with a built-in **Sim Mode** for desk testing without hardware.

## Tech Stack & Commands
- **Stack**: Vite + React 19 + TypeScript + Tailwind CSS v4 (`@tailwindcss/vite`) + `lucide-react`
- **Build check**: `npm run build` (`tsc -b && vite build`)
- **Dev server**: `npm run dev -- --port 5173` (Web Bluetooth requires `localhost` or HTTPS in Chrome/Edge)

## Architecture Map
- `src/types/game.ts` — Core types (`JapanRoute`, `RouteSegment`, `JlptQuestion`, `DetourState`, `GamePhase`, `RideStats`).
- `src/ble/wahooKickr.ts` — Web Bluetooth FTMS (`0x1826`) driver: reads Indoor Bike Data (`0x2AD2`), writes Simulation Parameters (`0x11`) to Control Point (`0x2AD9`).
- `src/ble/zwiftClick.ts` — Web Bluetooth Zwift Click driver (`00000001-19ca-4651-86e5-fa29dcdd09d1`): handles both unencrypted `"RideOn"` and encrypted ECDH P-256 + HKDF-SHA256 + AES-256-CCM/CTR sessions.
- `src/data/routes.ts` — Japan cycling routes (`shimanami`, `hakone`, `kyoto`) with varied gradient segments and elevation profile helpers.
- `src/data/jlptN3Questions.ts` — JLPT N3 question bank (Kanji, Vocabulary, Grammar, Reading) and `DETOUR_PRESETS`.
- `src/utils/physics.ts` — Road cycling power-to-speed solver and KICKR target grade calculation (`routeGrade + detourExtra + gearOffset`).
- `src/components/JapanRoadCanvas.tsx` — First-person MTB POV HTML5 `<canvas>` renderer with perspective road, Japanese roadside landmarks, and detour visuals.
- `src/components/ElevationMinimap.tsx` — SVG route elevation profile with quiz checkpoint pins.
- `src/components/QuizOverlay.tsx` — Full-screen (`fixed inset-0`) bike-readable JLPT N3 quiz overlay.
- `src/App.tsx` — Main game state, 100ms ride loop, BLE orchestration, Sim Mode controls, and keyboard shortcuts.

## General Conventions
- Always run `npm run build` after code changes to verify TypeScript types and production bundling.
- Keep Sim Mode and keyboard fallbacks (`↑`/`↓`, `1–4`, `Esc`) working alongside real Web Bluetooth hardware so every feature can be tested at a desk.
