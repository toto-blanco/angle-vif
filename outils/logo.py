"""Prépare le logo de production pour l'application : fond noir rendu transparent, marges ôtées, taille d'écran.
   python3 outils/logo.py   (demande Pillow et NumPy ; à relancer seulement si docs/logo-total-bancal-games.png change)"""
from pathlib import Path

import numpy as np
from PIL import Image

RACINE = Path(__file__).resolve().parent.parent
LARGEUR = 1000         # 95 % de la largeur d'un écran de 1080 px
NOIR, PLEIN = 30, 200  # sous NOIR : fond et bruit, effacés ; au-dessus de PLEIN : couleur d'origine, opaque

rvb = np.asarray(Image.open(RACINE / "docs/logo-total-bancal-games.png").convert("RGB")).astype(np.float32)
lumiere = rvb.max(axis=2)
alpha = np.clip((lumiere - NOIR) / (PLEIN - NOIR), 0, 1)
# Couleur « dé-mélangée » du noir : posée sur un fond sombre, l'image redonne exactement l'originale.
couleur = np.where(alpha[..., None] > 0, rvb / np.maximum(alpha, 1e-3)[..., None], 0).clip(0, 255)
image = Image.fromarray(np.dstack([couleur, alpha * 255]).round().astype(np.uint8), "RGBA")
image = image.crop(image.getchannel("A").point(lambda a: 255 * (a > 20)).getbbox())
image = image.resize((LARGEUR, round(image.height * LARGEUR / image.width)), Image.LANCZOS)
sortie = RACINE / "src/app/images/total-bancal-games.webp"
image.save(sortie, quality=75, alpha_quality=70, method=6)
print(f"{sortie.name} : {image.width} × {image.height}, {sortie.stat().st_size / 1024:.0f} Ko")
