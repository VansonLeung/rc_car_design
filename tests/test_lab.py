import csv
import json
from math import dist
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from lab import server
from lab.geometry import sweep
from lab.model import Profile, Layout

root = Path(__file__).resolve().parents[1]
example = Profile.model_validate_json((root/'profiles/Example.json').read_bytes())


@pytest.mark.parametrize("name", ["A", "B"])
def test_worksheet_and_symmetry(name):
    g = getattr(example, name)
    rows = sweep(g)
    assert len(rows) == 121
    for row, other in zip(rows, reversed(rows)):
        left, right = row['wheels']
        assert left['angle'] == pytest.approx(-other['wheels'][1]['angle'], abs=1e-8)
        for s, wheel in zip((-1, 1), (left, right)):
            assert dist(wheel['hole'], (row['d']+s*g.rack, g.rackY)) == pytest.approx(g.rod, abs=1e-6)
    assert max(abs(b['wheels'][0]['angle']-a['wheels'][0]['angle']) for a,b in zip(rows,rows[1:])) < 1
    with open(root/'docs/steering-comparison.csv') as file:
        for case in csv.DictReader(file):
            if case['setup'] == name:
                row = next(r for r in rows if r['d'] == float(case['rack_mm']))
                values = [w['angle'] for w in row['wheels']] + [row['gap']]
                assert values == pytest.approx([float(case[k]) for k in ('left_deg','right_deg','min_gap_mm')],abs=.0001)


def run(**kwargs):
    return sweep(Layout(**(example.A.model_dump() | kwargs)))


def test_contact_and_rail_ends():
    rows = run(arm=12, rightX=39)
    assert rows[0]['status'] == 'Overlap' and rows[0]['rail'] == rows[0]['tyre'] == 1
    assert rows[60]['status'] == 'Clear'
    assert run(rightX=53)[60]['status'] == 'Touching'
    assert run(railMin=45)[60]['gap'] == pytest.approx(25)


def test_invalid_positions():
    for params, message in [({'rod':10},'Unreachable'),({'rack':60,'rod':30},'Singular'),
                            ({'rack':60,'rod':20},'Ambiguous')]:
        for row in run(**params):
            assert message in row['error']
            assert 'gap' not in row and 'wheels' not in row
            assert len(row['preview']) == 2
    assert "Unreachable" in run(high=20)[-1]["error"]
    assert {r['d'] for r in run(low=-2.37,high=4.95)} >= {-2.37,-1.185,0,2.475,4.95}


@pytest.mark.parametrize("params", [
    {"rod": 10}, {"rod": 80}, {"arm": 100}, {"high": 20},
    {"rack": 60, "rackY": 0}, {"rod": 27},
])
def test_preview_preserves_lengths_and_minimises_joint_offset(params):
    g = Layout(**(example.A.model_dump() | params))
    invalid = [row for row in sweep(g) if row.get("error")]
    assert invalid
    for row in invalid:
        assert "wheels" not in row and "gap" not in row
        for s, wheel in zip((-1, 1), row["preview"]):
            pivot = (s * g.pivot, 0)
            rack = (s * g.rack + row["d"], g.rackY)
            hole = wheel["hole"]
            end = wheel.get("rodEnd", hole)
            assert dist(pivot, hole) == pytest.approx(g.arm)
            assert dist(rack, end) == pytest.approx(g.rod)
            r = dist(pivot, rack)
            minimum = max(0, abs(g.arm-g.rod)-r, r-g.arm-g.rod)
            assert dist(hole, end) == pytest.approx(minimum, abs=1e-8)


def test_schema():
    assert Profile.model_json_schema() == json.loads((root/'docs/profile.schema.json').read_text())
    for fields in [dict(arm=-1),dict(low=0),dict(high=-5),dict(railMin=51),dict(offset=float('inf'))]:
        with pytest.raises(ValidationError):
            run(**fields)
    with pytest.raises(ValidationError):
        Profile.model_validate(example.model_dump() | {"units":"in"})


def test_files(tmp_path,monkeypatch):
    monkeypatch.setattr(server,"STORE",tmp_path)
    client = TestClient(server.app)
    data = json.loads((root/"profiles/Example.json").read_text())
    assert client.post('/api/sweep',json=data['A']).status_code==200
    assert client.post('/api/sweep',json={'arm':None}).status_code==422
    path = '/api/profiles/Trial'
    assert client.put(path,json=data).status_code==200
    loaded = client.get(path).json()
    assert loaded['profile']==data
    assert client.put(path,json=data).status_code==409
    data['B']['arm']=14
    assert client.put(path+'2',json=data).status_code==200
    assert client.get(path).json()==loaded
    file = tmp_path/'Trial.json'
    file.write_text(json.dumps(data))
    assert client.put(path,json=data,params={'expected':loaded['revision']}).status_code==409
    assert client.put(path,json=data,headers={'origin':'https://example.com'}).status_code==403
    assert file.read_text()==json.dumps(data)


