from __future__ import annotations

import json
from ipaddress import ip_address, ip_network
from datetime import datetime, timezone
import shutil
import subprocess
import uuid
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ValidationError

try:
    from .generation_index import (
        index_generation_run,
        init_generation_index,
        next_project_generation_index,
        query_generation_history,
    )
except ImportError:
    from generation_index import (
        index_generation_run,
        init_generation_index,
        next_project_generation_index,
        query_generation_history,
    )

AUDIO_EXTENSIONS = {".wav", ".mp3", ".flac", ".ogg", ".m4a"}
MODEL_EXTENSIONS = {".gguf", ".bin"}


class ModelDirs(BaseModel):
    llm_models_dir: Path
    text_encoder_models_dir: Path
    diffusion_models_dir: Path
    autoencoder_models_dir: Path


class AppConfig(BaseModel):
    model_dirs: ModelDirs
    artifacts_dir: Path
    saved_audio_dir: Path
    llm_completion_bin: Path
    dit_vae_bin: Path
    port: int
    allowed_ip_ranges: list[str]


class FileModelDirs(BaseModel):
    llm_models_dir: str
    text_encoder_models_dir: str
    diffusion_models_dir: str
    autoencoder_models_dir: str


class FileAppConfig(BaseModel):
    model_dirs: FileModelDirs
    artifacts_dir: str
    saved_audio_dir: str | None = None
    llm_completion_bin: str
    dit_vae_bin: str
    port: int
    allowed_ip_ranges: list[str]


class RewriteResponse(BaseModel):
    model_name: str
    output_json: dict[str, Any]
    artifact_url: str


class AudioResponse(BaseModel):
    text_encoder_model_name: str
    diffusion_model_name: str
    autoencoder_model_name: str
    project_name: str | None
    project_generation_index: int | None
    run_id: str
    metadata_url: str
    files: list[str]


app = FastAPI(title="SteppyWeb API", version="0.4.0")

repo_root = Path(__file__).resolve().parents[2]
config_path = repo_root / "SteppyWeb" / "app_config.json"


def resolve_path(base_dir: Path, value: str) -> Path:
    raw = Path(value).expanduser()
    return raw.resolve() if raw.is_absolute() else (base_dir / raw).resolve()


def load_config(path: Path) -> AppConfig:
    if not path.exists() or not path.is_file():
        raise RuntimeError(f"Config file not found: {path}")

    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"Invalid JSON in config file {path}: {exc}") from exc

    try:
        parsed = FileAppConfig.model_validate(payload)
    except ValidationError as exc:
        raise RuntimeError(f"Invalid config structure in {path}: {exc}") from exc

    base_dir = path.parent
    saved_audio_dir_raw = parsed.saved_audio_dir or f"{parsed.artifacts_dir.rstrip('/')}/generated"
    return AppConfig(
        model_dirs=ModelDirs(
            llm_models_dir=resolve_path(base_dir, parsed.model_dirs.llm_models_dir),
            text_encoder_models_dir=resolve_path(base_dir, parsed.model_dirs.text_encoder_models_dir),
            diffusion_models_dir=resolve_path(base_dir, parsed.model_dirs.diffusion_models_dir),
            autoencoder_models_dir=resolve_path(base_dir, parsed.model_dirs.autoencoder_models_dir),
        ),
        artifacts_dir=resolve_path(base_dir, parsed.artifacts_dir),
        saved_audio_dir=resolve_path(base_dir, saved_audio_dir_raw),
        llm_completion_bin=resolve_path(base_dir, parsed.llm_completion_bin),
        dit_vae_bin=resolve_path(base_dir, parsed.dit_vae_bin),
        port=parsed.port,
        allowed_ip_ranges=parsed.allowed_ip_ranges,
    )


def parse_allowed_networks(cidr_ranges: list[str]) -> list[Any]:
    if not cidr_ranges:
        raise RuntimeError("Config requires non-empty allowed_ip_ranges")
    networks: list[Any] = []
    for cidr in cidr_ranges:
        try:
            networks.append(ip_network(cidr, strict=False))
        except ValueError as exc:
            raise RuntimeError(f"Invalid CIDR in allowed_ip_ranges: {cidr}") from exc
    return networks


