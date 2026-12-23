// La règle d'un challenge de la console, au format de l'aperçu (affiche, encart). Pur : aucune
// base, aucune horloge ; la dernière version ENREGISTRÉE, jamais une donnée d'apporteur.
import type { ChallengeConsole, VueEncartChallenge } from "./challenge-donnees";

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
    affiche: c.affiche ?? null,
  };
}
