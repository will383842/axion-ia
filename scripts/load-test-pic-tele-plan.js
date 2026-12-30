/**
 * Plan du test « pic télé » : la garde d'adresse, les pages, les paliers et les seuils.
 *
 * Module PUR (aucun import k6) : lu par `scripts/load-test-pic-tele.js` (k6) et par les tests
 * Vitest (`tests/unit/ci/test-de-charge.spec.ts`).
 */

/** p95 au-delà duquel un palier est rompu (ms). */
export const SEUIL_P95_MS = 2000;
/** Part de requêtes en erreur au-delà de laquelle un palier est rompu. */
export const SEUIL_ERREURS = 0.01;
/** Montée brutale au début de chaque palier (s). */
export const MONTEE_S = 5;
/** Temps laissé aux requêtes en vol entre deux paliers (s). */
export const PAUSE_S = 10;
/** Les seuils ne sont jugés qu'après ce délai dans le palier (s). */
export const DELAI_AVANT_ARRET_S = 20;

/** Durée totale au-delà de laquelle le workflow (60 min, préparation comprise) couperait le test (s). */
export const DUREE_TOTALE_MAX_S = 2700;

export const PALIERS_PAR_DEFAUT = "10,25,50,100,200,400";
export const DUREE_PAR_DEFAUT_S = 60;

/** Répartition des VISITES, en pour cent (somme = 100). `passe` = arrive au serveur derrière un cache. */
export const PAGES = [
  { cle: "racine", chemin: "/", part: 10, passe: false },
  { cle: "accueil", chemin: "/fr", part: 30, passe: false },
  { cle: "tarifs", chemin: "/fr/tarifs", part: 15, passe: false },
  { cle: "contact", chemin: "/fr/contact", part: 10, passe: false },
  { cle: "appel", chemin: "/fr/appel", part: 15, passe: true },
  { cle: "unique", chemin: "/fr?fbclid=", part: 20, passe: true },
];

/**
 * `tout-serveur` : toutes les visites arrivent au serveur (aucun cache devant).
 * `appel-et-uniques` : un cache servirait le reste ; seuls `/fr/appel` et les adresses uniques
 * arrivent au serveur. Le palier reste exprimé en VISITES par seconde.
 */
export const MODES = ["tout-serveur", "appel-et-uniques"];

/**
 * GARDE : le test ne vise qu'une machine locale. Toute autre adresse est refusée, avant la moindre
 * requête. Ni chemin, ni identifiants, ni nom qui « ressemble » à localhost.
 */
export function verifierCible(cible) {
  const trouve = /^https?:\/\/(localhost|127\.0\.0\.1)(:([0-9]{1,5}))?\/?$/.exec(String(cible));
  if (!trouve || Number(trouve[3] || 80) > 65535) {
    throw new Error(
      `Cible refusée : « ${cible} ». Ce test de charge ne vise que http://localhost ou ` +
        "http://127.0.0.1 (port facultatif), jamais un site en ligne.",
    );
  }
  return String(cible).replace(/\/$/, "");
}

export function lireMode(valeur) {
  const mode = valeur || MODES[0];
  if (!MODES.includes(mode)) throw new Error(`MODE inconnu : « ${mode} » (${MODES.join(", ")}).`);
  return mode;
}

/** Paliers en visites par seconde : entiers strictement croissants. */
export function lirePaliers(valeur) {
  const paliers = String(valeur || PALIERS_PAR_DEFAUT)
    .split(",")
    .map((v) => Number(v.trim()));
  const croissants = paliers.every(
    (p, i) => Number.isInteger(p) && p >= 1 && p <= 2000 && (i === 0 || p > paliers[i - 1]),
  );
  if (!croissants) {
    throw new Error(`PALIERS invalides : « ${valeur} » (entiers croissants de 1 à 2000).`);
  }
  return paliers;
}

export function lireDuree(valeur) {
  const duree = Number(valeur || DUREE_PAR_DEFAUT_S);
  if (!Number.isInteger(duree) || duree < 30 || duree > 600) {
    throw new Error(`DUREE_S invalide : « ${valeur} » (entier de 30 à 600).`);
  }
  return duree;
}

export function pagesDuMode(mode) {
  return mode === "appel-et-uniques" ? PAGES.filter((p) => p.passe) : PAGES;
}

/** Page tirée selon les parts ; `alea` dans [0, 1[. */
export function choisirPage(pages, alea) {
  const total = pages.reduce((s, p) => s + p.part, 0);
  let reste = alea * total;
  for (const page of pages) {
    reste -= page.part;
    if (reste < 0) return page;
  }
  return pages[pages.length - 1];
}

/** Un scénario k6 par palier, l'un après l'autre, et les seuils propres à chacun. */
export function construirePlan({ mode, paliers, dureeS }) {
  const totalS = paliers.length * (dureeS + PAUSE_S);
  if (totalS > DUREE_TOTALE_MAX_S) {
    throw new Error(
      `Test trop long : ${totalS} s pour ${paliers.length} paliers (au plus ${DUREE_TOTALE_MAX_S} s). ` +
        "Réduire la durée ou le nombre de paliers.",
    );
  }
  const part = pagesDuMode(mode).reduce((s, p) => s + p.part, 0);
  const scenarios = {};
  const thresholds = {};
  const fenetres = [];
  paliers.forEach((visites, i) => {
    const nom = `palier${i + 1}`;
    const debutS = i * (dureeS + PAUSE_S);
    // Cadence exprimée pour 100 s : `visites × part` reste entier.
    const cadence = visites * part;
    const parSeconde = Math.ceil(cadence / 100);
    scenarios[nom] = {
      executor: "ramping-arrival-rate",
      startTime: `${debutS}s`,
      startRate: 0,
      timeUnit: "100s",
      preAllocatedVUs: Math.min(parSeconde * 2 + 5, 500),
      maxVUs: Math.min(parSeconde * 10 + 20, 2000),
      stages: [
        { target: cadence, duration: `${MONTEE_S}s` },
        { target: cadence, duration: `${dureeS - MONTEE_S}s` },
      ],
      gracefulStop: `${PAUSE_S}s`,
    };
    const arret = { abortOnFail: true, delayAbortEval: `${debutS + DELAI_AVANT_ARRET_S}s` };
    thresholds[`http_req_duration{scenario:${nom}}`] = [
      { threshold: `p(95)<=${SEUIL_P95_MS}`, ...arret },
    ];
    thresholds[`http_req_failed{scenario:${nom}}`] = [
      { threshold: `rate<=${SEUIL_ERREURS}`, ...arret },
    ];
    // Seuils toujours vrais : ils font seulement apparaître ces sous-mesures dans le résumé.
    thresholds[`http_reqs{scenario:${nom}}`] = ["count>=0"];
    thresholds[`dropped_iterations{scenario:${nom}}`] = ["count>=0"];
    fenetres.push({ nom, visites, debutS, dureeS });
  });
  return { scenarios, thresholds, fenetres };
}