def list_models_in_dir(directory: Path) -> list[Path]:
    if not directory.exists() or not directory.is_dir():
        return []
    return sorted(
        [
            path
            for path in directory.rglob("*")
            if path.is_file() and path.suffix.lower() in MODEL_EXTENSIONS and not path.name.startswith(".")
        ],
        key=lambda p: p.name.lower(),
    )


def resolve_model_path(model_name: str, model_type: str) -> Path:
    candidates = {
        "llm": list_models_in_dir(config.model_dirs.llm_models_dir),
        "text_encoder": list_models_in_dir(config.model_dirs.text_encoder_models_dir),
        "diffusion": list_models_in_dir(config.model_dirs.diffusion_models_dir),
        "autoencoder": list_models_in_dir(config.model_dirs.autoencoder_models_dir),
    }.get(model_type, [])

    matches = [path for path in candidates if path.name == model_name]
    if not matches:
        raise HTTPException(status_code=404, detail=f"Model '{model_name}' not found in {model_type} directory")
    if len(matches) > 1:
        raise HTTPException(
            status_code=400,
            detail={
                "message": f"Ambiguous model name '{model_name}' in {model_type} directory",
                "matches": [str(path) for path in matches],
            },
        )
    return matches[0]


def pick_default_model_path(model_type: str) -> Path:
    candidates = {
        "llm": list_models_in_dir(config.model_dirs.llm_models_dir),
        "text_encoder": list_models_in_dir(config.model_dirs.text_encoder_models_dir),
        "diffusion": list_models_in_dir(config.model_dirs.diffusion_models_dir),
        "autoencoder": list_models_in_dir(config.model_dirs.autoencoder_models_dir),
    }.get(model_type, [])

    if not candidates:
        raise HTTPException(
            status_code=400,
            detail=(
                f"No models found in {model_type} directory. "
                "Use GET /models and update SteppyWeb/app_config.json."
            ),
        )
    return candidates[0]


def save_upload_to_path(upload: UploadFile, dest: Path) -> None:
    content = upload.file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    dest.write_bytes(content)


def run_command(command: list[str], cwd: Path) -> None:
    try:
        subprocess.run(command, text=True, capture_output=True, check=True, cwd=str(cwd))
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Binary not found: {command[0]}. Build acestep.cpp first or set config path.",
        ) from exc
    except subprocess.CalledProcessError as exc:
        raise HTTPException(
            status_code=500,
            detail={
                "message": "acestep command failed",
                "command": command,
                "stdout": exc.stdout,
                "stderr": exc.stderr,
                "returncode": exc.returncode,
            },
        ) from exc


def parse_json_file(path: Path) -> dict[str, Any]:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=500, detail=f"Output is not valid JSON: {exc}") from exc


def parse_json_text(raw: str, field_name: str) -> dict[str, Any]:
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail=f"{field_name} is not valid JSON: {exc}") from exc
    if not isinstance(parsed, dict):
        raise HTTPException(status_code=400, detail=f"{field_name} must decode to a JSON object")
    return parsed


config = load_config(config_path)
allowed_networks = parse_allowed_networks(config.allowed_ip_ranges)
config.artifacts_dir.mkdir(parents=True, exist_ok=True)
config.saved_audio_dir.mkdir(parents=True, exist_ok=True)
index_path = repo_root / "SteppyWeb" / "index.html"
index_js_path = repo_root / "SteppyWeb" / "index.js"
index_css_path = repo_root / "SteppyWeb" / "index.css"

app.mount("/artifacts", StaticFiles(directory=str(config.artifacts_dir)), name="artifacts")
app.mount("/saved-audio", StaticFiles(directory=str(config.saved_audio_dir)), name="saved-audio")


def month_bucket(dt: datetime) -> str:
    return dt.strftime("%Y%m")

init_generation_index(config.artifacts_dir, config.saved_audio_dir)


def parse_request_payload(path: Path) -> dict[str, Any] | None:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return None


def normalize_optional_text(value: str | None) -> str | None:
    if value is None:
        return None
    trimmed = value.strip()
    return trimmed or None


