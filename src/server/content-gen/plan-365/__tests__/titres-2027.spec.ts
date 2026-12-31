import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { construire, pageExiste } from "../../../../../scripts/contenu/titres-2027-vers-ts.mjs";
import { listGlossaryTermSlugs } from "../../../../content/glossary-extension";
import { slugify } from "../../../../lib/slug";
import { cleIntention } from "../../porte-qualite/intentions-registre";
import { PLAN_365 } from "../donnees";
import { PLAN_COMPLET } from "../plan-complet";
import {
  preControleSujet,
  sujetsDus,
  tickPlan365,
  type PortsPlan365,
  SUJETS_PLAN_PAR_JOUR,
} from "../plan-365";
import { CLIENT_SECTOR_SLUGS } from "../../../../content/sectors";
import { REALISATIONS } from "../../../realisations-concretes/donnees.generated";
import { TITRES_2027_PRIORITE } from "../titres-2027-donnees";
import { construireVuePlan365 } from "../vue-console";
import type { SujetPlan365 } from "../types";

/** Promesses de résultat refusées par la charte (angle, titre et meta_titre). « garantie » au sens juridique (retenue de garantie, sous garantie) reste permis. */
const PROMESSE =
  /\b(garanti(?:t|r|ssons|ssez)?|résultats? garantis?|sans risque|doubl\w+ (?:votre|vos)|multipli\w+|x ?\d|\d+ ?%|taux de réussite|en quelques secondes|vendre plus|et les gagner|gagner en marge|gagner de l'argent|gagner plus)\b|(?<!retenue de |sous )\bgarantie\b|\d+ ?(?:€|euros?|k€)/i;

/** Anciens slogans, supprimés partout (décision de Will, 2026-12-22). */
const ANCIENS_SLOGANS =
  /l['’]IA prépare, vous validez|partenaire IA de bout en bout|cabinet IA opérationnel|de l['’]idée à l['’]impact/i;

const racine = join(__dirname, "../../../../..");
const csv = readFileSync(join(racine, "docs/contenu/titres-2027-priorite.csv"), "utf8");

describe("liste prioritaire 2027 — données de cadrage (lot 5)", () => {
  const SECTEURS = new Set(CLIENT_SECTOR_SLUGS as readonly string[]);
  const sujets = TITRES_2027_PRIORITE;

  it("motCle : 2 à 6 mots, 60 caractères au plus, jamais égal au titre", () => {
    for (const s of sujets) {
      const mots = s.motCle.trim().split(/\s+/).length;
      expect(mots, `${s.id} « ${s.motCle} »`).toBeGreaterThanOrEqual(2);
      expect(mots, `${s.id} « ${s.motCle} »`).toBeLessThanOrEqual(6);
      expect(s.motCle.length, s.id).toBeLessThanOrEqual(60);
      expect(s.motCle.trim().toLowerCase(), s.id).not.toBe(s.question.trim().toLowerCase());
    }
  });

  it("motCle unique sur tout le plan complet (365 + 200)", () => {
    const vus = new Map<string, string>();
    for (const s of PLAN_COMPLET) {
      const cle = s.motCle.trim().toLowerCase();
      expect(vus.has(cle), `${s.id} reprend le motCle de ${vus.get(cle)} : « ${s.motCle} »`).toBe(
        false,
      );
      vus.set(cle, s.id);
    }
  });

  it("motCle : aucune collision sur cleIntention ni sur slugify (565 sujets)", () => {
    for (const [nom, cle] of [
      ["cleIntention", (m: string) => cleIntention(m)],
      ["slugify", (m: string) => slugify(m)],
    ] as const) {
      const vus = new Map<string, string>();
      for (const s of PLAN_COMPLET) {
        const k = cle(s.motCle);
        expect(k.length, `${s.id} : clé ${nom} vide`).toBeGreaterThan(0);
        expect(vus.has(k), `${s.id} et ${vus.get(k)} : même ${nom} « ${k} »`).toBe(false);
        vus.set(k, s.id);
      }
    }
  });

  it("realisation_ids : 3 au plus, forme AO-01, sans doublon, et chaque fiche existe dans REALISATIONS", () => {
    const connus = new Set(REALISATIONS.map((r) => r.id));
    for (const s of sujets) {
      const ids = s.realisationIds ?? [];
      expect(ids.length, s.id).toBeLessThanOrEqual(3);
      expect(new Set(ids).size, `${s.id} : doublon`).toBe(ids.length);
      for (const id of ids) {
        expect(id, s.id).toMatch(/^[A-Z]{1,3}-\d{1,3}$/);
        expect(connus.has(id), `${s.id} : ${id} absent de REALISATIONS`).toBe(true);
      }
    }
  });

  it("liens glossaire : le slug existe dans listGlossaryTermSlugs()", () => {
    const termes = new Set(listGlossaryTermSlugs());
    for (const s of sujets)
      for (const l of s.liensInternes ?? []) {
        const m = /^\/fr\/glossaire\/([^/]+)$/.exec(l);
        if (m) expect(termes.has(m[1]!), `${s.id} : ${l}`).toBe(true);
      }
  });

  it("glossaire : pageExiste (script) et listGlossaryTermSlugs() disent la même chose", () => {
    const termes = new Set(listGlossaryTermSlugs());
    for (const slug of termes) expect(pageExiste(`/fr/glossaire/${slug}`), slug).toBe(true);
    expect(pageExiste("/fr/glossaire/terme-qui-n-existe-pas")).toBe(false);
  });

  it("secteur : C645 et C684 en santé ; C688, C547 renseignés (identifiants attendus figés à la V2)", () => {
    const attendus: Array<[string, string]> = [
      ["C645", "sante_medecine"],
      ["C684", "sante_medecine"],
      ["C688", "artisanat_services"],
      ["C547", "restauration_hotellerie"],
    ];
    for (const [id, secteur] of attendus) {
      const s = sujets.find((x) => x.id === id);
      expect(s, `${id} a disparu de la liste V2`).toBeDefined();
      expect(s?.secteurSlug, id).toBe(secteur);
    }
  });

  it("secteur : tout lien /fr/secteurs/X a X égal au secteur du sujet ; sujet sans secteur = aucun lien de secteur", () => {
    for (const s of sujets)
      for (const l of s.liensInternes ?? []) {
        const m = /^\/fr\/secteurs\/([^/]+)$/.exec(l);
        if (!m) continue;
        expect(s.secteurSlug, `${s.id} : ${l} sur un sujet sans secteur`).not.toBeNull();
        expect(m[1], `${s.id} : ${l}`).toBe(s.secteurSlug);
      }
  });

  it("secteur : un slug de src/content/sectors.ts, ou vide (transversal)", () => {
    for (const s of sujets) {
      if (s.secteurSlug !== null) expect(SECTEURS.has(s.secteurSlug), s.id).toBe(true);
    }
  });

  it("liens : 2 à 4 chemins /fr/… (1 au moins pour les N), jamais /appel, /en ni le blog, vers une page du code", () => {
    for (const s of sujets) {
      const liens = s.liensInternes ?? [];
      // N01-N100 : au moins 1 lien interne (page de solution ou de fonction) ; les C restent à 2 au moins.
      expect(liens.length, s.id).toBeGreaterThanOrEqual(/^N\d+$/.test(s.id) ? 1 : 2);
      expect(liens.length, s.id).toBeLessThanOrEqual(4);
      expect(new Set(liens).size, `${s.id} : doublon`).toBe(liens.length);
      for (const l of liens) {
        expect(l, s.id).toMatch(/^\/fr\/[a-z0-9][a-z0-9/_-]*$/);
        expect(l, s.id).not.toMatch(/\/appel(\/|$)|^\/en(\/|$)|^\/fr\/blog(\/|$)/);
        expect(pageExiste(l), `${s.id} : ${l} n'existe pas`).toBe(true);
      }
    }
  });

  it("angle : une phrase, au vouvoiement, sans promesse de résultat ni montant", () => {
    const promesse = PROMESSE;
    for (const s of sujets) {
      const a = s.angle ?? "";
      if (/^N\d+$/.test(s.id) && a.trim() === "") continue; // angle vide accepté pour N01-N100 (V2)
      expect(a.trim().length, s.id).toBeGreaterThan(20);
      expect(a, s.id).not.toMatch(/(?<![\p{L}])(tu|ton|ta|tes|toi)(?![\p{L}])/iu);
      // C496/C497 disent « ne jamais … gagner / taux de réussite » : seules ces deux expressions sont tolérées chez eux
      const exceptions = s.id === "C496" || s.id === "C497";
      const apresException = exceptions
        ? a.replace(
            /ne jamais présenter l'IA comme un moyen de gagner ni citer un taux de réussite/i,
            "",
          )
        : a;
      expect(apresException, s.id).not.toMatch(promesse);
      expect(apresException, s.id).not.toMatch(/\bgagn\w+/i);
    }
  });

  it("titre et meta_titre : aucune promesse de résultat (sans risque, garanti, en quelques secondes, vendre plus…)", () => {
    for (const s of sujets) {
      expect(s.question, `${s.id} titre`).not.toMatch(PROMESSE);
      expect(s.metaTitre ?? "", `${s.id} meta_titre`).not.toMatch(PROMESSE);
    }
    // Le filtre rougit bien : il attrape les anciennes formulations, et laisse le sens juridique.
    for (const faute of [
      "Ouvrir un deuxième établissement sans risque",
      "Un tarif garanti",
      "Retrouver un document en quelques secondes",
      "Répondre vite pour vendre plus",
      "Trouver des appels d'offres, et les gagner",
    ])
      expect(faute).toMatch(PROMESSE);
    expect("Lever les réserves vite pour toucher la retenue de garantie").not.toMatch(PROMESSE);
    expect("Réparations sous garantie au garage : aucun dossier oublié").not.toMatch(PROMESSE);
  });

  it("anciens slogans supprimés : absents des titres, meta_titres et angles", () => {
    for (const s of sujets)
      for (const texte of [s.question, s.metaTitre ?? "", s.angle ?? ""])
        expect(texte, s.id).not.toMatch(ANCIENS_SLOGANS);
    // Le filtre rougit bien, avec l'apostrophe droite comme avec la courbe.
    for (const slogan of [
      "L'IA prépare, vous validez",
      "L’IA prépare, vous validez",
      "Partenaire IA de bout en bout",
      "Cabinet IA opérationnel",
      "De l'idée à l'impact",
      "De l’idée à l’impact",
    ])
      expect(slogan).toMatch(ANCIENS_SLOGANS);
  });

  it("C496 et C497 : informer, jamais gagner ni taux de réussite ; sources BOAMP et profils d'acheteur", () => {
    for (const id of ["C496", "C497"]) {
      const s = sujets.find((x) => x.id === id)!;
      expect(s.angle).toMatch(/^Informer/);
      expect(s.angle).toMatch(/rien n'est envoyé sans votre accord/i);
      expect(s.angle).toMatch(/ne jamais présenter l'IA comme un moyen de gagner/i);
      expect((s.sourcesOfficielles ?? []).join(" ")).toMatch(/BOAMP/);
      expect((s.sourcesOfficielles ?? []).join(" ")).toMatch(/Profils d'acheteur/);
    }
    // aucun autre sujet n'annonce de sources officielles
    expect(sujets.filter((s) => s.sourcesOfficielles).map((s) => s.id)).toEqual(["C496", "C497"]);
  });

  it("aucun registre presse (ni aucun registre) : le champ est vide pour les 200 titres", () => {
    for (const s of sujets)
      expect(s as unknown as Record<string, unknown>, s.id).not.toHaveProperty("registre");
    for (const ligne of csv.split("\n").slice(1).filter(Boolean)) {
      const cols = ligne.split(";");
      expect(cols, ligne).toHaveLength(13);
      expect(cols[9], cols[0]).toBe("");
    }
  });

  it("aucun montant dans les colonnes de cadrage", () => {
    for (const s of sujets) {
      const texte = [s.motCle, s.angle ?? "", ...(s.liensInternes ?? [])].join(" ");
      expect(texte, s.id).not.toMatch(/€|\bHT\b|\bTTC\b|\d+\s?(?:euros?|k€)/i);
    }
  });

  it("le titre ne bouge pas : empreinte figée des 200 « id;titre » (V2 ; refigée à C62, 41 titres reformulés ; puis C714 côté entreprise)", () => {
    expect(sujets.map((s) => s.question)).toEqual(construire(csv).map((s) => s.question));
    const idTitre = sujets.map((s) => `${s.id};${s.question}`).join("\n");
    expect(createHash("sha256").update(idTitre, "utf8").digest("hex")).toBe(
      "11e00bdaaeeb135a12f3e848ce63274077ac84f659e7101a0502a6d3c0bd9cb7",
    );
  });
});

describe("liste prioritaire 2027 — données", () => {
  it("est synchrone avec le CSV (rougit si le CSV change sans `pnpm contenu:titres-2027`)", () => {
    expect(TITRES_2027_PRIORITE).toEqual(construire(csv));
  });

  // En-tête élargi EXPRÈS au lot 5 de la chaîne : cinq colonnes de plus (motCle, secteur, angle, liens, registre).
  it("n'expose que les colonnes utiles au générateur (V2 : treize), rien d'interne", () => {
    expect(csv.split("\n")[0]).toBe(
      "identifiant;titre;intention;type;ordre;motCle;secteur;angle;liens;registre;meta_titre;realisation_ids;statut",
    );
    expect(csv).not.toMatch(/€|\bHT\b|\bTTC\b|budget interne|volume non mesuré|hypothèse/i);
    expect(csv).not.toMatch(/axion-plans-prive/);
  });

  it("200 sujets, identifiants uniques et disjoints du plan 365, tous prioritaires", () => {
    expect(TITRES_2027_PRIORITE).toHaveLength(200);
    const ids = TITRES_2027_PRIORITE.map((s) => s.id);
    expect(new Set(ids).size).toBe(200);
    const plan = new Set(PLAN_365.map((s) => s.id));
    for (const id of ids) expect(plan.has(id), id).toBe(false);
    expect(TITRES_2027_PRIORITE.every((s) => s.prioritaire === true)).toBe(true);
    expect(PLAN_COMPLET).toHaveLength(365 + 200);
  });

  it("aucun titre de la liste ne double ni ne cannibalise un titre du plan 365 ou de la liste", () => {
    const tous = PLAN_COMPLET;
    for (let i = 0; i < tous.length; i += 1) {
      const s = tous[i]!;
      const avant = tous.slice(0, i).map((e) => ({ titre: e.question, slug: "" }));
      const r = preControleSujet(s, [], { financementPublicAutorise: false, enFile: avant });
      // Tout refus compte (doublon, règle de marque, financement…) : un titre écarté sans bruit est un trou.
      expect(r === null ? null : `${s.id} : ${r.code} ${r.detail}`, `${s.id}`).toBe(null);
    }
  });
});

const SUJETS_DISTINCTS = [
  "Quel budget prévoir pour un premier projet d'IA dans une PME ?",
  "Comment former une équipe commerciale à rédiger des devis avec l'IA ?",
  "Que dit le règlement européen sur l'usage d'un assistant par un artisan ?",
  "Peut-on confier la relance des factures impayées à un automate ?",
  "Quelles données client ne jamais coller dans un outil en ligne ?",
  "Comment mesurer le temps réellement gagné après trois mois d'essai ?",
  "Cabinet comptable : quelles tâches déléguer sans perdre la confiance ?",
  "Vaut-il mieux un prestataire ou un salarié pour piloter ces projets ?",
  "Comment choisir entre deux assistants qui promettent la même chose ?",
  "Restauration : prévoir les commandes de la semaine avec un tableur intelligent ?",
];

function sujet(n: number, extra: Partial<SujetPlan365> = {}): SujetPlan365 {
  return {
    n,
    jourCible: "2026-12-01",
    id: `C${String(n).padStart(3, "0")}`,
    question: SUJETS_DISTINCTS[n % SUJETS_DISTINCTS.length]!,
    motCle: `mot clé ${n}`,
    intention: "information",
    modele: "guide",
    cta: "diagnostic",
    cible: "PME",
    secteurSlug: null,
    activiteSlug: null,
    titreDate: false,
    ...extra,
  };
}

describe("ordre : la liste prioritaire passe AVANT le plan 365", () => {
  const ancien = sujet(1, { jourCible: "2026-12-01" });
  const prio = (n: number) => sujet(100 + n, { prioritaire: true, n });
  it("même si le plan 365 a un jour cible plus ancien", () => {
    const dus = sujetsDus([ancien, prio(2), prio(1)], "2026-12-16", new Set());
    expect(dus.map((s) => s.id)).toEqual(["C101", "C102", "C001"]);
  });
  it("chaque sujet n'est pris qu'une fois : un sujet déjà enfilé ne revient pas", () => {
    const dus = sujetsDus([ancien, prio(1), prio(2)], "2026-12-16", new Set(["C101"]));
    expect(dus.map((s) => s.id)).toEqual(["C102", "C001"]);
  });
  it("la console ne les compte pas comme « reportés »", () => {
    const v = construireVuePlan365({
      plan: [ancien, prio(1)],
      jobs: [],
      dejaEnfiles: new Set(),
      remisEnJeu: new Set(),
      maintenant: new Date("2026-12-16T10:00:00Z"),
    });
    expect(v.reportes.map((l) => l.id)).toEqual(["C001"]);
  });
});

function ports(over: Partial<PortsPlan365> = {}) {
  const enfiles: string[] = [];
  const ecartes: Array<{ id: string; code: string }> = [];
  const verrou = { pris: 0, max: 0 };
  const p: PortsPlan365 = {
    env: { CONTENT_PLAN_365: "true" },
    maintenant: () => new Date("2026-12-16T10:00:00Z"),
    compterEnAttenteRelecture: async () => 0,
    compterFileRelectureTotale: async () => 0,
    compterPlanCreesDepuis: async () => enfiles.length,
    identifiantsDejaEnfiles: async () => new Set([...enfiles, ...ecartes.map((e) => e.id)]),
    prendreVerrouJour: async (_j, max) => {
      verrou.max = max;
      verrou.pris += 1;
      return true;
    },
    articlesPublies: async () => [],
    contenusEnFile: async () => [],
    ecarter: async (s, r) => {
      ecartes.push({ id: s.id, code: r.code });
    },
    enfiler: async (s) => {
      enfiles.push(s.id);
      return "enfile";
    },
    rendreVerrouJour: async () => undefined,
    jobsPlanTermines: async () => [],
    reprendreJob: async () => true,
    remisEnJeu: async () => new Set(),
    budget: async () => "non_applicable",
    derniereSignatureAlerte: async () => null,
    alerter: async () => undefined,
    journal: () => undefined,
    ...over,
  };
  return { p, enfiles, ecartes, verrou };
}

describe("tickPlan365 avec la liste prioritaire", () => {
  const plan = [
    sujet(1),
    sujet(2),
    sujet(101, { prioritaire: true, n: 1 }),
    sujet(102, { prioritaire: true, n: 2 }),
  ];

  it("prend le premier sujet prioritaire, avec la limite existante de 5 par jour (relevée nulle part)", async () => {
    const { p, enfiles, verrou } = ports();
    const r = await tickPlan365(p, plan, 3);
    expect(r).toEqual({ issue: "enfile", placesConsommees: 1, id: "C101" });
    expect(enfiles).toEqual(["C101"]);
    expect(verrou.max).toBe(SUJETS_PLAN_PAR_JOUR);
    expect(SUJETS_PLAN_PAR_JOUR).toBe(5);
  });

  it("la limite du jour s'applique à la liste prioritaire comme au plan", async () => {
    const { p, enfiles } = ports({ compterPlanCreesDepuis: async () => SUJETS_PLAN_PAR_JOUR });
    const r = await tickPlan365(p, plan, 3);
    expect(r.issue).toBe("deja_fait_aujourdhui");
    expect(enfiles).toEqual([]);
  });

  it("un doublon d'un contenu PUBLIÉ est écarté avec son motif et ne bloque pas le suivant", async () => {
    const { p, enfiles, ecartes } = ports({
      articlesPublies: async () => [{ titre: plan[2]!.question, slug: "deja-la" }],
    });
    const r = await tickPlan365(p, plan, 3);
    expect(ecartes).toEqual([{ id: "C101", code: "doublon_publie" }]);
    expect(enfiles).toEqual(["C102"]);
    expect(r.id).toBe("C102");
  });

  it("un doublon d'un contenu déjà EN FILE est écarté de même", async () => {
    const { p, enfiles, ecartes } = ports({
      contenusEnFile: async () => [{ titre: plan[2]!.question, slug: "" }],
    });
    await tickPlan365(p, plan, 3);
    expect(ecartes).toEqual([{ id: "C101", code: "doublon_en_file" }]);
    expect(enfiles).toEqual(["C102"]);
  });
});
