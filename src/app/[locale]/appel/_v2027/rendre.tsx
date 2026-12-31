/**
 * Raccord entre les pages de la route `/appel` et le nouveau corps : les pages calculent déjà tout (choix, suivi,
 * type résolu) ; ce fichier lit les créneaux (même source que l'ancienne : `fetchAvailableSlots`, cache de 15 min)
 * et rend le corps. Importé SEULEMENT par `await import()` depuis les pages, jamais en statique.
 */
import type { ReactNode } from "react";

import { rappelActif } from "@/lib/appel/rappel";
import { signalerCreneauxIllisibles } from "@/lib/http/cache-court-appel";
import { CHAMPS } from "@/server/calendly/formulaire-reservation";
import { fetchAvailableSlots } from "@/server/calendly/availability";
import {
  parametresDuChoix,
  parametresDuRetour,
  type ChoixResolu,
  type SuiviArrivee,
} from "@/server/calendly/choix-rendez-vous";

import type { ConfigRendezVous } from "@/server/calendly/types-reservables";

import { CorpsAppel2027 } from "./Corps";
import { CorpsPrive2027 } from "./CorpsPrive";
import type { Porte } from "./contenu-2027";

/** La valeur de `?rdv=` qui désigne la porte 2 (alias accepté, canonisé vers `/fr/appel`). */
export const RDV_PORTE_DIAGNOSTIC = "demande-diagnostic";

export function porteDemandee(rdv: string | undefined): Porte {
  return rdv === RDV_PORTE_DIAGNOSTIC ? "demande-diagnostic" : "rendez-vous";
}

/** Paramètres recopiés dans chaque lien de créneau : le choix, `depuis`, le suivi d'arrivée, et la porte (liste fermée). */
export function parametresDeLaPorte(
  porte: Porte,
  depuis: string | null,
  suivi: SuiviArrivee,
): string {
  return (
    parametresDuChoix("diagnostic", depuis, suivi) +
    `&${CHAMPS.profil}=client` +
    (porte === "demande-diagnostic" ? `&porte=${RDV_PORTE_DIAGNOSTIC}` : "")
  );
}

/** Le calendrier de la porte, pour le lien « Changer de créneau ». */
export function adresseDeLaPorte(
  locale: string,
  porte: Porte,
  depuis: string | null,
  suivi: SuiviArrivee,
): string {
  const suite = parametresDuRetour(depuis, suivi);
  const page =
    porte === "demande-diagnostic"
      ? `/${locale}/appel/${RDV_PORTE_DIAGNOSTIC}`
      : `/${locale}/appel`;
  // `#creneaux` rouvre le calendrier, fermé tant que « Vous êtes… » n'a pas de réponse.
  return `${page}${suite ? `?${suite}` : ""}#creneaux`;
}

export async function rendreAppel2027({
  locale,
  porte,
  resolu,
  depuis,
  suivi,
  creneauIndisponible,
}: {
  locale: string;
  porte: Porte;
  resolu: ChoixResolu;
  depuis: string | null;
  suivi: SuiviArrivee;
  creneauIndisponible?: boolean;
}): Promise<ReactNode> {
  const dispo = resolu.url ? await fetchAvailableSlots({ schedulingUrl: resolu.url }) : null;
  // Page sans calendrier : elle ne doit pas devenir la copie servie à tout le monde.
  if (!dispo?.ok) signalerCreneauxIllisibles();
  return (
    <CorpsAppel2027
      porte={porte}
      jours={dispo && dispo.ok ? dispo.days : null}
      parametresCreneau={parametresDeLaPorte(porte, depuis, suivi)}
      creneauIndisponible={creneauIndisponible}
      locale={locale}
      actionRappel={
        rappelActif() ? (await import("../rappel/actions")).demanderUnRappel : undefined
      }
    />
  );
}

/** Les rendez-vous privés (apporteur, salon, formateur, tour) : même source de créneaux, libellés du type. */
export async function rendrePrive2027({
  locale,
  config,
  resolu,
  parametresCreneau,
}: {
  locale: string;
  config: ConfigRendezVous;
  resolu: ChoixResolu;
  /** `rdv=…&depuis=…&j=…` : déjà calculés par la page (jeton vérifié). */
  parametresCreneau: string;
}): Promise<ReactNode> {
  const dispo = resolu.url ? await fetchAvailableSlots({ schedulingUrl: resolu.url }) : null;
  return (
    <CorpsPrive2027
      config={config}
      dureeMinutes={resolu.dureeMinutes}
      jours={dispo && dispo.ok ? dispo.days : null}
      parametresCreneau={parametresCreneau}
      locale={locale}
    />
  );
}
