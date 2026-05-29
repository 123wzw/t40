import sys
import os
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import List, Optional, Tuple
import torch
import uuid

from .models import InstantNGP
from .services import TrainService, RenderService

app = FastAPI(title="NeRF Training API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = Path(__file__).parent.parent
DATA_DIR = BASE_DIR / "data"
MODELS_DIR = DATA_DIR / "models"
CHECKPOINTS_DIR = DATA_DIR / "checkpoints"

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
print(f"Using device: {device}")

train_service = TrainService(
    models_dir=str(MODELS_DIR),
    checkpoints_dir=str(CHECKPOINTS_DIR),
    device=device
)
render_service = RenderService(train_service, device=device)


class TrainStartRequest(BaseModel):
    imageIds: List[str]
    params: dict
    uploadDir: Optional[str] = None
    shapeType: str = "vase"


class RenderRequest(BaseModel):
    modelId: str
    camera: dict
    lights: Optional[List[dict]] = None


class CameraParams(BaseModel):
    position: Tuple[float, float, float]
    target: Tuple[float, float, float]
    fov: float
    width: int
    height: int


@app.get("/api/health")
async def health_check():
    return {"status": "ok", "device": str(device)}


@app.get("/api/models")
async def list_models():
    models = train_service.list_models()
    return {"success": True, "models": models}


@app.post("/api/train/start")
async def start_training(request: TrainStartRequest):
    task_id = train_service.create_task(
        image_ids=request.imageIds,
        params=request.params,
        upload_dir=request.uploadDir,
        shape_type=request.shapeType
    )
    success = train_service.start_training(task_id)
    if not success:
        raise HTTPException(status_code=400, detail="Failed to start training")
    return {"success": True, "taskId": task_id}


@app.get("/api/train/status/{task_id}")
async def get_training_status(task_id: str):
    status = train_service.get_task_status(task_id)
    if status is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return status


@app.post("/api/render")
async def render_image(request: RenderRequest):
    camera = request.camera
    result = render_service.render(
        model_id=request.modelId,
        camera_position=tuple(camera["position"]),
        camera_target=tuple(camera["target"]),
        fov=camera["fov"],
        width=camera["width"],
        height=camera["height"],
        return_depth=False,
        lights=request.lights
    )
    if result is None:
        raise HTTPException(status_code=404, detail="Model not found")
    return result


@app.get("/api/model/{model_id}/download")
async def download_model(model_id: str):
    model_path = train_service.get_model_path(model_id)
    if model_path is None:
        raise HTTPException(status_code=404, detail="Model not found")
    return FileResponse(
        path=model_path,
        filename=f"{model_id}.npz",
        media_type="application/octet-stream"
    )


@app.get("/api/model/{model_id}/preload")
async def preload_model(model_id: str):
    success = render_service.preload_model(model_id)
    return {"success": success}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
