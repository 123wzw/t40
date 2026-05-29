import torch
import numpy as np
from typing import Tuple, Optional, List
from PIL import Image
import io
import base64

from ..models import VolumeRenderer, LightConfig
from .train_service import TrainService


def parse_light_config(lights_data: List[dict]) -> List[LightConfig]:
    lights = []
    for light in lights_data:
        lights.append(LightConfig(
            name=light.get('name', 'light'),
            position=tuple(light.get('position', [0.0, 0.0, 0.0])),
            color=light.get('color', '#ffffff'),
            intensity=light.get('intensity', 1.0),
            enabled=light.get('enabled', True),
        ))
    return lights


class RenderService:
    def __init__(self, train_service: TrainService, device: Optional[torch.device] = None):
        self.train_service = train_service
        self.device = device or torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.renderers: dict[str, VolumeRenderer] = {}

    def _get_renderer(self, model_id: str, lights: Optional[List[LightConfig]] = None) -> Optional[VolumeRenderer]:
        renderer_key = model_id
        if lights is not None:
            light_hash = hash(tuple((l.name, tuple(l.position.tolist()), l.color, l.intensity, l.enabled) for l in lights))
            renderer_key = f"{model_id}_{light_hash}"

        if renderer_key in self.renderers:
            if lights is not None:
                self.renderers[renderer_key].set_lights(lights)
            return self.renderers[renderer_key]

        model = self.train_service.get_model(model_id)
        if model is None:
            return None

        renderer = VolumeRenderer(
            model=model,
            num_samples=64,
            num_importance_samples=32,
            near=0.5,
            far=3.0,
            bounding_box=1.5,
            device=self.device,
            lights=lights,
            use_lambertian=True,
        )
        self.renderers[renderer_key] = renderer
        return renderer

    def render(
        self,
        model_id: str,
        camera_position: Tuple[float, float, float],
        camera_target: Tuple[float, float, float],
        fov: float,
        width: int,
        height: int,
        return_depth: bool = False,
        return_alpha: bool = True,
        alpha_threshold: float = 0.1,
        lights: Optional[List[dict]] = None,
    ) -> Optional[dict]:
        light_configs = parse_light_config(lights) if lights else None
        renderer = self._get_renderer(model_id, light_configs)
        if renderer is None:
            return None

        try:
            apply_lighting = lights is not None
            rgb_image, depth_image, alpha_image = renderer.render(
                height=height,
                width=width,
                fov=fov,
                camera_position=camera_position,
                camera_target=camera_target,
                return_all=True,
                apply_lighting=apply_lighting,
            )

            if alpha_image is not None:
                alpha_mask = (alpha_image > alpha_threshold).float()
                rgb_image = rgb_image * alpha_mask.unsqueeze(-1)

            rgb_np = (rgb_image.clamp(0.0, 1.0).cpu().numpy() * 255).astype(np.uint8)
            img = Image.fromarray(rgb_np)
            buffer = io.BytesIO()
            img.save(buffer, format='PNG')
            image_base64 = base64.b64encode(buffer.getvalue()).decode('utf-8')

            result = {
                "success": True,
                "imageData": image_base64,
                "width": width,
                "height": height,
            }

            if return_alpha and alpha_image is not None:
                alpha_np = (alpha_image.clamp(0.0, 1.0).cpu().numpy() * 255).astype(np.uint8)
                alpha_img = Image.fromarray(alpha_np)
                alpha_buffer = io.BytesIO()
                alpha_img.save(alpha_buffer, format='PNG')
                result["alphaData"] = base64.b64encode(alpha_buffer.getvalue()).decode('utf-8')

            if return_depth and depth_image is not None:
                depth_np = (depth_image.cpu().numpy() * 255).astype(np.uint8)
                depth_img = Image.fromarray(depth_np)
                depth_buffer = io.BytesIO()
                depth_img.save(depth_buffer, format='PNG')
                result["depthData"] = base64.b64encode(depth_buffer.getvalue()).decode('utf-8')

            return result
        except Exception as e:
            return {
                "success": False,
                "error": str(e),
            }

    def preload_model(self, model_id: str) -> bool:
        return self._get_renderer(model_id) is not None

    def clear_cache(self, model_id: Optional[str] = None) -> None:
        if model_id:
            if model_id in self.renderers:
                del self.renderers[model_id]
        else:
            self.renderers.clear()
