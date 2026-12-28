"""Check the static site's TypeScript solver against the local Python API."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from lab.geometry import sweep
from lab.model import Layout

ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.skipif(
    not shutil.which("node") or not (ROOT / "web/node_modules/vite").is_dir(),
    reason="Install the browser dependencies to compare the two solvers",
)
def test_pages_matches_python():
    layouts = [
        json.loads((ROOT / f"profiles/{name}.json").read_text())[setup]
        for name in ("Example", "Drift")
        for setup in ("A", "B")
    ]
    for patch in [
        dict(arm=12, rightX=39), dict(rightX=53), dict(railMin=45),
        dict(rod=10), dict(rack=60, rod=30), dict(rack=60, rod=20),
        dict(rack=60, rackY=0), dict(low=-2.37, high=4.95),
        dict(rod=27), dict(low=-100, high=100),
    ]:
        layouts.append(layouts[0] | patch)

    script = """
        import { createServer } from "vite";
        import { readFileSync } from "node:fs";
        const server = await createServer({
          server: { middlewareMode: true, hmr: false },
          appType: "custom",
          optimizeDeps: { noDiscovery: true }
        });
        try {
          const {browserSweep} = await server.ssrLoadModule("/src/browserGeometry.ts");
          const layouts = JSON.parse(readFileSync(0, "utf8"));
          console.log(JSON.stringify(layouts.map(g => browserSweep(g))));
        } finally {
          await server.close();
        }
    """
    result = subprocess.check_output(
        ["node", "--input-type=module", "-e", script],
        cwd=ROOT / "web", input=json.dumps(layouts), text=True,
    )
    for layout, rows in zip(layouts, json.loads(result), strict=True):
        for a, b in zip(sweep(Layout(**layout)), rows, strict=True):
            for key in ("d", "error", "status"):
                assert a.get(key) == b.get(key)
            assert a.get("gap") == pytest.approx(b.get("gap"), abs=1e-7)
            kind = "preview" if "error" in a else "wheels"
            for w, v in zip(a[kind], b[kind], strict=True):
                for key in ("angle", "centre", "hole", "rodEnd"):
                    assert w.get(key) == pytest.approx(v.get(key), abs=1e-7)
