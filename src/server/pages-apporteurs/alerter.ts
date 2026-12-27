/**
 * Alerte Telegram de l'ouverture des pages d'apporteurs. `true` seulement si le message est vraiment parti (hors
 * plafond horaire : l'horloge limite déjà ses messages à un par événement et par jour).
 */
import { notify } from "@/server/notifications";

export async function alerterPagesApporteurs(corps: string): Promise<boolean> {
  const resultat = await notify({
    category: "MONITORING_ALERT",
    severity: "warn",
    payload: { kind: "MONITORING", details: { legacyBody: corps } },
    sync: true,
    force: true,
  });
  return resultat.ok;
}
