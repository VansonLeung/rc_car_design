# Building a rear-drive drift car in RC Workbench

Start with **Drift → Setup A** and save a copy under a new name. Dimensions are examples in millimetres. The front axle midpoint is the origin in plan. X points right, Y points forward and Z measures height above the ground. The rear axle is at Y = −wheelbase.

A and B hold independent steering layouts, including the tyres and rails. Both use one shared vehicle. The steering rack slider probes a particular displacement. Servo, assembly and testing instead start with a transmitter command and solve for rack displacement. Steering input and throttle carry between those labs and reset on opening a profile.

## 1. Find the mechanical limits

In **Steering**, adjust the handles for the rack, pivots, steering arms and tie rods. Sweep the rack through both locks. Measure the tyre-to-rail gap at several positions. Invalid linkage geometry stays visible as a preview with the joint separation marked.

In **Servo**, set the shaft location, horn radius, drag link length, neutral trim and travel. The model rotates a single horn about a vertical shaft. It intersects a circle of the drag link's length with the horizontal rack line, using the joint to the right of the horn tip. **Align at neutral** moves the shaft and zeroes trim so the horn points forward and the rack is centred. Check that this placement actually fits the deck.

For an experiment, change the horn radius from 21 to 25 mm and sweep both ways. The red samples identify endpoints outside the linkage's usable range. Try a smaller servo limit or move the shaft. The wheel headings use the nearest solved steering sample, normally within 0.05 mm of the demand. The bench check samples 101 transmitter commands. Servo torque, spline fit, deflection and backlash still need physical tests.

## 2. Set up the electric rear drive

In **Motor & throttle**, set Kv, pack voltage, pinion, spur, module, final reduction, motor dimensions and height relative to the rear shaft. The side view shows the motor envelope. The adjacent diagram illustrates gear spacing and slows rotation for visibility.

- Shaft spacing equals half the sum of the tooth counts times the module.
- Overall ratio equals spur teeth divided by pinion teeth, multiplied by the separate final reduction.
- Wheel rpm equals Kv times nominal voltage times throttle fraction divided by the overall ratio. Speed uses the active tyre circumference.

The default 18/72 pair and 2.6 reduction give 10.4 overall. With 60 mm tyres at half throttle the estimate is 12.07 km/h. This is a no-load comparison. The diagram simplifies the gear teeth and rear gearbox. The additional reduction is numerical. There is no electronic speed controller (ESC) calibration, current limit, voltage sag, heating or differential model.

## 3. Assemble and prototype parts

In **3D assembly**, drag to orbit, scroll to zoom and right-drag to pan. Select a camera preset to reframe. Try **Explode** and **Shell**, then sweep **Steering input**. The front wheels use the same headings and centres as the steering solver. The deck, battery, servo, motor and wheel positions follow your dimensions. Mounts, wiring, wheels and the gearbox are illustrative.

**Import STL** accepts local binary or ASCII models, up to ten per profile and 8 MiB each. The app assumes mm, centres each mesh in X and Y and places its bottom at local Z = 0. Select a part to set its position, roll, pitch, yaw and uniform scale. **Centre on deck** zeroes rotation and seats the part on top of the deck. Mesh data is embedded in the JSON profile. Large meshes increase save time and file size.

**Export STL** creates an individual part. Use millimetres in your slicer. **Assembly record** downloads the active geometry, shared vehicle and current checks. **Export → Download full car profile** keeps both steering setups. To reopen a downloaded profile, put its JSON file under a new name in the project's profiles folder.

| Part | What to verify |
| --- | --- |
| Fit strip | From left to right at increasing X, bore diameters span the selected mount hole size −0.2 through +0.2 mm in 0.1 mm steps. Print first with the intended material and orientation. |
| Deck | Check the four mounting holes, rear notch, plate size, print bed and fastener access. Component mounts and complete suspension pick-ups still need design. |
| Servo horn, drag link, tie rod | Centre spacing follows the active dimensions. These are flat, plain-bore fit samples. The horn has no servo spline. |
| Body shell | Inspect the arches, wall sections, underside, build orientation and bed size. Plan mounting points and split lines before fabrication. |

The two steering setups can yield different tie rods and wheel openings. The app has no strength or fatigue validation. Check every part in a slicer and on a bench before considering use under load.

## 4. Shape the body

In **Body designer**, adjust the envelope, cabin position, wheel arches, sill and nominal wall thickness. Use a side view and reduce opacity to inspect clearances. The shell is a loft with an open underside. The wall setting offsets the inner sections, so sloped surfaces can be thinner. Windows are solid panels. Paint, trim, mirrors, lights and spoiler are visual details. Export is blocked if arch openings conflict with the roof, bumpers, axle height or each other.

## 5. Test the car

The bench checks in **3D assembly**, **Body designer** and **Testing** cover sampled servo reach, front tyre/rail gaps, selected component footprints, gear centres, ground clearance, motor height and approximate body fit. A pass leaves full 3D collisions, imported meshes, tool access and suspension movement unverified.

In **Testing**, try 12% throttle and a small steering command on the skidpad. Select **Start test** and **Follow car**. Hold W/S for forward/reverse, A/D to steer or use the arrow keys and on-screen controls. Space brakes. Releasing a key restores the slider value. **Release controls** zeroes the sliders. **Reset** clears the run. Export telemetry before changing courses, leaving the tab or resetting.

The white arrow marks heading. The mint vector marks travel direction. Sideslip uses lateral speed relative to the magnitude of longitudinal speed, with positive slip to the right. The CSV samples estimated motion at 20 Hz. Course X increases right and Y down in metres, with positive yaw clockwise. Positive steering input turns left. The cones are visual targets. An unreachable linkage, front tyre/rail contact, impossible shaft spacing or a track boundary stops a run.

The 120 Hz model uses the mean front wheel heading, a wheelbase-based turn rate and limited grip. Acceleration consumes part of the available lateral grip. The model omits independent tyre forces, suspension loads and gyro control. Treat a run as a way to compare settings. Real drift angle, speed and stability need calibration.

## What to measure and build next

1. **Suspension and alignment.** Measure pivot and shock locations, travel, caster, camber and toe. Sweep compression and droop at both steering locks. Record changes in toe (bump steer) and tyre-to-shell clearance.
2. **Parts and print fits.** Catalogue the actual servo spline, wheel hex, shafts, bearings, screws and insert sizes. Add mounting patterns, joint play, print orientation, a bill of materials and a record of fit-strip results.
3. **Mass and electronics.** Weigh the car at each wheel. Locate the battery, ESC, receiver and gyro with connector and wire clearance. Track centre of gravity, cooling, runtime and battery access.
4. **Drift calibration.** Record a straight run, turning circle and constant-radius run on the intended surface. Compare with telemetry before adding load transfer, individual tyre curves, rear differential behaviour and gyro gain.
