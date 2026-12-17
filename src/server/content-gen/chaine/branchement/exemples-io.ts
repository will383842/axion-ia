/**
 * Lecture des exemples récents d'un secteur (LOT 7), côté entrées-sorties : seul endroit qui lit
 * la base pour ce besoin (les rôles et l'orchestrateur restent purs). Derrière le même
 * interrupteur que le guide de conviction ; un échec de lecture rend « aucun exemple », jamais
 * une erreur.
 *
 * Portée : seul `besoinDepuisSujetPlan365` pose un `secteurSlug` ; seuls les articles du plan
 * reçoivent donc des exemples. La lecture (`guideConvictionActif`) se fait sans filtre de type.
 */

import { guideConvictionActif } from "../../brand/guide-conviction";
import { chargerContenusRecentsSecteur } from "../../contenus-recents-secteur";
import { TACHES_PAR_SECTEUR } from "../../kb/taches-secteurs";
import type { ExemplesRecents } from "../roles/exemples-recents";

type Lecteur = (secteur: string, jobId: string) => ReturnType<typeof chargerContenusRecentsSecteur>;

export function tachesDuSecteur(secteurSlug: string): ReadonlyArray<string> {
  return Object.prototype.hasOwnProperty.call(TACHES_PAR_SECTEUR, secteurSlug)
    ? TACHES_PAR_SECTEUR[secteurSlug as keyof typeof TACHES_PAR_SECTEUR]
    : [];
}

export async function lireExemplesRecentsSecteur(
  secteurSlug: string,
  jobId: string,
  deps: { readonly lire?: Lecteur; readonly actif?: () => boolean } = {},
): Promise<ExemplesRecents | null> {
  try {
    if (!(deps.actif ?? guideConvictionActif)()) return null;
    const recents = await (deps.lire ?? chargerContenusRecentsSecteur)(secteurSlug, jobId);
    const taches = tachesDuSecteur(secteurSlug);
    if (recents.length === 0 && taches.length === 0) return null;
    const utilisees = [
      ...new Set(recents.map((r) => r.tache).filter((t): t is string => typeof t === "string")),
    ];
    return {
      titresRecents: recents.map((r) => r.titre),
      tachesSecteur: taches,
      tachesDejaUtilisees: utilisees,
    };
  } catch {
    return null;
  }
}
