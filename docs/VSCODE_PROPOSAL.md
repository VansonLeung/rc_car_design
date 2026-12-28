# RC Workbench for printable RC cars

Based on the [four video studies](REFERENCE_STUDY.md). The goals are personal use, realistic appearance and movement, and eventually interactive driving and suspension simulation.

## Recommended setup

Build **one local app that opens in a browser**. Launch it from a VS Code task or a terminal. Keep the designs, calculations and generated parts on the Mac. No account, public hosting or extension installation should be needed to use the workbench.

| Where | What to do there |
| --- | --- |
| Local app | Adjust dimensions, compare setups, inspect the assembled car, operate the steering and eventually drive it |
| VS Code | Edit car profiles and Python CAD, run tests, launch the app and generate parts |
| Blender | Sculpt the shell, cockpit and driver around mounting points and clearances defined in CAD |

The browser gives the design view, graphs and driving controls a full window or a second screen. The same app can run when VS Code is closed. A dedicated extension becomes worthwhile if opening the active car, jumping from a clearance warning to a dimension or comparing revisions takes too many manual steps.

## Realism and simulation

1. **Steering geometry.** Move the rack and solve for both wheel angles. Compare the results with a printed rig. This tests linkage motion at a fixed ride height.
2. **3D assembly.** Add suspension travel, the shell and a seated driver early enough to change the chassis layout. Check tyre clearance under combined steering and compression. Test whether the shell lifts off over the helmet. Drive the steering wheel and driver pose from the steering input, and mark any motion that still needs a physical mechanism.
3. **Driving.** Add a separate physics model for mass distribution, springs, damping, motor response and tyre grip. Start with a straight run, a constant-radius turn and a bump. Compare the simulated turning circle and suspension response with the car before using the results to choose a setup. Treat drift behaviour as illustrative until tested on the intended surface.

Use detailed models for appearance and simpler shapes for real-time contact. Keep accurate CAD geometry for fit checks. Both views should use the same wheel centres, pivot locations and units.

## Printed and purchased parts

Start with a mix. Print the test plate, mounts, body panels, interior and prototype linkages. Buy the electronics, bearings, shafts and fasteners. Decide on gears, knuckles and suspension arms after testing fit, play, wear and impact resistance at the chosen scale.

## Development sequence

The [project plan](ROADMAP.md) sets the delivery order and physical checks. Start with [Steering Lab](STEERING_LAB.md), which compares two tie-rod holes with the same rack and tie rods. The example uses rack travel as the input until a real servo and horn are selected.

## Shared design files and tools

- The visual controls and VS Code should edit the same JSON car profile. [JSON Schema](https://code.visualstudio.com/docs/languages/json) supplies field descriptions, suggestions and basic validation for direct edits. Warn about unsaved edits if the file changes elsewhere.
- Use one geometry calculation for the preview, printed bench sheet and CAD inputs. Test mirrored steering, unreachable positions and a known tyre collision before trusting the display.
- For Python CAD, [build123d](https://build123d.readthedocs.io/en/stable/getting_started/hello_world.html) can generate parts and export STEP and STL files. [OCP CAD Viewer](https://marketplace.visualstudio.com/items?itemName=bernhard-42.ocp-cad-viewer) can display the resulting Python objects inside VS Code.

## Proposed implementation

- Use React and TypeScript for the browser controls and SVG for the 2D view. A local FastAPI service would call the Python geometry functions and read and write project profiles. Keep the solver usable directly in tests and CAD scripts.
- Introduce Three.js for 3D inspection in stage 2. Keep the graphics and physics representations separate from the part definitions. Derive both from the same assembly coordinates.
- Keep simulation engine selection open until the driving tests are defined. Start with a VS Code task for launching the app. Consider a companion extension only after identifying repeated editing steps.
