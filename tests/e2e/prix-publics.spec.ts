// R7 — ordre de Williams du 08/11/2026 : « il ne faut plus de prix affichés pour les
// formations, les audits ou autres. La seule chose à mettre en avant est la journée audit à
// 1 490 €. TOUT LE RESTE, IL NE FAUT PLUS RIEN AFFICHER NULLE PART. »
//
// Garde sur le HTML RENDU (serveur) des pages publiques stratégiques et des canaux machine :
// texte visible, balises meta, JSON-LD et charge RSC compris. Les gardes unitaires du lot R7
// verrouillent chaque couche (interrupteur `pricing.ts`, jetons de prose, pages, JSON-LD,
// llms, chatbot) ; celle-ci est le filet de bout en bout.
//
// ⚠️ Rouge tant que les PR fix/prix-* ne sont pas toutes fusionnées : à fusionner EN DERNIER.
// Tour France IA (`/tour-france-ia`) : hors périmètre (chantier séparé, événement daté).

import { expect, test } from "@playwright/test";

/** Pages publiques et canaux machine contrôlés. */
const URLS = [
  "/fr",
  "/fr/tarifs",
  "/fr/formations",
  "/fr/catalogue",
  "/fr/audit",
  "/fr/audit/cible",
  "/fr/un-a-un",
  "/fr/un-a-un/par-ville/lyon",
  "/fr/implementation",
  "/fr/implantations/auvergne-rhone-alpes/lyon",
  "/fr/comparaisons",
  "/fr/a-propos",
  "/fr/faq",
  "/llms.txt",
  "/llms-full.txt",
  "/fr/faq/feed.xml",
] as const;

/**
 * Ramène les espaces insécables, entités HTML et échappements JSON (charge RSC, JSON-LD) à
 * une forme simple, pour que la détection reste LINÉAIRE : une version précédente à
 * quantificateurs optionnels imbriqués backtrackait sans fin sur 650 Ko de HTML.
 */
function normaliser(corps: string): string {
  return corps
    .replace(
      /&nbsp;|&#160;|&#x202f;|&#xa0;|&#8239;|&#8201;|&thinsp;|&#x2009;|\\+u00a0|\\+u202f|\\+u2009| | | /gi,
      " ",
    )
    .replace(/&euro;|\\+u20ac/gi, "€");
}

/** La Journée IA : seul montant permis. */
const JOURNEE = /(?<!\d ?)1 ?490(?! ?\d) ?(?:€|EUR\b)/g;

/**
 * Chiffres en euros qui ne sont PAS un prix d'Axion-IA, retirés avant la recherche :
 * - un gain annoncé « X k€ à Y M€ par an » (sujet des gains chiffrés, hors R7) ;
 * - les tranches de budget du formulaire de diagnostic (« < 1 000 € », « 1-5 k€ »…),
 *   saisies par le visiteur ;
 * - un volume annuel côté client (« 200 k€ de projets/an », « 500 k€/an ») ;
 * - le seuil de 5 000 € HT des conditions de paiement (CGV) — sujet « paiement visible »
 *   de l'audit d'harmonie (Z2-06/07), pas un prix.
 */
const HORS_SUJET = [
  /(?<![\d.,])\d[\d.,]* ?[kM]€(?: ?(?:à|-|–) ?\d[\d.,]* ?[kM]€)? par an/g,
  /(?<![\d.,])\d[\d.,]* ?[kM]€(?: de projets)?\/an/g,
  /(?:inférieure? à|&gt;|>|\\u003e) 5 000 € HT/g,
  /\{[^{}]*lt_1k[^{}]*\}/g,
];

/** Un montant en euros : « 1 900 € », « 790 € HT », « 2 k€ », « 1 M€ », « €490 ». */
const MONTANT =
  /(?<![\d.,]|\d )\d[\d.,]*(?: \d[\d.,]*)* ?[kM]?(?:€|EUR\b|[Ee]uros?\b)|(?:€|EUR) ?\d|\\?"(?:price|lowPrice|highPrice|minPrice|maxPrice)\\?" ?: ?\\?"?(?!1490\b|0\b)\d|product:price:amount/g;

