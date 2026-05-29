import torch
import torch.nn.functional as F
import math
from typing import Tuple, List
import numpy as np


def generate_artifact_shape(
    points: torch.Tensor,
    shape_type: str = "vase"
) -> Tuple[torch.Tensor, torch.Tensor]:
    x = points[:, 0]
    y = points[:, 1]
    z = points[:, 2]

    if shape_type == "vase":
        r = torch.sqrt(x ** 2 + z ** 2)
        height = y + 0.8
        profile = 0.3 + 0.2 * torch.sin(height * math.pi * 1.5) * torch.exp(-height * 0.5)
        profile = torch.clamp(profile, 0.0, 0.8)
        mask = (r < profile) & (y > -0.8) & (y < 0.8)
        thickness = 0.05
        mask_outer = r < profile
        mask_inner = r < (profile - thickness)
        sigma = torch.where(mask_outer & ~mask_inner, 30.0, 0.0)
        sigma = torch.where(mask_inner & (y < 0.6), 5.0, sigma)
        color = torch.zeros_like(points)
        color[:, 0] = 0.8 + 0.1 * torch.sin(x * 10)
        color[:, 1] = 0.6 + 0.1 * torch.cos(z * 10)
        color[:, 2] = 0.4 + 0.05 * torch.sin(y * 15)
        color = torch.where(sigma.unsqueeze(-1) > 1.0, color, torch.zeros_like(color))

    elif shape_type == "buddha":
        r = torch.sqrt(x ** 2 + z ** 2)
        body_mask = (r < 0.3) & (y > -0.3) & (y < 0.3)
        head_mask = (r < 0.2) & (y > 0.3) & (y < 0.6)
        ushnisha_mask = (r < 0.08) & (y > 0.6) & (y < 0.75)
        mask = body_mask | head_mask | ushnisha_mask
        sigma = torch.where(mask, 50.0, 0.0)
        color = torch.zeros_like(points)
        base_color = torch.tensor([0.95, 0.85, 0.65], device=points.device)
        color[:, 0] = base_color[0] + 0.05 * torch.sin(x * 20)
        color[:, 1] = base_color[1] + 0.05 * torch.cos(z * 20)
        color[:, 2] = base_color[2] + 0.05 * torch.sin(y * 25)
        color = torch.where(sigma.unsqueeze(-1) > 1.0, color, torch.zeros_like(color))

    elif shape_type == "pot":
        r = torch.sqrt(x ** 2 + z ** 2)
        height = y + 0.6
        body_radius = 0.35 + 0.15 * torch.sin(height * math.pi)
        neck_radius = 0.15 + 0.05 * torch.exp(-height * 2)
        radius = torch.where(height < 0.8, body_radius, neck_radius)
        mask = (r < radius) & (y > -0.6) & (y < 0.5)
        thickness = 0.04
        sigma = torch.where((r < radius) & (r > radius - thickness), 40.0, 0.0)
        sigma = torch.where((r < radius - thickness) & (y < 0.3), 10.0, sigma)
        color = torch.zeros_like(points)
        pattern = torch.sin(x * 15) * torch.cos(z * 15)
        color[:, 0] = 0.7 + 0.2 * pattern
        color[:, 1] = 0.3 + 0.1 * pattern
        color[:, 2] = 0.1 + 0.05 * pattern
        color = torch.where(sigma.unsqueeze(-1) > 1.0, color, torch.zeros_like(color))

    else:
        dist = torch.sqrt(x ** 2 + y ** 2 + z ** 2)
        mask = dist < 0.5
        sigma = torch.where(mask, 30.0, 0.0)
        color = torch.zeros_like(points)
        color[:, 0] = 0.9
        color[:, 1] = 0.7
        color[:, 2] = 0.5
        color = torch.where(sigma.unsqueeze(-1) > 1.0, color, torch.zeros_like(color))

    return sigma, color


