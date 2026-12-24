"""Assemble RAPPORT.md : introduction et défauts (defauts.md), tableau des mesures (mesures-*.json)."""
import json
from pathlib import Path

ICI = Path(__file__).parent
ORDRE = ["donnees", "vide", "parlent-ferme", "parlent-vide", "parlent", "temoin"]
lignes = [
    "| Page et état | Largeur | HTTP | Débord. | h1 | Images cassées | Erreurs console | Plus petite cible (contenu) | 2027 | JSON-LD propre à la page | Mots signalés (code) |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
]
COMMUNS = {"Organization", "WebSite"}
for phase in ORDRE:
    for r in json.loads((ICI / f"mesures-{phase}.json").read_text()):
        c = r["cible"]
        mots = sorted({m["mot"] for m in r["mots"] if m["zone"] != "pied"})
        types = [t for t in r["jsonld"] if t not in COMMUNS]
        redirige = "" if r["arrivee"] == r["chemin"].split("?")[0] else f" (redirigé vers {r['arrivee']})"
        lignes.append(
            f"| [{r['nom']}]({r['fichier']}) | {r['largeur']} | {r['http']}{redirige} | {r['debordement']} px | {len(r['h1'])} "
            f"| {len(r['imagesCassees'])} | {len(r['erreurs'])} | {c['l']}×{c['h']} px « {' '.join(c['t'].split())} » "
            f"| {'oui' if r['gabarit2027'] else '**non**'} | {', '.join(types) or 'aucun'} | {', '.join(mots) or 'aucun'} |"
        )
texte = (ICI / "defauts.md").read_text().replace("{{TABLEAU}}", "\n".join(lignes))
(ICI.parent / "RAPPORT.md").write_text(texte)
