"""Lit en flux (stdin) le tar des fichiers déposés. Appelé par restore-files-test-r2.sh.

Usage : python3 -I restore-files-lire-archive.py <dossier échantillon> <fichier bilan>

Affiche des COMPTES par stockage, jamais un nom de fichier : les journaux sont publics.
Code 0 et bilan « ok<TAB>nombre », ou bilan « motif<TAB>0 » si le contenu est refusé,
ou code 1 sans bilan si l'archive est illisible.
"""

import os
import random
import re
import sys
import tarfile

# Montés sans condition par run-files-backup.sh ; les autres sont sautés quand l'app ne les a pas.
OBLIGATOIRES = ("cv", "console-docs", "reviews-media", "image-bank")
CONNUS = OBLIGATOIRES + ("editorial-media", "guides-reseau")
# Vides, ils font échouer le test : un volume renommé est recréé vide, et la sauvegarde l'archive.
#   cv           CV et photos des candidatures, photos de l'équipe et des avis déposés
#   console-docs pièces de la société, documents de console, communiqués de presse
#   image-bank   toutes les images de la galerie publique, importées à chaque mise en ligne
# Les autres peuvent l'être : photos d'avis publiés (facultatives), console éditoriale, et guides
# (rangés ailleurs quand `GUIDES_RESEAU_STOCKAGE` ne vaut pas « volume »).
ATTENDUS_REMPLIS = ("cv", "console-docs", "image-bank")
PAR_STOCKAGE = 5
TAILLE_MAX = 20 * 1024 * 1024
FIN_DE_TAR = 1024  # deux blocs de zéros

SIGNATURES = {
    "pdf": lambda d: b"%PDF" in d[:1024],
    "docx": lambda d: d.startswith(b"PK"),
    "doc": lambda d: d.startswith((b"\xd0\xcf\x11\xe0", b"PK", b"{\\rtf")),
}
IMAGES = (b"\xff\xd8", b"\x89PNG", b"RIFF", b"GIF8")


class Flux:
    """Retient les derniers octets lus : un tar complet se termine par deux blocs de zéros."""

    def __init__(self, brut):
        self.brut, self.queue = brut, b""

    def read(self, n):
        d = self.brut.read(n)
        self.queue = (self.queue + d[-FIN_DE_TAR:])[-FIN_DE_TAR:]
        return d


def reconnu(ext, debut):
    """True, False, ou None quand on ne sait pas juger ce type de fichier."""
    if ext in SIGNATURES:
        return SIGNATURES[ext](debut)
    if ext in ("jpg", "jpeg", "png", "webp", "gif"):
        return debut.startswith(IMAGES)
    return None


def lire(dossier):
    flux = Flux(sys.stdin.buffer)
    comptes, octets, gardes = {}, {}, {}
    with tarfile.open(fileobj=flux, mode="r|", bufsize=1024 * 1024) as archive:
        for membre in archive:
            archive.members = []  # sinon tarfile garde un objet par fichier
            chemin = membre.name.removeprefix("./")
            racine = chemin.split("/")[0]
            if racine not in CONNUS:
                continue
            comptes.setdefault(racine, 0)
            octets.setdefault(racine, 0)
            if not membre.isreg():
                continue
            comptes[racine] += 1
            octets[racine] += membre.size
            if not 0 < membre.size <= TAILLE_MAX:
                continue
            # Tirage au hasard sans connaître le total : chaque fichier a la même chance.
            places = gardes.setdefault(racine, {})
            place = len(places)
            if place >= PAR_STOCKAGE:
                place = random.randrange(comptes[racine])
                if place >= PAR_STOCKAGE:
                    continue
            with open(os.path.join(dossier, f"{racine}-{place}"), "wb") as f:
                f.write(archive.extractfile(membre).read())
            ext = re.search(r"\.([a-z0-9]{1,5})$", chemin.lower())
            places[place] = (ext.group(1) if ext else "", membre.size)
    while flux.read(1024 * 1024):  # jusqu'au bout : gzip ne vérifie sa somme qu'à la fin
        pass
    if len(flux.queue) < FIN_DE_TAR or flux.queue.strip(b"\0"):
        raise ValueError("fin de tar absente")
    return comptes, octets, gardes


def juger(dossier, comptes, octets, gardes):
    for r in CONNUS:
        if r in comptes:
            print(f"   {r} : {comptes[r]} fichier(s), {octets[r] // 1048576} Mo")
            if not octets[r] and r not in ATTENDUS_REMPLIS:
                print(f"::warning::stockage facultatif vide : {r}")
    if any(r not in comptes for r in OBLIGATOIRES):
        return "stockage_absent"
    if not sum(comptes.values()):
        return "copie_vide"
    vides = [r for r in ATTENDUS_REMPLIS if not octets[r]]
    if vides:
        print(f"   attendu mais vide : {', '.join(vides)}")
        return "stockage_vide"
    extraits = zeros = juges = bons = 0
    for racine, places in gardes.items():
        for place, (ext, taille) in places.items():
            with open(os.path.join(dossier, f"{racine}-{place}"), "rb") as f:
                d = f.read()
            extraits += 1
            if len(d) != taille or not d.strip(b"\0"):
                zeros += 1
                continue
            avis = reconnu(ext, d)
            if avis is not None:
                juges += 1
                bons += avis
    print(f"   échantillon : {extraits} extrait(s), {zeros} abîmé(s), {bons}/{juges} au bon format")
    # Une extension mal choisie par un déposant n'est pas une panne ; aucune reconnue en est une.
    if not extraits or zeros or (juges and not bons):
        return "echantillon_illisible"
    return "ok"


def main():
    dossier, bilan = sys.argv[1:3]
    try:
        resultat = lire(dossier)
    except (tarfile.TarError, ValueError, EOFError, OSError) as e:
        print(f"   lecture interrompue ({type(e).__name__})")
        return 1
    motif = juger(dossier, *resultat)
    with open(bilan, "w", encoding="utf-8") as f:
        f.write(f"{motif}\t{sum(resultat[0].values())}\n")
    return 0


sys.exit(main())
