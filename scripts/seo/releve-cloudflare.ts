/**
 * R14 : affiche les réglages Cloudflare actuels, au format de `CLOUDFLARE_DERIVE_REFERENCE`.
 * Lecture seule. La sortie va dans le dépôt PRIVÉ des plans, jamais dans celui-ci.
 *   CLOUDFLARE_LECTURE_TOKEN=… CLOUDFLARE_ZONE_ID=… pnpm tsx scripts/seo/releve-cloudflare.ts
 */
import { releverReglages } from "../../src/server/seo-pilotage/cloudflare-derive/releve";

void releverReglages().then((r) => {
  if (r.statut !== "ok") {
    console.error(r.raison);
    process.exitCode = 1;
    return;
  }
  if (r.illisibles.length > 0) console.error(`Illisibles : ${r.illisibles.join(", ")}`);
  console.log(JSON.stringify(r.reglages));
});
