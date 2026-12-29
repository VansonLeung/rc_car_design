# RC platform templates

Open **Templates** in Steering, 3D assembly or Body designer. You can also use **Open profile → Platform templates**. Choose a family and scale, review the dimensions and select **Create from template**. Standard templates open in Body designer. Mall kiosk variants open in 3D assembly. Save a new profile to keep your edits. Changing templates replaces both steering setups, the shared vehicle and the part library after an unsaved-change prompt.

## Vehicle families

All five families have 1:10, 1:16, 1:18 and 1:24 versions. The Hiace also has 1:32, 1:48 and 1:64 versions. Dimensions below are millimetres at 1:10, before accessories. Height is measured from the ground.

| Family | Length × shell width × height | Wheelbase | Design |
| --- | --- | --- | --- |
| RC drift car | 373 × 198 × 114 | 257 | Low coupe, wide steering range, locked rear spool |
| Formula 1 | 497.6 × 134 × 103 | 360 | Formula Compact with open cockpit, 198 mm across tyres |
| Rover Defender 110 | 475.8 × 200.8 × 197 | 302.2 | Raised floor, long travel, upright cabin, rear spare in preview |
| KMB double-decker | 1200 × 255 × 440 | 560 + 150 | Two window bands, rear drive and passive third axle |
| Toyota Hiace van | 469.5 × 169.5 × 198 | 257 | Short nose, tall squared roof, van glazing |

