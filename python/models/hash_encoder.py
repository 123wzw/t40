import torch
import torch.nn as nn
import math


class HashEncoder(nn.Module):
    def __init__(
        self,
        num_levels: int = 16,
        min_res: int = 16,
        max_res: int = 512,
        num_entries: int = 2**14,
        feature_dim: int = 2,
        bounding_box: float = 1.5,
    ):
        super().__init__()
        self.num_levels = num_levels
        self.min_res = min_res
        self.max_res = max_res
        self.num_entries = num_entries
        self.feature_dim = feature_dim
        self.bounding_box = bounding_box

        self.b = math.exp((math.log(max_res) - math.log(min_res)) / (num_levels - 1))

        self.embeddings = nn.ModuleList([
            nn.Embedding(num_entries, feature_dim)
            for _ in range(num_levels)
        ])

        for emb in self.embeddings:
            nn.init.uniform_(emb.weight, -1e-4, 1e-4)

        self.output_dim = num_levels * feature_dim

        self.register_buffer(
            "primes",
            torch.tensor([1, 2654435761, 805459861, 3674653429, 2097192037, 1434869437], dtype=torch.long)
        )

    def get_resolution(self, level: int) -> float:
        return self.min_res * (self.b ** level)

    def hash_function(self, coords: torch.Tensor, level: int) -> torch.Tensor:
        coords = coords.to(torch.long)
        hash_vals = torch.zeros(coords.shape[0], device=coords.device, dtype=torch.long)
        for i in range(coords.shape[1]):
            hash_vals ^= coords[:, i] * self.primes[i]
        hash_vals = (hash_vals * 2654435761) % self.num_entries
        return hash_vals

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x_norm = (x + self.bounding_box) / (2 * self.bounding_box)
        x_norm = torch.clamp(x_norm, 0.0, 1.0)

        features = []
        for level in range(self.num_levels):
            res = self.get_resolution(level)
            x_scaled = x_norm * (res - 1)

            x_floor = torch.floor(x_scaled)
            x_ceil = x_floor + 1
            x_alpha = x_scaled - x_floor

            min_coords = x_floor
            max_coords = x_ceil

            voxel_features = []
            for corner_idx in range(8):
                corner_coords = torch.zeros_like(min_coords)
                for dim in range(3):
                    if corner_idx & (1 << dim):
                        corner_coords[:, dim] = max_coords[:, dim]
                    else:
                        corner_coords[:, dim] = min_coords[:, dim]

                hashed = self.hash_function(corner_coords, level)
                feat = self.embeddings[level](hashed)
                voxel_features.append(feat)

            for dim in range(3):
                alpha = x_alpha[:, dim:dim+1]
                new_features = []
                for i in range(0, len(voxel_features), 2):
                    f0 = voxel_features[i]
                    f1 = voxel_features[i + 1]
                    interpolated = f0 * (1 - alpha) + f1 * alpha
                    new_features.append(interpolated)
                voxel_features = new_features

            features.append(voxel_features[0])

        return torch.cat(features, dim=-1)
