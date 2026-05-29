import torch
import torch.nn as nn
import torch.nn.functional as F


class NeRFMLP(nn.Module):
    def __init__(
        self,
        input_dim: int = 32,
        hidden_dim: int = 64,
        num_layers: int = 3,
        direction_dim: int = 4,
    ):
        super().__init__()
        self.input_dim = input_dim
        self.hidden_dim = hidden_dim
        self.num_layers = num_layers
        self.direction_dim = direction_dim

        self.direction_encoder = nn.Sequential(
            nn.Linear(3, direction_dim * 2),
            nn.ReLU(),
            nn.Linear(direction_dim * 2, direction_dim),
        )

        self.layers = nn.ModuleList()
        self.layers.append(nn.Linear(input_dim, hidden_dim))

        for _ in range(num_layers - 2):
            self.layers.append(nn.Linear(hidden_dim, hidden_dim))

        self.sigma_head = nn.Linear(hidden_dim, 1)

        self.color_input = nn.Linear(hidden_dim + direction_dim, hidden_dim // 2)
        self.color_head = nn.Linear(hidden_dim // 2, 3)

        for m in self.modules():
            if isinstance(m, nn.Linear):
                nn.init.kaiming_normal_(m.weight, nonlinearity='relu')
                nn.init.zeros_(m.bias)

    def forward(self, features: torch.Tensor, directions: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
        x = features

        for i, layer in enumerate(self.layers):
            x = layer(x)
            x = F.relu(x, inplace=True)

        sigma = F.softplus(self.sigma_head(x))

        dir_encoded = self.direction_encoder(directions)

        color_input = torch.cat([x, dir_encoded], dim=-1)
        color_features = F.relu(self.color_input(color_input), inplace=True)
        color = torch.sigmoid(self.color_head(color_features))

        return sigma, color
