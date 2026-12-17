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
import { TITRES_2027_PRIORITE } from "../titres-2027-donnees";
import { construireVuePlan365 } from "../vue-console";
import type { SujetPlan365 } from "../types";

const racine = join(__dirname, "../../../../..");
const csv = readFileSync(join(racine, "docs/contenu/titres-2027-priorite.csv"), "utf8");

// Même règle que `motsSignificatifs` des rôles (3 lettres ou plus, racine sans s/x final), recopiée
// ici : les rôles de la chaîne ne s'importent pas hors de la chaîne (contrat-roles.spec.ts).
const MOTS_VIDES = new Set([
  "les",
  "des",
  "une",
  "aux",
  "que",
  "qui",
  "pour",
  "par",
  "sur",
  "dans",
  "avec",
  "est",
  "son",
  "ses",
  "mes",
  "nos",
  "vos",
  "leur",
  "leurs",
  "sans",
  "sous",
  "comment",
  "quel",
  "quels",
  "quelle",
  "quelles",
  "faut",
  "tout",
  "tous",
  "cette",
  "ces",
  "pas",
  "plus",
  "peut",
  "entre",
  "vers",
  "chez",
  "mon",
  "ton",
  "ma",
  "ta",
]);
const motsDe = (t: string): string[] =>
  t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((m) => (m.length >= 3 || m === "ia") && !MOTS_VIDES.has(m))
    .map((m) => (m.length > 3 ? m.replace(/[sx]$/, "") : m));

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

  it("chaque titre porte un mot significatif de son motCle (sinon h1_sans_mot_cle)", () => {
    const fautifs = sujets
      .filter((s) => {
        const cle = new Set(motsDe(s.motCle));
        return !motsDe(s.question).some((m) => cle.has(m));
      })
      .map((s) => `${s.id} « ${s.question} » / « ${s.motCle} »`);
    expect(fautifs).toEqual([]);
  });

  it("motCle unique sur tout le plan complet (365 + 202)", () => {
    const vus = new Map<string, string>();
    for (const s of PLAN_COMPLET) {
      const cle = s.motCle.trim().toLowerCase();
      expect(vus.has(cle), `${s.id} reprend le motCle de ${vus.get(cle)} : « ${s.motCle} »`).toBe(
        false,
      );
      vus.set(cle, s.id);
    }
  });

  it("motCle : aucune collision sur cleIntention ni sur slugify (567 sujets)", () => {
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

  it("secteur : C645, C646, C684, C685 en santé ; C688, C547, C625 renseignés", () => {
    const par = (id: string) => sujets.find((x) => x.id === id)?.secteurSlug;
    for (const id of ["C645", "C646", "C684", "C685"]) expect(par(id), id).toBe("sante_medecine");
    expect(par("C688")).toBe("artisanat_services");
    expect(par("C547")).toBe("restauration_hotellerie");
    expect(par("C625")).toBe("industrie_logistique");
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

  it("liens : 2 à 4 chemins /fr/…, jamais /appel, /en ni le blog, vers une page du code", () => {
    for (const s of sujets) {
      const liens = s.liensInternes ?? [];
      expect(liens.length, s.id).toBeGreaterThanOrEqual(2);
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
    const promesse =
      /\b(garanti(?:t|r|ssons|ssez)|résultats? garantis?|sans risque|doubl\w+ (?:votre|vos)|multipli\w+|x ?\d|\d+ ?%|taux de réussite)\b|\d+ ?(?:€|euros?|k€)/i;
    for (const s of sujets) {
      const a = s.angle ?? "";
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

  it("C496 et C497 : informer, jamais gagner ni taux de réussite ; sources BOAMP et profils d'acheteur", () => {
    for (const id of ["C496", "C497"]) {
      const s = sujets.find((x) => x.id === id)!;
      expect(s.angle).toMatch(/^Informer/);
      expect(s.angle).toMatch(/l'IA prépare, vous validez/i);
      expect(s.angle).toMatch(/ne jamais présenter l'IA comme un moyen de gagner/i);
      expect((s.sourcesOfficielles ?? []).join(" ")).toMatch(/BOAMP/);
      expect((s.sourcesOfficielles ?? []).join(" ")).toMatch(/Profils d'acheteur/);
    }
    // aucun autre sujet n'annonce de sources officielles
    expect(sujets.filter((s) => s.sourcesOfficielles).map((s) => s.id)).toEqual(["C496", "C497"]);
  });

  it("aucun registre presse (ni aucun registre) : le champ est vide pour les 202 titres", () => {
    for (const s of sujets)
      expect(s as unknown as Record<string, unknown>, s.id).not.toHaveProperty("registre");
    for (const ligne of csv.split("\n").slice(1).filter(Boolean)) {
      const cols = ligne.split(";");
      expect(cols, ligne).toHaveLength(10);
      expect(cols[9], cols[0]).toBe("");
    }
  });

  it("aucun montant dans les colonnes de cadrage", () => {
    for (const s of sujets) {
      const texte = [s.motCle, s.angle ?? "", ...(s.liensInternes ?? [])].join(" ");
      expect(texte, s.id).not.toMatch(/€|\bHT\b|\bTTC\b|\d+\s?(?:euros?|k€)/i);
    }
  });

  it("le titre ne bouge pas : empreinte figée des 202 « id;titre » (identiques à main)", () => {
    expect(sujets.map((s) => s.question)).toEqual(construire(csv).map((s) => s.question));
    const idTitre = sujets.map((s) => `${s.id};${s.question}`).join("\n");
    expect(createHash("sha256").update(idTitre, "utf8").digest("hex")).toBe(
      "37f3db3919362a56239afa44cb6993c87c7c4de8812baed0b30abb9b6dba3080",
    );
  });
});

describe("liste prioritaire 2027 — données", () => {
  it("est synchrone avec le CSV (rougit si le CSV change sans `pnpm contenu:titres-2027`)", () => {
    expect(TITRES_2027_PRIORITE).toEqual(construire(csv));
  });

  // En-tête élargi EXPRÈS au lot 5 de la chaîne : cinq colonnes de plus (motCle, secteur, angle, liens, registre).
  it("n'expose que dix colonnes utiles au générateur, rien d'interne", () => {
    expect(csv.split("\n")[0]).toBe(
      "identifiant;titre;intention;type;ordre;motCle;secteur;angle;liens;registre",
    );
    expect(csv).not.toMatch(/€|\bHT\b|\bTTC\b|budget interne|volume non mesuré|hypothèse/i);
    expect(csv).not.toMatch(/axion-plans-prive/);
  });

  it("202 sujets, identifiants uniques et disjoints du plan 365, tous prioritaires", () => {
    expect(TITRES_2027_PRIORITE).toHaveLength(202);
    const ids = TITRES_2027_PRIORITE.map((s) => s.id);
    expect(new Set(ids).size).toBe(202);
    const plan = new Set(PLAN_365.map((s) => s.id));
    for (const id of ids) expect(plan.has(id), id).toBe(false);
    expect(TITRES_2027_PRIORITE.every((s) => s.prioritaire === true)).toBe(true);
    expect(PLAN_COMPLET).toHaveLength(365 + 202);
  });

  it("aucun titre de la liste ne double ni ne cannibalise un titre du plan 365 ou de la liste", () => {
    const tous = PLAN_COMPLET;
    for (let i = 0; i < tous.length; i += 1) {
      const s = tous[i]!;
      const avant = tous.slice(0, i).map((e) => ({ titre: e.question, slug: "" }));
      const r = preControleSujet(s, [], { financementPublicAutorise: false, enFile: avant });
      // Tout refus compte (doublon, règle de marque, financement…) : un titre écarté sans bruit est un trou.
      expect(r === null ? null : `${s.id} : ${r.code} ${r.detail}`, `${s.id}`).toBeNull();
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
