/**
 * Processus à part : le VRAI worker du pilotage SEO, avec un faux Google (558). Lancé et tué par
 * `inspection-coupures.spec.ts`. Aucun appel ne sort : `fetch` est remplacé avant tout import.
 *
 * Réglages : FAUX_DELAI_MS (durée d'une réponse), FAUX_PLANTE (chemin qui tue le processus),
 * FAUX_REFUS_DE et FAUX_REFUS_MS (429 à partir de cet appel, pendant cette durée).
 */
import Redis from "ioredis";

const journal = new Redis(process.env["REDIS_URL"]!);
const delai = Number(process.env["FAUX_DELAI_MS"] ?? "100");
let refusJusqua = 0;
const reponse = (status: number, corps: unknown) =>
  new Response(JSON.stringify(corps), { status, headers: { "content-type": "application/json" } });

globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
  const url = String(u instanceof Request ? u.url : u);
  if (url.includes("oauth2.googleapis.com")) {
    return reponse(200, { access_token: "factice", expires_in: 3600 });
  }
  if (!url.includes("urlInspection/index:inspect")) throw new Error("sortie interdite en essai");
  const page = (JSON.parse(String(init?.body)) as { inspectionUrl: string }).inspectionUrl;
  const n = await journal.rpush("faux:appels", new URL(page).pathname);
  await journal.rpush("faux:heures", Date.now());
  await new Promise((ok) => setTimeout(ok, delai));
  if (process.env["FAUX_PLANTE"] && page.endsWith(process.env["FAUX_PLANTE"])) {
    process.kill(process.pid, "SIGKILL");
  }
  const refusDe = Number(process.env["FAUX_REFUS_DE"] ?? "0");
  if (refusDe > 0 && n >= refusDe) {
    refusJusqua ||= Date.now() + Number(process.env["FAUX_REFUS_MS"]);
    if (Date.now() < refusJusqua) {
      await journal.incr("faux:refus");
      return reponse(429, {});
    }
  }
  return reponse(200, {
    inspectionResult: {
      indexStatusResult: { verdict: "PASS", coverageState: "Envoyée et indexée" },
    },
  });
}) as typeof fetch;

async function main(): Promise<void> {
  const { startSeoPilotageWorker } = await import("@/server/queue/workers/seo-pilotage-worker");
  const worker = startSeoPilotageWorker();
  // Même arrêt que `src/server/queue/worker.ts`.
  process.on("SIGTERM", () => void worker.close().then(() => process.exit(0)));
  await worker.waitUntilReady();
  process.stdout.write("PRET\n");
}
void main();
