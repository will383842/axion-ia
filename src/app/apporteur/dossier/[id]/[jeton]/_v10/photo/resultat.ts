// Le résultat d'une action photo voyage dans l'adresse (`?r=<état>&m=<motif>`), en LISTES FERMÉES : aucune donnée
// personnelle, aucun texte libre. Module pur (partagé par la page et les actions).
import type { EtatPhotoEspace, MotifRefusAuto } from "@/server/equipe/photo-auto/etats";

/** États qu'une action peut rendre ; les autres se déduisent de l'historique. */
const RESULTATS: readonly EtatPhotoEspace[] = [
  "mise_a_jour_partout",
  "a_refaire",
  "limite_du_jour",
  "verification_indisponible",
  "retiree_par_moi",
  "photo_en_place",
];
const MOTIFS: readonly MotifRefusAuto[] = [
  "plusieurs_visages",
  "aucun_visage",
  "texte",
  "contenu",
  "floue",
];
/** Précisions sans état propre : le retour à la précédente, l'absence de précédente, l'absence de fiche, l'acte réservé à l'apporteur. */
export const NOTES = [
  "retour",
  "aucune_precedente",
  "sans_fiche",
  "trop_lourde",
  "emprunt",
] as const;
export type Note = (typeof NOTES)[number];

export interface ResultatLu {
  etat: EtatPhotoEspace | null;
  motif: MotifRefusAuto | null;
  note: Note | null;
}

export function lireResultat(q: {
  r?: string | string[];
  m?: string | string[];
  n?: string | string[];
}): ResultatLu {
  const un = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const r = un(q.r);
  const m = un(q.m);
  const n = un(q.n);
  return {
    etat: (RESULTATS as readonly string[]).includes(r ?? "") ? (r as EtatPhotoEspace) : null,
    motif: (MOTIFS as readonly string[]).includes(m ?? "") ? (m as MotifRefusAuto) : null,
    note: (NOTES as readonly string[]).includes(n ?? "") ? (n as Note) : null,
  };
}

export function adresseResultat(
  base: string,
  r: { etat: EtatPhotoEspace; motif?: MotifRefusAuto | undefined; note?: Note | undefined },
): string {
  const p = new URLSearchParams({ r: r.etat });
  if (r.motif) p.set("m", r.motif);
  if (r.note) p.set("n", r.note);
  return `${base}/photo?${p.toString()}`;
}
