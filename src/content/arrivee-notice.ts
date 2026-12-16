/**
 * C7d — SOURCE UNIQUE des phrases de la notice « page et canal d'arrivée » : politique de
 * confidentialité, page cookies et bannière s'y réfèrent. Un chiffre ou une formule se change ICI.
 * Verrouillé par `src/content/__tests__/notice-arrivee.spec.ts`.
 */
import { ARRIVEE_CONSERVATION_MOIS, DUREE_ARRIVEE_JOURS } from "@/lib/arrivee";

export { ARRIVEE_CONSERVATION_MOIS, DUREE_ARRIVEE_JOURS };

/** « le jour » enregistré est celui du PREMIER accord, jamais celui d'une « première visite » : rien n'est gardé avant le clic. */
export const ARRIVEE_JOUR_FR = "le jour où vous avez donné cet accord pour la première fois";
export const ARRIVEE_JOUR_EN = "the day you first gave that consent";

/**
 * Conservation : la trace d'un RENDEZ-VOUS est vidée par `src/server/calendly/arrivee-purge.ts` (worker de purge) ;
 * celle d'une DEMANDE et la campagne d'un rendez-vous suivent la durée de leur fiche (aucun effacement automatique des personnes).
 */
export const ARRIVEE_CONSERVATION_FR = `pour un rendez-vous, la page et le canal d'arrivée sont effacés ${ARRIVEE_CONSERVATION_MOIS} mois après leur enregistrement (la date du rendez-vous reste avec le rendez-vous) ; la campagne est conservée avec le rendez-vous, pour la même durée que lui ; l'origine rattachée à une demande de contact est conservée avec cette demande, pour la même durée (voir la rubrique « Durée de conservation »)`;
export const ARRIVEE_CONSERVATION_EN = `for an appointment, the arrival page and channel are erased ${ARRIVEE_CONSERVATION_MOIS} months after they are recorded (the appointment date stays with the appointment); the campaign is kept with the appointment, for the same duration as the appointment itself; the origin attached to a contact request is kept with that request, for the same duration (see the “Retention period” section)`;

/** Rappel des finalités : la provenance ne s'accepte qu'avec la mesure ; Calendly en reçoit une partie lors d'un rendez-vous. */
export const ARRIVEE_FINALITES_FR =
  "La provenance ne peut être acceptée qu'avec la mesure d'audience. Si vous prenez rendez-vous, les informations de provenance acceptées (source, support, campagne, contenu) sont transmises à Calendly, qui héberge l'agenda.";
export const ARRIVEE_FINALITES_EN =
  "Origin measurement can only be accepted together with audience measurement. If you book an appointment, the origin details you accepted (source, medium, campaign, content) are passed to Calendly, which hosts the calendar.";

/** Bannière SANS Meta (≤ 200 caractères liens compris) : l'éditeur et le transfert hors UE restent nommés. */
export const BANNIERE_SANS_META_FR =
  "Acceptez-vous Microsoft Clarity (replay anonymisé, transfert UE → États-Unis) et la mesure de votre provenance (page, canal, campagne), liée à votre contact ? ";
export const BANNIERE_SANS_META_EN =
  "Do you accept Microsoft Clarity (anonymized replay, EU → US transfer) and measurement of your origin (page, channel, campaign), tied to your contact? ";
