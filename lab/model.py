"""Profile dimensions are millimetres. Coordinates are relative to the axle midpoint."""
from typing import Annotated, Literal, get_args

from pydantic import BaseModel, ConfigDict, Field, ValidationInfo, field_validator, model_validator

Length = Annotated[float, Field(gt=0, le=2000)]
Position = Annotated[float, Field(ge=-2000, le=2000)]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, strict=True)


class Layout(Model):
    arm: Length
    rod: Length
    pivot: Length = Field(description="Half the steering pivot spacing")
    rack: Length = Field(description="Half the spacing of the rack joints")
    rackY: Position
    offset: Position = Field(description="Wheel centre offset outwards from the pivot")
    width: Length
    diameter: Length
    leftX: Position = Field(description="Left edge of the left frame rail")
    rightX: Position = Field(description="Left edge of the right frame rail")
    railWidth: Length
    railMin: Position
    railMax: Position
    low: float = Field(ge=-100, lt=0)
    high: float = Field(gt=0, le=100)

    @field_validator("railMax")
    @classmethod
    def check_span(cls, value: float, info: ValidationInfo) -> float:
        if value <= info.data.get("railMin", -2001):
            raise ValueError("Rail end must be above rail start")
        return value


class ImportedPart(Model):
    name: str = Field(min_length=1, max_length=180)
    stl: str = Field(min_length=100, max_length=12000000, pattern=r"^[A-Za-z0-9+/]+=*$")
    x: Position
    y: Position
    z: Position
    yaw: float = Field(ge=-180, le=180)
    roll: float = Field(0, ge=-180, le=180)
    pitch: float = Field(0, ge=-180, le=180)
    scale: float = Field(gt=0, le=100)


class Chassis(Model):
    shape: Literal["Rectangle", "Trapezium", "Reverse trapezium", "Octagon", "Diamond", "Narrow waist", "Formula", "Custom"]
    points: list[Annotated[list[Position], Field(min_length=2, max_length=2)]] = Field(default_factory=list, max_length=128)
    front: Length
    rear: Length
    waist: Length
    symmetric: bool = True
    fixed: bool = False
    finish: Literal["Sharp", "Chamfer", "Round"] = "Sharp"
    corner: float = Field(2, ge=0, le=100)
    mode: Literal["Independent", "Follow chassis", "Adaptive fit"] = "Adaptive fit"
    side: float = Field(2, ge=0, le=50)
    top: float = Field(3, ge=0, le=50)
    tyre: float = Field(3, ge=0, le=50)
    cable: float = Field(3, ge=0, le=50)
    edge: float = Field(1, ge=0, le=20)
    smooth: float = Field(6, ge=0, le=100)
    build: Literal["Solid plate", "Ribbed", "Perimeter", "Ladder", "Bathtub", "Modular", "Double deck"] = "Solid plate"
    rib: float = Field(3, ge=0.1, le=30)
    height: float = Field(5, ge=0.1, le=150)
    bosses: bool = False
    bedX: Length = 220
    bedY: Length = 220

    @model_validator(mode="after")
    def polygon(self):
        if self.shape == "Custom" and len(self.points) < 3:
            raise ValueError("A polygon needs at least three vertices")
        return self


