#!/usr/bin/env python3
"""
Remplace les polices Type3 d'un PDF par leurs contours vectoriels.

POURQUOI (2026-12-16, essai réel Vistaprint)
  Le flyer A5 est refusé (« Incorporez toutes les polices ») : Chromium/Skia
  écrit les polices variables, ou rendues en gras/italique synthétique, en
  Type3 sans FontFile. Le texte et la mise en page ne changent pas ; seules les
  lettres deviennent des tracés, ce qu'un imprimeur accepte sans condition
  (aucune police à incorporer).

CE QUE FAIT L'OUTIL
  Chaque glyphe Type3 est un petit programme de tracé (chemins + remplissage).
  Il est rejoué à sa place exacte, avec la couleur et la transparence en
  vigueur, à la place du texte. Rien d'autre n'est touché : images, dégradés,
  polices TrueType/CID déjà incorporées, boîtes de page restent identiques.
  Le texte n'est plus sélectionnable pour les lettres concernées : réservé aux
  fichiers IMPRIMEUR, jamais aux PDF lus à l'écran.

Usage : python3 -I scripts/imprimes/vectoriser-polices-type3.py ENTREE.pdf SORTIE.pdf
Dépendance : pypdf (>= 5).
"""
import sys
from pypdf import PdfReader, PdfWriter
from pypdf.generic import ContentStream, NameObject, DictionaryObject, FloatObject


def mul(a, b):
    """Produit de matrices PDF [a b c d e f] : a puis b."""
    return [
        a[0] * b[0] + a[1] * b[2],
        a[0] * b[1] + a[1] * b[3],
        a[2] * b[0] + a[3] * b[2],
        a[2] * b[1] + a[3] * b[3],
        a[4] * b[0] + a[5] * b[2] + b[4],
        a[4] * b[1] + a[5] * b[3] + b[5],
    ]


def num(x):
    return FloatObject(repr(round(float(x), 6)))


def proc_ops(font, nom, reader, cache):
    cle = (id(font), nom)
    if cle not in cache:
        flux = font["/CharProcs"][nom].get_object()
        cs = ContentStream(flux, reader)
        cache[cle] = [(o, op) for o, op in cs.operations if op not in (b"d0", b"d1")]
    return cache[cle]


def vectoriser_flux(contenu, ressources, reader, compteur):
    polices = ressources.get("/Font", {}) if ressources else {}
    type3 = {
        k: v.get_object()
        for k, v in polices.items()
        if v.get_object().get("/Subtype") == "/Type3"
    }
    if not type3:
        return None
    cs = ContentStream(contenu, reader)
    sortie, bloc, cache = [], None, {}
    police = taille = None
    tm = tlm = None
    en_type3 = False

    def glyphe(code):
        nonlocal tm
        f = police
        fm = [float(x) for x in f["/FontMatrix"]]
        premier = int(f.get("/FirstChar", 0))
        noms = f["/Encoding"]["/Differences"]
        # /Differences est « 0 /g0 /g0 … » : les entiers fixent le code de départ.
        table, courant = {}, 0
        for e in noms:
            if isinstance(e, int):
                courant = e
            else:
                table[courant] = str(e)
                courant += 1
        largeur = float(f["/Widths"][code - premier])
        nom = table.get(code)
        if nom is not None and nom in f["/CharProcs"]:
            m = mul(mul(fm, [taille, 0, 0, taille, 0, 0]), tm)
            sortie.append(([], b"q"))
            sortie.append(([num(v) for v in m], b"cm"))
            sortie.extend(proc_ops(f, nom, reader, cache))
            sortie.append(([], b"Q"))
            compteur[0] += 1
        # Avance : largeur en espace glyphe -> espace texte, puis translation.
        adv = largeur * fm[0] * taille
        tm = mul([1, 0, 0, 1, adv, 0], tm)

    for operandes, op in cs.operations:
        if op == b"BT":
            bloc = [(operandes, op)]
            en_type3 = False
            tm = tlm = [1, 0, 0, 1, 0, 0]
            continue
        if bloc is None:
            sortie.append((operandes, op))
            continue
        bloc.append((operandes, op))
        if op == b"Tf":
            police_nom = str(operandes[0])
            taille = float(operandes[1])
            if police_nom in type3:
                police, en_type3 = type3[police_nom], True
            else:
                en_type3 = False
        elif op == b"Tm":
            tm = tlm = [float(v) for v in operandes]
        elif op in (b"Td", b"TD"):
            tlm = mul([1, 0, 0, 1, float(operandes[0]), float(operandes[1])], tlm)
            tm = tlm
        elif op == b"Tj" and en_type3:
            for c in bytes(operandes[0].original_bytes if hasattr(operandes[0], "original_bytes") else str(operandes[0]).encode("latin1")):
                glyphe(c)
        elif op == b"TJ" and en_type3:
            for e in operandes[0]:
                if isinstance(e, (int, float)):
                    tm = mul([1, 0, 0, 1, -float(e) / 1000 * taille, 0], tm)
                else:
                    for c in bytes(e.original_bytes):
                        glyphe(c)
        elif op in (b"Tc", b"Tw", b"Tz", b"TL", b"Ts", b"Tr", b"T*", b"'", b'"') and en_type3:
            raise SystemExit(f"opérateur texte non géré dans un bloc Type3 : {op!r}")
        elif op == b"ET":
            if not en_type3:
                sortie.extend(bloc)
            bloc = None
    cs.operations = sortie
    return cs


def retirer_type3(ressources):
    polices = ressources.get("/Font") if ressources else None
    if not polices:
        return
    for k in [k for k, v in polices.items() if v.get_object().get("/Subtype") == "/Type3"]:
        del polices[k]


def traiter(objet, reader, compteur, vus):
    """objet : page ou XObject Form."""
    if id(objet) in vus:
        return
    vus.add(id(objet))
    ressources = objet.get("/Resources")
    ressources = ressources.get_object() if ressources else None
    if ressources is None:
        return
    for x in (ressources.get("/XObject") or {}).values():
        x = x.get_object()
        if x.get("/Subtype") == "/Form":
            traiter(x, reader, compteur, vus)
    contenu = objet.get_contents() if hasattr(objet, "get_contents") else objet
    nouveau = vectoriser_flux(contenu, ressources, reader, compteur)
    if nouveau is None:
        return
    if hasattr(objet, "replace_contents"):
        objet.replace_contents(nouveau)
    else:
        objet.set_data(nouveau.get_data())
    retirer_type3(ressources)


def main(entree, sortie):
    reader = PdfReader(entree)
    compteur, vus = [0], set()
    # On transforme les pages DU LECTEUR, puis on les copie : le rédacteur ne
    # reçoit que les objets encore atteignables (plus aucune police Type3
    # orpheline dans le fichier, et une table de références cohérente).
    for page in reader.pages:
        traiter(page, reader, compteur, vus)
    writer = PdfWriter()
    for page in reader.pages:
        writer.add_page(page)
    for page in writer.pages:
        page.compress_content_streams()
    writer.add_metadata({k: v for k, v in (reader.metadata or {}).items()})
    with open(sortie, "wb") as f:
        writer.write(f)
    print(f"{entree} -> {sortie} : {compteur[0]} glyphes vectorisés")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])
