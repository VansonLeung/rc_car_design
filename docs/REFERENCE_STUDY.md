# Design notes for 3D-printed RC cars

The four clips in [REFERENCES.md](REFERENCES.md) suggest a useful first build. Print a **front steering assembly on a short test plate**. It can answer three questions before we commit to a chassis. How much room do the tyres need? How do the two wheel angles change together? Can the servo, links and body fit around that motion?

## What to revisit in each clip

### [F1 car with a moving driver](https://www.facebook.com/reel/1493507889645742/)

At **0:02–0:04** the driver's helmet tilts as a hand turns the front wheels. At **0:16–0:17** the blue and white body sits beside the car. The driver, wings, wiring and running gear stay on the chassis. The clip does not show exactly how the driver moves or which structural parts are printed.

For a similar build, mount the driver to the chassis. Make a simple printed ring representing the cockpit opening and test whether it clears the driver at both steering extremes. Also try lifting the ring over the helmet. A body can clear the driver during steering yet still be difficult to remove.

### [Nez0's Bad Shoppe · drift steering](https://www.facebook.com/reel/1527560282578867/)

The presenter uses a grid to compare the front wheels through a turn. The captions describe toe-out at **0:05**, less toe-out at **0:10**, nearly parallel wheels at **0:16** and positive Ackermann at **0:21**. Positive Ackermann means the inside wheel steers farther into the turn than the outside wheel. The grid counts are specific to this demonstration.

Adapt the grid test for a printed prototype. Mark the chassis centreline, photograph the wheels from directly above and measure each wheel's heading against the centreline. Record both angles at centre, halfway and full travel in each direction. Compare left and right turns before changing one tie-rod pickup point at a time.

### [Ngo-Mini RC · 1/64 steering](https://www.facebook.com/reel/4353999588246258/)

At **0:00** the servo fills much of the chassis width. A short link beside it drives a central pivot ahead of it. Compare **0:02.5** and **0:06.3** to compare left and right steering lock. Watch how close the inside edges of the wheels come to the arms and screw heads.

For a miniature car, measure the actual servo, horn, fasteners and wheels first. Print a sample pivot in the intended orientation with a few hole sizes. Fit the actual screw or pin, tighten the assembly and check for free movement and side play. Use that fit in the model. Scaling down a larger car would also shrink the clearances while the printer and hardware stay the same.

### [SlicedStuff · S13 steering and interior](https://www.facebook.com/reel/2370905923745390/)

At **0:00–0:04** a CAD animation and a working assembly show the servo horn driving a short link that moves a transverse steering bar sideways. At **0:06–0:08** the wider view shows the steering assembly and motor ahead of a two-seat interior, with wiring routed around the frame. The car runs on track from about **0:09**.

For a detailed interior, model the steering bar at both ends of its travel. Leave space for the moving horn, wire bends and a screwdriver above the mounting screws. Check whether the servo can come out with the seats and cage fitted.

## First bench test

1. Pick one wheel and servo set. Measure tyre diameter and width, hub offset, servo mounting holes, shaft position and horn length. Choose a target front track measured between the tyre centrelines.
2. Print the plate, knuckles, servo mount and steering linkage. Include alternate tie-rod holes. Use the intended pins or screws and actual wheels.
3. With the servo disconnected from the linkage, sweep the wheels by hand. Mark the full tyre outline on paper at several positions. If the car has suspension, repeat at full compression and extension.
4. Centre the servo, connect the linkage and start with limited travel. Increase it gradually, stopping before any binding or contact. Record both wheel angles and the closest clearance at each position. Check that the wheels return to the same centre from both directions.
5. Transfer the swept outlines and mounting locations into the chassis drawing. Use them to position the frame rails, bodywork and any cockpit parts.

For future cars, keep the measurements and test procedure reusable. Choose the steering layout for each car's space and handling goals. The clips give no verified print tolerances, material specifications or load ratings.
