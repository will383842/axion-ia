// La notification des contenus en échec ou bloqués dans la cloche de la console.
//
// Datée par le dernier échec réel, jamais par l'heure d'affichage : « critique »
// seulement s'il a moins de 24 h, sinon simple information (sans pastille).

import { FENETRE_ECHECS_RECENTS_JOURS } from "./fenetre-echecs-recents";

const UN_JOUR_MS = 24 * 60 * 60 * 1000;

/** Forme attendue par la cloche (`AdminNotificationItem`), sans importer depuis les composants. */
interface NotificationEchecs {
  readonly id: string;
  readonly href: string;
  readonly title: string;
  readonly description: string;
  readonly severity: "info" | "warning" | "destructive";
  readonly createdAt?: string;
}

export function notificationEchecs(p: {
  readonly id: string;
  readonly href: string;
  readonly nombre: number;
  /** `null` si la date n'a pas pu être lue : on n'en invente pas. */
  readonly dernierEchecAt: Date | null;
  readonly maintenant: Date;
}): NotificationEchecs {
  const { id, href, nombre, dernierEchecAt, maintenant } = p;
  const s = nombre > 1 ? "s" : "";
  const severity: NotificationEchecs["severity"] = !dernierEchecAt
    ? "warning"
    : maintenant.getTime() - dernierEchecAt.getTime() < UN_JOUR_MS
      ? "destructive"
      : "info";
  return {
    id,
    href,
    severity,
    title: `${nombre} contenu${s} en échec ou bloqué${s} en ${FENETRE_ECHECS_RECENTS_JOURS} jours`,
    description: dernierEchecAt
      ? "Tous contenus, mises en quarantaine comprises. Date du dernier échec :"
      : "Tous contenus, mises en quarantaine comprises.",
    ...(dernierEchecAt ? { createdAt: dernierEchecAt.toISOString() } : {}),
  };
}
