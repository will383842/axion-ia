"""Deux images d'essai (capture de titre 1200x300, vignette 960x540) pour « Ils parlent de nous »."""
import sys
from PIL import Image, ImageDraw, ImageFont

def image(nom, taille, fond, lignes):
    im = Image.new("RGB", taille, fond)
    d = ImageDraw.Draw(im)
    for texte, xy, corps, couleur in lignes:
        d.text(xy, texte, font=ImageFont.load_default(size=corps), fill=couleur)
    im.save(f"{sys.argv[1]}/{nom}")

image("capture-titre.png", (1200, 300), "#ffffff", [
    ("LE JOURNAL FICTIF", (50, 40), 26, "#6b5f52"),
    ("Un atelier d'essai pour les artisans :", (50, 95), 52, "#1a1815"),
    ("que faut-il en retenir ?", (50, 165), 52, "#1a1815")])
image("vignette-video.png", (960, 540), "#2a2520", [
    ("Entretien fictif", (60, 200), 80, "#f7f3ea"),
    ("Chaine fictive", (60, 310), 40, "#eb8560")])