def ordinal_suffix(day: int) -> str:
    if 11 <= day <= 13:
        return "th"
    if day % 10 == 1:
        return "st"
    if day % 10 == 2:
        return "nd"
    if day % 10 == 3:
        return "rd"
    return "th"


def spoken_date_label(dt: datetime) -> str:
    month = dt.strftime("%b")
    day = dt.day
    return f"{month} {day}{ordinal_suffix(day)} {dt.year}"


def bucketed_dir(base: Path, dt: datetime) -> Path:
    return base / month_bucket(dt)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.middleware("http")
async def enforce_allowed_ips(request: Request, call_next):
    client_host = request.client.host if request.client else None
    if not client_host:
        return JSONResponse(status_code=403, content={"detail": "Client IP unavailable"})

    try:
        client_ip = ip_address(client_host)
    except ValueError:
        return JSONResponse(status_code=403, content={"detail": f"Invalid client IP: {client_host}"})

    if not any(client_ip in network for network in allowed_networks):
        return JSONResponse(
            status_code=403,
            content={"detail": f"IP not allowed: {client_host}"},
        )

    return await call_next(request)


@app.get("/config")
def get_config() -> dict[str, Any]:
    return {
        "config_path": str(config_path),
        "model_dirs": {
            "llm_models_dir": str(config.model_dirs.llm_models_dir),
            "text_encoder_models_dir": str(config.model_dirs.text_encoder_models_dir),
            "diffusion_models_dir": str(config.model_dirs.diffusion_models_dir),
            "autoencoder_models_dir": str(config.model_dirs.autoencoder_models_dir),
        },
        "artifacts_dir": str(config.artifacts_dir),
        "saved_audio_dir": str(config.saved_audio_dir),
        "llm_completion_bin": str(config.llm_completion_bin),
        "dit_vae_bin": str(config.dit_vae_bin),
        "port": config.port,
        "allowed_ip_ranges": config.allowed_ip_ranges,
    }


@app.get("/models")
def get_models() -> dict[str, Any]:
    llm_models = list_models_in_dir(config.model_dirs.llm_models_dir)
    text_encoder_models = list_models_in_dir(config.model_dirs.text_encoder_models_dir)
    diffusion_models = list_models_in_dir(config.model_dirs.diffusion_models_dir)
    autoencoder_models = list_models_in_dir(config.model_dirs.autoencoder_models_dir)

    return {
        "model_dirs": {
            "llm_models_dir": str(config.model_dirs.llm_models_dir),
            "text_encoder_models_dir": str(config.model_dirs.text_encoder_models_dir),
            "diffusion_models_dir": str(config.model_dirs.diffusion_models_dir),
            "autoencoder_models_dir": str(config.model_dirs.autoencoder_models_dir),
        },
        "models": {
            "llm": [path.name for path in llm_models],
            "text_encoder": [path.name for path in text_encoder_models],
            "diffusion": [path.name for path in diffusion_models],
            "autoencoder": [path.name for path in autoencoder_models],
        },
        "defaults": {
            "llm": llm_models[0].name if llm_models else None,
            "text_encoder": text_encoder_models[0].name if text_encoder_models else None,
            "diffusion": diffusion_models[0].name if diffusion_models else None,
            "autoencoder": autoencoder_models[0].name if autoencoder_models else None,
        },
    }