def test_extended_travel_and_live_frames():
    drift = Profile.model_validate_json((root/"profiles/Drift.json").read_bytes())
    for setup in (drift.A, drift.B):
        rows = sweep(setup)
        assert len(rows) == 401
        assert all(row["status"] == "Clear" for row in rows)
        assert max(abs(w["angle"]) for w in rows[-1]["wheels"]) > 65
        wide = setup.model_copy(update={"low": -100, "high": 100})
        rows = sweep(wide)
        assert len(rows) == 2001
        for row in rows[::125]:
            assert sweep(wide, at=row["d"]) == [row]
        assert "error" in rows[0] and "error" in rows[-1]
    with pytest.raises(ValidationError):
        run(high=100.1)
    client = TestClient(server.app)
    assert client.post('/api/sweep?at=25', json=drift.A.model_dump()).status_code == 422
    assert client.post('/api/sweep?at=0', json=drift.A.model_dump()).json()[0]["d"] == 0


def test_shared_vehicle(tmp_path, monkeypatch):
    monkeypatch.setattr(server, "STORE", tmp_path)
    client = TestClient(server.app)
    path = "/api/profiles/Car"
    data = example.model_dump() | {"vehicle": {"wheelbase": 260, "spur": 80}}
    assert client.put(path, json=data).status_code == 200
    loaded = client.get(path).json()["profile"]
    assert loaded["vehicle"]["wheelbase"] == 260
    assert loaded["vehicle"]["spur"] == 80
    assert loaded["vehicle"]["parts"] == []
    assert loaded["vehicle"]["pinion"] == 18
    assert loaded["vehicle"]["mount"] == "right"
    assert loaded["vehicle"]["differential"] == "spool"
    assert loaded["vehicle"].get("rearClearance") is None
    assert loaded["vehicle"]["cameraFov"] == 100
    setup = dict(cameraPitch=-12, cameraYaw=50, cameraRoll=-3, cameraFov=90,
                 mount="bevel", motorTilt=90, gearClock=-40, differential="open",
                 clearance=5.5, rearClearance=7.25, frontSlot=2.1, rearSlot=3.4)
    assert client.put(path+"2", json=data | {"vehicle": setup}).status_code == 200
    saved = client.get(path+"2").json()["profile"]["vehicle"]
    assert setup.items() <= saved.items()
    assert loaded["A"] == data["A"] and loaded["B"] == data["B"]
    for invalid in ({"cameraPitch": 90}, {"cameraYaw": 181}, {"cameraRoll": -46}, {"cameraFov": 0},
                    {"rearClearance": 0}, {"frontSlot": 0}, {"rearSlot": 15},
                    {"wheelbase": 0}, {"pinion": 10.5}, {"mass": -1},
                    {"mount": "bad"}, {"motorCount": 3}, {"motorTilt": 181}, {"differential": "bad"},
                    {"parts": [{}]}, {"wall": 0}, {"paint": "invalid"}):
        res = client.put(path, json=data | {"vehicle": invalid})
        assert res.status_code == 422
    assert client.get(path).json()["profile"] == loaded


def test_workshop_references():
    from lab.model import Workshop

    root = dict(id="a", part="horn", x=0, y=0, z=2, roll=0, pitch=0, yaw=0)
    child = root | dict(id="b", part="bearing", parent="a", displacement=25)
    w = Workshop(placements=[root, child], corners={"FL": {"lower": 42}})
    assert w.suspension is True
    assert Workshop(suspension=False).suspension is False
    with pytest.raises(ValidationError):
        Workshop(suspension="false")
    assert w.placements[1].displacement == 25
    assert w.corners["FL"].lower == 42
    for invalid in ([child, root], [root, root], [root | {"part": "missing"}]):
        with pytest.raises(ValidationError):
            Workshop(placements=invalid)
    with pytest.raises(ValidationError):
        Workshop(corners={"FL": {"lower": 0}})


def test_kiosk_profile():
    data = example.model_dump() | {
        "vehicle": {"bodyStyle": "Formula 1", "kiosk": True, "cameraFeed": "battery"},
        "workshop": {"suspension": False},
    }
    saved = Profile.model_validate(data)
    assert Profile.model_validate_json(saved.model_dump_json()) == saved
    with pytest.raises(ValidationError, match="fixed hubs"):
        Profile.model_validate(data | {"workshop": {"suspension": True}})
    with pytest.raises(ValidationError, match="1:10"):
        Profile.model_validate(data | {"vehicle": {"kiosk": True, "modelScale": 24}})
