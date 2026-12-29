# Building a rear-drive drift car in RC Workbench

Start with **Drift → Setup A** and save a copy under a new name. Dimensions are examples in millimetres. The front axle midpoint is the origin in plan. X points right, Y points forward and Z measures height above the ground. The rear axle is at Y = −wheelbase.

A and B hold independent steering layouts, including the tyres and rails. Both use one shared vehicle. The steering rack slider probes a particular displacement. Servo, assembly and testing instead start with a transmitter command and solve for rack displacement. Steering input and throttle carry between those labs and reset on opening a profile.

Use [Platform templates](PLATFORMS.md) to start one of 29 vehicles, including six brushed mall kiosk variants, choose a matching shell, or compare battery and motor presets.

## Adjust the view

Use **Enter fullscreen** at the top right when your browser supports it. Press **Esc** to leave fullscreen. On larger screens, **Hide panels** expands the preview. **Show panels** brings the editors back. Resizing preserves your 3D camera angle, pan and relative zoom.

The editor and preview scroll independently. Use **Show details** to jump to the charts, checks or exports below the preview, then **Back to preview** to return. On phones, swipe the lab tabs sideways and use **Go to settings** to reach the controls below the model. Tap the active lab tab to return to the top.

## Chassis Designer

Choose **Chassis designer → Chassis shape**. **Standard** keeps the platform deck, rear notch and original shell. Try **Trapezium** for a narrower nose, **Reverse trapezium** for a narrower rear or **Narrow waist** for side cutouts. The other starting shapes are Rectangle, Octagon, Diamond and Formula. Changing presets resets the shape dimensions. Save a copy to keep alternative outlines.

1. Set the front and rear widths. Some presets also have a middle width. **Deck width** is the nominal platform dimension used for new presets and standard screw locations. The rulers show the finished shape.
2. In **Outline**, the front points left. Drag a vertex, click an edge to insert a point, or enter precise X and Y coordinates. This converts the shape to **Custom**, with up to 128 vertices. Concave recesses are allowed. The axles stay fixed. Presets resize with wheelbase while custom coordinates stay in millimetres.
3. Turn off **Mirror left and right** to edit one side. Turning it back on copies the right side. Use the undo and redo arrows while editing. **Snap** controls dragging. The number fields bypass snapping. Set **Corner treatment** to Round or Chamfer. Short edges limit the setback.
4. Read the overlay in **Keep-out zones**. Purple shows wheel and steering motion, blue marks installed hardware, amber marks low tyre clearance and red indicates a possible overlap or unsupported footprint. **Auto-trim** cuts the front wheel sweep and clearance band from the deck for the current steering setup. Check both setups after trimming. Undo to restore the previous outline.
5. Review **Deck 3D** and **Shell fit**. The screw centres move inwards where necessary unless **Lock standard screw centres** is enabled. Custom decks place body bridges directly on the deck at the selected stations. Check the feet and any mount warnings, especially on open frames.
6. Choose **Construction** and inspect **Print & fit checks**. Crossed outlines and insufficient screw margins block deck export. The volume, full-density mass, centroid and axis-aligned print-bed check refer to the selected piece. These estimates exclude infill, supports, hardware and installed electronics.

### Shell adaptation

**Design constraints** is shared with **3D assembly** and **Body designer**. Independent preserves the original body. Follow chassis adjusts the cross-sections using the outer deck edges. Adaptive fit also accounts for the servo, battery, ESC, kiosk transmitter, motor, gears and output case. Set the side, component and cable allowances and adjust shell blending. Both fitting modes retain a symmetric shell, covering the wider side of an asymmetric deck. Deep recesses are bridged. Check overhangs separately.

The wheel zones combine sampled steering positions with lateral suspension displacement and camber when suspension is enabled. These are conservative top views. Steering links and kiosk wiring are overlays. The height allowance does not route cables or reposition imported parts. Check the physical fit, full steering lock, suspension travel, access to the battery and camera view before printing.

### Chassis exports

