// « E-mails lus en file » : lit les tâches posées dans la file Redis LOCALE `emails` (aucun worker d'e-mails ne
// tourne : rien n'est envoyé) et les rend avec les vrais gabarits. Imprime destinataire, objet, texte du corps,
// et signale les mots interdits (garde A10 : « généré par IA » et formules de promesse).
// Lancer : PAGES_COLLABORATEURS_BAC_A_SABLE=1 … pnpm exec tsx tests/e2e/pages-collaborateurs/emails-en-file.ts [filtre]
import "./outils";

import Redis from "ioredis";

import { renderEmailTemplate } from "@/lib/email/templates";

const INTERDITS = [/généré(e)? par (une )?IA/i, /\bgaranti/i, /sans engagement de résultat/i];

void (async () => {
  const filtre = process.argv[2] ?? "";
  const redis = new Redis(process.env["REDIS_URL"] ?? "redis://127.0.0.1:6381");
  const cles = (await redis.keys("bull:emails:*")).sort();
  for (const cle of cles) {
    if ((await redis.type(cle)) !== "hash") continue;
    const data = await redis.hget(cle, "data");
    if (!data || (filtre && !data.includes(filtre))) continue;
    const job = JSON.parse(data) as {
      template: string;
      to: string;
      locale?: string;
      payload: unknown;
    };
    try {
      const r = await renderEmailTemplate(
        job.template as never,
        (job.locale ?? "fr") as never,
        job.payload as Record<string, unknown>,
        { destinataire: job.to },
      );
      const texte = r.text.replace(/[\u200b-\u200f\u2060\ufeff\u034f]/g, "").replace(/\s+/g, " ");
      const mots = INTERDITS.filter((m) => m.test(texte)).map(String);
      process.stdout.write(
        `--- ${job.template} → ${job.to}\nobjet : ${r.subject}\n${texte.slice(0, Number(process.env["LONG"] ?? 900))}\nmots interdits : ${mots.length ? mots.join(" ") : "aucun"}\n`,
      );
    } catch (e) {
      process.stdout.write(
        `--- ${job.template} → ${job.to} : rendu impossible (${(e as Error).message.slice(0, 80)})\n`,
      );
    }
  }
  redis.disconnect();
  process.exit(0);
})();
