/**
 * Envoi Telegram qui LÈVE si rien n'est parti. `sendTelegram` ne lève jamais et rend « vrai » quand le
 * plafond horaire a retenu le message : l'appelant notait l'alerte comme faite et elle était perdue.
 */
export async function envoyerTelegramOuLever(corps: string): Promise<void> {
  const { notify } = await import("../adaptateur/axion-server-notifications");
  const r = await notify({
    category: "MONITORING_ALERT",
    payload: { kind: "MONITORING", details: { legacyBody: corps } },
    sync: true,
  });
  const statut = r.channels.telegram;
  if (statut !== "sent")
    throw new Error(`telegram ${r.rateLimited ? "plafond" : (statut ?? "absent")}`);
}
