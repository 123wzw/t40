import torch
import torch.nn.functional as F
import numpy as np
import os
import uuid
import json
import time
from typing import Dict, Optional, Tuple, List
from pathlib import Path
import threading

from ..models import InstantNGP, VolumeRenderer
from .synthetic_data import generate_training_data


class TrainTask:
    def __init__(
        self,
        task_id: str,
        params: Dict,
        image_dir: Optional[str] = None,
        shape_type: str = "vase",
    ):
        self.task_id = task_id
        self.params = params
        self.image_dir = image_dir
        self.shape_type = shape_type
        self.status = "pending"
        self.current_iteration = 0
        self.max_iterations = params.get("maxIterations", 500)
        self.loss = float("inf")
        self.mask_loss_val = 0.0
        self.rgb_loss_val = 0.0
        self.model_id: Optional[str] = None
        self.error: Optional[str] = None
        self.loss_history: List[float] = []
        self.created_at = time.time()
        self.updated_at = time.time()
        self.thread: Optional[threading.Thread] = None
        self.stop_flag = False


class TrainService:
    def __init__(
        self,
        models_dir: str,
        checkpoints_dir: str,
        device: Optional[torch.device] = None,
    ):
        self.models_dir = Path(models_dir)
        self.checkpoints_dir = Path(checkpoints_dir)
        self.models_dir.mkdir(parents=True, exist_ok=True)
        self.checkpoints_dir.mkdir(parents=True, exist_ok=True)

        self.device = device or torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.tasks: Dict[str, TrainTask] = {}
        self.models_cache: Dict[str, InstantNGP] = {}

    def create_task(
        self,
        image_ids: List[str],
        params: Dict,
        upload_dir: Optional[str] = None,
        shape_type: str = "vase",
    ) -> str:
        task_id = str(uuid.uuid4())
        task = TrainTask(task_id, params, upload_dir, shape_type)
        self.tasks[task_id] = task
        return task_id

    def start_training(self, task_id: str) -> bool:
        task = self.tasks.get(task_id)
        if not task or task.status != "pending":
            return False

        task.status = "training"
        task.thread = threading.Thread(target=self._train_loop, args=(task_id,))
        task.thread.daemon = True
        task.thread.start()
        return True

    def get_task_status(self, task_id: str) -> Optional[Dict]:
        task = self.tasks.get(task_id)
        if not task:
            return None

        return {
            "taskId": task.task_id,
            "status": task.status,
            "progress": (task.current_iteration / task.max_iterations) * 100,
            "currentIteration": task.current_iteration,
            "maxIterations": task.max_iterations,
            "loss": task.loss,
            "modelId": task.model_id,
            "error": task.error,
            "lossHistory": task.loss_history[-50:],
        }

    def _train_loop(self, task_id: str) -> None:
        task = self.tasks[task_id]
        try:
            task.status = "training"
            task.updated_at = time.time()

            model = InstantNGP(
                num_levels=16,
                min_res=16,
                max_res=512,
                num_entries=2**14,
                feature_dim=2,
                hidden_dim=64,
                num_layers=3,
                bounding_box=1.5,
            ).to(self.device)

            renderer = VolumeRenderer(
                model=model,
                num_samples=64,
                num_importance_samples=32,
                near=0.5,
                far=3.0,
                bounding_box=1.5,
                device=self.device,
            )

            num_views = min(20, task.params.get("numViews", 20))
            resolution = task.params.get("resolution", 128)
            images, masks, poses = generate_training_data(
                num_views=num_views,
                height=resolution,
                width=resolution,
                fov=50.0,
                shape_type=task.shape_type,
                device=self.device,
            )

            mask_loss_weight = task.params.get("maskLossWeight", 0.5)
            edge_smooth_weight = task.params.get("edgeSmoothWeight", 0.1)

            optimizer = torch.optim.Adam(model.parameters(), lr=task.params.get("learningRate", 1e-2))
            scheduler = torch.optim.lr_scheduler.ExponentialLR(optimizer, gamma=0.995)

            batch_size = task.params.get("batchSize", 1024)

            all_rays = []
            all_pixels = []
            all_masks = []

            for idx, (camera_pos, camera_target) in enumerate(poses):
                image = images[idx]
                mask = masks[idx]
                height, width = image.shape[:2]

                forward = F.normalize(camera_target - camera_pos, dim=-1)
                right = F.normalize(torch.cross(forward, torch.tensor([0.0, 1.0, 0.0], device=self.device)), dim=-1)
                up = F.normalize(torch.cross(right, forward), dim=-1)

                aspect_ratio = width / height
                fov_rad = torch.deg2rad(torch.tensor(50.0, device=self.device))
                fov_y = fov_rad
                fov_x = 2 * torch.atan(torch.tan(fov_y / 2) * aspect_ratio)

                i_coords, j_coords = torch.meshgrid(
                    torch.linspace(-1, 1, width, device=self.device),
                    torch.linspace(-1, 1, height, device=self.device),
                    indexing='ij'
                )
                i_coords = i_coords.t().reshape(-1)
                j_coords = -j_coords.t().reshape(-1)

                directions = (
                    i_coords.unsqueeze(-1) * right.unsqueeze(0) * torch.tan(fov_x / 2) +
                    j_coords.unsqueeze(-1) * up.unsqueeze(0) * torch.tan(fov_y / 2) +
                    forward.unsqueeze(0)
                )
                directions = F.normalize(directions, dim=-1)
                origins = camera_pos.unsqueeze(0).expand(directions.shape[0], -1)

                pixels = image.reshape(-1, 3)
                pixel_masks = mask.reshape(-1)

                all_rays.append(torch.cat([origins, directions], dim=-1))
                all_pixels.append(pixels)
                all_masks.append(pixel_masks)

            all_rays = torch.cat(all_rays, dim=0)
            all_pixels = torch.cat(all_pixels, dim=0)
            all_masks = torch.cat(all_masks, dim=0)

            num_rays = all_rays.shape[0]
            indices = torch.randperm(num_rays, device=self.device)

            for iteration in range(task.max_iterations):
                if task.stop_flag:
                    break

                batch_idx = indices[iteration % (num_rays // batch_size) * batch_size :
                                   (iteration % (num_rays // batch_size) + 1) * batch_size]

                if batch_idx.shape[0] < batch_size:
                    indices = torch.randperm(num_rays, device=self.device)
                    batch_idx = indices[:batch_size]

                batch_rays = all_rays[batch_idx]
                batch_pixels = all_pixels[batch_idx]
                batch_masks = all_masks[batch_idx]

                origins = batch_rays[:, :3]
                directions = batch_rays[:, 3:]

                optimizer.zero_grad()

                rgb_pred, weights, acc_map = renderer.render_rays_for_training(
                    origins, directions, num_samples=64
                )

                rgb_loss = F.mse_loss(rgb_pred, batch_pixels)

                bg_mask = (1.0 - batch_masks)
                mask_loss = F.mse_loss(acc_map * bg_mask, torch.zeros_like(acc_map))

                fg_mask = batch_masks
                fg_alpha_loss = F.mse_loss(acc_map * fg_mask, torch.ones_like(acc_map))

                mask_loss_total = mask_loss + 0.5 * fg_alpha_loss

                alpha_2d = acc_map.reshape(-1, 1)
                dx = alpha_2d[1:, :] - alpha_2d[:-1, :]
                edge_smooth_loss = (dx ** 2).mean()

                loss = rgb_loss + mask_loss_weight * mask_loss_total + edge_smooth_weight * edge_smooth_loss

                loss.backward()
                optimizer.step()

                if iteration % 20 == 0:
                    scheduler.step()

                task.current_iteration = iteration + 1
                task.loss = loss.item()
                task.rgb_loss_val = rgb_loss.item()
                task.mask_loss_val = mask_loss_total.item()
                task.loss_history.append(loss.item())
                task.updated_at = time.time()

                if iteration % 100 == 0 and iteration > 0:
                    model_id = str(uuid.uuid4())
                    checkpoint_path = self.checkpoints_dir / f"{task_id}_{iteration}.npz"
                    model.save_weights(str(checkpoint_path), {"iteration": iteration, "loss": task.loss})

            model_id = str(uuid.uuid4())
            model_path = self.models_dir / f"{model_id}.npz"
            meta_info = {
                "shape_type": task.shape_type,
                "iterations_trained": task.current_iteration,
                "final_loss": task.loss,
                "resolution": resolution,
                "bounding_box": 1.5,
                "created_at": time.time(),
            }
            model.save_weights(str(model_path), meta_info)

            self.models_cache[model_id] = model

            task.model_id = model_id
            task.status = "completed"
            task.updated_at = time.time()

        except Exception as e:
            task.status = "error"
            task.error = str(e)
            task.updated_at = time.time()

    def get_model(self, model_id: str) -> Optional[InstantNGP]:
        if model_id in self.models_cache:
            return self.models_cache[model_id]

        model_path = self.models_dir / f"{model_id}.npz"
        if not model_path.exists():
            return None

        model = InstantNGP().to(self.device)
        model.load_weights(str(model_path))
        self.models_cache[model_id] = model
        return model

    def get_model_path(self, model_id: str) -> Optional[str]:
        model_path = self.models_dir / f"{model_id}.npz"
        if model_path.exists():
            return str(model_path)
        return None

    def list_models(self) -> List[Dict]:
        models = []
        for npz_file in self.models_dir.glob("*.npz"):
            model_id = npz_file.stem
            meta_info = {}
            try:
                data = np.load(npz_file, allow_pickle=True)
                if "meta_info" in data.files:
                    meta_info = eval(data["meta_info"][0])
            except:
                pass

            models.append({
                "modelId": model_id,
                "name": meta_info.get("shape_type", "Unknown"),
                "iterationsTrained": meta_info.get("iterations_trained", 0),
                "finalLoss": meta_info.get("final_loss", 0),
                "createdAt": meta_info.get("created_at", 0),
            })
        return models