class Vehicle(Model):
    chassis: Chassis | None = None
    # The browser builds its controls from this schema. Dimensions use mm.
    bodyStyle: Literal["Drift", "Formula 1", "Defender", "KMB", "Hiace"] = "Drift"
    formulaStyle: Literal["Compact", "GP", "Kiosk"] = "Compact"
    formulaTail: float = Field(0, ge=0, le=330, title="Rear overhang")
    cowlRise: float = Field(0, ge=0, le=80, title="Rear cowl rise")
    raceNumber: int = Field(7, ge=0, le=99, title="Race number")
    formulaAccent: str = Field("#f0f4fa", pattern=r"^#[0-9a-fA-F]{6}$")
    kiosk: bool = False
    frontMount: Literal["none", "clips", "magnets", "velcro"] = "none"
    rearMount: Literal["none", "clips", "magnets", "velcro"] = "none"
    magnetShape: Literal["round", "square"] = "round"
    magnetTarget: Literal["steel", "magnet"] = "steel"
    frontStation: float = Field(32, ge=10, le=48, title="Front position")
    rearStation: float = Field(65, ge=51, le=94, title="Rear position")
    frontSpan: float = Field(30, ge=2, le=160, title="Front spacing")
    rearSpan: float = Field(30, ge=2, le=160, title="Rear spacing")
    frontDrop: float = Field(0, ge=-10, le=35, title="Front beam drop")
    rearDrop: float = Field(0, ge=-10, le=35, title="Rear beam drop")
    beamSize: float = Field(5, ge=0.5, le=18, title="Beam thickness")
    postD: float = Field(5, ge=0.5, le=18, title="Post diameter")
    clipBore: float = Field(1.5, ge=0.2, le=5, title="Clip bore")
    clipPitch: float = Field(3, ge=0.4, le=12, title="Clip pitch")
    mountPlay: float = Field(0.3, ge=0.01, le=2, title="Radial clearance")
    magnetD: float = Field(8, ge=1, le=24, title="Magnet width")
    magnetH: float = Field(2, ge=0.25, le=8, title="Magnet thickness")
    capH: float = Field(0.8, ge=0.15, le=3, title="Retainer thickness")
    padW: float = Field(11, ge=1, le=42, title="Pad width")
    padL: float = Field(16, ge=2, le=70, title="Pad length")
    padH: float = Field(2, ge=0.2, le=8, title="Hook-and-loop stack")
    padSeat: float = Field(0.5, ge=0, le=3, title="Pad recess")
    padTilt: float = Field(0, ge=-20, le=20, title="Pad inclination")
    speedLimit: float = Field(6, ge=0.5, le=40, title="Forward limit")
    reverseLimit: float = Field(2, ge=0.2, le=15, title="Reverse limit")
    accelLimit: float = Field(2, ge=0.1, le=15, title="Acceleration limit")
    lossBrake: float = Field(4, ge=0.2, le=15, title="Signal loss braking")
    cameraFeed: Literal["esc", "battery"] = "esc"
    cameraPitch: float = Field(-6, ge=-65, le=65, title="Camera pitch")
    cameraYaw: float = Field(0, ge=-180, le=180, title="Camera yaw")
    cameraRoll: float = Field(0, ge=-45, le=45, title="Camera roll")
    cameraFov: float = Field(100, ge=45, le=140, title="Horizontal FOV")
    cameraSize: float = Field(16, ge=6, le=30, title="Camera width")
    escW: float = Field(40, ge=12, le=90, title="ESC width")
    escL: float = Field(58, ge=12, le=120, title="ESC length")
    escH: float = Field(24, ge=6, le=65, title="ESC height")
    escX: float = Field(22, ge=-100, le=100, title="ESC X")
    escY: float = Field(-141, ge=-500, le=0, title="ESC Y")
    vtxW: float = Field(32, ge=12, le=90, title="OpenIPC width")
    vtxL: float = Field(30, ge=12, le=120, title="OpenIPC length")
    vtxH: float = Field(14, ge=6, le=65, title="OpenIPC height")
    vtxX: float = Field(0, ge=-100, le=100, title="OpenIPC X")
    vtxY: float = Field(-77, ge=-500, le=0, title="OpenIPC Y")
    modelScale: Literal[10, 16, 18, 24, 32, 48, 64] = 10
    tagGap: float = Field(0, ge=0, le=220, title="Tag axle spacing")
    rearExtra: float = Field(0, ge=0, le=300, title="Rear extension")
    batteryType: Literal["Unspecified", "LiPo", "Li-ion", "NiMH"] = "Unspecified"
    packForm: Literal["Block", "Pouch", "18650", "Hardcase"] = "Block"
    series: int = Field(2, ge=1, le=12, title="Series cells")
    capacity: int = Field(0, ge=0, le=50000, title="Capacity")
    discharge: float = Field(0, ge=0, le=250, title="Discharge rating")
    motorCode: Literal["Brushless", "130", "170", "370", "380", "540", "N10", "N20", "N30", "010", "020", "030", "716", "720", "8520"] = "Brushless"
    ratedV: float = Field(7.4, ge=1, le=30, title="Reference voltage")
    ratedRPM: int = Field(22200, ge=100, le=200000, title="No-load speed")
    shaftD: float = Field(3.2, ge=0.3, le=10, title="Motor shaft Ø")
    horn: float = Field(21, ge=1, le=50, title="Horn radius")
    link: float = Field(30, ge=1, le=90, title="Drag link")
    servoX: float = Field(-30, ge=-100, le=100, title="Shaft X")
    servoY: float = Field(-38, ge=-120, le=40, title="Shaft Y")
    trim: float = Field(0, ge=-45, le=45, title="Neutral trim")
    lock: float = Field(58, ge=5, le=90, title="Servo limit")
    servoW: float = Field(40, ge=3, le=70, title="Servo width")
    servoD: float = Field(20, ge=2, le=40, title="Servo depth")
    servoH: float = Field(25, ge=2, le=55, title="Servo height")
    kv: float = Field(3000, ge=100, le=12000, title="Motor Kv")
    volts: float = Field(7.4, ge=1, le=30, title="Pack voltage")
    pinion: int = Field(18, ge=8, le=50, title="Pinion teeth")
    spur: int = Field(72, ge=20, le=120, title="Spur teeth")
    module: float = Field(0.6, ge=0.05, le=1.5, title="Gear module")
    reduction: float = Field(2.6, ge=1, le=8, title="Final reduction")
    motorD: float = Field(36, ge=4, le=65, title="Motor diameter")
    motorL: float = Field(50, ge=5, le=95, title="Can length")
    motorZ: float = Field(0, ge=-25, le=25, title="Shaft height offset")
    motorCount: int = Field(1, ge=1, le=2, title="Drive motors")
    motorSpread: float = Field(180, ge=0, le=360, title="Pinion separation")
    mount: Literal["right", "left", "bevel"] = "right"
    motorTilt: float = Field(0, ge=-90, le=180, title="Motor inclination")
    gearClock: float = Field(0, ge=-180, le=180, title="Pinion angle")
    gearPlane: float = Field(23, ge=0.5, le=90, title="Gear plane offset")
    centreTrim: float = Field(0, ge=-5, le=10, title="Centre adjustment")
    pinionShift: float = Field(0, ge=-12, le=12, title="Pinion slide")
    driveX: float = Field(0, ge=-50, le=50, title="Output centre X")
    differential: Literal["spool", "open"] = "spool"
    diffWidth: float = Field(26, ge=1, le=64, title="Case width")
    diffDiameter: float = Field(24, ge=1, le=55, title="Case diameter")
    wheelbase: float = Field(257, ge=25, le=900, title="Wheelbase")
    track: float = Field(166, ge=12, le=320, title="Rear track")
    deck: float = Field(94, ge=8, le=200, title="Deck width")
    thickness: float = Field(3, ge=0.4, le=10, title="Deck thickness")
    clearance: float = Field(7, ge=0.4, le=60, title="Ground clearance")
    # A missing rear datum keeps old profiles linked to the front height.
    rearClearance: float | None = Field(None, ge=0.4, le=60, title="Rear clearance")
    frontSlot: float = Field(4, ge=0.1, le=12, title="Front slot travel")
    rearSlot: float = Field(4, ge=0.1, le=12, title="Rear slot travel")
    screw: float = Field(3.2, ge=0.4, le=6, title="Mount hole Ø")
    packL: float = Field(112, ge=8, le=190, title="Battery length")
    packW: float = Field(46, ge=4, le=90, title="Battery width")
    packH: float = Field(24, ge=2, le=60, title="Battery height")
    packX: float = Field(-12, ge=-80, le=80, title="Battery X")
    packY: float = Field(-130, ge=-900, le=0, title="Battery Y")
    bodyW: float = Field(198, ge=18, le=360, title="Body width")
    roof: float = Field(114, ge=12, le=550, title="Roof height")
    cabin: float = Field(44, ge=25, le=66, title="Cabin centre")
    overhang: float = Field(58, ge=5, le=330, title="Overhang")
    arch: float = Field(39, ge=3, le=100, title="Arch radius")
    sill: float = Field(12, ge=0.5, le=70, title="Sill height")
    wall: float = Field(1.6, ge=0.6, le=4, title="Shell thickness")
    paint: str = Field("#e75829", pattern=r"^#[0-9a-fA-F]{6}$")
    mass: float = Field(1.5, ge=0.01, le=35, title="Running mass")
    grip: float = Field(0.8, ge=0.1, le=2, title="Tyre friction")
    thrust: float = Field(9, ge=0.05, le=140, title="Drive force")
    parts: list[ImportedPart] = Field(default_factory=list, max_length=10)