**Export deck STL** exports the complete lower deck or the selected module, upper deck or reinforcement. Ribbed and bathtub decks already include their reinforcement. Use the separate reinforcement with a plain plate if printing in layers. Perimeter and ladder frames need support pads wherever a component spans an opening. The modular front, centre and rear sections have matching flat seams at 30% and 72% of wheelbase. Plan joints and fasteners. A double deck needs the lower plate with its pillars and the separate upper plate. Export the shell in **Body designer** and the supports in **Body mounting**.

## Parts Designer

Start with **Servo horn**. Select **Link holes**, set it to three, then change **Horn radius** and inspect the result in top view. Open **Servo** to see the new radius applied to the actuator. The outermost hole defines the nominal radius. The extra holes provide fit options. The shaft opening is a plain bore.

The library starts with 28 templates. Search by part, category or source. The preview supports orbit, pan, zoom, standard views, a bounding box and an adjustable dimension below the canvas. Red messages describe impossible dimensions and block export until corrected.

- **Shared definition** edits the installed family and all its linked placements. Steering arm, tie rod, tyre and rack dimensions belong to the selected steering setup. The two layouts share vehicle dimensions, including the default mounting bore. Changing that bore affects the deck, links and other parts that reference it. The suspension templates read from the left corner. Changes to a template's linked suspension dimensions apply to both sides of its axle.
- **Duplicate** captures the current geometry and settings as a separate definition. **New part** starts a separate definition from a chosen template. **Add to assembly** creates another instance. This leaves the original steering and drivetrain mechanisms installed.
- **Geometry** and **Mechanical interfaces** define the shape. **Appearance** controls colour, texture, finish and opacity. **Material** stores physical properties. Solid mass is volume times density, without infill, cavities inside electronic parts or mounting hardware. Density defaults are illustrative.
- **Motion** supplies an axis and limits for an added placement. A sliding joint translates along that local axis. Revolute and ball joints have a single-axis preview. The car's built-in steering motion uses its own linkage solver.
- **Manufacturing** selects the source and STL orientation. Wall targets, tolerance and nozzle diameter are notes for fabrication. The bearing check uses the knuckle tolerance. Material strength and friction are recorded for future analysis.
- **Inventory** records manufacturer, supplier, stock and unit cost. **Parts list CSV** calculates shortages for the installed template quantities and extra placements. Use one currency per project. Decorative details, wiring and unlisted hardware require separate accounting.

**Export STL** creates a mesh in millimetres. **Part JSON** preserves editable parameters. **Import** accepts these files, subassembly JSON or a local STL. Keep a JSON copy to move a part to another car. Imports get new identifiers in the destination profile. Changes stay within that profile.

### Apply textures and render parts

In **Parts designer → Appearance**, choose **Carbon weave**, **Brushed metal**, **Rubber** or **Print layers**. The part colour tints the pattern. Adjust tile width in millimetres, rotation in degrees and relief for the strength of surface shading. Try brushed metal with the **Metal** finish, or a dark rubber tyre with **Matte**. Select **Plain** to switch off the pattern.

**Custom image** accepts a local PNG, JPEG or WebP up to 12 MB. The image supplies its own colour. The app embeds a compressed copy up to 1024 pixels on the longest side in profile and part JSON. **Remove image** deletes that copy from the selected definition. Images repeat across the part, with each face projected along its dominant axis. Patterns may change direction at edges. To texture an STL, import it into Parts Designer and add it to the assembly.

**Studio** in the 3D toolbar switches to reflected lighting and hides the grid and measuring guides. Orbit, pan or zoom to frame the part or assembly, then choose **PNG** to save the camera view. Studio and textures require WebGL. The SVG fallback provides a basic geometric preview. Surface relief is visual only and leaves the STL, mass and clearance calculations unchanged.

### Assembly tree

In **3D assembly**, click a component or open **Assembly tree**. Use **Isolate**, **Ghost others**, hide or **Edit in Parts Designer**. Installed families such as tyres are selected together. For example, select the knuckle and adjust its bearing seat. The bench checks compare that diameter with the bearing's outside diameter.

