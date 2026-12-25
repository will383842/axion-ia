/**
 * Audit des routes PUBLIQUES — audit de certification Qualiopi 2026-07-25.
 *
 * Passe les routes publiques statiques au harnais commun. `expect.soft` partout :
 * une route en défaut ne doit pas masquer l'état des autres — l'objet est de
 * RÉCOLTER, pas de s'arrêter au premier problème.
 *
 * ⚠️ L'en-tête annonçait « 119 routes » ; la liste en contenait 118, dont une
 * — `/fr/sections` — qui ne correspondait à AUCUNE route du dépôt et rendait
 * 404 jusqu'en production. Un chiffre écrit dans un commentaire n'est pas un
 * inventaire : celui-ci a survécu à la route qu'il comptait. Retirée le
 * 2026-08-21, en même temps que le conditionnement des deux routes gatées
 * ci-dessous.
 *
 * Cible par défaut : http://localhost:3000. Pour auditer la production :
 *   E2E_BASE_URL=https://axion-ia.com npx playwright test tests/e2e/qualiopi/public-routes.spec.ts --project=chromium
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { test, expect } from "@playwright/test";
import { casConcretsAllumes } from "../../../src/lib/cas-concrets/cle";
import { auditerPage } from "./_harness/audit-page";

// Lecture fs plutôt qu'`import ... from "*.json"` : la configuration ESM du dépôt
// exige un `import attribute` que Playwright ne fournit pas au chargement des specs.
const ICI = dirname(fileURLToPath(import.meta.url));
const toutesLesRoutes = JSON.parse(
  readFileSync(join(ICI, "_harness", "routes-publiques.json"), "utf8"),
) as string[];

/**
 * Deux routes n'existent QUE si la certification est revendicable.
 *
 * 🔴 2026-08-21 — la liste les contenait sans condition, et le premier relevé
 * réel de la suite les a rendues en 404. Ce n'était pas un défaut du produit :
 * `sitemap-images-services.xml/route.ts` les déclare dans
 * `PAGES_RESERVEES_AUX_CERTIFIES`, et elles sont donc fermées tant que
 * `QUALIOPI_CERTIFICATION_OBTENUE` ne vaut pas `"true"`. Vérifié : les deux
 * rendent 200 en production, où le drapeau est posé.
 *
 * Les GARDER sans condition, c'est deux rouges permanents sans rapport avec un
 * défaut — donc un gate qu'on n'ose plus rendre bloquant. Les SUPPRIMER, c'est
 * perdre leur couverture le jour où le drapeau est posé. On suit donc le
 * drapeau, exactement comme les pages elles-mêmes.
 *
 * ⚠️ Cela suppose que le processus Playwright et le serveur voient le MÊME
 * drapeau. C'est le cas en CI (même bloc `env` de job) et en local. Si un jour
 * ils divergent, ces deux routes rendront un faux rouge — et le message
 * d'échec, qui porte le statut HTTP, le dira.
 */
const ROUTES_SI_CERTIFIE = new Set(["/fr/certification-qualiopi"]);
const certificationRevendicable = process.env["QUALIOPI_CERTIFICATION_OBTENUE"] === "true";
/**
 * Pages d'avis — règle AUTOMATIQUE (src/content/preuves-sociales.ts, 2026-10-09).
 *
 * - `/fr/avis/deposer` (le formulaire de DÉPÔT) est ouvert EN PERMANENCE, même
 *   sans aucun avis publié : c'est par lui qu'arrivent les nouveaux avis. Il
 *   reste donc dans la liste SANS condition, et doit rendre 200.
 * - `/fr/avis` (le hub d'AFFICHAGE) rend un 404 VOULU tant qu'aucun avis n'est
 *   publié en base. La base e2e de la CI n'en contient pas : la route est
 *   retirée de la liste. Pour auditer une base qui en a (la production dès le
 *   premier avis publié), poser `E2E_AVIS_PUBLIES=true`.
 */
const ROUTES_SI_AVIS_PUBLIES = new Set(["/fr/avis"]);
const avisPublies = process.env["E2E_AVIS_PUBLIES"] === "true";
/**
 * Cas concrets — la route est auditée dès que la clé de refonte « cas-concrets » est allumée
 * (`casConcretsAllumes()`, src/lib/cas-concrets/cle.ts) : le hub 2027 répond alors en 200.
 * Clé éteinte, la page redirige en 301 vers /fr/methodologie (anciens cas retirés le 2026-11-08,
 * `CAS_CONCRETS_AFFICHES = false`) et sort de la liste ; `E2E_CAS_CONCRETS_AFFICHES=true` force l'audit.
 */
