/**
 * Noms de tunnel et d'événements de tunnel — module PUR (zéro import).
 *
 * Extrait de `funnel-event-schema.ts` pour que les composants client (via
 * `funnel-beacon.ts` ← `tracking.ts`) lisent la liste des noms SANS embarquer
 * zod dans le First Load JS des pages publiques. Le schéma serveur
 * (`funnel-event-schema.ts`) ré-exporte ces constantes : son API ne change pas.
 *
 * 🔴 Ce fichier ne doit JAMAIS importer `zod` ni `@/env` (test-verrou :
 * `tests/schemas/funnel-event-noms.test.ts`).
 */

/**
 * Tunnels mesurés — une clé par page qui participe à l'acquisition :
 *   - `diagnostic` : page d'atterrissage publicitaire (vidéo + promesse)
 *   - `simulateur` : questionnaire servi nu, cible des boutons de la VSL
 *   - `roi`        : même questionnaire servi dans le site public
 *   - `apporteur`  : tunnel de recrutement d'apporteurs d'affaires (page
 *                    courte `/apporteur-affaires`, page vidéo, merci). Posée le
 *                    2026-10-05 pour avoir un TÉMOIN chiffré de l'ancienne page
 *                    avant de lancer la nouvelle.
 *
 * La clé dit OÙ l'événement a eu lieu. Le PARCOURS, lui, se reconstitue par
 * `sessionId` : c'est ainsi qu'on voit qu'un visiteur est entré par
 * `diagnostic` puis a terminé sur `simulateur`, sans avoir à stocker d'état.
 *
 * Liste fermée : un nom libre laisserait proliférer des variantes
 * (`simulateur`, `Simulateur`, `simu`) qui disperseraient les agrégats sans
 * jamais lever d'erreur.
 */
// `tour` (2026-10-26) : la page de réservation du Tour France IA
// (`/fr/appel/tour-france-ia`). La landing `/tour-france-ia` ne porte, elle,
// AUCUNE balise (choix verrouillé par `le-tour-est-ouvert.spec.ts` et écrit dans
// la politique de confidentialité) : l'arrivée sur la réservation est le clic
// « Participer » mesuré.
export const FUNNEL_KEYS = ["diagnostic", "simulateur", "roi", "apporteur", "tour"] as const;
export type FunnelKey = (typeof FUNNEL_KEYS)[number];

/**
 * Événements acceptés. Doublon assumé du type `FunnelEvent` de
 * `src/lib/tracking.ts` : celui-ci couvre tout le site (réservation, paiement,
 * chatbot), alors que seuls les événements d'acquisition sont journalisés ici.
 * Le test associé verrouille l'inclusion dans l'autre sens.
 */
export const FUNNEL_EVENT_NAMES = [
  "Landing Viewed",
  "Landing Video Played",
  "Landing CTA Clicked",
  "Simulator Started",
  "Simulator Step",
  "Simulator Completed",
  "Simulator Report Requested",
  "Simulator Callback Requested",
  // Tunnel apporteurs (2026-10-05) — anonymes : nom d'écran, rang, jamais de
  // donnée personnelle. `Lead Apporteur Submitted` existait déjà côté Plausible ;
  // le doubler en base permet de lire le même entonnoir sur la page témoin et
  // sur la nouvelle.
  "Video Progress",
  "Lead Step Viewed",
  "Lead Email Captured",
  "Lead Apporteur Submitted",
  "Call Booking Viewed",
  "Consent Banner Answered",
] as const;

/** Tranches de gain annuel estimé — alignées sur `gainBucketOf`. */
export const GAIN_BUCKETS = ["lt-10k", "10k-50k", "50k-150k", "150k-500k", "gt-500k"] as const;