**Rulers** starts on. It measures the visible highlighted parts together, including child placements, or the selected imported STL. Length follows Y, width follows X and height follows Z. Rotating a part or separating a group can change its overall dimensions. Orbiting the camera keeps the measurements fixed. In **Top**, **Side** and **Front**, the readout keeps all three values in millimetres even when one axis points into the screen. Open **Parts designer** to measure a single part in its original orientation. Toggle **Rulers** to hide the overlay. **Studio** hides it automatically.

Added instances have individual transforms. **Add child** attaches another part in its parent's local coordinates. Try a bearing on a mounting plate. Adjust the position and joint offset, then move the plate. **Duplicate assembly** copies the branch with shared definitions. **Make independent copy** detaches only the selected placement's definition. **Subassembly JSON** saves the selected branch and its current dimensions for import into another profile. Reposition the imported root as needed.

The quick **Import STL** in 3D assembly still supports standalone meshes. Use the Parts Designer import for editable inventory, repeated placements and grouping.

## Suspension

The **Suspension** switch controls all four wheels and is saved with the car. Older profiles start with suspension on. Turn it off to stop cycling, reset travel and mount the hubs on rigid brackets at zero toe and camber. The steering, rear drive, clearance checks and hub views remain active. Switching back restores the saved suspension geometry at ride height.

The assembly tree and parts list exclude the built-in wishbones and dampers while suspension is off. Manually placed copies remain in the assembly. Open **Chassis height → Adjustable rigid brackets** for the sliding plates and rail blocks. The hub arms and rail attachment still need fabrication design. Switching to rigid supports cannot guarantee wheel clearance.

Select FL, FR, RL or RR for the front/rear and left/right corner. Edits mirror across the axle by default. Uncheck **Mirror edits across this axle** for asymmetric settings. **Cycle travel** exercises one wheel, an axle or a prescribed body roll, brake dive, rear squat or uneven-road motion. **Ride height** returns all corners to zero travel. The active pose is also visible in the assembly and body labs. Travel resets when a profile opens.

Choose **Hub close-up** to frame the selected corner with the wheel removed. The wishbones meet the upper and lower ball joints on the knuckle. The bearing, through spindle, spacer, hex and wheel share one axis through steering, toe and camber changes. Sweep **Steering input** at FL or FR while cycling travel. Use **Show wheels** to see how the spokes and rim sit on the hex. **Wheels off** also works on the whole axle and in the diagram.

The diagram looks at one corner with outboard to the right. The solver sets the vertical travel of the lower ball joint. It preserves the projected arm and upright lengths and solves for the upper ball joint by intersecting two circles. Arm rise is the outer joint height relative to the inboard pivot. The motion ratio is shock compression per unit lower-joint travel. Spring force is the change from ride height. **Travel CSV** exports 81 positions with blocked samples marked.

This is front-view kinematics. The 3D tie rods illustrate the moving endpoints. Steering headings come from the ride-height solver, with a static toe offset in the 3D view. Caster, bump steer, contact forces, load transfer and damping response remain unmodelled. The driving test uses its existing planar model. Check wheel clearance throughout the stroke on the physical assembly. The vertical arch margin is an estimate using the nominal tyre radius.

### Front wheel interference

Choose **Suspension → FL** or **FR**. Use **−100%**, **0%** and **+100%** under **Wheel clearance**, then **Cycle travel**. The two rows below the 3D view show the steering solver angles and any parts crossing the wheel interior. **Show clashes** makes affected wheels translucent and marks interfering parts in red. **Wheels off** hides the wheels without disabling checks. The same check runs in the assembled 3D view with hardware on and Explode at zero. **Hub offset** edits both front wheels in the active steering setup.

The check transforms triangles of the upper and lower wishbones, dampers, steering arms, tie rods and associated fittings into each wheel's local coordinates. It clips each triangle to the axial width of the rim, lips, tyre and rotating spoke path, then tests the radial extent within each slice. Contact includes touching. The spoke path covers a full turn. A warning can therefore appear before a visible spoke reaches the link. Invalid poses are reported separately.

