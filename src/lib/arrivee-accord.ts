/**
 * C7d — la provenance (UTM) ne part chez Calendly que si le visiteur l'a ACCEPTÉE.
 * Deux cookies lisibles par le serveur : l'accord global de la bannière et le refus par finalité
 * (« Personnaliser »). Sans accord clair, les paramètres `utm_*` restent chez nous.
 */
import { COOKIE_ACCORD, COOKIE_PROVENANCE_REFUSEE } from "@/lib/arrivee-accord-cookies";
import type { SuiviArrivee } from "@/server/calendly/choix-rendez-vous";
import { PARAMS_SUIVI_CALENDLY, provenanceEnBloc } from "@/server/calendly/choix-rendez-vous";

type LecteurCookies = (nom: string) => string | undefined;

export function provenanceAcceptee(lire: LecteurCookies): boolean {
  const accord = lire(COOKIE_ACCORD);
  if (!accord) return false;
  let valeur = accord;
  try {
    valeur = decodeURIComponent(accord);
  } catch {
    // Valeur brute.
  }
  if (!valeur.startsWith("accepted")) return false;
  return lire(COOKIE_PROVENANCE_REFUSEE) !== "1";
}

/** Le suivi sans ses `utm_*` quand la provenance n'est pas acceptée (la position du bouton, `depuis`, reste). */
export function suiviSelonAccord(
  suivi: SuiviArrivee | undefined,
  acceptee: boolean,
): SuiviArrivee | undefined {
  if (!suivi || acceptee) return suivi;
  const reste: SuiviArrivee = { ...suivi };
  for (const cle of PARAMS_SUIVI_CALENDLY) delete reste[cle];
  return reste;
}

/** Côté serveur : lit les cookies de la requête. Ne lit rien (donc `false`, sans rendre la page dynamique) s'il n'y a pas de `utm_*` à envoyer. */
export async function provenanceAccepteeDuVisiteur(suivi: SuiviArrivee): Promise<boolean> {
  if (!PARAMS_SUIVI_CALENDLY.some((cle) => suivi[cle])) return false;
  try {
    const { cookies } = await import("next/headers");
    const jar = await cookies();
    return provenanceAcceptee((nom) => jar.get(nom)?.value);
  } catch {
    return false;
  }
}

/**
 * La provenance en bloc qui part chez Calendly à la réservation directe : celle de l'URL ET celle du
 * cookie `axion_utm` ne comptent que si le visiteur a accepté la provenance. Sans accord, aucun
 * `utm_*` (seul `utmTerm`, la position du bouton, reste : ce n'est pas une UTM d'arrivée).
 */
export function provenanceDeLaReservation(
  suivi: SuiviArrivee,
  cookieUtm: Parameters<typeof provenanceEnBloc>[1],
  acceptee: boolean,
): ReturnType<typeof provenanceEnBloc> {
  return provenanceEnBloc(suiviSelonAccord(suivi, acceptee) ?? suivi, acceptee ? cookieUtm : {});
}
