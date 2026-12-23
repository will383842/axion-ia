/**
 * Alerte Telegram de l'ouverture automatique. `true` seulement si le message est vraiment parti : `sendTelegram`
 * rend `true` quand le plafond horaire l'a jeté, et l'horloge croirait alors avoir prévenu. Hors plafond, car
 * l'horloge limite déjà ses messages à un par événement et par jour.
 */
import { notify } from "@/server/notifications";

export async function alerterCasConcrets(corps: string): Promise<boolean> {
  const resultat = await notify({
    category: "MONITORING_ALERT",
    severity: "warn",
    payload: { kind: "MONITORING", details: { legacyBody: corps } },
    sync: true,
    force: true,
  });
  return resultat.ok;
}
