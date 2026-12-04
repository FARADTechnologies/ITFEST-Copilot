# Dashboard v2: UX plan

## Who uses it
The campus depot dispatcher at the start of a shift and again whenever something changes
(a bin is collected, a vehicle loses time). Second audience: the jury, who load the case
guide's runs, change one limit and check every number against its source row.

## The three questions, in order
1. **Where does the truck go?** The answer is a sentence: "Send the truck to A, then B."
2. **Does it fit, and what is left behind?** Urgent sites collected, load against capacity,
   time against the limit, and each waiting site with a one-line reason.
3. **Why, and what if?** The planner's own explanation lines on demand, the calculation
   (formulas, cumulative route table, bars), and the inputs to change.

## What each screen shows first and on demand
| Screen | First (3-second answer) | On demand |
|---|---|---|
| One vehicle | Headline sentence with the stops as map tokens; 3 numbers; waiting sites, one line each; depot map | "Why?" per site; run progress (Mark collected, Undo, blocked banner); calculation details; operation log |
| Two vehicles | One headline per vehicle; fleet totals; sites not served; one map (V1 emerald solid, V2 blue dashed) | Run progress per vehicle; compare with sequential planning (the deciding site ringed); per-vehicle bars and formulas; log |
| Compare | One verdict sentence and three deltas | Baseline trace step by step; planner's urgent deferred sites; bars |
| Case checks | "12 of 12 match" and a ✓/✗ list | Expected vs actual per row; Load opens the scenario |

The inputs rail stays on the left of every planning screen: scenario preset with the
"matches the case guide" check first, then limits, then containers.

## Rules
- One hero per page: the depot map. Spoke length is proportional to the round trip in
  minutes (guide rings), node size to load, a red ring marks urgent sites. Captioned as a
  schematic, not geography.
- Simple view by default; "Detailed view" restores the full v1 density (all explanation
  lines inline, load/time bars, formulas, route table) and is remembered.
- Invalid input never blanks the screen: the last valid result stays, with
  "Showing last valid result (hh:mm), fix: <field>" and the field in red.
- Colour carries meaning only: emerald = in this run, blue = vehicle 2, ink = collected,
  grey = waiting, red = urgent or error, amber = warning or blocking limit.
- Motion only answers an action: numbers count to their new value, map nodes glide after a
  recalculation, a toast names the change ("Plan updated: A+D → A+B"). All of it is off
  with prefers-reduced-motion.

## Better than the reference mockup
- The headline's stop letters are the map's own tokens and highlight the node and the row.
- Every element that names a site is linked: pointing at it highlights it everywhere.
- Waiting reasons are worded from the planner's structured fields ("not enough room left")
  instead of a generic "the truck is full" that is not always true.
- Run progress has Undo in place and in the toast; a blocked run says which limit and by how much.
- A fourth tab turns the case guide into a live test report against the API.
