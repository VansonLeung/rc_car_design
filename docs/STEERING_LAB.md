# Milestone 1 · Steering Lab

A user can change one steering arm hole, drag the rack, see both wheel angles and the closest sampled tyre-to-rail gap, and save the two layouts for comparison. The [roadmap](ROADMAP.md) puts servo actuation, 3D clearance, suspension, CAD export and driving in later stages.

## Verification record

The [launch guide](../README.md) includes repeatable test commands. The Python tests check the ten reference rows, linkage constraints, symmetry, singularities, contact, rail ends and file handling. The Chrome test covers the editor and exports with requests outside the local server blocked. The [sample bench sheet](bench-sheet.pdf) is a single A4 page. Physical measurements are pending stage 3.

## Implementation checklist

Work in order. Each step has a visible result or an automated check.

- [x] **1. Load a car profile.** Define a versioned JSON schema and include the two example layouts below. Validate finite coordinates, positive dimensions, ordered travel limits and units. Show the field responsible for invalid input.
- [x] **2. Solve the linkage.** Implement a Python function independent of the UI. For each side, intersect the circle around the steering pivot with the circle around the moving rack joint. Their radii are the arm length and tie-rod length. Choose the assembly closest to the intended straight pose at centre, then follow it continuously towards each end. Flag ambiguous, singular and unreachable positions.
- [x] **3. Calculate the space used.** Rotate each wheel centre and its rectangular tyre outline about the pivot. Measure the shortest gap to the finite rail rectangles. Report touching and overlap explicitly. Sweep the rack at 0.1 mm intervals including both ends and centre. Keep the worst sampled pose and indicate any untested or unreachable range.
- [x] **4. Build the local editor.** Use React, TypeScript and SVG with a local Python API. Show dimensions beside a top view, a rack slider with a centre button, both wheel headings and a gap readout. Highlight the closest pair. Click a graph point to inspect its pose. Run locally after setup without remote assets.
- [x] **5. Compare and save.** Duplicate A as B, change one dimension and overlay angle curves and tyre outlines on identical axes. Display changed fields and flag unequal travel ranges. Save locally, reload, and warn before overwriting a profile edited in VS Code. Export the five-position CSV and a printable grid with a scale check.
- [x] **6. Demonstrate the workflow.** Provide terminal and VS Code launch instructions. Run the tests below, reopen the saved profiles offline and reproduce the comparison. Record known limitations alongside the results.

## Example geometry

These are synthetic test dimensions, independent of car scale. They are neither measurements from the videos nor a printable design.

Use a top view. The front axle midpoint is the origin. Positive X is right, positive Y is forward and positive heading turns the wheel left from forward. Positive rack travel moves the rack right. Let `s = -1` for the car's left side and `s = +1` for its right side. All lengths are in mm.

| Feature | Definition |
| --- | --- |
| Steering pivot | Fixed at `(60s, 0)` |
| Moving rack joint | `(20s + d, −15)`, where rack displacement `d` runs from −6 to +6 |
| Steering arm hole at zero heading | Offset `(0, −a)` from the pivot. A uses `a = 15`, B uses `a = 12` on both sides |
| Tie rod | 40 between joint centres for both setups |
| Wheel centre at zero heading | Offset `(8s, 0)` from the pivot. Rotate this offset with the steering arm |
| Tyre outline | 20 wide along local X and 60 long along local Y, centred on the wheel |
| Frame rails | Left X from −38 to −33 and right X from 33 to 38. Both extend from Y = −50 to +50 |

**Expected result.** At +6 mm, the left wheel turns about 23.66° in A and 31.59° in B. The closest gap falls from 8.13 mm to 4.58 mm. B also changes the neutral alignment because the tie rods retain their length. Preserve this effect on screen. A later experiment can adjust tie-rod length to restore the starting alignment.

The [example worksheet](steering-comparison.csv) gives the expected values for both wheels at five positions. These are geometric predictions at fixed ride height. A sampled gap cannot guarantee clearance between samples or under load.

## Acceptance tests

| Test | Expected result |
| --- | --- |
| Numeric comparison | All ten rows match the worksheet to within 0.01° and 0.01 mm. These are software regression limits only. |
| Link lengths and symmetry | At every valid sample the tie rods retain their length within 0.000001 mm. Reversing travel swaps and negates the headings for the symmetric examples. |
| Centre and continuity | A is straight at centre. B has approximately +0.54° left and −0.54° right at centre. Sweeping back reproduces the same poses without a branch jump. |
| Interference | In B, move the right rail to X = 39 through 44. The right tyre clears at centre and overlaps at −6 mm. Flag that pose and rail. |
| Impossible geometry | Set A's tie rods to 10 mm. Show the closest alignment as a draggable preview. Mark the disconnected joints and their offsets. Leave angles and clearance blank and exclude the preview from numeric results. |
| File round trip | Save a copy, change B, reopen both files and confirm that A and its predictions are unchanged. An external edit must trigger a conflict warning. |
| Bench export | The CSV includes both setups, rack positions, signed headings, closest sampled gaps at those positions and empty measurement fields. The printed grid carries a 100 mm reference line for checking print scale. |

## Physical comparison in stage 3

Regenerate the worksheet for the measured assembly. Record the build revision, printer profile, instrument resolution and intended minimum clearance before testing. Photograph from directly above against a checked grid. Approach each attainable position from both directions where possible, record actual rack displacement and compare predictions at that displacement. Record return-to-centre play separately. Stop the sweep if anything binds and mark the remaining positions untested.

If results differ, check the real joint centres, tie-rod lengths and wheel offsets first. Record any flex, fastener contact or loose pivots. Re-run the revised model against the same observations and keep both results.
