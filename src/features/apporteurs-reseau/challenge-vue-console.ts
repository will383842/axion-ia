// La règle d'un challenge de la console, au format de l'aperçu (affiche, encart). Pur : aucune
// base, aucune horloge ; la dernière version ENREGISTRÉE, jamais une donnée d'apporteur.
import { accordAffiche } from "./accord-affiche";
import { lireFaitsAffiche } from "./challenge-affiche-paliers";
import type { ChallengeConsole, VueEncartChallenge } from "./challenge-donnees";
import { reglementDitNonCumul } from "./challenge-encart";
import { lireConditionDePrix } from "./challenge-regles";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";

export function vueDeChallenge(c: ChallengeConsole): VueEncartChallenge {
  return {
    id: c.id,
    titre: c.titre,
    produit: c.produit,
    seuil: c.seuil,
    primeHtCents: c.primeHtCents,
    debutLe: c.debutLe,
    finLe: c.finLe,
    paiementJusquAu: c.paiementJusquAu,
    nonCumulAuReglement: reglementDitNonCumul(c.reglement),
    ...accordAffiche(c.reglement),
    affiche: c.affiche ?? null,
    ...(c.niveaux ? { niveaux: c.niveaux, faits: lireFaitsAffiche(c.reglement) } : {}),
    ...(c.aTaire ? { aTaire: true } : {}),
    ...(c.reserve ? { reserve: true as const } : {}),
    ...(challengesPaliersActifs() && lireConditionDePrix(c.reglement).etat !== "aucune"
      ? { prixMinimum: true }
      : {}),
  };
}