def generate_camera_poses(
    num_views: int = 20,
    radius: float = 2.0,
    height_range: Tuple[float, float] = (-0.3, 0.5),
    device: torch.device = torch.device('cpu')
) -> List[Tuple[torch.Tensor, torch.Tensor]]:
    poses = []
    for i in range(num_views):
        angle = 2 * math.pi * i / num_views
        height = height_range[0] + (height_range[1] - height_range[0]) * i / num_views

        camera_pos = torch.tensor([
            radius * math.cos(angle),
            height,
            radius * math.sin(angle)
        ], dtype=torch.float32, device=device)

        camera_target = torch.tensor([0.0, 0.0, 0.0], dtype=torch.float32, device=device)

        poses.append((camera_pos, camera_target))

    return poses


def render_ground_truth(
    camera_pos: torch.Tensor,
    camera_target: torch.Tensor,
    height: int,
    width: int,
    fov: float,
    shape_type: str = "vase",
    num_samples: int = 128,
    near: float = 0.5,
    far: float = 4.0,
    device: torch.device = torch.device('cpu')
) -> Tuple[torch.Tensor, torch.Tensor]:
    forward = F.normalize(camera_target - camera_pos, dim=-1)
    right = F.normalize(torch.cross(forward, torch.tensor([0.0, 1.0, 0.0], device=device)), dim=-1)
    up = F.normalize(torch.cross(right, forward), dim=-1)

    aspect_ratio = width / height
    fov_rad = torch.deg2rad(torch.tensor(fov, device=device))
    fov_y = fov_rad
    fov_x = 2 * torch.atan(torch.tan(fov_y / 2) * aspect_ratio)

    i, j = torch.meshgrid(
        torch.linspace(-1, 1, width, device=device),
        torch.linspace(-1, 1, height, device=device),
        indexing='ij'
    )

    i = i.t().reshape(-1)
    j = -j.t().reshape(-1)

    directions = (
        i.unsqueeze(-1) * right.unsqueeze(0) * torch.tan(fov_x / 2) +
        j.unsqueeze(-1) * up.unsqueeze(0) * torch.tan(fov_y / 2) +
        forward.unsqueeze(0)
    )
    directions = F.normalize(directions, dim=-1)

    origins = camera_pos.unsqueeze(0).expand(directions.shape[0], -1)

    t_vals = torch.linspace(0.0, 1.0, num_samples, device=device)
    z_vals = near * (1.0 - t_vals) + far * t_vals
    z_vals = z_vals.unsqueeze(0).expand(origins.shape[0], -1)

    points = origins.unsqueeze(1) + directions.unsqueeze(1) * z_vals.unsqueeze(-1)
    points_flat = points.reshape(-1, 3)

    sigma_flat, color_flat = generate_artifact_shape(points_flat, shape_type)

    sigma = sigma_flat.reshape(origins.shape[0], num_samples)
    color = color_flat.reshape(origins.shape[0], num_samples, 3)

    delta = z_vals[:, 1:] - z_vals[:, :-1]
    delta = torch.cat([delta, torch.ones_like(delta[:, :1]) * 1e-3], dim=-1)

    alpha = 1.0 - torch.exp(-sigma * delta)
    T = torch.cumprod(torch.cat([torch.ones_like(alpha[:, :1]), 1.0 - alpha + 1e-10], dim=-1), dim=-1)[:, :-1]
    weights = T * alpha

    rgb_map = torch.sum(weights.unsqueeze(-1) * color, dim=1)
    acc_map = torch.sum(weights, dim=1)

    rgb_image = rgb_map.reshape(height, width, 3)
    mask_image = (acc_map > 0.5).float().reshape(height, width)

    return rgb_image, mask_image


def generate_training_data(
    num_views: int = 20,
    height: int = 128,
    width: int = 128,
    fov: float = 50.0,
    shape_type: str = "vase",
    device: torch.device = torch.device('cpu')
) -> Tuple[List[torch.Tensor], List[torch.Tensor], List[Tuple[torch.Tensor, torch.Tensor]]]:
    poses = generate_camera_poses(num_views, device=device)
    images = []
    masks = []

    for camera_pos, camera_target in poses:
        image, mask = render_ground_truth(
            camera_pos, camera_target, height, width, fov, shape_type, device=device
        )
        images.append(image)
        masks.append(mask)

    return images, masks, poses
