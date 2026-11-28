"""One-time weight download, never called by the application."""
from pathlib import Path

import torch
from sentence_transformers import SentenceTransformer
from torchvision.models import MobileNet_V3_Small_Weights

root = Path(__file__).resolve().parent / "models"
torch.hub.set_dir(str(root / "torch-cache"))
weights = MobileNet_V3_Small_Weights.DEFAULT
weights.get_state_dict(progress=True, check_hash=True)
encoder = SentenceTransformer("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
                              device="cpu", trust_remote_code=False)
encoder.save_pretrained(str(root / "sentence"))
print("Downloaded a sentence encoder and a training backbone. Civic classification still requires fine-tuning.")