#### Drift example at ride height

Both steering arms and both tie rod assemblies intersect the wheel envelope at all three inputs in Setup A. The table lists additional contacts.

| Steering input | FL heading | FR heading | Additional contact |
| --- | ---: | ---: | --- |
| −100% | −61.47° | −64.15° | Both wishbones on each side and the FL damper assembly |
| 0% | ≈0° | ≈0° | None |
| +100% | +46.21° | +47.81° | Both upper wishbones and the FR damper assembly |

Direct rack travel is a separate test. At either ±20 mm rack stop, both upper and lower wishbones contact the wheel envelope on both sides. Setup B requests −20.71 mm at −100% servo input, beyond the −20 mm limit. A positive tyre-to-rail gap in Steering covers only the rails.

Run `npm --prefix web run test:mechanics -- --front` to repeat the study. It samples −95% to +95% in 5% steps at droop, ride height and bump. At each full input and each direct rack stop it checks every millimetre of travel from −9 to +12 mm. The direct-stop test uses an ideal actuator. Each sample checks both front wheels together.

| Layout | Hub offset | Pivot half-spacing | Rack half-spacing | Poses with contact / solved | Minimum tyre-to-rail gap in plan |
| --- | ---: | ---: | ---: | ---: | ---: |
| Drift A | 8 mm | 75 mm | 25 mm | 205 / 205 | 8.18 mm |
| Drift A comparison | 18 mm | 65 mm | 15 mm | 0 / 205 | 1.65 mm |
| Drift B | 8 mm | 75 mm | 25 mm | 183 / 183 | 8.51 mm |
| Drift B comparison | 18 mm | 65 mm | 15 mm | 0 / 183 | 2.33 mm |

The comparison preserves the nominal 166 mm front track and the lateral distance between each steering pivot and its rack joint. It leaves the 22 samples at the unreachable −100% command in B unresolved. Moving the pivots also moves the inboard suspension mounts. Check the revised frame, rack, steering linkages, bearings and shell together before fabrication. This test covers selected wheel contacts only. It cannot establish clearance between samples, check every part pair or predict servo stall, deflection or physical binding.

## 1. Find the mechanical limits

In **Steering**, adjust the handles for the rack, pivots, steering arms and tie rods. Sweep the rack through both locks. Measure the tyre-to-rail gap at several positions. Invalid linkage geometry stays visible as a preview with the joint separation marked.

In **Servo**, set the shaft location, horn radius, drag link length, neutral trim and travel. The model rotates a single horn about a vertical shaft. It intersects a circle of the drag link's length with the horizontal rack line, using the joint to the right of the horn tip. **Align at neutral** moves the shaft and zeroes trim so the horn points forward and the rack is centred. Check that this placement actually fits the deck.

For an experiment, change the horn radius from 21 to 25 mm and sweep both ways. The red samples identify endpoints outside the linkage's usable range. Try a smaller servo limit or move the shaft. The wheel headings use the nearest solved steering sample, normally within 0.05 mm of the demand. The bench check samples 101 transmitter commands. Servo torque, spline fit, deflection and backlash still need physical tests.

## 2. Set up the electric rear drive

Select **RL** or **RR** in **Suspension**. Both corners share the **Rear drive** controls, even with mirrored suspension edits turned off. The same panel appears in **3D assembly** and **Motor & throttle**. The latter offers a **Mounted drive** view and an end-on **Gear diagram** with slowed rotation.