class Suspension(Model):
    lower: float = Field(43, ge=2, le=100, title="Lower arm")
    upper: float = Field(37, ge=2, le=100, title="Upper arm")
    rise: float = Field(2, ge=-10, le=10, title="Lower rise")
    upperRise: float = Field(-4, ge=-10, le=10, title="Upper rise")
    upright: float = Field(25, ge=2, le=50, title="Upright span")
    camber: float = Field(-2, ge=-16, le=10, title="Static camber")
    toe: float = Field(0, ge=-8, le=8, title="Toe in")
    shock: float = Field(74, ge=20, le=95, title="Shock pickup")
    tower: float = Field(52, ge=3, le=100, title="Tower height")
    spring: float = Field(1.2, ge=0.1, le=12, title="Spring rate")
    damper: float = Field(4, ge=0, le=80, title="Damping")
    bump: float = Field(12, ge=0.1, le=35, title="Compression limit")
    droop: float = Field(9, ge=0.1, le=30, title="Droop limit")


Identifier = Annotated[str, Field(pattern=r"^[a-zA-Z0-9_-]{1,64}$")]


Template = Literal[
    "horn", "link", "rack", "tie", "arm", "knuckle",
    "FLlower", "FLupper", "FLshock", "RLlower", "RLupper", "RLshock",
    "spur", "pinion", "output", "tyre", "hex", "deck", "servo", "motor", "battery",
    "esc", "vtx", "camera", "screw", "bearing", "shell", "plate", "mesh",
]


