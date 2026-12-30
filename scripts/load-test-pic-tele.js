/**
 * k6 — « pic télé » : montée brutale puis plateau, par paliers croissants de visites par seconde.
 * S'arrête au premier palier où p95 dépasse 2 s ou où les erreurs dépassent 1 %.
 *
 * LOCAL SEULEMENT : refuse de démarrer si la cible n'est pas localhost ou 127.0.0.1. Lancé par
 * `.github/workflows/test-de-charge.yml` ; à la main, contre une image lancée sur sa machine :
 *
 *   k6 run -e CIBLE=http://127.0.0.1:3000 -e MODE=tout-serveur scripts/load-test-pic-tele.js
 *
 * Variables : CIBLE, MODE (tout-serveur | appel-et-uniques), PALIERS (visites/s, ex. 10,25,50),
 * DUREE_S (durée d'un palier), SORTIE (fichier JSON du résumé).
 *
 * Seul le HTML est demandé (ni JS, ni CSS, ni images).
 */
import http from "k6/http";
import {
  choisirPage,
  construirePlan,
  lireDuree,
  lireMode,
  lirePaliers,
  pagesDuMode,
  verifierCible,
} from "./load-test-pic-tele-plan.js";

// Évalués à l'initialisation : une valeur refusée arrête k6 avant la première requête.
const CIBLE = verifierCible(__ENV.CIBLE || "http://127.0.0.1:3000");
const MODE = lireMode(__ENV.MODE);
const plan = construirePlan({
  mode: MODE,
  paliers: lirePaliers(__ENV.PALIERS),
  dureeS: lireDuree(__ENV.DUREE_S),
});
const PAGES = pagesDuMode(MODE);

export const options = {
  scenarios: plan.scenarios,
  thresholds: plan.thresholds,
  summaryTrendStats: ["med", "p(95)", "p(99)", "max"],
  // Une redirection n'est JAMAIS suivie : l'image est bâtie avec l'adresse publique du site, et la
  // suivre pourrait sortir de la machine, donc contourner la garde.
  maxRedirects: 0,
};

const PAGE_SERVIE = http.expectedStatuses(200);
const REDIRECTION = http.expectedStatuses(301, 302, 307, 308);

function demander(chemin, nom, attendu) {
  http.get(`${CIBLE}${chemin}`, {
    tags: { name: nom },
    responseCallback: attendu,
    timeout: "10s",
  });
}

export function setup() {
  return { debutMs: Date.now() };
}

export default function visite() {
  const page = choisirPage(PAGES, Math.random());
  if (page.cle === "racine") {
    demander("/", "/", REDIRECTION);
    demander("/fr", "/fr", PAGE_SERVIE);
  } else if (page.cle === "unique") {
    demander(`${page.chemin}tele-${__VU}-${__ITER}-${Date.now()}`, "/fr?fbclid", PAGE_SERVIE);
  } else {
    demander(page.chemin, page.chemin, PAGE_SERVIE);
  }
}

export function handleSummary(data) {
  const resume = JSON.stringify({
    mode: MODE,
    debutMs: data.setup_data && data.setup_data.debutMs,
    dureeTestMs: data.state.testRunDurationMs,
    fenetres: plan.fenetres,
    metriques: data.metrics,
  });
  const sortie = __ENV.SORTIE;
  return sortie ? { [sortie]: resume, stdout: `Résumé écrit : ${sortie}\n` } : { stdout: resume };
}
