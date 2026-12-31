/**
 * Fichiers chiffrés HORS DE LA BASE (objets R2, enveloppe `AXB1`), pour la rotation de `PII_ENCRYPTION_KEY` (#2464).
 * Chaque entrée reprend le `nom` d'un cas `r2` de `CAS_SPECIAUX` (`pii-colonnes-chiffrees.ts`).
 * Script : `scripts/securite/rotation-cle-r2.ts`. Procédure : docs/runbooks/R30-rotation-cle-pii.md.
 */
export interface FichierChiffre {
  readonly nom: string;
  readonly prefixe: string;
  /** `attendre-purge` : JAMAIS réécrit, seulement compté (la conservation de 30 jours l'efface). */
  readonly mode: "reecrire" | "attendre-purge";
}

export const FICHIERS_CHIFFRES: readonly FichierChiffre[] = [
  { nom: "R2 : morceaux de son des visios", prefixe: "visio-audio/", mode: "attendre-purge" },
  {
    nom: "R2 : factures reçues des apporteurs (`apporteurFactureRecue.cleR2`)",
    prefixe: "apporteurs/factures-recues/",
    mode: "reecrire",
  },
];