class Component(Model):
    chassis: Chassis | None = None
    packages: list[Annotated[list[float], Field(min_length=5, max_length=5)]] | None = Field(None, max_length=32)
    template: Template
    name: str = Field(max_length=80)
    values: dict[Identifier, Position] = Field(default_factory=dict, max_length=48)
    color: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    material: str = Field(max_length=64)
    density: float = Field(ge=0.01, le=25)
    modulus: float = Field(ge=0, le=1000)
    friction: float = Field(ge=0, le=3)
    strength: float = Field(ge=0, le=5000)
    joint: Literal["Fixed", "Revolute", "Sliding", "Ball joint"]
    axis: Literal["X", "Y", "Z"]
    minimum: float = Field(ge=-360, le=360)
    maximum: float = Field(ge=-360, le=360)
    process: Literal["Print", "Purchased", "Electronics", "Hardware"]
    orientation: Literal["Flat", "On edge", "Upright"]
    tolerance: float = Field(ge=0, le=2)
    nozzle: float = Field(ge=0.1, le=2)
    wall: float = Field(ge=0.2, le=12)
    finish: Literal["Matte", "Satin", "Metal"]
    opacity: float = Field(ge=5, le=100)
    texture: Literal["Plain", "Carbon weave", "Brushed metal", "Rubber", "Print layers", "Custom image"] = "Plain"
    textureSize: float = Field(10, ge=1, le=200)
    textureAngle: float = Field(0, ge=-180, le=180)
    textureRelief: float = Field(30, ge=0, le=100)
    textureImage: str = Field("", max_length=1600000, pattern=r"^(?:data:image/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*)?$")

    maker: str = Field(max_length=100)
    model: str = Field(max_length=100)
    supplier: str = Field(max_length=120)
    stock: int = Field(ge=0, le=10000)
    cost: float = Field(ge=0, le=1000000)
    stl: str | None = Field(None, min_length=100, max_length=12000000, pattern=r"^[A-Za-z0-9+/]+=*$")


class Placement(Model):
    id: Identifier
    part: Identifier
    displacement: float = Field(0, ge=-360, le=360)
    parent: Identifier | None = None
    x: Position
    y: Position
    z: Position
    yaw: float = Field(ge=-180, le=180)
    roll: float = Field(ge=-180, le=180)
    pitch: float = Field(ge=-180, le=180)


class Workshop(Model):
    suspension: bool = True
    library: dict[Identifier, Component] = Field(default_factory=dict, max_length=200)
    placements: list[Placement] = Field(default_factory=list, max_length=256)
    corners: dict[Literal["FL", "FR", "RL", "RR"], Suspension] = Field(default_factory=dict)

    @field_validator("library")
    @classmethod
    def validate_library(cls, items):
        for key, item in items.items():
            if key in get_args(Template) and key != item.template:
                raise ValueError("A built-in component must keep its template")
            if item.template == "mesh" and not item.stl:
                raise ValueError("A mesh requires an STL")
        return items

    @field_validator("placements")
    @classmethod
    def tree(cls, entries, info: ValidationInfo):
        library = info.data.get("library", {})
        templates = set(get_args(Template)) - {"mesh"}
        seen = set()
        for entry in entries:
            if entry.part not in templates and entry.part not in library:
                raise ValueError("Unknown component reference")
            if entry.id in templates or entry.id in library:
                raise ValueError("An instance and a definition cannot have the same identifier")
            if entry.id in seen or (entry.parent and entry.parent not in seen):
                raise ValueError("Each instance must be unique and follow its parent")
            seen.add(entry.id)
        return entries


class Profile(Model):
    version: Literal[1]
    units: Literal["mm"]
    angles: Literal["deg"]
    A: Layout
    B: Layout
    vehicle: Vehicle | None = None
    workshop: Workshop | None = None

    @model_validator(mode="after")
    def kiosk_chassis(self):
        if self.vehicle and self.vehicle.kiosk:
            if self.vehicle.bodyStyle not in ("Drift", "Formula 1") or self.vehicle.modelScale not in (10, 16, 18):
                raise ValueError("Mall kiosk templates use 1:10, 1:16 or 1:18 drift or Formula 1 bodies")
            if not self.workshop or self.workshop.suspension:
                raise ValueError("Mall kiosk chassis require fixed hubs")
        return self
