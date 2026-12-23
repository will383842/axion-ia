#!/usr/bin/env python3
"""Compare les captures pleine page du site (site-<l>.png) et de la maquette (maquette-<l>.png) d'un dossier :
écrit comparaison-<l>.png (maquette à gauche, site à droite) et ecarts.json (part des pixels dont l'écart dépasse
le seuil 24/255, sur la hauteur commune, et hauteurs des deux pages). Dépendance : Pillow."""
import json, os, sys
from PIL import Image, ImageChops
d = sys.argv[1]; SEUIL = 24
out = {}
for l in [320, 360, 390, 768, 1024, 1280, 1366, 1440, 1920]:
    a, b = os.path.join(d, f"maquette-{l}.png"), os.path.join(d, f"site-{l}.png")
    if not (os.path.exists(a) and os.path.exists(b)): continue
    A, B = Image.open(a).convert("RGB"), Image.open(b).convert("RGB")
    h = min(A.height, B.height)
    diff = ImageChops.difference(A.crop((0, 0, min(A.width, B.width), h)), B.crop((0, 0, min(A.width, B.width), h))).convert("L")
    px = diff.point(lambda v: 255 if v > SEUIL else 0)
    part = sum(1 for v in px.get_flattened_data() if v) / (px.width * px.height)
    # tranche de tête (premier écran + offre) : plus parlante que la page entière
    ht = min(h, 1800 if l < 768 else 1400)
    tete = ImageChops.difference(A.crop((0, 0, min(A.width, B.width), ht)), B.crop((0, 0, min(A.width, B.width), ht))).convert("L").point(lambda v: 255 if v > SEUIL else 0)
    pt = sum(1 for v in tete.get_flattened_data() if v) / (tete.width * tete.height)
    out[l] = {"hauteur_maquette": A.height, "hauteur_site": B.height, "ecart_page_commune": round(part, 4), "ecart_tete": round(pt, 4)}
    k = min(1.0, 900 / max(A.height, B.height))
    sc = lambda im: im.resize((max(1, int(im.width * k * (1 if l >= 768 else 1))), max(1, int(im.height * k))))
    A2, B2 = sc(A), sc(B)
    W = A2.width + B2.width + 20
    canvas = Image.new("RGB", (W, max(A2.height, B2.height)), "white")
    canvas.paste(A2, (0, 0)); canvas.paste(B2, (A2.width + 20, 0))
    canvas.save(os.path.join(d, f"comparaison-{l}.png"), optimize=True)
json.dump({"seuil": f"{SEUIL}/255", "largeurs": out}, open(os.path.join(d, "ecarts.json"), "w"), indent=1)
print(json.dumps(out))
