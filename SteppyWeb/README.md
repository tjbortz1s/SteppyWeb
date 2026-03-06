# SteppyWeb Python REST API

Simple FastAPI wrapper around local `acestep.cpp` binaries.

This API implements:
1. List models from 4 explicit model folders.
2. Upload JSON and get rewritten JSON from the LLM completion binary.
3. Upload JSON and get audio outputs from diffusion+autoencoder binary.

No filename inference/classification is used.
Model selection is by model filename inside the configured folder for that model type.

## Configuration file

The app loads configuration from:

- `SteppyWeb/app_config.json`

A starter file is provided at that path.
Required config keys include `port` and `allowed_ip_ranges` (CIDR list).

## Model folder types

- `llm_models_dir`
- `text_encoder_models_dir`
- `diffusion_models_dir`
- `autoencoder_models_dir`

You can point all four to the same directory, or separate them.

## Requirements

- Python 3.10+
- `acestep.cpp` cloned locally (`./acestep.cpp`)
- Built binaries:
  - `./acestep.cpp/build/ace-qwen3`
  - `./acestep.cpp/build/dit-vae`

## Install

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## Run

```bash
uvicorn SteppyWeb.src.main:app --reload --port 14987
```

Or use the included launcher:

```bash
./SteppyWeb/run_app.sh
```

## Endpoints

- `GET /health`
- `GET /` and `GET /index.html` (single-page UI)
- `GET /config`
- `GET /binaries`
- `GET /models`
- `POST /rewrite-json`
- `POST /generate-audio`
- `GET /generation-history`
- `GET /artifacts/generated/{yyyymm}/{job_id}/{filename}`
- `GET /saved-audio/{yyyymm}/{run_id}/{filename}`

## API examples

### 1) List configured models

```bash
curl http://localhost:14987/models
```

Or open the built-in UI:

```bash
http://localhost:14987/index.html
```

### 2) Rewrite JSON

```bash
curl -X POST http://localhost:14987/rewrite-json \
  -F "llm_model_name=your-llm.gguf" \
  -F "input_file=@acestep.cpp/examples/simple.json"
```

`llm_model_name` is optional; if omitted, first file in `llm_models_dir` is used.

### 3) Generate audio

```bash
curl -X POST http://localhost:14987/generate-audio \
  -F "text_encoder_model_name=your-text-encoder.gguf" \
  -F "diffusion_model_name=your-diffusion.gguf" \
  -F "autoencoder_model_name=your-autoencoder.gguf" \
  -F "input_file=@request0.json"
```

All three model names are optional; if omitted, first file in each folder is used.

## Notes

- `artifacts_dir` stores the SQLite generation index at `generation_index.sqlite3` and generated run trees under `generated/`.
- `saved_audio_dir` should point to `artifacts/generated` and is served by `/saved-audio/...` (bucketed by `yyyymm`).
- `POST /generate-audio` accepts optional `project_name`; metadata stores an automatic `project_generation_index` for each project.
- `GET /generation-history` supports `search` and `limit` query params and returns most recent runs first (use `limit=50` for default UI behavior).
- Binaries write outputs next to the request file; this API places request files inside per-job artifacts folders so outputs are captured there.
- Paths in `SteppyWeb/app_config.json` may be absolute or relative; relative paths are resolved from the config file directory.
- Access is restricted by `allowed_ip_ranges` in config.
- `run_app.sh` binds to `0.0.0.0` so hosts in allowed local ranges can connect.
