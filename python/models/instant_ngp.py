import torch
import torch.nn as nn
import numpy as np
from typing import Optional, Tuple
from .hash_encoder import HashEncoder
from .nerf_mlp import NeRFMLP


class InstantNGP(nn.Module):
    def __init__(
        self,
        num_levels: int = 16,
        min_res: int = 16,
        max_res: int = 512,
        num_entries: int = 2**14,
        feature_dim: int = 2,
        hidden_dim: int = 64,
        num_layers: int = 3,
        bounding_box: float = 1.5,
    ):
        super().__init__()
        self.bounding_box = bounding_box

        self.hash_encoder = HashEncoder(
            num_levels=num_levels,
            min_res=min_res,
            max_res=max_res,
            num_entries=num_entries,
            feature_dim=feature_dim,
            bounding_box=bounding_box,
        )

        self.mlp = NeRFMLP(
            input_dim=self.hash_encoder.output_dim,
            hidden_dim=hidden_dim,
            num_layers=num_layers,
        )

    def forward(
        self,
        points: torch.Tensor,
        directions: torch.Tensor,
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        features = self.hash_encoder(points)
        sigma, color = self.mlp(features, directions)
        return sigma, color

    def save_weights(self, path: str, meta_info: Optional[dict] = None) -> None:
        hash_embeddings = []
        for emb in self.hash_encoder.embeddings:
            hash_embeddings.append(emb.weight.detach().cpu().numpy())
        hash_embeddings = np.stack(hash_embeddings, axis=0)

        mlp_weights = []
        mlp_biases = []
        for layer in self.mlp.layers:
            mlp_weights.append(layer.weight.detach().cpu().numpy())
            mlp_biases.append(layer.bias.detach().cpu().numpy())
        mlp_weights.append(self.mlp.sigma_head.weight.detach().cpu().numpy())
        mlp_biases.append(self.mlp.sigma_head.bias.detach().cpu().numpy())
        mlp_weights.append(self.mlp.color_input.weight.detach().cpu().numpy())
        mlp_biases.append(self.mlp.color_input.bias.detach().cpu().numpy())
        mlp_weights.append(self.mlp.color_head.weight.detach().cpu().numpy())
        mlp_biases.append(self.mlp.color_head.bias.detach().cpu().numpy())

        dir_encoder_weights = []
        dir_encoder_biases = []
        for layer in self.mlp.direction_encoder:
            if isinstance(layer, nn.Linear):
                dir_encoder_weights.append(layer.weight.detach().cpu().numpy())
                dir_encoder_biases.append(layer.bias.detach().cpu().numpy())

        save_dict = {
            'hash_embeddings': hash_embeddings,
            'mlp_weights': mlp_weights,
            'mlp_biases': mlp_biases,
            'dir_encoder_weights': dir_encoder_weights,
            'dir_encoder_biases': dir_encoder_biases,
        }

        if meta_info:
            save_dict['meta_info'] = np.array([str(meta_info)], dtype=object)

        np.savez(path, **save_dict)

    def load_weights(self, path: str) -> dict:
        data = np.load(path, allow_pickle=True)

        hash_embeddings = data['hash_embeddings']
        for i, emb in enumerate(self.hash_encoder.embeddings):
            emb.weight.data = torch.from_numpy(hash_embeddings[i]).to(emb.weight.device)

        mlp_weights = data['mlp_weights']
        mlp_biases = data['mlp_biases']

        self.mlp.layers[0].weight.data = torch.from_numpy(mlp_weights[0])
        self.mlp.layers[0].bias.data = torch.from_numpy(mlp_biases[0])
        for i in range(1, len(self.mlp.layers)):
            self.mlp.layers[i].weight.data = torch.from_numpy(mlp_weights[i])
            self.mlp.layers[i].bias.data = torch.from_numpy(mlp_biases[i])

        sigma_idx = len(self.mlp.layers)
        self.mlp.sigma_head.weight.data = torch.from_numpy(mlp_weights[sigma_idx])
        self.mlp.sigma_head.bias.data = torch.from_numpy(mlp_biases[sigma_idx])

        color_input_idx = sigma_idx + 1
        self.mlp.color_input.weight.data = torch.from_numpy(mlp_weights[color_input_idx])
        self.mlp.color_input.bias.data = torch.from_numpy(mlp_biases[color_input_idx])

        color_head_idx = color_input_idx + 1
        self.mlp.color_head.weight.data = torch.from_numpy(mlp_weights[color_head_idx])
        self.mlp.color_head.bias.data = torch.from_numpy(mlp_biases[color_head_idx])

        if 'dir_encoder_weights' in data.files:
            dir_encoder_weights = data['dir_encoder_weights']
            dir_encoder_biases = data['dir_encoder_biases']
            linear_idx = 0
            for layer in self.mlp.direction_encoder:
                if isinstance(layer, nn.Linear):
                    layer.weight.data = torch.from_numpy(dir_encoder_weights[linear_idx])
                    layer.bias.data = torch.from_numpy(dir_encoder_biases[linear_idx])
                    linear_idx += 1

        meta_info = {}
        if 'meta_info' in data.files:
            try:
                meta_info = eval(data['meta_info'][0])
            except:
                pass

        return meta_info
