/**
 * Garde de vocabulaire du kit (plan § 9.1). S'applique aux TEXTES FIXES du kit (parcours, libellés,
 * avertissements, constantes du descriptif), JAMAIS aux données de la personne (sa ville peut être
 * Grenoble : plan E6).
 */
import { formulesInterdites } from "../../../challenge-textes-interdits";

const REGLES: readonly { motif: RegExp; libelle: string }[] = [
  { motif: /Axion-IA(?!\.com)/i, libelle: "« Axion-IA » sans « .com »" },
  { motif: /ind[ée]pendan/i, libelle: "« indépendant(e) »" },
  { motif: /apporteu(r|se)/i, libelle: "« apporteur / apporteuse »" },
  { motif: /!/, libelle: "un point d'exclamation" },
];

/** Les infractions trouvées dans `texte` (liste vide : le texte passe). */
export function garderVocabulaire(texte: string): string[] {
  return [
    ...REGLES.filter((r) => r.motif.test(texte)).map((r) => r.libelle),
    ...formulesInterdites(texte),
  ];
}