- Choose a transverse mounting with gears on the left or right. Alternatively choose longitudinal, inclined or vertical and adjust **Motor inclination** from −90° to 180°. The motor points forward at 0° and up at 90°. The pinion stays parallel to the spur shaft. A simplified right-angle transfer connects this shaft to the axle.
- Use **Pinion angle** to swing the motor around the spur. **Gear plane offset** moves both gears along their shafts. **Output centre X** moves the drive across the chassis. With **Twin motors**, adjust **Pinion separation** to place a second identical motor on the same spur. Both motors share dimensions, speed characteristics and throttle. Their no-load speed stays the same.
- Expand **Gear mesh** to vary centre distance and slide the pinion assembly along the motor axis. Shaft height offset sets the initial in-plane rise before rotation. A non-nominal distance, lost face overlap or overlapping motors or pinions keeps the preview visible and blocks powered tests. **Return to mesh** restores the nominal spacing and alignment. Very large motors may still need more clearance.
- Choose **Locked spool** for equal rear wheel speeds or **Open differential** for separate outputs. Set the open case width and diameter. The 3D preview shows the internal gears, cups and articulated half-shafts. **Output speed test** holds the carrier at 1,000 rpm. A +25% split gives 750 rpm at RL and 1,250 rpm at RR, preserving the mean. This split is a temporary illustration. The planar driving model does not calculate wheel slip or differential torque.
- Try **Inclined**, **Twin motors** and **Open differential**, then cycle **Rear squat** with **Wheels off**. Watch how the half-shafts move between the output cups and wheel carriers. Review the bench checks for lateral shaft span and deck, gear and case clearance.

In **3D assembly** or **Body designer**, turn on **Hardware** and try **Motor input** at +30% and −30%. Lower shell opacity if the body covers the motor. **Motor cutaway** opens the housing to show the rotating core. The mint stripe, shaft and pinion turn together while the motor housing, mounts and terminals stay fixed. Select **Stop motor** to stop rotation. A blocked gear mesh also stops the preview.

For a closer view, choose **Motor & throttle → Mounted drive**. Use **Pause gears** to hold the current angle without changing the throttle. The animation is slowed to make direction and gear ratios visible. The speed readouts use the full calculated rate.

Use **Motor & throttle** to set Kv, pack voltage, tooth counts, module, final reduction and motor dimensions.

- Shaft spacing equals half the sum of the tooth counts times the module.
- Overall ratio equals spur teeth divided by pinion teeth, multiplied by the separate final reduction.
- Wheel rpm equals Kv times nominal voltage times throttle fraction divided by the overall ratio. Speed uses the active tyre circumference.

The default 18/72 pair and 2.6 reduction give 10.4 overall. With 60 mm tyres at half throttle the estimate is 12.07 km/h. This is a no-load comparison. The diagram simplifies the gear teeth and rear gearbox. The additional reduction is numerical. The rear output case STL is a sizing sleeve. The bevel stage, brackets and internal gears are illustrative. Check joint articulation, shaft plunge and tooth contact on hardware. ESC calibration, load sharing, current limits, voltage sag and heating remain unmodelled.

## 3. Assemble and prototype parts

### Set chassis height

Open **3D assembly → Chassis height** and select **Side**. Enter **Ground clearance** in millimetres, drag the slider or use the ±0.5 mm buttons. **Template** restores only the current platform's height. The same setting appears in **Suspension** and **Body designer** and saves with the vehicle. Both steering setups share it.

Clear **Link front and rear** to set the front and rear heights separately. Each measures from level ground to the deck underside plane at that axle, at zero suspension travel. Rake equals arctan of the rear height minus the front height divided by wheelbase. A higher rear gives positive rake. On the 1:16 kiosk drift car, try 4.375 mm front and 5.375 mm rear for +0.36°. The ±0.5 mm buttons shift both ends together and preserve rake. Relinking matches the rear to the front. **Template** restores linked heights. Older profiles start linked.

The deck, rails, servo, pack and onboard electronics tilt together. The axles and drivetrain retain their ground references. The **Ride height** button in Suspension resets wheel travel and keeps your configured clearances. The shell keeps its own sill and roof heights. The bridge feet follow the sloping rails. Inspect the shell, supports and wiring again after changing rake. Use **Centre on deck** to reseat imported parts. Existing manual placements keep their coordinates.

These are static design dimensions. The front-view suspension and planar steering solvers retain their nominal geometry. They do not simulate changes to caster, bump steer or axle loads from rake.

