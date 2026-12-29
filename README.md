# RC Workbench

Design an electric rear-drive RC car in nine local labs. Each profile combines two steering layouts with a shared vehicle, body and imported parts. The [lab guide](docs/LABS.md) explains the controls, prototype exports, model limits and what to measure next.

Start from one of [29 platform templates](docs/PLATFORMS.md) using **Templates** in Steering. The library includes drift, Formula 1, Defender, KMB and Hiace shells plus battery and motor presets. For rigid brushed drift and Formula 1 cars with OpenIPC cameras, select **Mall kiosk** at 1:10, 1:16 or 1:18. Use **Body mounting** in 3D assembly or Body designer to configure clips, magnets or Velcro and export fitted supports.

## Open the [live workbench](https://vansonleung.github.io/rc_car_design/)

The GitHub Pages edition runs in the browser. It calculates steering locally and stores saved profiles and imported STLs in this browser's IndexedDB. Use **Export → Download full car profile** for a backup or to transfer a design to the local app. Clearing site data removes saved designs. The two example profiles are included in both editions.

## Launch locally

Run `./run.sh` from this folder or choose **Terminal → Run Task → RC: Launch Steering Lab** in VS Code. Open [RC Workbench](http://127.0.0.1:8741) on the same computer. Leave the terminal running. Stop it with Control-C.

On a fresh checkout, the first launch uses uv, Python 3.12 and npm (tested with Node 24) to install the locked dependencies and build the browser app. That step needs internet access. Subsequent launches use the installed files offline. Run `./run.sh --build` after changing the browser code or `./run.sh --setup` to refresh dependencies. Set `RC_PORT` to use a different port.

## Try all nine labs

1. In **Parts designer**, select a part and choose a texture in **Appearance**. Use **Studio → PNG** to save a render.
2. In **Steering**, compare the Drift profile’s A and B layouts.
3. In **Suspension**, cycle travel or turn the suspension switch off to compare a rigid chassis. Switch to RL or RR to configure the rear drive.
4. In **Servo**, sweep the horn and look for blocked commands.
5. In **Motor & throttle**, choose **Mounted drive** and move the throttle through zero. **Motor cutaway** shows the rotor and shaft turning inside the stationary housing.
6. In [**Chassis designer**](docs/LABS.md#chassis-designer), try **Trapezium**, drag a vertex and compare **Deck 3D** with **Shell fit**.
7. In **3D assembly**, select a battery or imported STL and use **Rulers** to read its installed length, width and height. Move the steering and export a fit strip.
8. In **Body designer**, watch the shell rulers as you change its shape. Reduce opacity to check the arches. On Formula 1 cars, compare [three body styles](docs/PLATFORMS.md#formula-bodies), adjust the rear cover and export separate wings and panels.
9. In **Testing**, choose one of [six race circuits](docs/LABS.md#choose-a-track), the skidpad or slalom. Keep the automatic track size or set a fixed footprint for comparisons. On a mall kiosk car, choose **Onboard camera** to try [first-person driving](docs/LABS.md#drive-from-the-onboard-camera).

Save a copy under a new name. The example car and printable fit samples have yet to be validated on physical hardware.

## Try the drift layouts

The Drift example has [front wheel interference](docs/LABS.md#front-wheel-interference) even when the tyres clear the rails. In **Suspension → FL**, use **Show clashes** and check both steering limits before planning a print.

The app opens [Drift](profiles/Drift.json) at +12 mm with a travel range of ±20 mm. Move the rack to +20 mm and switch between A and B. The left wheel turns farther in A (69.66° versus 63.71°). The right wheel turns farther in B (67.53° versus 62.45°). **Left − right** gives the signed difference in wheel headings. Zero means the wheels are parallel. These are illustrative dimensions for exploring steering geometry.

Use **Rack limits** to select ±6, ±20, ±50 or ±100 mm for the active setup, or set the left and right limits independently. These limits set the test range. The linkage may reach its physical limit earlier. Use the red joint markers and the invalid ranges in the comparison to identify where that happens.

Every dimension has a slider and a numeric field. The drawing updates as you drag. Numeric changes ease through intermediate poses unless reduced motion is enabled. When a field is incomplete, the last drawing stays visible. Full sweep results, saving and export refresh after edits settle. Save either built-in profile under a new name to keep your changes.

## Try the original example

1. Open **Example** through the folder button. Both setups use 40 mm tie rods. A uses a 15 mm steering arm and B uses 12 mm. Move the rack to +4.5 mm to compare the two.
2. Drag the coloured rack, move the slider or click a curve. Use **Centre** to see the neutral alignment. Positive rack travel moves right. Positive headings turn left. Drag the background to pan and use **Fit view** to reset the zoom and pan.
3. Enable **Overlay B** to compare tyre outlines at the same rack position. Select a **Smallest gap** in the comparison table to jump to the corresponding pose. For A expect 8.13 mm. For B expect 4.58 mm.
4. In B, expand **Frame rails** and set **Right rail X** to 39 mm. This positions the 5 mm rail from X = 39 to 44. Inspect the overlap at −6 mm. The reset arrow restores the selected layout from the last loaded or saved version.
5. Use **Save** and enter a new name. The app keeps Example read-only. Open saved layouts through the folder button. If you edit a profile in VS Code, the app checks for external changes when saving. Reload the file or save a separate copy to avoid losing edits.
6. **Export** downloads a CSV or opens the A4 print dialog for the current dimensions. Print at actual size with headers and footers disabled. Check the 100 mm line before measuring.

## Edit the linkage in the top view

**Handles** shows or hides the blue arrows. Hover or focus a handle to see the dimension and its current value. Drag along the arrows to edit the selected setup. The left and right sides share dimensions, so either side adjusts both.

| Handle | Drag direction | Dimension |
| --- | --- | --- |
| Wheel pivot | Horizontally away from the centre to widen | Pivot half-spacing |
| Steering arm tip | Along the arm, away from the pivot to lengthen | Steering arm |
| Middle of the tie rod | Along the rod, away from the rack to lengthen | Tie rod |
| Rack end | Horizontally away from the rack centre to widen | Rack half-spacing |
| Vertical arrow above the rack | Up towards the front to increase Y | Rack Y |

The coloured rack body still controls steering travel. For fine adjustments, focus a handle and use the arrow keys for 0.1 mm steps or Shift + arrow for 1 mm. Zoom in to separate closely spaced handles. The controls also work in the disconnected preview.

## Model limits

The example dimensions are synthetic. The top view assumes symmetric upright pivots, a sliding rack, rigid links, rectangular tyres and fixed ride height. The gap test covers tyres against the two rail rectangles only. Tread, bolts and link thickness are illustrations. Clearances between samples, suspension travel, flex, fasteners and 3D collisions require additional checks. The [other labs](docs/LABS.md) add selected fit checks, individual prototype STLs and simplified driving tests.

The solver follows the assembly nearest straight ahead at centre. A singular or unreachable section stops that branch. Invalid poses still render as a draggable preview. Where the parts cannot meet, the preview preserves both link lengths and marks the shortest separation between the arm hole and the tie-rod end in red. This offset differs from tyre clearance. Preview angles and clearance stay out of the readouts, curves and exports. The comparison uses only valid samples at 0.1 mm spacing plus exact limits, midpoints and centre. The CSV status column identifies invalid rows.

## Files and verification

| File | Purpose |
| --- | --- |
| [Example profile](profiles/Example.json) and [schema](docs/profile.schema.json) | Editable dimensions and units |
| [Example bench sheet](docs/bench-sheet.pdf) and [reference CSV](docs/steering-comparison.csv) | Five positions per setup |
| [Steering Lab](docs/STEERING_LAB.md) | Geometry conventions and acceptance criteria |
| [Project plan](docs/ROADMAP.md) | Milestones and physical tests |
| [Architecture and VS Code](docs/VSCODE_PROPOSAL.md) | How the application, CAD tools and simulation fit together |
| [Reference study](docs/REFERENCE_STUDY.md) | Observations from the [four videos](docs/REFERENCES.md) |

Run these from the workspace after setup.

```sh
.venv/bin/python -m pytest -q
npm --prefix web run build
npm --prefix web test
```

The browser test uses installed Chrome, a temporary profiles folder and port 18741. It blocks external browser requests and exercises rack dragging, comparison, collision and invalid states, CSV export, print rendering, mobile width, saving, reopening and external edit conflicts. It also checks all nine tabs, shared definitions, subassemblies, mirrored and independent suspension edits, saved part placement, body export limits and driving telemetry. The mechanics tests check all 28 default STL solids for closure and winding. They verify wishbone lengths, spindle alignment, gear placement, twin-motor clearance and differential speeds.


## GitHub Pages build

The deployed site uses the root of the `gh-pages` branch. After installing the dependencies, build the standalone site and run its browser tests.

```sh
npm --prefix web run build:pages
npm --prefix web run test:pages
```

The test serves the build under `/rc_car_design/` on port 18742 and checks that requests stay under that path. The Python suite compares the browser solver against the local geometry engine when the web dependencies are installed. To publish an update, replace the site files on `gh-pages` with the contents of `web/dist-pages/`, keep the empty `.nojekyll` file, then commit and push that branch. Pushing `main` alone leaves the live site unchanged.