/**
 * EXCEPTION ÉTROITE ET JUSTIFIÉE — exemple de calcul (maquette v4 validée par Williams).
 * La phrase « Exemple type : 6 h de relances par semaine, à 35 € de l'heure, sur 45 semaines
 * travaillées, c'est 9 450 € de temps payé chaque année » (accueil, bloc « Exemple type » ;
 * Journée IA, carte des gains et bloc « Le calcul ») est un calcul de temps perdu côté
 * ENTREPRISE CLIENTE (6 h × 45 sem. × 35 €/h, cf. `EXEMPLE_TYPE` dans
 * `src/content/journee-ia-commun.ts`) : ce n'est le tarif d'aucune offre d'Axion-IA.
 * Ne sont exemptés que ces deux montants exacts, et seulement sur `/fr` et `/fr/journee-ia`
 * (« 9 450 € » seulement s'il est suivi, dans les 2 500 caractères, de « de temps payé » : le montant est dans un badge, la légende vient après le balisage). Tout autre montant reste interdit.
 */
const URLS_EXEMPLE_DE_CALCUL = new Set(["/fr", "/fr/journee-ia"]);
const EXEMPLE_DE_CALCUL = [
  /(?<![\d.,])35 € de l(?:’|'|&#x27;|&#39;|\\+u2019)heure/g,
  /(?<![\d.,])9 450 €/g,
];

/**
 * EXCEPTION ÉTROITE (25/11/2026, décision du pilote) — deux montants de CONDITIONS, pas des prix :
 * (a) le seuil de remboursement « moins de 10 000 € HT de gains par an » = `SEUIL_REMBOURSEMENT_EUR`
 *     (règle de l'affiche, décision du 11/12/2026 ; `seuilGarantieEur()`, `src/content/journee-ia-commun.ts`). Littéral ici (le test e2e
 *     n'importe pas `src/`) ; `tests/unit/ci/prix-publics-seuil-garantie.spec.ts` vérifie qu'il
 *     égale la constante. Toléré UNIQUEMENT à moins de 200 caractères de « gains identifiés »
 *     ou « n’atteignent pas » ;
 * (b) « …intégration d'au moins 5 000 € HT » (ancré sur cette phrase) : condition de la déduction (`SEUIL_DEVIS_DEDUCTION_EUR`), sous
 *     sa forme brute, échappée (&#x27; / ') ou RSC. Aucun autre montant n'est exempté.
 */
const SEUIL_GARANTIE_LITTERAL = /(?<![\d.,])10 000 €/g;
const MOTS_GARANTIE =
  /gains identifi|n(?:’|'|&#x27;|&#39;)atteign\w* pas|n(?:’|'|&#x27;|&#39;)atteint pas/;
const CONDITION_DEDUCTION =
  /(?:intégration d(?:’|'|&#x27;|&#39;|\\+u2019)au moins|mise en place atteint au moins) 5 000 € HT/g;
const FENETRE_GARANTIE = 200;
// Clé React de la tuile « Moins de 10 000 € HT / de gains identifiés » dans le flux RSC : `"li","Moins de 10 000 € HT"`.
// La légende vient après les classes Tailwind, au-delà de la fenêtre ; seule cette clé est tolérée.
const CLE_RSC_TUILE_GARANTIE = /li\\+",\\+"(?:Moins de )?10 (?:000 |k)€(?: HT)?(?=\\+")/g;

function retirerConditionsNonTarifaires(t: string): string {
  let out = t.replace(CONDITION_DEDUCTION, "").replace(CLE_RSC_TUILE_GARANTIE, "li");
  out = out.replace(SEUIL_GARANTIE_LITTERAL, (m, offset: number) => {
    const voisinage = out.slice(
      Math.max(0, offset - FENETRE_GARANTIE),
      offset + m.length + FENETRE_GARANTIE,
    );
    return MOTS_GARANTIE.test(voisinage) ? "" : m;
  });
  return out;
}

/**
 * EXCEPTION ÉTROITE (maquette validée, page Journée IA) — quatre montants DÉRIVÉS du prix de la
 * Journée IA ou de ses conditions, pas des tarifs d'une autre offre. Chacun n'est toléré que dans
 * sa phrase exacte et seulement sur `/fr/journee-ia` ; aucun montant nu, aucun autre prix :
 * - « soit 1 788 € TTC, pour jusqu'à 15 personnes » : le TTC de 1 490 € HT (× 1,2,
 *   `prixJourneeTtcEur()`), réponse de la FAQ et son JSON-LD FAQPage ;
 * - « Moins de 100 € HT par personne formée, pour un groupe de 15 » : 1 490 € / 15 = 99,33 €,
 *   arrondi à la dizaine strictement supérieure (`plafondParPersonne()`) ;
 * - « devis de mise en place recommandée dans votre rapport, au moins 5 000 € HT sur la
 *   mise en service seulement » : seuil de la déduction d'une automatisation ou d'une intégration
 *   (`SEUIL_DEVIS_DEDUCTION_EUR`, CGV art. 47.7) ;
 * - « 45 semaines × 35 €/h = 15 750 € HT par an, avant déduction des abonnements » : exemple
 *   fictif de gains identifiés chez le CLIENT (10 h × 45 sem. × 35 €/h), `exempleCalcul()` ;
 * - « Les ventes possibles vous sont présentées à part : elles ne comptent pas dans les 10 000 € » :
 *   ligne validée le 29/12/2026 (CGV art. 47.10 b), le seuil de la garantie, pas un tarif.
 * `tests/unit/ci/…` ne recalcule pas ces valeurs : les cas ci-dessous prouvent que la phrase
 * est ancrée (hors de sa phrase ou sur une autre page, le montant fait échouer le contrôle).
 */
const URL_JOURNEE_IA = "/fr/journee-ia";
const APOS = "(?:’|'|&#x27;|&#39;|\\\\+u2019)";
const PHRASES_JOURNEE_IA: RegExp[] = [
  new RegExp(`soit 1 788 € TTC, pour jusqu${APOS}à 15 personnes`, "g"),
  /Moins de 100 € HT par personne form(?:é|\\+u00e9|&eacute;)e, pour un groupe de 15/g,
  /devis de mise en place recommand(?:é|\\+u00e9|&eacute;)e dans votre rapport, au moins 5 000 € HT sur la mise en service seulement/g,
  /45 semaines × 35 €\/h = 15 750 € HT par an, avant d(?:é|\\+u00e9|&eacute;)duction des abonnements/g,
  /Les ventes possibles vous sont pr(?:é|\\+u00e9|&eacute;)sent(?:é|\\+u00e9|&eacute;)es (?:à|\\+u00e0|&agrave;) part : elles ne comptent pas dans les 10 000 €/g,
];

/**
 * EXCEPTION ÉTROITE (maquette validée, page Mise en place, groupe 2) — la CONDITION de la déduction des 1 490 € HT
 * (devis d'automatisation ou d'intégration d'au moins 5 000 € HT, `SEUIL_DEVIS_DEDUCTION_EUR`, CGV art. 47.7),
 * sous sa forme « recommandée dans le rapport, signé sous 60 jours ». C'est un seuil de condition, pas un tarif.
 * Tolérée dans sa phrase exacte et seulement sur `/fr/implementation` ; aucun autre montant n'y est exempté.
 */
const URL_MISE_EN_PLACE = "/fr/implementation";
const PHRASE_MISE_EN_PLACE = new RegExp(
  `devis de mise en place d${APOS}une automatisation ou d${APOS}une int(?:é|\\\\+u00e9|&eacute;)gration recommand(?:é|\\\\+u00e9|&eacute;)e dans le rapport, sign(?:é|\\\\+u00e9|&eacute;) sous 60 jours, d${APOS}au moins 5 000 € HT \\(hors abonnements, h(?:é|\\\\+u00e9|&eacute;)bergement, maintenance\\)`,
  "g",
);

/**
 * EXCEPTION ÉTROITE (REFONTE-468) — la même condition de déduction, dans la réponse de référence « Une automatisation IA
 * pour une PME » (`src/content/questions-reference.ts`), reprise par les fichiers machine. Seuil de condition, pas un
 * tarif : phrase exacte, et seulement dans `/llms.txt` et `/llms-full.txt`.
 */
const URLS_REPONSE_AUTOMATISATION = new Set(["/llms.txt", "/llms-full.txt"]);
const PHRASE_REPONSE_AUTOMATISATION = new RegExp(
  `devis d${APOS}automatisation ou de mise en place d${APOS}au moins 5 000 € HT, pour une solution recommand(?:é|\\\\+u00e9|&eacute;)e dans votre rapport`,
  "g",
);

function retirerPhrasesJourneeIa(t: string): string {
  let out = t;
  for (const r of PHRASES_JOURNEE_IA) out = out.replace(r, "");
  return out;
}

function montantsInterdits(corps: string, url?: string): string[] {
  let t = normaliser(corps);
  if (url === URL_JOURNEE_IA) t = retirerPhrasesJourneeIa(t);
  if (url === URL_MISE_EN_PLACE) t = t.replace(PHRASE_MISE_EN_PLACE, "");
  if (url && URLS_REPONSE_AUTOMATISATION.has(url)) {
    t = t.replace(PHRASE_REPONSE_AUTOMATISATION, "");
  }
  t = t.replace(JOURNEE, "");
  for (const r of HORS_SUJET) t = t.replace(r, "");
  t = retirerConditionsNonTarifaires(t);
  // « 9 450 € » n'est exempté que si la page porte bien la légende « de temps pay… » (le « é »
  // peut être échappé dans le flux RSC : on ne teste donc que le préfixe).
  if (url && URLS_EXEMPLE_DE_CALCUL.has(url) && /de temps pay/.test(t)) {
    for (const r of EXEMPLE_DE_CALCUL) t = t.replace(r, "");
  }
  return [...t.matchAll(MONTANT)].map((m) =>
    t.slice(Math.max(0, m.index - 60), m.index + m[0].length + 20).replace(/\s+/g, " "),
  );
}

test.describe("R7 — aucun prix public sauf la Journée IA", () => {
  // Budget de la suite > délai de chaque requête (60 s) : le délai de la requête peut expirer
  // et nommer l'URL lente, au lieu d'un dépassement de budget muet.
  test.describe.configure({ timeout: 90_000 });

  for (const url of URLS) {
    test(`${url} n'affiche aucun montant hors Journée IA`, async ({ request }) => {
      const res = await request.get(url, { maxRedirects: 5, timeout: 60_000 });
      expect(res.status(), url).toBeLessThan(400);
      // Une route supprimée qui redirige vers /fr passerait en vert sans rien vérifier.
      expect(new URL(res.url()).pathname, url).toBe(url);
      const corps = await res.text();
      expect(montantsInterdits(corps, url), url).toEqual([]);
    });
  }

  test("/fr/journee-ia affiche bien 1 490 € HT, et aucun autre montant", async ({ request }) => {
    const res = await request.get("/fr/journee-ia", { timeout: 60_000 });
    expect(res.status()).toBeLessThan(400);
    const corps = await res.text();
    expect(normaliser(corps)).toMatch(/(?<!\d ?)1 490 € HT/);
    expect(montantsInterdits(corps, URL_JOURNEE_IA)).toEqual([]);
  });
});

test.describe("R7 — les exemptions de la Journée IA sont ancrées sur leur phrase", () => {
  const P1 = "La Journée IA coûte 1 490 € HT, soit 1 788 € TTC, pour jusqu’à 15 personnes formées.";
  const P2 = "Moins de 100 € HT par personne formée, pour un groupe de 15.";
  const P3 =
    "devis de mise en place recommandée dans votre rapport, au moins 5 000 € HT sur la mise en service seulement";
  const P4 =
    "15 semaines… 45 semaines × 35 €/h = 15 750 € HT par an, avant déduction des abonnements.";
  const P6 =
    "Les ventes possibles vous sont présentées à part : elles ne comptent pas dans les 10 000 €.";

  test("les cinq phrases exactes sont tolérées sur /fr/journee-ia", () => {
    for (const p of [P1, P2, P3, P4, P6]) {
      expect(montantsInterdits(p, URL_JOURNEE_IA), p).toEqual([]);
    }
  });

  test("la condition de déduction de la Mise en place est tolérée sur /fr/implementation seulement", () => {
    const P5 =
      "Déduction (CGV art. 47.7) : devis de mise en place d'une automatisation ou d'une intégration recommandée dans le rapport, signé sous 60 jours, d'au moins 5 000 € HT (hors abonnements, hébergement, maintenance)";
    expect(montantsInterdits(P5, URL_MISE_EN_PLACE)).toEqual([]);
    expect(montantsInterdits(P5, "/fr/audit").length).toBeGreaterThan(0);
    expect(montantsInterdits(`${P5} puis 790 € HT`, URL_MISE_EN_PLACE).length).toBeGreaterThan(0);
  });

  test("la condition de déduction de la réponse « automatisation » est tolérée dans les llms seulement", () => {
    const P7 =
      "déduits d’un devis d’automatisation ou de mise en place d’au moins 5 000 € HT, pour une solution recommandée dans votre rapport";
    for (const url of URLS_REPONSE_AUTOMATISATION) {
      expect(montantsInterdits(P7, url), url).toEqual([]);
      expect(montantsInterdits(`${P7} puis 790 € HT`, url).length, url).toBeGreaterThan(0);
      expect(montantsInterdits("Un devis d’au moins 5 000 € HT.", url).length).toBeGreaterThan(0);
    }
    expect(montantsInterdits(P7, "/fr/tarifs").length).toBeGreaterThan(0);
  });

  test("les mêmes phrases restent interdites sur toute autre page", () => {
    for (const url of ["/fr", "/fr/tarifs", "/fr/audit"]) {
      for (const p of [P1, P2, P3, P4, P6]) {
        expect(montantsInterdits(p, url).length, `${url} : ${p}`).toBeGreaterThan(0);
      }
    }
    expect(montantsInterdits(P1).length).toBeGreaterThan(0);
  });

  test("un de ces montants hors de sa phrase échoue, même sur /fr/journee-ia", () => {
    for (const nu of [
      "Le TTC est de 1 788 € TTC.",
      "Formation : moins de 100 € HT par personne.",
      "Votre devis atteint au moins 5 000 € HT.",
      "Vous gagnez 15 750 € HT par an.",
      "soit 1 788 € TTC, pour jusqu’à 20 personnes",
    ]) {
      expect(montantsInterdits(nu, URL_JOURNEE_IA).length, nu).toBeGreaterThan(0);
    }
  });

  test("tout autre prix à côté d'une phrase exemptée échoue", () => {
    for (const p of [P1, P2, P3, P4, P6]) {
      for (const autre of ["Audit à 790 € HT.", "Formation 1 900 €", "À partir de 2 k€"]) {
        expect(
          montantsInterdits(`${p} ${autre}`, URL_JOURNEE_IA).length,
          `${p} ${autre}`,
        ).toBeGreaterThan(0);
      }
    }
  });
});
