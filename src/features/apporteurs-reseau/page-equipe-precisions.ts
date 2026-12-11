/**
 * Pages des collaborateurs, B6a : la liste fermée des motifs de « précisions possibles » (e-mail #4).
 *
 * Module pur (sans `server-only`) : lu par le gabarit d'e-mail du worker, et plus tard par l'écran de la console.
 * Les phrases sont recopiées mot pour mot ; aucune n'impose quoi que ce soit à la personne.
 */

export const MOTIFS_PRECISIONS_PAGE = [
  {
    id: "presentation",
    texte:
      "Votre présentation pourrait en dire un peu plus sur vous : votre parcours, ce qui vous plaît.",
  },
  { id: "parcours_dates", texte: "Les périodes de votre parcours ne sont pas toutes lisibles." },
  {
    id: "secteurs",
    texte: "Une phrase de plus sur l'un de vos secteurs aiderait les dirigeants à s'y retrouver.",
  },
  {
    id: "promesse",
    texte:
      "Une phrase ressemble à une promesse de prix, de délai ou de résultat : sur la page, c'est Axion-IA.com qui en parle.",
  },
  {
    id: "donnee_personnelle",
    texte:
      "Une réponse contient une information trop personnelle (nom de famille, adresse, téléphone, nom d'un client).",
  },
  {
    id: "lieu",
    texte: "Nous voulons être sûrs du lieu à afficher : votre ville ou votre département.",
  },
  { id: "autre", texte: "Nous avons une petite question sur votre page." },
] as const;

export type MotifPrecisionId = (typeof MOTIFS_PRECISIONS_PAGE)[number]["id"];

export function estMotifPrecision(v: unknown): v is MotifPrecisionId {
  return typeof v === "string" && MOTIFS_PRECISIONS_PAGE.some((m) => m.id === v);
}

/** La phrase d'un motif ; une valeur inconnue rend la phrase de « autre » (jamais d'erreur à l'envoi). */
export function texteMotifPrecision(id: string): string {
  const m = MOTIFS_PRECISIONS_PAGE.find((x) => x.id === id);
  return m ? m.texte : "Nous avons une petite question sur votre page.";
}