For example, a 1:16 kiosk drift deck sits 4.375 mm above ground. With its 1.875 mm deck and 3.75 mm screw shank, the tips clear the ground by 2.5 mm. The default shank is 6 mm at 1:10 and scales with the platform. **Parts Designer → Socket screw → Shank length** sets a specific length. Check screw engagement on the actual assembly.

Lowering the deck reduces screw clearance. Raising it reduces the gap between the deck top and the motor. Review **Bench checks** for gear and output case clearance too. These checks cover selected parts at rest. They do not compute the lowest point of every mesh or account for suspension compression.

### Adjustable rigid brackets

With suspension off, including all kiosk presets, open **Chassis height → Adjustable rigid brackets**. Set the ride heights first. Then set the total vertical slot travel separately for the two axles. Each slot centres on the selected height. For instance, 2.5 mm of travel gives 1.25 mm of nominal movement each way. Both sides on one axle use the same setting.

Choose FL, FR, RL or RR and export **Slotted plate** and **Rail block** separately. The plate slides vertically against the block. Its two slots line up with the round clamp holes in the block. The block's underside matches the rail slope. The rear pair sits forward of the drive axle to leave room for the shafts. Re-export after changing rake or slot travel.

The exports cover those two prototype parts at the selected scale. The yoke arms, attachment to the rail, fasteners and retention need separate design. Check the real bolt diameters and wall thickness before printing. The nominal slot range can exceed the usable range. Verify wheel clearance at full lock, half-shaft clearance and motor fit at both ends of the adjustment.

### Inspect and export

In **3D assembly**, drag to orbit, scroll to zoom and right-drag to pan. Select a camera preset to reframe. Try **Explode** and **Shell**, then sweep **Steering input**. The front wheels use the steering solver as a baseline, then apply static toe and the suspension pose. The deck, battery, servo, motor and wheel positions follow your dimensions. Mounts, wiring, wheels and the gearbox are illustrative.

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

**Rulers** measures the printable shell from its lowest to highest point and across its full length and width. Separate wings, trim, mounts and wheels are excluded. Adjust shell dimensions to see the readings update. Hide the shell or set opacity to zero to clear the readings.

In **Body designer**, adjust the envelope, cabin position, wheel arches, sill and nominal wall thickness. Use a side view and reduce opacity to inspect clearances. The shell is a loft with an open underside. The wall setting offsets the inner sections, so sloped surfaces can be thinner. Windows are solid panels. Paint, trim, mirrors, lights and spoiler are visual details. Export is blocked if arch openings conflict with the roof, bumpers, axle height or each other.

