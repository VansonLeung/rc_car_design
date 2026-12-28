"""Profile dimensions are millimetres. Coordinates are relative to the axle midpoint."""
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationInfo, field_validator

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


class Vehicle(Model):
    # The browser builds its controls from this schema. Dimensions use mm.
    horn: float = Field(21, ge=4, le=50, title="Horn radius")
    link: float = Field(30, ge=5, le=90, title="Drag link")
    servoX: float = Field(-30, ge=-100, le=100, title="Shaft X")
    servoY: float = Field(-38, ge=-120, le=40, title="Shaft Y")
    trim: float = Field(0, ge=-45, le=45, title="Neutral trim")
    lock: float = Field(58, ge=5, le=90, title="Servo limit")
    servoW: float = Field(40, ge=10, le=70, title="Servo width")
    servoD: float = Field(20, ge=6, le=40, title="Servo depth")
    servoH: float = Field(25, ge=8, le=55, title="Servo height")
    kv: float = Field(3000, ge=100, le=12000, title="Motor Kv")
    volts: float = Field(7.4, ge=1, le=30, title="Pack voltage")
    pinion: int = Field(18, ge=8, le=50, title="Pinion teeth")
    spur: int = Field(72, ge=20, le=120, title="Spur teeth")
    module: float = Field(0.6, ge=0.2, le=1.5, title="Gear module")
    reduction: float = Field(2.6, ge=1, le=8, title="Final reduction")
    motorD: float = Field(36, ge=8, le=65, title="Motor diameter")
    motorL: float = Field(50, ge=10, le=95, title="Can length")
    motorZ: float = Field(0, ge=-25, le=25, title="Shaft height offset")
    wheelbase: float = Field(257, ge=100, le=450, title="Wheelbase")
    track: float = Field(166, ge=60, le=320, title="Rear track")
    deck: float = Field(94, ge=40, le=200, title="Deck width")
    thickness: float = Field(3, ge=1, le=10, title="Deck thickness")
    clearance: float = Field(7, ge=2, le=35, title="Ground clearance")
    screw: float = Field(3.2, ge=1, le=6, title="Mount hole Ø")
    packL: float = Field(112, ge=25, le=190, title="Battery length")
    packW: float = Field(46, ge=15, le=90, title="Battery width")
    packH: float = Field(24, ge=8, le=60, title="Battery height")
    packX: float = Field(-12, ge=-80, le=80, title="Battery X")
    packY: float = Field(-130, ge=-410, le=0, title="Battery Y")
    bodyW: float = Field(198, ge=70, le=360, title="Body width")
    roof: float = Field(114, ge=60, le=190, title="Roof height")
    cabin: float = Field(44, ge=25, le=66, title="Cabin centre")
    overhang: float = Field(58, ge=25, le=110, title="Overhang")
    arch: float = Field(39, ge=12, le=80, title="Arch radius")
    sill: float = Field(12, ge=2, le=40, title="Sill height")
    wall: float = Field(1.6, ge=0.6, le=4, title="Shell thickness")
    paint: str = Field("#e75829", pattern=r"^#[0-9a-fA-F]{6}$")
    mass: float = Field(1.5, ge=0.1, le=8, title="Running mass")
    grip: float = Field(0.8, ge=0.1, le=2, title="Tyre friction")
    thrust: float = Field(9, ge=0.5, le=80, title="Drive force")
    parts: list[ImportedPart] = Field(default_factory=list, max_length=10)


class Profile(Model):
    version: Literal[1]
    units: Literal["mm"]
    angles: Literal["deg"]
    A: Layout
    B: Layout
    vehicle: Vehicle | None = None
