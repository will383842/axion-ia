/**
 * Réseau d'apporteurs — l'interrupteur du NOUVEAU DESIGN (V10) de l'espace apporteur.
 * Ouvre : le nouveau cadre et les vues V10 de l'espace (lots DS-2 et suivants ; DS-1 ne branche rien).
 *
 * ABSENT = ÉTEINT : allumé pour tous SEULEMENT si `APPORTEUR_ESPACE_V10_ENABLED` vaut exactement
 * "true". `APPORTEUR_ESPACE_V10_PILOTES` liste des identifiants d'apporteurs (séparés par des
 * virgules) qui voient le V10 MÊME interrupteur éteint : dossiers d'essai, pour tester en production
 * sans rien montrer aux autres. Lus à CHAQUE appel, jamais figés à l'import. Côté SERVEUR seulement
 * (pas `NEXT_PUBLIC_`). Coolify pilote l'allumage ; le code ne le pose jamais.
 * Patron : `supports/interrupteur.ts`.
 */
export function espaceV10Actif(): boolean {
  return process.env.APPORTEUR_ESPACE_V10_ENABLED === "true";
}

/** Identifiants des apporteurs pilotes : séparés par des virgules, espaces retirés, vides ignorés. */
export function pilotesV10(): string[] {
  return (process.env.APPORTEUR_ESPACE_V10_PILOTES ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");
}

/** Vrai si cet apporteur voit le V10 : interrupteur allumé, ou identifiant listé parmi les pilotes. */
export function espaceV10Pour(apporteurId: string): boolean {
  return espaceV10Actif() || (apporteurId !== "" && pilotesV10().includes(apporteurId));
}
