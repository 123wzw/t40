import torch
import torch.nn.functional as F
from typing import Tuple, Optional, List
from .instant_ngp import InstantNGP


def hex_to_rgb(hex_color: str) -> Tuple[float, float, float]:
    hex_color = hex_color.lstrip('#')
    return tuple(int(hex_color[i:i+2], 16) / 255.0 for i in (0, 2, 4))


class LightConfig:
    def __init__(
        self,
        name: str,
        position: Tuple[float, float, float],
        color: str = '#ffffff',
        intensity: float = 1.0,
        enabled: bool = True,
    ):
        self.name = name
        self.position = torch.tensor(position, dtype=torch.float32)
        self.color = torch.tensor(hex_to_rgb(color), dtype=torch.float32)
        self.intensity = intensity
        self.enabled = enabled


class VolumeRenderer:
    def __init__(
        self,
        model: InstantNGP,
        num_samples: int = 64,
        num_importance_samples: int = 64,
        near: float = 0.5,
        far: float = 3.0,
        bounding_box: float = 1.5,
        device: torch.device = torch.device('cpu'),
        lights: Optional[List[LightConfig]] = None,
        use_lambertian: bool = True,
    ):
        self.model = model
        self.num_samples = num_samples
        self.num_importance_samples = num_importance_samples
        self.near = near
        self.far = far
        self.bounding_box = bounding_box
        self.device = device
        self.use_lambertian = use_lambertian
        self._eps = 1e-2

        if lights is None:
            self.lights = [
                LightConfig('key', (2.0, 2.0, 2.0), '#ffffff', 1.0, True),
                LightConfig('fill', (-2.0, 0.5, -1.0), '#6366f1', 0.5, True),
                LightConfig('rim', (0.0, 2.0, -2.0), '#f59e0b', 0.3, True),
            ]
        else:
            self.lights = lights

    def set_lights(self, lights: List[LightConfig]):
        self.lights = lights

    def _get_light_tensors(self):
        positions = []
        colors = []
        intensities = []
        for light in self.lights:
            if light.enabled:
                positions.append(light.position.to(self.device))
                colors.append(light.color.to(self.device))
                intensities.append(light.intensity)
        if not positions:
            return None, None, None
        return (
            torch.stack(positions),
            torch.stack(colors),
            torch.tensor(intensities, device=self.device, dtype=torch.float32)
        )

    def _get_rays(
        self,
        height: int,
        width: int,
        fov: float,
        camera_position: torch.Tensor,
        camera_target: torch.Tensor,
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        camera_position = camera_position.to(self.device)
        camera_target = camera_target.to(self.device)

        forward = F.normalize(camera_target - camera_position, dim=-1)
        right = F.normalize(torch.cross(forward, torch.tensor([0.0, 1.0, 0.0], device=self.device)), dim=-1)
        up = F.normalize(torch.cross(right, forward), dim=-1)

        aspect_ratio = width / height
        fov_rad = torch.deg2rad(torch.tensor(fov, device=self.device))
        fov_y = fov_rad
        fov_x = 2 * torch.atan(torch.tan(fov_y / 2) * aspect_ratio)

        i, j = torch.meshgrid(
            torch.linspace(-1, 1, width, device=self.device),
            torch.linspace(-1, 1, height, device=self.device),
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

        origins = camera_position.unsqueeze(0).expand(directions.shape[0], -1)

        return origins, directions

    def _sample_points(
        self,
        origins: torch.Tensor,
        directions: torch.Tensor,
        num_samples: int,
        z_vals: Optional[torch.Tensor] = None,
    ) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        if z_vals is None:
            t_vals = torch.linspace(0.0, 1.0, num_samples, device=self.device)
            z_vals = self.near * (1.0 - t_vals) + self.far * t_vals
            z_vals = z_vals.unsqueeze(0).expand(origins.shape[0], -1)

            mid_z = 0.5 * (z_vals[:, 1:] + z_vals[:, :-1])
            upper = torch.cat([mid_z, z_vals[:, -1:]], dim=-1)
            lower = torch.cat([z_vals[:, :1], mid_z], dim=-1)
            perturb = torch.rand(z_vals.shape, device=self.device)
            z_vals = lower + (upper - lower) * perturb

        points = origins.unsqueeze(1) + directions.unsqueeze(1) * z_vals.unsqueeze(-1)
        points = points.reshape(-1, 3)

        directions_expanded = directions.unsqueeze(1).expand(-1, num_samples, -1)
        directions_expanded = directions_expanded.reshape(-1, 3)

        return points, directions_expanded, z_vals

    def _compute_normal(self, points: torch.Tensor) -> torch.Tensor:
        eps = self._eps
        dx = torch.tensor([eps, 0, 0], device=self.device)
        dy = torch.tensor([0, eps, 0], device=self.device)
        dz = torch.tensor([0, 0, eps], device=self.device)

        dummy_dirs = torch.zeros_like(points)

        sigma_xp, _ = self.model(points + dx.unsqueeze(0), dummy_dirs)
        sigma_xn, _ = self.model(points - dx.unsqueeze(0), dummy_dirs)
        sigma_yp, _ = self.model(points + dy.unsqueeze(0), dummy_dirs)
        sigma_yn, _ = self.model(points - dy.unsqueeze(0), dummy_dirs)
        sigma_zp, _ = self.model(points + dz.unsqueeze(0), dummy_dirs)
        sigma_zn, _ = self.model(points - dz.unsqueeze(0), dummy_dirs)

        sigma_xp = sigma_xp.squeeze(-1)
        sigma_xn = sigma_xn.squeeze(-1)
        sigma_yp = sigma_yp.squeeze(-1)
        sigma_yn = sigma_yn.squeeze(-1)
        sigma_zp = sigma_zp.squeeze(-1)
        sigma_zn = sigma_zn.squeeze(-1)

        normal = torch.stack([
            sigma_xn - sigma_xp,
            sigma_yn - sigma_yp,
            sigma_zn - sigma_zp,
        ], dim=-1)
        normal = F.normalize(normal, dim=-1, eps=1e-6)

        return normal

    def _apply_lambertian_shading(
        self,
        colors: torch.Tensor,
        normals: torch.Tensor,
        points: torch.Tensor,
    ) -> torch.Tensor:
        if not self.use_lambertian:
            return colors

        light_positions, light_colors, light_intensities = self._get_light_tensors()
        if light_positions is None:
            return colors

        light_dirs = F.normalize(
            light_positions.unsqueeze(0) - points.unsqueeze(1),
            dim=-1
        )

        dot_product = torch.einsum('bni,bi->bn', light_dirs, normals)
        dot_product = torch.clamp(dot_product, min=0.0)

        shading = torch.einsum('bn,bnc,bn->bc', dot_product, light_colors.unsqueeze(0), light_intensities.unsqueeze(0))
        ambient = 0.2
        shaded_colors = colors * (ambient + shading.unsqueeze(-1))
        shaded_colors = torch.clamp(shaded_colors, 0.0, 1.0)

        return shaded_colors

    def _composite(
        self,
        sigma: torch.Tensor,
        color: torch.Tensor,
        z_vals: torch.Tensor,
        directions: torch.Tensor,
        num_rays: int,
        num_samples: int,
    ) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        sigma = sigma.reshape(num_rays, num_samples)
        color = color.reshape(num_rays, num_samples, 3)
        z_vals = z_vals.reshape(num_rays, num_samples)

        delta = z_vals[:, 1:] - z_vals[:, :-1]
        delta = torch.cat([delta, torch.ones_like(delta[:, :1]) * 1e-3], dim=-1)

        alpha = 1.0 - torch.exp(-sigma * delta)
        T = torch.cumprod(torch.cat([torch.ones_like(alpha[:, :1]), 1.0 - alpha + 1e-10], dim=-1), dim=-1)[:, :-1]
        weights = T * alpha

        rgb_map = torch.sum(weights.unsqueeze(-1) * color, dim=1)
        depth_map = torch.sum(weights * z_vals, dim=1)
        acc_map = torch.sum(weights, dim=1)

        return rgb_map, depth_map, weights, acc_map

    def render(
        self,
        height: int,
        width: int,
        fov: float,
        camera_position: Tuple[float, float, float],
        camera_target: Tuple[float, float, float],
        return_all: bool = False,
        apply_lighting: bool = True,
    ) -> Tuple[torch.Tensor, Optional[torch.Tensor], Optional[torch.Tensor]]:
        camera_pos = torch.tensor(camera_position, dtype=torch.float32, device=self.device)
        camera_tgt = torch.tensor(camera_target, dtype=torch.float32, device=self.device)

        origins, directions = self._get_rays(height, width, fov, camera_pos, camera_tgt)
        num_rays = origins.shape[0]

        points, dirs_expanded, z_vals = self._sample_points(
            origins, directions, self.num_samples
        )

        with torch.no_grad():
            sigma, color = self.model(points, dirs_expanded)
            if apply_lighting and self.use_lambertian:
                normals = self._compute_normal(points)
                color = self._apply_lambertian_shading(color, normals, points)

        rgb_map, depth_map, weights, acc_map = self._composite(
            sigma, color, z_vals, directions, num_rays, self.num_samples
        )

        if self.num_importance_samples > 0:
            z_vals_mid = 0.5 * (z_vals[:, 1:] + z_vals[:, :-1])
            weights_mid = weights[:, 1:-1] + 1e-5
            pdf = weights_mid / torch.sum(weights_mid, dim=-1, keepdim=True)
            cdf = torch.cumsum(pdf, dim=-1)
            cdf = torch.cat([torch.zeros_like(cdf[:, :1]), cdf], dim=-1)

            u = torch.rand(num_rays, self.num_importance_samples, device=self.device)
            u = u.contiguous()

            inds = torch.searchsorted(cdf, u, right=True)
            below = torch.max(torch.zeros_like(inds), inds - 1)
            above = torch.min(torch.full_like(inds, cdf.shape[1] - 1), inds)
            inds_g = torch.stack([below, above], dim=-1)

            matched_shape = [inds_g.shape[0], inds_g.shape[1], cdf.shape[1]]
            cdf_g = torch.gather(cdf.unsqueeze(1).expand(matched_shape), 2, inds_g)
            bins_g = torch.gather(z_vals_mid.unsqueeze(1).expand(matched_shape), 2, inds_g)

            denom = (cdf_g[..., 1] - cdf_g[..., 0])
            denom = torch.where(denom < 1e-5, torch.ones_like(denom), denom)
            t = (u - cdf_g[..., 0]) / denom
            z_samples = bins_g[..., 0] + t * (bins_g[..., 1] - bins_g[..., 0])
            z_samples = z_samples.detach()

            z_vals_combined, _ = torch.sort(torch.cat([z_vals, z_samples], dim=-1), dim=-1)

            points_imp, dirs_imp, _ = self._sample_points(
                origins, directions, z_vals_combined.shape[1], z_vals_combined
            )

            with torch.no_grad():
                sigma_imp, color_imp = self.model(points_imp, dirs_imp)
                if apply_lighting and self.use_lambertian:
                    normals_imp = self._compute_normal(points_imp)
                    color_imp = self._apply_lambertian_shading(color_imp, normals_imp, points_imp)

            rgb_map, depth_map, _, acc_map = self._composite(
                sigma_imp, color_imp, z_vals_combined, directions,
                num_rays, z_vals_combined.shape[1]
            )

        rgb_image = rgb_map.reshape(height, width, 3)
        depth_image = depth_map.reshape(height, width)
        alpha_image = acc_map.reshape(height, width)

        if return_all:
            return rgb_image, depth_image, alpha_image
        return rgb_image, None, alpha_image

    def render_rays_for_training(
        self,
        origins: torch.Tensor,
        directions: torch.Tensor,
        num_samples: int = 64,
    ) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        num_rays = origins.shape[0]

        points, dirs_expanded, z_vals = self._sample_points(
            origins, directions, num_samples
        )

        sigma, color = self.model(points, dirs_expanded)

        rgb_map, depth_map, weights, acc_map = self._composite(
            sigma, color, z_vals, directions, num_rays, num_samples
        )

        return rgb_map, weights, acc_map
