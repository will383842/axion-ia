"""
Largeur des lettres (chasses et approches) des polices des pages d'image, lue par `src/lib/galerie/lignes-reservees.ts`.

À relancer seulement si un fichier de police change (un test compare les empreintes) :
    pip install fonttools brotli
    python3 scripts/image-bank/mesurer-polices.py
`repli…` : Arial Gras et Times New Roman Italique, lus dans Liberation (mêmes largeurs, paquet `fonts-liberation`).
Valeurs en millièmes de cadratin ; approches : paires dont l'écart n'est pas nul.
"""

import hashlib
import json
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

RACINE = Path(__file__).resolve().parents[2]
MANROPE = "public/refonte/polices/manrope-latin-var.woff2"
FRAUNCES = "src/fonts/fraunces-latin-var-italic.woff2"
LIBERATION = Path("/usr/share/fonts/truetype/liberation")
FACES = {
    "manrope800": (MANROPE, 800),
    "manrope500": (MANROPE, 500),
    "manrope400": (MANROPE, 400),
    "frauncesItalique400": (FRAUNCES, 400),
    "repliGras": (LIBERATION / "LiberationSans-Bold.ttf", None),
    "repliItalique": (LIBERATION / "LiberationSerif-Italic.ttf", None),
}
SIGNES = "".join(map(chr, range(0x20, 0x7F))) + "\u00a0ÀÂÆÇÈÉÊËÎÏÔÙÛÜàâæçèéêëîïôöùûüœŒ«»’‘“”–—…€©°·×²"


def approches(police, noms):
    """Paires (GPOS, `kern`) : première règle qui s'applique, comme le moteur de mise en page."""
    if "kern" in police:
        return {p: v for p, v in police["kern"].kernTables[0].kernTable.items() if v and p[0] in noms and p[1] in noms}
    gpos = police["GPOS"].table
    index = {i for f in gpos.FeatureList.FeatureRecord if f.FeatureTag == "kern" for i in f.Feature.LookupListIndex}
    paires = {}
    for i in sorted(index):
        vues = set()
        for st in gpos.LookupList.Lookup[i].SubTable:
            st = getattr(st, "ExtSubTable", st)
            if st.LookupType != 2:
                continue
            for k, g in enumerate(st.Coverage.glyphs):
                if g not in noms:
                    continue
                if st.Format == 1:
                    droite = {r.SecondGlyph: r.Value1 for r in st.PairSet[k].PairValueRecord}
                else:
                    ligne = st.Class1Record[st.ClassDef1.classDefs.get(g, 0)].Class2Record
                    droite = {d: ligne[st.ClassDef2.classDefs.get(d, 0)].Value1 for d in noms}
                for d, v in droite.items():
                    if d in noms and (g, d) not in vues:
                        vues.add((g, d))
                        ecart = getattr(v, "XAdvance", 0) or 0
                        if ecart:
                            paires[g, d] = paires.get((g, d), 0) + ecart
    return paires


faces = {}
for nom, (fichier, graisse) in FACES.items():
    police = TTFont(RACINE / fichier)
    if graisse:
        police = instantiateVariableFont(police, {"wght": graisse})
    em = police["head"].unitsPerEm
    cmap = police.getBestCmap()
    lettres = {c: cmap[ord(c)] for c in SIGNES if ord(c) in cmap}
    chasses = {c: round(police["hmtx"][g][0] / em * 1000) for c, g in lettres.items()}
    ecarts = approches(police, set(lettres.values()))
    par_glyphe = {}
    for c, g in lettres.items():
        par_glyphe.setdefault(g, []).append(c)
    # Regroupées par première lettre puis par écart : { "T": { "-60": "aceo" } }
    kern = {}
    for (g, d), v in ecarts.items():
        v = round(v / em * 1000)
        if abs(v) < 2:
            continue
        for a in par_glyphe[g]:
            lot = kern.setdefault(a, {})
            lot[str(v)] = lot.get(str(v), "") + "".join(par_glyphe[d])
    # Ordre fixe : deux passages donnent le même fichier.
    kern = {
        a: {v: "".join(sorted(lettres)) for v, lettres in sorted(lots.items(), key=lambda x: int(x[0]))}
        for a, lots in sorted(kern.items())
    }
    faces[nom] = {"chasses": chasses, "approches": kern}

empreintes = {f: hashlib.sha256((RACINE / f).read_bytes()).hexdigest() for f in (MANROPE, FRAUNCES)}
sortie = RACINE / "src/lib/galerie/chasses-polices.json"
sortie.write_text(json.dumps({"empreintes": empreintes, "faces": faces}, ensure_ascii=False), encoding="utf8")