The shells are original simplified RC shapes. The drift and racing platforms are design studies. The other starting envelopes use the [Defender 110 dimensions](https://www.landrover.com/content/dam/lrdx/pdfs/no/brochures/Defender.pdf#page=29), [Hong Kong Enviro500 dimensions](https://www.alexander-dennis.com/site-content/uploads/2023/06/Enviro500-Hong-Kong-2023-07.pdf#page=2) and [Toyota Hiace specification](https://content.toyota.com.ph/uploads/vehicles/32/001_32_1684321034326_000.pdf#page=2). The Defender uses the folded-mirror width as an envelope. The 12 m bus uses the 5.6 m drive wheelbase, 1.5 m tag spacing and 2.4 m front overhang. Driving tests use the distance to the powered axle and omit tag axle forces. All templates use the workbench's electric rear-drive model.

Both steering setups start with a centred rack. Setup B uses a longer arm and a corresponding tie rod. The 1:48 and 1:64 vans start with fixed wheel supports and longitudinal motors. Suspension can be enabled later. Running mass, friction, drive force and springs are starting estimates. Replace these with measurements before comparing physical tests.

## Formula bodies

Select **Formula 1** in the template picker, then choose a **Formula body**. Standard cars start with Compact. Mall kiosk cars start with Kiosk. The body style only changes the shell and trim. Choose **Mall kiosk** separately for the camera, ESC, wiring and rigid chassis. The three bodies work with all four standard scales and all three kiosk scales.

| Body | 1:16 length | Front / rear overhang | Rise above cockpit datum | Features |
| --- | ---: | ---: | ---: | --- |
| Compact | 311 mm | 47 / 39 mm | 5 mm | Short nose and tapered sidepods |
| GP | 327.5 mm | 56.25 / 46.25 mm | 3.125 mm | Slim nose and wider wings |
| Kiosk | 311 mm | 47 / 39 mm | 7.5 mm | Higher engine cover and thicker wing plates |

All three keep the 225 mm wheelbase at 1:16. Changing style in **Body designer** reapplies the two overhangs and rear cowl rise. Saved profiles with a single overhang keep their length. Use **Restore Formula dimensions** to apply the current style’s proportions. A zero rear overhang links it to the front. Set the livery accent and race number independently of the main paint.

**Rear cowl rise** adjusts the engine cover without moving the cockpit camera or changing deck height. **Formula cover** reports the smallest sampled top, side or end margin for the motor cans, gears, output case, battery and kiosk electronics. If a part sticks out, check its position and increase the corresponding dimension. This check excludes wires, imported parts, trim and fasteners. The open underside and axle cutouts allow hardware to remain visible from below and through the wheel openings.

### Printing the Formula body

In **Body designer → Prototype parts**, choose **Body shell** for a one-piece skin. For separate panels, export **Centre body**, **Nose cone**, **Left sidepod** and **Right sidepod**. These share butt seams. Plan an adhesive joint or add your own fasteners and allowances for your printer.

Export the wings, halo, airbox, floor panels and diffuser individually. Standard cars include a cockpit opening and separate tub. Camera cars use an open-front guard and a cradle above a cable slot. Dry-fit all parts, sweep the steering and suspension, and verify the lens view before bonding. The STLs are prototype geometry. The colour strips and race number appear only in the preview.

## Brushed motor defaults

| Family | 1:10 | 1:16 | 1:18 | 1:24 |
| --- | --- | --- | --- | --- |
| Drift, Formula 1 and Hiace | 540 | 370 | 370 | 030 |
| Defender | 540 | 380 | 370 | 030 |
| KMB | 540 | 380 | 380 | 130 |

Hiace uses N20 at 1:32, 716 at 1:48 and N10 at 1:64. The 1:24 bus assumes a 3.7 V winding of the 130 as a design target. The generic catalog 130 example is rated at 3 V. Verify the exact motor winding, stall current, pack ratings and controller compatibility. The motor picker retains the brushless option for custom builds. Saved cars keep their previous powertrain.

## Body mounting

Open **Body mounting** in **3D assembly** or **Body designer**. Choose each end independently. Existing profiles without mount settings start with both mounts off. **Restore preset mounts** applies the selected family's geometry. Front and rear station positions are percentages measured back from the front axle. Spacing runs between attachment centres. Beam drop increases post length by lowering the crossbar.

| Default | Construction |
| --- | --- |
| Defender and KMB | Drilled shell, fitted reinforcement shoes, collars and two transverse clip holes per post. Use tethered clips. |
| Standard drift and Hiace | Round or square magnet cups with alignment pins, separate covers and matching shoes for steel or opposing magnet inserts. |
| F1 and all kiosk cars | Recessed hook-and-loop pads with side guides. Adjust width, length, recess, stack thickness and inclination. |

The workbench samples the inner roof mesh for beam height and the mating face of each shoe. The shoes are separate prints that bond to the shell. Only clip bores and kiosk camera openings cut the shell itself. The mounting folder contains each printable piece and a hardware list. Bond deck rails to the deck, bridge feet to the rails, and posts or pad stems to the bridges. Test the fit before bonding the shoes. Secure magnet covers and provide secondary retention. Keep loose inserts away from children. See [CPSC magnet guidance](https://www.cpsc.gov/Safety-Education/Safety-Education-Centers/Magnets).

**Lift shell** previews removal, including separation of the kiosk camera connector. Release the clips first. Hardware and wire checks use bounding boxes and sampled kiosk cable routes. Check steering travel, custom parts, adhesives and wire slack in the physical assembly. Scale changes can produce tiny parts, especially at 1:48 and 1:64. A closed STL does not guarantee printability, strength or magnet holding force.

## Mall kiosk cars

Choose **RC drift car** or **Formula 1**, then **Mall kiosk**, scale and **Create from template**. Each variant has rigid wheel supports, an open rear differential, 24:1 overall gearing, guided Velcro surfaces and a 2S 7.4 V battery. Dimensions below are in millimetres.

| Scale | Motor | Battery | Deck width | ESC W × L × H | OpenIPC W × L × H | Camera width |
| --- | --- | --- | --- | --- | --- | --- |
| 1:10 | 540 | 18650 pair, 67 × 38 × 19 | 104 | 40 × 58 × 24 | 32 × 30 × 14 | 16 |
| 1:16 | 370 | 18650 pair, 67 × 38 × 19 | 75 | 22.5 × 34.4 × 13.8 | 20 × 18.8 × 8.8 | 10 |
| 1:18 | 370 | Pouch, 55 × 27 × 14 | 66.7 | 20 × 30.6 × 12.2 | 17.8 × 16.7 × 7.8 | 8.9 |

The two smaller scales place a compact controller and transmitter in line beside the pack. These are target envelopes for packaging, not confirmed product specifications. Use **ESC and camera dimensions** in **3D assembly**. The controller combines a brushed driver, remote receiver, steering BEC, gyro and switched camera supply. Confirm actual board dimensions, heat dissipation, antenna clearance and connector access.

In **Testing**, the starting limits are 6 km/h forward, 2 km/h reverse and 2 m/s² acceleration. **Simulate radio loss** neutralizes steering and requests 4 m/s² braking, subject to traction. The panel reports distance travelled since signal loss. **Service checks** records simulated starts, direction changes and distance alongside manual inspection items. Download the log before resetting. The simulator does not program the real ESC, model wear or certify stopping distance.

| Route | Modelled connections |
| --- | --- |
| Battery to ESC | Pack positive and return |
| ESC to servo | Regulated BEC supply, ground and steering PWM |
| ESC to rear drive | Two motor leads on both brushed platforms |
| Supply to OpenIPC | Positive and return from the switched pack output on the ESC, or a separate battery branch |
| OpenIPC to camera | Sensor cable through a roof opening scaled from 10 × 8 mm at 1:10 |

The camera power selector chooses one source at a time. Both sources assume pack voltage at the transmitter. The 6–12 V requirement applies to the transmitter input. The sensor connects only to the transmitter. Verify the selected board and sensor interface, including allowable cable length, against the exact hardware. See [OpenIPC board documentation](https://docs.openipc.org/hardware/openipc/vtx/fpv-thinker-aio/) for an example of model-specific interfaces. Nominal voltage checks omit charge state, sag, current draw and transients.

Switch **All wiring** to drive, camera or hidden in the preview. Open **Wiring schedule** to see the connections and download them as JSON. Colours identify the preview routes. Lengths follow the assembled curves, regardless of the explode slider. Add slack, connector allowances and strain relief when sizing a real harness. The bundle includes a separate wiring schedule in each kiosk folder. Only the car profile belongs in the profiles directory.

The revised F1 shell raises the shoulders over the drive and steering, with openings for axle hardware and narrower sides by the front tyres. Regression tests compare the skin with the default installed part envelopes at neutral and both steering limits, including full bump and droop on sprung F1 templates. Check your own components, cable bends and mounts before printing.

## Batteries and motors

Choose **Battery preset** in 3D assembly or Motor & throttle. The original 112 × 46 × 24 block remains available. The library includes 1S, 2S and 3S side-by-side 18650 envelopes, a 450 mAh miniature pouch, a 5200 mAh 60C hardcase at 136 × 46 × 25.5 and compact packaging examples. Under **Battery properties**, check chemistry, series count, voltage, capacity and discharge rating independently. A zero capacity or discharge rating means unknown. Energy in Wh uses nominal voltage times capacity in Ah. The model does not estimate runtime or certify current delivery.

The 18650 entries retain the requested LiPo label. The size designation alone cannot establish chemistry. For example, [Panasonic's UR18650AA](https://energy.panasonic.com/na/business/products/lithium-ion/cylindrical-standard/models/UR18650AA) is a cylindrical Li-ion cell. Confirm chemistry and dimensions on the actual pack. Allow for wire exits and casing. Only the 5200 mAh pack has user-supplied dimensions among the five requested entries.

In **Motor & throttle**, select the original brushless drive or a brushed family. The available brushed motors are 130, 170, 370, 380, 540, N10, N20, N30, 010, 020, 030, 716, 720 and 8520. The last three are coreless. Length excludes the shaft and any gearhead. Diameter represents a cylindrical clearance envelope, including for flat-sided cans. Check the pinion bore if you edited it independently in Parts Designer.

Brushless speed uses Kv. Brushed speed uses the editable no-load RPM divided by its reference voltage. The simulation multiplies this slope by pack voltage and throttle fraction. These are example windings, and the reference voltage is not an electrical rating for every variant. Compare [Mabuchi's 130 data](https://product.mabuchi-motor.com/detail.html?id=10), [N-series outlines](https://jmi-motion.com/wp-content/uploads/2015/05/FF-N10_20_FK-N20.pdf) and [716 examples](https://www.ricmotor.com/details/7mm-coreless-motor). Verify dimensions, voltage range, stall current and ESC type against your exact hardware.

## Before printing

In Body designer, open **Details** and select **Body shell** or **Deck** to export a binary STL in millimetres. Shells have open undersides and solid window surfaces. Paint, glass colours, lights, spoilers, mirrors, spare wheel and other cosmetic trim are preview details. [Formula parts](#printing-the-formula-body) have individual STL options. For a JSON copy, use **Export → Download full car profile**. To use a bundled JSON profile locally, copy it under a unique name into the project's profiles folder and open it from the workbench.

Check wheel clearance at steering lock, through suspension travel and against the shell. The steering contact check covers selected front links and wheel surfaces. It does not check every solid in the assembly. Measure wall thickness, hardware availability and the printer's usable volume before slicing. The 1:10 bus shell is 1.2 m long and may need sectioning. The smallest vans have nominal walls as thin as 0.6 mm and require a separate tolerance and fabrication review.
