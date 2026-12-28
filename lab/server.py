import hashlib
import os
import re
from pathlib import Path
from tempfile import NamedTemporaryFile
from threading import Lock

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .geometry import sweep
from .model import Layout, Profile

ROOT = Path(__file__).resolve().parents[1]
STORE = Path(os.environ.get("RC_PROFILES", ROOT / "profiles"))
STORE.mkdir(exist_ok=True)
NAME = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9 _-]{0,47}")
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"])
lock = Lock()


@app.middleware("http")
async def local_requests(request: Request, call_next):
    origin = request.headers.get("origin")
    if request.method in ("POST", "PUT") and (
        (origin and origin != f"{request.url.scheme}://{request.url.netloc}")
        or request.headers.get("content-type", "").split(";")[0] != "application/json"
    ):
        return JSONResponse({"detail": "Use the local app"}, status_code=403)
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    error = exc.errors()[0]
    return JSONResponse({"detail": f"{'.'.join(map(str,error['loc'][1:]))} {error['msg']}".strip()},
                        status_code=422)


@app.post("/api/sweep")
def calculate(layout: Layout, at: float | None = None):
    if at is not None and not layout.low <= at <= layout.high:
        raise HTTPException(422, "Rack travel outside the configured limits")
    return JSONResponse(sweep(layout, at))


def path_for(name):
    if not NAME.fullmatch(name) or name != name.strip():
        raise HTTPException(400, "Use 1–48 letters, numbers, spaces, underscores or hyphens")
    path = STORE / (name + ".json")
    if path.is_symlink():
        raise HTTPException(400, "Use a regular file")
    return path


def revision(content):
    return hashlib.sha256(content).hexdigest()


@app.get("/api/profiles")
def profiles():
    return sorted(p.stem for p in STORE.glob("*.json")
                  if NAME.fullmatch(p.stem) and p.is_file() and not p.is_symlink())


@app.get("/api/profiles/{name}")
def load(name: str):
    path = path_for(name)
    if not path.is_file():
        raise HTTPException(404, "Profile not found")
    content = path.read_bytes()
    try:
        profile = Profile.model_validate_json(content)
    except ValidationError as error:
        raise HTTPException(422, str(error))
    return {"profile": profile.model_dump(exclude_none=True), "revision": revision(content)}


@app.put("/api/profiles/{name}")
def save(name: str, profile: Profile, expected: str = ""):
    if name.lower() in {"example", "drift"}:
        raise HTTPException(409, f"{name} is read-only. Choose another name.")
    path = path_for(name)
    data = (profile.model_dump_json(indent=2, exclude_none=True) + "\n").encode()
    with lock:
        current = revision(path.read_bytes()) if path.exists() else ""
        if current != expected:
            raise HTTPException(409, "File changed or already exists. Reload it or save a copy under another name.")
        with NamedTemporaryFile(dir=STORE, delete=False) as tmp:
            tmp.write(data)
        os.replace(tmp.name, path)
    return {"revision": revision(data)}


app.mount("/", StaticFiles(directory=ROOT/"web"/"dist", html=True, check_dir=False))
