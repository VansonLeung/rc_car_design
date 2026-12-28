# RC Workbench project plan

**First decision to support** — Which steering arm hole gives enough steering travel while leaving room for the tyres and chassis?

**Longer-term test of success** — Build a second car using parts, calculations and test procedures from the first. Changing its wheelbase, body or servo should leave the original car reproducible.

**Status** — Steering Lab is implemented. The [other labs](LABS.md) now cover parts design, double-wishbone kinematics, servo geometry, electric rear drive, 3D assembly, body design and driving tests. The physical milestones below remain open. Next, measure the front assembly and verify the printed fits. See the [launch guide](../README.md).

## Development order

Each milestone ends with a demonstration or recorded measurement. The order reflects dependencies. Software work can begin with example geometry while the car scale and hardware remain open.

| Stage | Deliverable | Evidence to move on |
| --- | --- | --- |
| 1 · [Steering Lab](STEERING_LAB.md) | Local 2D editor, steering sweep, comparison and bench sheet | Reproduce both example setups, flag a collision and an impossible linkage, then reopen a saved comparison offline. |
| 2 · 3D front assembly | Steerable wheels, rack, knuckles, servo and simple frame. Start the measured parts library here. | At five rack positions, the 3D wheel centres and headings agree with the 2D solver. Inspect the horn, screw heads and linkage through their travel. Document any unmodelled clearance. |
| 3 · Printed bench rig | A fit test strip, short plate with a removable front assembly, two steering hole options, individual print files, assembly STEP, hardware list and assembly drawing | Fit the actual pins and wheels. Compare predicted and measured angles, gaps and return to centre for both setups. Investigate unexpected contact or binding before reusing the geometry. |
| 4 · Modular rolling chassis | Wheelbase and track adjustments, mounting patterns, battery and electronics layout, mock shell and seated driver | Assemble a rolling platform. Check wire routes, wheel clearance, tool access, battery removal and cockpit space. Save a second layout without modifying the first. |
| 5 · Suspension and drivetrain | Suspension pivots, shocks, motor, gearing and driven axle | Measure how wheel heading changes as the suspension moves. Check both steering extremes at compression and extension. Record a low-speed straight run and turn. |
| 6 · Realistic body and controls | Removable shell, interior, steering wheel, driver movement and optional lighting | Remove the shell over the helmet. Exercise steering and suspension with the full interior fitted. Identify which motions work physically and which exist only on screen. |
| 7 · Driving simulator | Interactive controls and repeatable straight, turn and bump tests | Compare turning circle, speed and suspension response against the same physical setup. Report differences and tested surface. Mark uncalibrated drift behaviour as illustrative. |
| 8 · Second vehicle | Another car profile, parts list and print set | Regenerate the first car unchanged. Document what transferred, what needed a new part and which assumptions failed at the new scale. |

## How the references guide the builds

- **Drift steering and S13** guide the first rack experiment and compact layout. Both the inside and outside wheel angles matter. The desired relationship depends on the car.
- **F1 with moving driver** guides the cockpit mock-up in stage 4. Reserve the space early so a realistic interior can survive later changes to the chassis.
- **1/64 car** is a useful later test of reuse. Recalculate the geometry around available hardware, printer limits and actual fastener sizes.

See the [video study](REFERENCE_STUDY.md) for the specific moments behind these choices. The first complete vehicle is still open.

## Decisions and timing

| When | Decision | Working approach |
| --- | --- | --- |
| Now | Personal development environment | Local browser app, editable files and a VS Code launch task. Defer extension packaging, public hosting and accounts. |
| Before sizing the 3D assembly | Target car, steering behaviour, wheel and servo set | Record the real tyre diameter, width, hub offset, pivot positions, servo shaft location, horn radius and available travel. Aim for a specific steering range and minimum gap for that car. |
| Before printing | Printer, process, material, orientation and hardware | Print a labelled fit strip with several hole sizes. Test with the actual screws or pins. Store results under that printer and material combination. |
| Before committing to a chassis | Printed versus purchased components | Start with printed plates, mounts, body and interior. Use purchased electronics, shafts, bearings and fasteners. Decide on gears and loaded suspension parts after fit, wear and strength tests. |
| Before choosing the driving engine | Required handling fidelity | Compare a candidate such as Rapier against the recorded driving tests. Keep the vehicle geometry independent of the engine. |

## What each build leaves behind

1. A versioned car profile in millimetres and degrees, with references to specific hardware and printer profiles. Identify measured, manufacturer and example dimensions.
2. Editable part definitions, mounting points and assembly instructions. For an export, record which revision produced each part and which hardware is required.
3. A bench record with the predicted and observed values, photos, setup changes and unresolved discrepancies. Keep the original observations when correcting a model.
4. A short reuse note identifying the parts that worked, the failure modes and the next experiment.

The [architecture proposal](VSCODE_PROPOSAL.md) describes the tools. The [first milestone](STEERING_LAB.md) is the implementation checklist.