@app.post("/rewrite-json", response_model=RewriteResponse)
def rewrite_json(
    llm_model_name: str | None = Form(None),
    input_file: UploadFile = File(...),
) -> RewriteResponse:
    if llm_model_name:
        llm_model_path = resolve_model_path(llm_model_name, model_type="llm")
        selected_llm_model_name = llm_model_name
    else:
        llm_model_path = pick_default_model_path("llm")
        selected_llm_model_name = llm_model_path.name

    if not input_file.filename.lower().endswith(".json"):
        raise HTTPException(status_code=400, detail="input_file must be a .json file")

    job_id = str(uuid.uuid4())
    now_utc = datetime.now(timezone.utc)
    bucket = month_bucket(now_utc)
    job_dir = bucketed_dir(config.saved_audio_dir, now_utc) / job_id
    job_dir.mkdir(parents=True, exist_ok=True)

    input_json_path = job_dir / "request.json"
    output_json_path = job_dir / "request0.json"
    save_upload_to_path(input_file, input_json_path)

    command = [
        str(config.llm_completion_bin),
        "--request",
        str(input_json_path),
        "--model",
        str(llm_model_path),
    ]
    run_command(command, cwd=job_dir)

    if not output_json_path.exists():
        fallback = job_dir / f"{input_json_path.stem}0.json"
        if fallback.exists():
            output_json_path = fallback
        else:
            raise HTTPException(
                status_code=500,
                detail=f"llm completion command finished but no output JSON found in {job_dir}",
            )

    return RewriteResponse(
        model_name=selected_llm_model_name,
        output_json=parse_json_file(output_json_path),
        artifact_url=f"/artifacts/generated/{bucket}/{job_id}/{output_json_path.name}",
    )


@app.post("/generate-audio")
def generate_audio(
    text_encoder_model_name: str | None = Form(None),
    diffusion_model_name: str | None = Form(None),
    autoencoder_model_name: str | None = Form(None),
    project_name: str | None = Form(None),
    ui_state_json: str | None = Form(None),
    input_file: UploadFile = File(...),
    batch: int = Form(1),
    response_mode: str = Form("urls"),
):
    if text_encoder_model_name:
        text_encoder_model_path = resolve_model_path(text_encoder_model_name, model_type="text_encoder")
        selected_text_encoder_model_name = text_encoder_model_name
    else:
        text_encoder_model_path = pick_default_model_path("text_encoder")
        selected_text_encoder_model_name = text_encoder_model_path.name

    if diffusion_model_name:
        diffusion_model_path = resolve_model_path(diffusion_model_name, model_type="diffusion")
        selected_diffusion_model_name = diffusion_model_name
    else:
        diffusion_model_path = pick_default_model_path("diffusion")
        selected_diffusion_model_name = diffusion_model_path.name

    if autoencoder_model_name:
        autoencoder_model_path = resolve_model_path(autoencoder_model_name, model_type="autoencoder")
        selected_autoencoder_model_name = autoencoder_model_name
    else:
        autoencoder_model_path = pick_default_model_path("autoencoder")
        selected_autoencoder_model_name = autoencoder_model_path.name

    if not input_file.filename.lower().endswith(".json"):
        raise HTTPException(status_code=400, detail="input_file must be a .json file")

    if response_mode not in {"urls", "file"}:
        raise HTTPException(status_code=400, detail="response_mode must be 'urls' or 'file'")

    if batch < 1 or batch > 100:
        raise HTTPException(status_code=400, detail="batch must be between 1 and 100")

    cleaned_project_name = normalize_optional_text(project_name)
    if cleaned_project_name is None:
        cleaned_project_name = spoken_date_label(datetime.now())
    project_generation_index = next_project_generation_index(config.artifacts_dir, cleaned_project_name)
    parsed_ui_state = parse_json_text(ui_state_json, "ui_state_json") if ui_state_json is not None else None

    job_id = str(uuid.uuid4())
    now_utc = datetime.now(timezone.utc)
    bucket = month_bucket(now_utc)
    job_dir = bucketed_dir(config.saved_audio_dir, now_utc) / job_id
    job_dir.mkdir(parents=True, exist_ok=True)

    input_json_path = job_dir / "request0.json"
    save_upload_to_path(input_file, input_json_path)

    command = [
        str(config.dit_vae_bin),
        "--request",
        str(input_json_path),
        "--text-encoder",
        str(text_encoder_model_path),
        "--dit",
        str(diffusion_model_path),
        "--vae",
        str(autoencoder_model_path),
        "--batch",
        str(batch),
    ]
    run_command(command, cwd=job_dir)

    audio_files = sorted(
        [
            path
            for path in job_dir.iterdir()
            if path.is_file() and path.suffix.lower() in AUDIO_EXTENSIONS
        ]
    )

    if not audio_files:
        raise HTTPException(
            status_code=500,
            detail=f"audio generation command finished but no audio files found in {job_dir}",
        )

    run_id = f"{now_utc.strftime('%Y%m%dT%H%M%SZ')}_{job_id[:8]}"
    saved_run_dir = bucketed_dir(config.saved_audio_dir, now_utc) / run_id
    saved_run_dir.mkdir(parents=True, exist_ok=True)

    saved_request_path = saved_run_dir / "request0.json"
    shutil.copy2(input_json_path, saved_request_path)

    saved_files: list[Path] = []
    file_records: list[dict[str, Any]] = []
    for generated_path in audio_files:
        saved_path = saved_run_dir / generated_path.name
        shutil.copy2(generated_path, saved_path)
        saved_files.append(saved_path)
        file_records.append(
            {
                "filename": saved_path.name,
                "url": f"/saved-audio/{bucket}/{run_id}/{saved_path.name}",
                "size_bytes": saved_path.stat().st_size,
            }
        )

    metadata_payload = {
        "run_id": run_id,
        "job_id": job_id,
        "created_at": now_utc.isoformat(),
        "project_name": cleaned_project_name,
        "project_generation_index": project_generation_index,
        "models": {
            "text_encoder": selected_text_encoder_model_name,
            "diffusion": selected_diffusion_model_name,
            "autoencoder": selected_autoencoder_model_name,
        },
        "batch": batch,
        "response_mode": response_mode,
        "request_payload": parse_request_payload(saved_request_path),
        "ui_state": parsed_ui_state,
        "files": file_records,
    }
    metadata_path = saved_run_dir / "metadata.json"
    metadata_path.write_text(json.dumps(metadata_payload, indent=2), encoding="utf-8")
    index_generation_run(config.artifacts_dir, config.saved_audio_dir, metadata_payload, metadata_path)

    if response_mode == "file":
        if len(saved_files) != 1:
            raise HTTPException(
                status_code=400,
                detail=f"response_mode=file requires exactly one audio output, got {len(saved_files)}",
            )
        return FileResponse(
            path=str(saved_files[0]),
            media_type="application/octet-stream",
            filename=saved_files[0].name,
        )

    urls = [record["url"] for record in file_records]
    return AudioResponse(
        text_encoder_model_name=selected_text_encoder_model_name,
        diffusion_model_name=selected_diffusion_model_name,
        autoencoder_model_name=selected_autoencoder_model_name,
        project_name=cleaned_project_name,
        project_generation_index=project_generation_index,
        run_id=run_id,
        metadata_url=f"/saved-audio/{bucket}/{run_id}/metadata.json",
        files=urls,
    )


