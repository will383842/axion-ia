// Passage texte ⇄ contenu pour l'écran « Page fondateur » : une ligne par élément, champs
// séparés par « | ». Pur, sans accès base.
import { SchemaContenuFondateur, type ContenuFondateur } from "./champs";

const SEP = "|";

function lignes(brut: FormDataEntryValue | null | undefined): string[] {
  return (typeof brut === "string" ? brut : "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}
const champs = (l: string) => l.split(SEP).map((c) => c.trim());
const vide = (c: string | undefined) => (c === undefined || c === "" ? undefined : c);
const oui = (c: string | undefined) => (c === "oui" ? true : c === "non" ? false : undefined);
const nombre = (c: string | undefined) => (vide(c) === undefined ? undefined : Number(c));

type Lecteur = (f: string[]) => Record<string, unknown>;
const sansUndefined = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

const LECTEURS: Record<string, Lecteur> = {
  parcours: (f) =>
    sansUndefined({
      periode: f[0],
      fonction: f[1],
      effectifMax: nombre(f[2]),
      international: oui(f[3]),
    }),
  citations: (f) => ({ texte: f[0], date: f[1], contexte: f[2] }),
  cas: (f) => ({ titre: f[0], avant: f[1], apres: f[2], dateAccordClient: f[3] }),
  medias: (f) => ({ titre: f[0], url: f[1] }),
  certifications: (f) => ({ nom: f[0], statut: f[1] }),
};

export type ResultatLecture =
  { ok: true; contenu: ContenuFondateur } | { ok: false; erreur: string };

export function contenuDepuisFormulaire(fd: FormData): ResultatLecture {
  const brut: Record<string, unknown> = {};
  for (const [cle, lire] of Object.entries(LECTEURS)) {
    brut[cle] = lignes(fd.get(cle)).map((l) => lire(champs(l)));
  }
  brut.refus = lignes(fd.get("refus"));
  brut.sameAsPlus = lignes(fd.get("sameAsPlus"));
  const declic = fd.get("declic");
  if (typeof declic === "string" && declic.trim()) brut.declic = declic.trim();

  const [fichier, alt] = champs(lignes(fd.get("photoHeros"))[0] ?? "");
  if (vide(fichier) || vide(alt)) brut.photoHeros = { fichier, alt };
  const [membres, roles, regions] = champs(lignes(fd.get("effectifs"))[0] ?? "");
  const eff = sansUndefined({
    membres: nombre(membres),
    roles: nombre(roles),
    regions: nombre(regions),
  });
  if (Object.keys(eff).length > 0) brut.effectifs = eff;

  const r = SchemaContenuFondateur.safeParse(brut);
  if (r.success) return { ok: true, contenu: r.data };
  const i = r.error.issues[0]!;
  const ou = i.path.length > 0 ? ` (${i.path.join(" › ")})` : "";
  return { ok: false, erreur: `${i.message}${ou}` };
}

const oun = (b: boolean | undefined) => (b === undefined ? "" : b ? "oui" : "non");
const ligne = (...c: Array<string | number | undefined>) => c.map((x) => x ?? "").join(` ${SEP} `);

/** Contenu → texte des zones de saisie (l'inverse de `contenuDepuisFormulaire`). */
export function contenuVersTextes(c: ContenuFondateur): Record<string, string> {
  return {
    parcours: c.parcours
      .map((p) => ligne(p.periode, p.fonction, p.effectifMax, oun(p.international)))
      .join("\n"),
    declic: c.declic ?? "",
    citations: c.citations.map((x) => ligne(x.texte, x.date, x.contexte)).join("\n"),
    refus: c.refus.join("\n"),
    cas: c.cas.map((x) => ligne(x.titre, x.avant, x.apres, x.dateAccordClient)).join("\n"),
    medias: c.medias.map((x) => ligne(x.titre, x.url)).join("\n"),
    certifications: c.certifications.map((x) => ligne(x.nom, x.statut)).join("\n"),
    sameAsPlus: c.sameAsPlus.join("\n"),
    photoHeros: c.photoHeros ? ligne(c.photoHeros.fichier, c.photoHeros.alt) : "",
    effectifs: c.effectifs
      ? ligne(c.effectifs.membres, c.effectifs.roles, c.effectifs.regions)
      : "",
  };
}