For **Formula 1**, choose [Compact, GP or Kiosk](PLATFORMS.md#formula-bodies) in **Body designer**. Adjust **Rear cowl rise** for the drivetrain and check **Formula cover** before exporting. The nose, sidepods, wings, halo and other Formula parts can be printed separately.

## 5. Test the car

The bench checks in **3D assembly**, **Body designer** and **Testing** cover sampled servo reach, front tyre/rail gaps, selected component footprints, gear centres, ground clearance, motor height and approximate body fit. They also sample suspension travel, estimate minimum lateral shaft span, and compare bearing, hex and screw interfaces. Full 3D collisions, imported meshes and tool access still need inspection.

### Choose a track

Open **Testing** to see a suggested circuit for your current car. Use the two menus above the map to change the course and floor size. Each layout works in the full map, **Follow car** and, on equipped vehicles, **Onboard camera**.

| Circuit | What to practise | Example setup with Auto sizing |
| --- | --- | --- |
| Pocket sprint | Turning through a tight diagonal return | 1:64 Hiace on 3.2 × 2 m |
| Mall loop | Smooth inputs through the infield | 1:16 kiosk drift on 4.8 × 3 m |
| Drift S | Linking left and right turns | 1:10 drift on 12 × 7.5 m |
| Grand Prix | Braking for the hairpin and changing direction | 1:10 Formula 1 on 24 × 15 m |
| Touring circuit | Judging clearance with a long wheelbase | 1:10 KMB on 24 × 15 m |
| Speed oval | Holding long turns at speed | Select for high-speed gearing tests |

**Auto** uses body and wheel dimensions, reachable steering lock, grip, gearing and estimated full-throttle speed, including the kiosk forward limit. The floor size stays fixed during a run, including when paused. **Reset** applies any new sizing recommendation. For repeatable tests, choose a fixed floor from 3.2 × 2 m to 96 × 60 m. Changing the size or layout clears the run and telemetry.

The tightest bend estimate uses the square root of grip × gravity × centreline radius, capped by the estimated top speed. Allow extra margin for braking, steering response and sideslip. These figures help compare simulated setups. Measure actual grip and turning clearance before laying out a physical course.

Drive across the chequered line in the direction of the arrows to start timing. A clean lap updates the last and best times. Leaving the lane with the car’s centre invalidates the lap. Crossing backwards cancels timing. Drive forward across the line to start again. **Skidpad** and **Slalom** are untimed.

### Drive and record a run

In **Testing**, try 12% throttle and a small steering command on the skidpad. Select **Start test** and **Follow car**. Hold W/S for forward/reverse, A/D to steer or use the arrow keys and on-screen controls. Space brakes. Releasing a key restores the slider value. **Release controls** zeroes the sliders. **Reset** clears the run. Export telemetry before changing courses, leaving the tab or resetting.

The white arrow marks heading. The mint vector marks travel direction. Sideslip uses lateral speed relative to the magnitude of longitudinal speed, with positive slip to the right. The CSV samples estimated motion at 20 Hz. Course X increases right and Y down in metres, with positive yaw clockwise. Positive steering input turns left. The cones are visual targets. An unreachable linkage, front tyre/rail contact, impossible shaft spacing or a track boundary stops a run.

The 120 Hz model uses the mean front wheel heading, a wheelbase-based turn rate and limited grip. Acceleration consumes part of the available lateral grip. The model omits independent tyre forces, suspension loads and gyro control. Treat a run as a way to compare settings. Real drift angle, speed and stability need calibration.

### Drive from the onboard camera

Choose a **Mall kiosk** drift or Formula 1 template and open **Testing → Onboard camera**. Start with the slalom at 15% throttle. You can switch back to **Full course** during the run. The small overhead map shows car heading and the path travelled.

Adjust **Camera pitch**, **Camera yaw**, **Camera roll** and **Horizontal FOV** under **Test conditions** while moving or paused. Negative pitch looks down and positive yaw looks right. Use 180° yaw for a rearward view. **Reset camera angles** restores −6° pitch, zero yaw and roll, and a 100° horizontal field of view. The settings save with the vehicle and apply to each camera.

The simulated view uses the roof lens position and the same course and car motion as the overhead map. It requires WebGL and runs locally without a camera stream. The camera angles affect the test view only. They leave the physical camera mount and print geometry unchanged.

For another car, place a **Roof camera** part in the assembly. Its local +Y axis points forward. The simulator follows the part's position, rotation and parent transforms. **Camera position** selects among multiple installed cameras. The built-in roof view includes the shell. Manually placed camera views omit it so an internal mounting position remains usable.

## What to measure and build next

1. **Suspension and alignment.** Measure pivot and shock locations, travel, caster, camber and toe. Sweep compression and droop at both steering locks. Record changes in toe (bump steer) and tyre-to-shell clearance.
2. **Parts and print fits.** Catalogue the actual servo spline, wheel hex, shafts, bearings, screws and insert sizes. Add mounting patterns, joint play, print orientation, a bill of materials and a record of fit-strip results.
3. **Mass and electronics.** Weigh the car at each wheel. Locate the battery, ESC, receiver and gyro with connector and wire clearance. Track centre of gravity, cooling, runtime and battery access.
4. **Drift calibration.** Record a straight run, turning circle and constant-radius run on the intended surface. Compare with telemetry before adding load transfer, individual tyre curves, rear differential behaviour and gyro gain.
