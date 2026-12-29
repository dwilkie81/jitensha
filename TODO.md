# Jitensha N3 — Future Improvements TODO

> Reorder items by priority to tackle in future sessions.
> Statuses: `[ ]` Todo · `[~]` Implemented — needs ride test · `[x]` Done & verified

## New Item Template (copy & paste)

```markdown
- [ ] **Short title**: Brief description of the issue or idea.
```

## Backlog

- [x] **Prevent screensaver / power saving during rides**: Use the Screen Wake Lock API (`navigator.wakeLock.request('screen')`) while riding/quizzing so the display doesn't dim or sleep mid-ride.
- [x] **Tune trainer resistance, gears, and grade transitions**: Reduce the overall resistance delta (off-road penalty sections are currently almost impossible to pedal, gears don't seem to help enough, and uphill-to-downhill transitions feel jarring — consider grade smoothing/ramping and recalibrating gear offsets + detour penalties).
- [ ] **Add trainer resistance debug view**: Display the exact simulation parameters (`grade %`, `Crr`, `Cw`, gear offset, detour offset) being sent to the Wahoo KICKR so we can fine-tune the feel.
- [~] **Add road bends and visual hills**: Make the first-person road curve horizontally (bends) and visibly pitch up/down for climbs and descents.
- [~] **Shuffle / balance quiz answer positions**: Randomize/shuffle the 4 answer choices per question so the correct answer isn't heavily skewed toward options 1 and 2.
- [ ] **More frequent questions with a 2-strike detour rule**: Trigger JLPT N3 questions more often, but only trigger the off-road detour penalty after getting two answers wrong in a row.
- [~] **Tone down and vary roadside scenery**: Reduce roadside item density and add more variety in item types, sizes, and distances from the road.
- [~] **Add a finish-line landmark (e.g., Torii gate)**: Render a visible Torii gate or finish arch at the end of the route to ride toward.
- [~] **Improve wrong-answer feedback & review time**: Give clearer explanations and a longer pause (or manual continue) after answering incorrectly so there's time to read and actually learn from mistakes. Explanation text at the bottom needs to be bigger.
- [ ] **Add pre-quiz warning & explore separate input device**: Warn the rider shortly before a quiz pops up so a gear-shift click doesn't accidentally submit an answer (and prevent accidental gear-shift habits during quizzes, or consider supporting a second Bluetooth button/device).
- [ ] **Randomized items**: Have some roadside items which come at random to keep interest.
- [~] **Better graphics**: Would be nice to have some better graphics.
- [~] **Highlight route landmarks in-world**: Show a roadside signpost or HUD toast when entering a new named `segment.landmark` (and optionally draw bespoke visuals for major landmarks).
- [~] **Ride of the left**: Ride on the left of the road rather than in the middle.
- [ ] **Store history in local storage**: Store history of workouts/answers asked/answered in local storage.
