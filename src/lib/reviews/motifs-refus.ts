// Motifs de refus d'un avis (liste fermée ; `motif_refus` VARCHAR(40) en base).
// Le libellé est ce que l'auteur lit dans l'e-mail d'information (obligation de
// transparence) : simple, sans reproche. Fichier PUR.

export const MOTIFS_REFUS = [
  { code: "hors_sujet", libelle: "L'avis ne porte pas sur notre prestation." },
  {
    code: "propos_injurieux",
    libelle: "Le texte contient des propos injurieux ou discriminatoires.",
  },
  { code: "donnees_personnelles", libelle: "Le texte contient des données personnelles de tiers." },
  {
    code: "contenu_promotionnel",
    libelle: "Le texte est une publicité ou contient des liens commerciaux.",
  },
  {
    code: "avis_en_double",
    libelle: "Un avis de la même personne sur la même prestation existe déjà.",
  },
  {
    code: "experience_non_verifiable",
    libelle: "Nous n'avons pas pu rattacher l'avis à une prestation réelle.",
  },
] as const;

export type MotifRefus = (typeof MOTIFS_REFUS)[number]["code"];

export function estMotifRefus(v: unknown): v is MotifRefus {
  return typeof v === "string" && MOTIFS_REFUS.some((m) => m.code === v);
}

export function libelleMotifRefus(code: MotifRefus): string {
  return MOTIFS_REFUS.find((m) => m.code === code)!.libelle;
}