@app.get("/generation-history")
def generation_history(
    search: str = "",
    limit: int = 50,
) -> dict[str, Any]:
    if limit < 1 or limit > 500:
        raise HTTPException(status_code=400, detail="limit must be between 1 and 500")

    items, total_matches = query_generation_history(config.artifacts_dir, search, limit)

    return {
        "count": len(items),
        "total_matches": total_matches,
        "items": items,
    }


@app.get("/binaries")
def binaries_status() -> dict[str, Any]:
    return {
        "llm_completion_bin": str(config.llm_completion_bin),
        "llm_completion_exists": config.llm_completion_bin.exists(),
        "dit_vae_bin": str(config.dit_vae_bin),
        "dit_vae_exists": config.dit_vae_bin.exists(),
    }


@app.get("/")
@app.get("/index.html")
def index() -> FileResponse:
    if not index_path.exists():
        raise HTTPException(status_code=404, detail=f"Missing UI file: {index_path}")
    return FileResponse(str(index_path), media_type="text/html")


@app.get("/index.js")
def index_js() -> FileResponse:
    if not index_js_path.exists():
        raise HTTPException(status_code=404, detail=f"Missing UI file: {index_js_path}")
    return FileResponse(str(index_js_path), media_type="application/javascript")


@app.get("/index.css")
def index_css() -> FileResponse:
    if not index_css_path.exists():
        raise HTTPException(status_code=404, detail=f"Missing UI file: {index_css_path}")
    return FileResponse(str(index_css_path), media_type="text/css")
