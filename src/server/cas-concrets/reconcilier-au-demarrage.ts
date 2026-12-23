/**
 * Après chaque mise en ligne, le cache du site repart du plancher du code (construction sans base) : on appelle la
 * route de réconciliation du site lui-même jusqu'à ce qu'elle réponde 200, puis, si la base a ouvert des pages, on
 * vide Cloudflare par un second appel (l'invalidation de Next ne prend effet qu'à la fin du premier). Sans bloquer le démarrage ; aucune erreur
 * ne remonte. Jamais à la construction. Aucun secret dans les journaux.
 */
export interface OptionsDemarrage {
  env?: Record<string, string | undefined>;
  appeler?: typeof fetch;
  attendreMs?: number;
  essais?: number;
}

const patienter = (ms: number): Promise<void> =>
  new Promise((ok) => {
    const t = setTimeout(ok, ms);
    (t as { unref?: () => void }).unref?.();
  });

/** Rend `true` si la réconciliation a répondu 200. */
export async function reconcilierAuDemarrage(o: OptionsDemarrage = {}): Promise<boolean> {
  const env = o.env ?? process.env;
  const secret = env["REVALIDATE_SECRET"];
  if (!secret || env["DATABASE_URL"]?.includes("stub.invalid")) return false;
  if (env["NEXT_PHASE"] === "phase-production-build" || env["NODE_ENV"] !== "production")
    return false;

  const appeler = o.appeler ?? fetch;
  const url = `http://127.0.0.1:${env["PORT"] || "3000"}/api/internal/cas-concrets/vagues`;
  const essais = o.essais ?? 24;
  let action: "reconcilier" | "purger" = "reconcilier";
  for (let i = 0; i < essais; i++) {
    await patienter(o.attendreMs ?? 5_000);
    try {
      const r = await appeler(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Revalidate-Secret": secret },
        body: JSON.stringify({ action }),
        signal: AbortSignal.timeout(30_000),
      });
      if (r.status !== 200) continue;
      if (action === "purger") return true;
      const bilan = (await r.json()) as { adresses?: number } | null;
      if (!bilan?.adresses) return true;
      action = "purger";
    } catch {
      // Le serveur n'écoute pas encore : on recommence.
    }
  }
  console.warn("[cas-concrets] réconciliation au démarrage non faite ; le worker la rejouera.");
  return false;
}
