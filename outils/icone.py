"""Fabrique l'icône Android et l'image de présentation à partir de docs/vignette-angle-vif.png.
   python3 outils/icone.py   (demande Pillow ; à relancer seulement si la vignette change)"""
from pathlib import Path

from PIL import Image

RACINE = Path(__file__).resolve().parent.parent
# Icône adaptative : 108 unités de côté, dont Android montre les 72 du centre, sous un masque rond ou arrondi selon le téléphone.
COTE, VISIBLE = 108, 72
PART = 0.96  # léger retrait : le cadre lumineux reste entier sous un masque carré arrondi

vignette = Image.open(RACINE / "docs/vignette-angle-vif.png").convert("RGB")
for densite, pixels in (("xhdpi", 216), ("xxhdpi", 324), ("xxxhdpi", 432)):
    cote = round(pixels * VISIBLE / COTE * PART)
    icone = Image.new("RGB", (pixels, pixels), (0, 0, 0))
    icone.paste(vignette.resize((cote, cote), Image.LANCZOS), ((pixels - cote) // 2,) * 2)
    icone.save(RACINE / f"android/res/mipmap-{densite}/ic_avant.png", optimize=True)
vignette.resize((640, 640), Image.LANCZOS).save(RACINE / "docs/vignette.webp", quality=88, method=6)