const ROUTES_SI_CAS_CONCRETS = new Set(["/fr/cas-concrets"]);
const casConcretsAffiches = process.env["E2E_CAS_CONCRETS_AFFICHES"] === "true";
const routes = toutesLesRoutes
  .filter((r) => certificationRevendicable || !ROUTES_SI_CERTIFIE.has(r))
  .filter((r) => avisPublies || !ROUTES_SI_AVIS_PUBLIES.has(r))
  .filter((r) => casConcretsAffiches || casConcretsAllumes() || !ROUTES_SI_CAS_CONCRETS.has(r));

/**
 * Routes dont le COÛT D'AUDIT dépasse le budget commun — mesuré, pas supposé.
 *
 * 🔴 2026-08-21. `/fr/implantations` rendait « Test timeout of 30000ms
 * exceeded », trois fois de suite. Mesuré contre la production, machine rapide,
 * sans concurrence : 8 693 723 octets de HTML, 22 558 nœuds, 2 279 liens, et
 * **62 210 ms rien que pour axe-core** — pour **0 violation bloquante**.
 *
 * 🔑 Le gate ne mesurait pas la page : il mesurait sa taille, et rendait le
 * verdict le plus inutile qui soit — rouge, sans cause.
 *
 * Le poids de cette page est un constat de PERFORMANCE, remonté séparément.
 * Ce test-ci doit dire si la page est saine, et le dire. L'exception porte donc
 * son chiffre et sa date : si le coût double encore, le rouge revient — et ce
 * commentaire le qualifiera au lieu de laisser chercher pendant des heures.
 */
const BUDGET_PAR_ROUTE: Record<string, number> = {
  "/fr/implantations": 240_000,
};

test.describe("@qualiopi-public routes publiques", () => {
  // 🔴 2026-08-22 — UN DÉLAI PLUS LONG QUE SON BUDGET NE PEUT JAMAIS EXPIRER.
  //
  // Famille de défauts symétrique de celle corrigée la veille. Un `timeout:`
  // soigneusement choisi, avec un message qui nomme la cause, est INATTEIGNABLE
  // si le budget du test qui l'englobe est plus court : c'est le budget qui
  // rend le verdict, et son message ne nomme rien.
  //
  // 🔑 Règle : le budget d'une suite doit être STRICTEMENT supérieur au plus
  // grand délai qui vit dedans — helpers importés compris. Verrouillé par
  // `tests/unit/e2e-harness/delai-interne-sous-le-budget.spec.ts`.
  //
  // Ici : `auditerPage` navigue avec `timeout: 45_000` (_harness/audit-page.ts,
  // `waitUntil: "networkidle"`), attend 400 ms d'hydratation, puis fait tourner
  // axe — pire cas ~60 s. Sous les 30 s par défaut de `playwright.config.ts`,
  // ce délai de 45 s ne pouvait PAS expirer : une route lente mourait sur
  // « Test timeout of 30000ms exceeded », sans jamais nommer la route.
  // `BUDGET_PAR_ROUTE` reste au-dessus pour `/fr/implantations` (240 s).
  test.describe.configure({ mode: "parallel", timeout: 90_000 });

  for (const route of routes) {
    test(`page ${route}`, async ({ page }, info) => {
      const budget = BUDGET_PAR_ROUTE[route];
      if (budget !== undefined) test.setTimeout(budget);
      const r = await auditerPage(page, route);
      await info.attach(`${route.replace(/\//g, "_")}.json`, {
        body: JSON.stringify(r, null, 2),
        contentType: "application/json",
      });

      expect.soft(r.statut, "HTTP").toBe(200);
      expect.soft(r.erreursConsole, "erreurs console").toEqual([]);
      expect.soft(r.requetesEnEchec, "requêtes en échec").toEqual([]);
      expect.soft(r.axeBloquant, "a11y serious/critical").toEqual([]);
      expect.soft(r.textesInterdits, "texte interdit").toEqual([]);
      // Le message porte le DÉTAIL : sans lui, l'échec dit « ça déborde » et
      // rien d'autre, et 56 routes rouges ne se distinguent pas d'un artefact
      // de mesure. Le JSON attaché ci-dessus garde la trace complète.
      expect
        .soft(
          r.debordementA,
          "débordement horizontal — ce qui POUSSE : " +
            JSON.stringify(r.debordementCoupables) +
            // La police va DANS le message d'échec, pas seulement dans le JSON
            // attaché : un débordement de quelques pour cent ne se lit pas
            // pareil selon que la page est rendue avec sa fonte ou avec le
            // repli `local("Arial")`, dont `size-adjust` ne corrige que les
            // métriques verticales. C'est l'information qui manquait pendant
            // toute la session du 2026-08-21.
            " · police : " +
            JSON.stringify(r.fonte),
        )
        .toEqual([]);
    });
  }
});
