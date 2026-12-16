import { beforeEach, describe, expect, it, vi } from "vitest";

const plafonds = vi.hoisted(() => ({
  verifierPlafonds: vi.fn(async (..._a: unknown[]) => ({ ok: true as const })),
  enregistrerCout: vi.fn(async () => undefined),
}));
vi.mock("@/server/equipe/textes/plafonds", () => plafonds);

import { computeClaudeCost } from "@/server/clients/claude-search";
import { TEAM_CONSENT_VERSIONS } from "@/lib/equipe/donnees";
import type { DossierPage, ResultatDossier } from "@/server/equipe/examen/dossier";
import { empreinteDe } from "@/server/equipe/examen/dossier";
import { mesurerPage } from "@/server/equipe/examen/mesures";
import type { EtatGardes } from "@/server/equipe/examen/gardes";
import { ErreurModele, type AppelModele, type ReponseModele } from "../../appel-modele";
import { executerExamen, type DepsExamen } from "../examiner";

const D = new Date("2026-12-01T10:00:00Z");
const EXAMEN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MEMBRE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SECRET = "Zorglubonium"; // mot distinctif d'un texte de la page : ne doit jamais sortir en journal

const mots = (n: number, mot = "mot") => Array.from({ length: n }, () => mot).join(" ");
const PRESENTATION = `${SECRET} accompagne les artisans du bâtiment à Lyon. ${mots(14, "alpha")}.\n\n${mots(14, "beta")}. ${mots(14, "gamma")}.\n\n${mots(14, "epsilon")}.`;
const CHEMIN = `Un client artisan m'a montré un outil. ${mots(14, "zeta")}.`;
const POURQUOI = `J'ai aimé la façon de parler de l'équipe. ${mots(14, "delta")}.`;

function etatPropre(sur: Partial<EtatGardes> = {}): EtatGardes {
  return {
    status: "a_valider",
    apporteurReseauId: "11111111-1111-4111-8111-111111111111",
    publicationConsentVersion: TEAM_CONSENT_VERSIONS.publication.apporteurV2.version,
    publicationConsentAt: D,
    withdrawnAt: null,
    erasureRequestedAt: null,
    photoKind: "reelle",
    photoConsentAt: D,
    photoValideeAt: D,
    refusActif: false,
    textesPersonne: [],
    textesPage: [],
    villePropre: "Lyon",
    ...sur,
  };
}

function dossierPropre(
  sections: Record<string, string> = {
    presentation: PRESENTATION,
    chemin_ia: CHEMIN,
    pourquoi_axion: POURQUOI,
  },
  sur: Partial<DossierPage> = {},
  gardes: Partial<EtatGardes> = {},
  fidelite: Partial<ResultatDossier["fidelite"]> = {},
): ResultatDossier {
  const titres = [
    { niveau: 1, texte: "Camille, collaboratrice Axion-IA.com à Lyon" },
    { niveau: 2, texte: "Qui est Camille ?" },
  ];
  const faq = [1, 2, 3].map((i) => ({
    question: `Question ${i} ?`,
    reponse: mots(30, "reponse"),
    origine: "personne",
  }));
  const reponseCourte = mots(50, "court");
  const base = {
    sections,
    titre: "Camille, collaboratrice Axion-IA.com à Lyon",
    meta: "Camille, du réseau Axion-IA.com à Lyon.",
    h1: "Camille, collaboratrice Axion-IA.com à Lyon",
    titres,
    reponsesFaq: faq.map((q) => q.reponse),
    reponseCourte,
  };
  const dossier: DossierPage = {
    version: 1,
    statut: "a_valider",
    genre: "collaboratrice",
    titre: base.titre,
    meta: base.meta,
    h1: base.h1,
    reponseCourte,
    lieu: "à Lyon",
    sections,
    secteurs: ["Artisans du bâtiment"],
    titres,
    faq,
    photo: {
      presente: true,
      alt: "Camille",
      legende: "Camille",
      largeur: 1024,
      hauteur: 1280,
      fichiers: [],
    },
    donneesStructurees: { types: ["Person"], faqBalisee: 3, dateModification: D.toISOString() },
    indexation: { visible: true, raisons: [] },
    mesures: mesurerPage(base),
    ...sur,
  };
  return {
    dossier,
    fidelite: { redigees: {}, reponses: [], permis: ["Camille", "Lyon"], ...fidelite },
    empreinte: empreinteDe(dossier),
    etatGardes: etatPropre({ textesPersonne: Object.values(sections), ...gardes }),
  };
}

// ── Modèles simulés : une file de réponses par agent. ──
type File = Array<string | Error>;
interface Scenario {
  seo: File;
  geo: File;
  arbitre: File;
  redaction: File;
  controle: File;
  ecriture?: File;
}
const PROPRE_SPEC = JSON.stringify({ sections: {}, page: { codes: [] } });
function specialiste(codes: Record<string, string[]>, page: string[] = []): string {
  return JSON.stringify({
    sections: Object.fromEntries(
      Object.entries(codes).map(([id, c]) => [id, { note: 3, codes: c }]),
    ),
    page: { codes: page },
  });
}
const PROPRE_ECRITURE = JSON.stringify({ style: 5, naturel: 4, codes: [], precision: "" });
const CONFIRME = JSON.stringify({ decision: "confirme", code: null, precision: "", reprise: [] });
const reprise = (section: string, codes: string[]) =>
  JSON.stringify({ decision: "reprise", code: null, precision: "", reprise: [{ section, codes }] });

let appels: AppelModele[] = [];
function modele(s: Scenario) {
  return vi.fn(async (a: AppelModele): Promise<ReponseModele> => {
    appels.push(a);
    let kind: keyof Scenario;
    if (a.systeme.startsWith("Tu es relecteur d'écriture")) kind = "ecriture";
    else if (a.modele === "claude-opus-5-5") kind = "arbitre";
    else if (a.systeme.startsWith("Tu es relecteur SEO")) kind = "seo";
    else if (a.systeme.startsWith("Tu es relecteur pour les réponses")) kind = "geo";
    else if (a.systeme.includes("CONSIGNES DE REPRISE")) kind = "redaction";
    else kind = "controle";
    const file = s[kind] ?? [PROPRE_ECRITURE];
    let r = file.length > 1 ? file.shift()! : file[0]!;
    if (r instanceof Error) throw r;
    if (kind === "redaction" && r === "AUTO") {
      // Même texte, première lettre changée de casse : change, reste dans 80-130 %, aucun chiffre.
      const sections: Record<string, string> = {};
      for (const m of a.message.matchAll(/<section id="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g)) {
        const t = m[2]!.trim();
        const change =
          (t[0] === t[0]!.toUpperCase() ? t[0]!.toLowerCase() : t[0]!.toUpperCase()) + t.slice(1);
        // Le rédacteur suit la consigne de reprise : paragraphes courts séparés par une ligne vide.
        const mots = change.split(" ");
        const paragraphes: string[] = [];
        for (let i = 0; i < mots.length; i += 20) paragraphes.push(mots.slice(i, i + 20).join(" "));
        sections[m[1]!] = paragraphes.join("\n\n");
      }
      r = JSON.stringify({ sections });
    }
    if (kind === "controle" && r === "FIDELE") {
      const ids = [...a.message.matchAll(/<section id="([^"]+)"/g)].map((m) => m[1]!);
      r = JSON.stringify({
        sections: Object.fromEntries(ids.map((id) => [id, { fidele: true, constats: [] }])),
      });
    }
    return { texte: r, jetonsEntree: 1000, jetonsSortie: 500 };
  });
}
const scenario = (sur: Partial<Scenario> = {}): Scenario => ({
  seo: [PROPRE_SPEC],
  geo: [PROPRE_SPEC],
  arbitre: [CONFIRME],
  redaction: ["AUTO"],
  controle: ["FIDELE"],
  ...sur,
});

// ── Base simulée en mémoire ──
function fausseBase(etat = "en_attente", textes: unknown[] = []) {
  const examen: Record<string, unknown> = { id: EXAMEN, memberId: MEMBRE, etat };
  const avis: Array<Record<string, unknown>> = [];
  const evenements: Array<Record<string, unknown>> = [];
  const ameliorations: Array<Record<string, unknown>> = [];
  const textesEcrits: Array<Record<string, unknown>> = [];
  const db: Record<string, unknown> = {
    teamPageExamen: {
      findUnique: vi.fn(async () => ({ ...examen })),
      updateMany: vi.fn(async ({ where, data }: { where: { etat?: string }; data: object }) => {
        if (where.etat && examen["etat"] !== where.etat) return { count: 0 };
        Object.assign(examen, data);
        return { count: 1 };
      }),
      update: vi.fn(async ({ data }: { data: object }) => Object.assign(examen, data)),
    },
    teamMember: {
      findUnique: vi.fn(async () => ({
        firstName: "Camille",
        citySlug: "lyon",
        departmentCode: "69",
        afficherVille: true,
        categoryAnswers: { commun: { presenteeComme: "collaboratrice" } },
      })),
      update: vi.fn(async () => ({})),
    },
    teamPageAmelioration: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const l = { id: `am-${ameliorations.length + 1}`, ...data };
        ameliorations.push(l);
        return { id: l.id };
      }),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
    teamPageAvis: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        avis.push(data);
        return data;
      }),
    },
    teamMemberEvent: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        evenements.push(data);
        return data;
      }),
    },
    teamMemberTexte: {
      findMany: vi.fn(async () => textes),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        textesEcrits.push(data);
        return { id: `t-${textesEcrits.length}` };
      }),
    },
  };
  db["$transaction"] = vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(db));
  return { db, examen, avis, evenements, ameliorations, textesEcrits };
}

function deps(
  base: ReturnType<typeof fausseBase>,
  s: Scenario,
  dossiers: Array<(surcharges: Record<string, string>) => ResultatDossier>,
  actif = true,
) {
  const am = modele(s);
  let i = 0;
  const construireDossier = vi.fn(
    async (_id: string, _db: unknown, o?: { surcharges?: Record<string, string> }) => {
      const f = dossiers[Math.min(i, dossiers.length - 1)]!;
      i += 1;
      return f(o?.surcharges ?? {});
    },
  );
  const d: DepsExamen = {
    db: base.db as never,
    appelerModele: am,
    interrupteurActif: async () => actif,
    construireDossier: construireDossier as never,
    maintenant: () => new Date("2026-12-07T09:00:00Z"),
  };
  return { d, am, construireDossier };
}

const propre = () => dossierPropre();
const avecSurcharges = (sur: Record<string, string>) =>
  dossierPropre({
    presentation: PRESENTATION,
    chemin_ia: CHEMIN,
    pourquoi_axion: POURQUOI,
    ...sur,
  });

beforeEach(() => {
  appels = [];
  plafonds.verifierPlafonds.mockReset().mockResolvedValue({ ok: true });
  plafonds.enregistrerCout.mockReset().mockResolvedValue(undefined);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("examen d'une page (orchestrateur)", () => {
  it("1 · interrupteur éteint ⇒ aucune ligne d'avis, aucun appel", async () => {
    const b = fausseBase();
    const { d, am } = deps(b, scenario(), [propre], false);
    expect(await executerExamen(EXAMEN, d)).toBe("eteinte");
    expect(am).not.toHaveBeenCalled();
    expect(b.avis).toHaveLength(0);
    expect(b.examen["etat"]).toBe("eteint");
  });

  it("2 · garde en échec ⇒ bloquée, zéro appel payant", async () => {
    const b = fausseBase();
    const { d, am } = deps(b, scenario(), [
      () => dossierPropre(undefined, {}, { refusActif: true }),
    ]);
    await executerExamen(EXAMEN, d);
    expect(b.examen["verdict"]).toBe("bloquee");
    expect(b.examen["codesGardes"]).toEqual(["refus_page"]);
    expect(am).not.toHaveBeenCalled();
    expect(plafonds.enregistrerCout).not.toHaveBeenCalled();
  });

  it("3b · lot 11 : plan local sans mot-clé dans la tête de page ⇒ seo_motcle_absent, jamais « prête »", async () => {
    const b = fausseBase();
    const { d } = deps(b, scenario(), [propre]);
    d.planLocal = async () => ({
      motsCles: ["plombier chauffagiste", "dépannage chaudière"],
      angle: "Aider les artisans du bâtiment du Rhône à démarrer avec l'IA.",
      villes: [],
    });
    await executerExamen(EXAMEN, d);
    expect(JSON.stringify(b.examen["raisons"])).toContain("seo_motcle_absent");
    expect(b.examen["verdict"]).not.toBe("prete");
  });

  it("3c · lot 11 : sans plan local, aucun contrôle local (l'examen est celui d'avant)", async () => {
    const b = fausseBase();
    const { d } = deps(b, scenario(), [propre]);
    d.planLocal = async () => null;
    await executerExamen(EXAMEN, d);
    expect(JSON.stringify(b.examen["raisons"] ?? [])).not.toContain("seo_motcle");
    expect(b.examen["verdict"]).toBe("prete");
  });

  it("3c bis · plan du cycle : analyseId null ⇒ aucun plan lu (même s'il en existe un ancien) ; identifiant ⇒ lecture bornée", async () => {
    const planAncien = {
      motsCles: ["plombier chauffagiste", "dépannage chaudière"],
      angle: "Aider les artisans du bâtiment du Rhône à démarrer avec l'IA.",
      villes: [],
    };
    const b1 = fausseBase();
    const x1 = deps(b1, scenario(), [propre]);
    const lire1 = vi.fn(async () => planAncien);
    x1.d.planLocal = lire1;
    await executerExamen(EXAMEN, x1.d, { analyseId: null });
    expect(lire1).not.toHaveBeenCalled();
    expect(JSON.stringify(b1.examen["raisons"] ?? [])).not.toContain("seo_motcle");
    const b2 = fausseBase();
    const x2 = deps(b2, scenario(), [propre]);
    const lire2 = vi.fn(async (_m: string, _db: unknown, _analyseId?: string) => planAncien);
    x2.d.planLocal = lire2;
    await executerExamen(EXAMEN, x2.d, { analyseId: "an1" });
    expect(lire2.mock.calls[0]![2]).toBe("an1");
    expect(JSON.stringify(b2.examen["raisons"])).toContain("seo_motcle_absent");
  });

  it("3d · G3 : le contrôle du rendu est appelé avec la fiche examinée ; ses défauts sont journalisés, le verdict reste « prête »", async () => {
    const b = fausseBase();
    const { d } = deps(b, scenario(), [propre]);
    const htmlRendu = vi.fn(async (_id: string) => ({
      html: "<html><head><title>x</title></head><body><p>vide</p></body></html>",
      url: "https://axion-ia.com/fr/equipe/camille-lyon",
    }));
    d.htmlRendu = htmlRendu;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await executerExamen(EXAMEN, d);
    expect(htmlRendu).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls.flat().join(" ")).toContain("défaut(s) du rendu");
    expect(b.examen["verdict"]).toBe("prete");
    warn.mockRestore();
  });

  it("3e · G3 : un rendu qui plante est signalé (journal d'erreur), sans faire échouer l'examen", async () => {
    const b = fausseBase();
    const { d } = deps(b, scenario(), [propre]);
    d.htmlRendu = async () => {
      throw new Error("réseau");
    };
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await executerExamen(EXAMEN, d)).toBe("terminee");
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });

  it("3 · tous propres ⇒ un tour, arbitre confirme ⇒ prête", async () => {
    const b = fausseBase();
    const { d, am } = deps(b, scenario(), [propre]);
    expect(await executerExamen(EXAMEN, d)).toBe("terminee");
    expect(b.examen).toMatchObject({ etat: "termine", verdict: "prete", tours: 1, reprises: 0 });
    expect(am).toHaveBeenCalledTimes(3);
    expect(b.examen["empreinteDossier"]).toBe(propre().empreinte);
    expect(String(b.examen["versionsConsignes"])).toContain("pc-examen-seo-v1");
  });

  it("4 · seo_sujet_flou sur presentation ⇒ reprise de cette section seule, proposition écrite, deuxième tour propre ⇒ prête", async () => {
    const b = fausseBase();
    const s = scenario({
      seo: [specialiste({ presentation: ["seo_sujet_flou"] }), PROPRE_SPEC],
      arbitre: [reprise("presentation", ["sujet_flou"]), CONFIRME],
    });
    const { d, am } = deps(b, s, [propre, (sur) => avecSurcharges(sur)]);
    await executerExamen(EXAMEN, d);
    expect(b.examen).toMatchObject({ verdict: "prete", tours: 2, reprises: 1 });
    const redaction = appels.find((a) => a.systeme.includes("CONSIGNES DE REPRISE"))!;
    expect(redaction.systeme).toContain(
      "Commence la section par une phrase qui dit clairement de quoi elle parle, avec les mots de la personne.",
    );
    expect(redaction.message).toContain('id="presentation"');
    expect(redaction.message).not.toContain('id="chemin_ia"');
    expect(b.textesEcrits).toHaveLength(1);
    expect(b.textesEcrits[0]).toMatchObject({
      section: "presentation",
      statut: "proposition",
      auteur: "systeme",
    });
    expect(b.examen["propositions"]).toEqual(["t-1"]);
    // tour 1 (SEO, GEO, arbitre) + reprise (rédaction, fidélité) + tour 2 (SEO, GEO, arbitre)
    expect(am.mock.calls.length).toBe(8);
  });

  it("4b · fidélité : un fait daté absent des réponses ⇒ code majeur, reprise ciblée, puis prête", async () => {
    const b = fausseBase();
    const s = scenario({ arbitre: [CONFIRME] });
    const avecFait = () =>
      dossierPropre(
        undefined,
        {},
        {},
        {
          redigees: { presentation: "J'accompagne les artisans depuis 2019 à Lyon." },
          reponses: ["J'accompagne les artisans à Lyon."],
        },
      );
    const { d } = deps(b, s, [avecFait, (sur) => avecSurcharges(sur)]);
    await executerExamen(EXAMEN, d);
    expect(b.examen).toMatchObject({ verdict: "prete", reprises: 1 });
    const redaction = appels.find((a) => a.systeme.includes("CONSIGNES DE REPRISE"))!;
    expect(redaction.systeme).toContain("ne figure pas dans les réponses de la personne");
    expect(redaction.message).toContain('id="presentation"');
    expect(JSON.stringify(b.avis)).not.toContain("2019");
  });

  it("4c · fidélité, faux positif : un fait présent dans les réponses n'est pas bloqué", async () => {
    const b = fausseBase();
    const fidele = () =>
      dossierPropre(
        undefined,
        {},
        {},
        {
          redigees: { presentation: "J'accompagne les artisans depuis 2019 à Lyon." },
          reponses: ["Depuis 2019, j'accompagne les artisans à Lyon."],
        },
      );
    const { d } = deps(b, scenario(), [fidele]);
    await executerExamen(EXAMEN, d);
    expect(b.examen).toMatchObject({ verdict: "prete", reprises: 0 });
    expect(appels.some((a) => a.systeme.includes("CONSIGNES DE REPRISE"))).toBe(false);
  });

  it("5 · le même code revient après la reprise ⇒ à refaire, sans_progres, une seule reprise", async () => {
    const b = fausseBase();
    const s = scenario({
      seo: [specialiste({ presentation: ["seo_sujet_flou"] })],
      arbitre: [reprise("presentation", ["sujet_flou"])],
    });
    const { d } = deps(b, s, [propre, (sur) => avecSurcharges(sur)]);
    await executerExamen(EXAMEN, d);
    expect(b.examen).toMatchObject({
      verdict: "a_refaire",
      cause: "texte",
      motif: "sans_progres",
      reprises: 1,
    });
  });

  it("6 · le code revient deux fois en diminuant ⇒ deux reprises, jamais trois", async () => {
    const b = fausseBase();
    const s = scenario({
      seo: [
        specialiste({
          presentation: ["seo_sujet_flou"],
          chemin_ia: ["seo_sujet_flou"],
          pourquoi_axion: ["seo_sujet_flou"],
        }),
        specialiste({ presentation: ["seo_sujet_flou"], chemin_ia: ["seo_sujet_flou"] }),
        specialiste({ presentation: ["seo_sujet_flou"] }),
      ],
      arbitre: [
        JSON.stringify({
          decision: "reprise",
          code: null,
          precision: "",
          reprise: [
            { section: "presentation", codes: ["sujet_flou"] },
            { section: "chemin_ia", codes: ["sujet_flou"] },
            { section: "pourquoi_axion", codes: ["sujet_flou"] },
          ],
        }),
        JSON.stringify({
          decision: "reprise",
          code: null,
          precision: "",
          reprise: [
            { section: "presentation", codes: ["sujet_flou"] },
            { section: "chemin_ia", codes: ["sujet_flou"] },
          ],
        }),
      ],
    });
    const { d } = deps(b, s, [propre, (sur) => avecSurcharges(sur)]);
    await executerExamen(EXAMEN, d);
    expect(b.examen).toMatchObject({
      verdict: "a_refaire",
      reprises: 2,
      tours: 3,
      motif: "reprises_epuisees",
    });
    expect(appels.filter((a) => a.systeme.includes("CONSIGNES DE REPRISE"))).toHaveLength(2);
  });

  it("7 · fidélité refuse la reprise ⇒ la section garde son texte et n'est plus reprise", async () => {
    const b = fausseBase();
    const s = scenario({
      seo: [specialiste({ presentation: ["seo_sujet_flou"], chemin_ia: ["seo_sujet_flou"] })],
      arbitre: [
        JSON.stringify({
          decision: "reprise",
          code: null,
          precision: "",
          reprise: [
            { section: "presentation", codes: ["sujet_flou"] },
            { section: "chemin_ia", codes: ["sujet_flou"] },
          ],
        }),
      ],
      controle: [
        JSON.stringify({
          sections: {
            presentation: { fidele: false, constats: ["sens_change"] },
            chemin_ia: { fidele: true, constats: [] },
          },
        }),
      ],
    });
    const { d } = deps(b, s, [propre, (sur) => avecSurcharges(sur)]);
    await executerExamen(EXAMEN, d);
    // Seule `chemin_ia` est retenue ; `presentation` reste fermée : plus de reprise possible.
    expect(b.textesEcrits.map((t) => t["section"])).toEqual(["chemin_ia"]);
    expect(b.examen["verdict"]).toBe("a_refaire");
    expect(appels.filter((a) => a.systeme.includes("CONSIGNES DE REPRISE"))).toHaveLength(1);
  });

  it("8 · une reprise fait apparaître un téléphone ⇒ section rejetée, événement, page non bloquée", async () => {
    const b = fausseBase();
    const avecTel = JSON.stringify({
      sections: { presentation: `${PRESENTATION.trim()} Appelez le 06 12 34 56 78.` },
    });
    const s = scenario({
      seo: [specialiste({ presentation: ["seo_sujet_flou"] })],
      arbitre: [reprise("presentation", ["sujet_flou"])],
      redaction: [avecTel],
    });
    const { d } = deps(b, s, [propre]);
    await executerExamen(EXAMEN, d);
    expect(b.evenements.some((e) => e["action"] === "examen_reprise_rejetee")).toBe(true);
    expect(b.examen["verdict"]).not.toBe("bloquee");
    expect(b.textesEcrits).toHaveLength(0);
    expect(JSON.stringify(b.evenements)).not.toContain("06 12");
  });

  it("9 · un défaut de gabarit ⇒ à refaire, cause gabarit, aucune reprise", async () => {
    const b = fausseBase();
    const long = () => dossierPropre(undefined, { titre: "t".repeat(61) });
    const s = scenario();
    const { d } = deps(b, s, [
      () => {
        const r = long();
        return {
          ...r,
          dossier: {
            ...r.dossier,
            mesures: mesurerPage({
              sections: r.dossier.sections,
              titre: "t".repeat(61),
              meta: r.dossier.meta,
              h1: r.dossier.h1,
              titres: [...r.dossier.titres],
              reponsesFaq: [],
              reponseCourte: r.dossier.reponseCourte,
            }),
          },
        };
      },
    ]);
    await executerExamen(EXAMEN, d);
    expect(b.examen).toMatchObject({ verdict: "a_refaire", cause: "gabarit" });
    expect(appels.some((a) => a.systeme.includes("CONSIGNES DE REPRISE"))).toBe(false);
    expect(appels.some((a) => a.modele === "claude-opus-5-5")).toBe(false);
  });

  it("10 · geo_contradiction ⇒ à refaire, cause personne, aucune reprise", async () => {
    const b = fausseBase();
    const s = scenario({ geo: [specialiste({}, ["geo_contradiction"])] });
    const { d } = deps(b, s, [propre]);
    await executerExamen(EXAMEN, d);
    expect(b.examen).toMatchObject({ verdict: "a_refaire", cause: "personne" });
    expect(appels.some((a) => a.systeme.includes("CONSIGNES DE REPRISE"))).toBe(false);
  });

  it("11 · l'arbitre durcit ⇒ à refaire avec sa précision ; page refusée par les règles ⇒ l'arbitre n'est pas interrogé", async () => {
    const b = fausseBase();
    const durcit = JSON.stringify({
      decision: "durcit",
      code: "arb_ton",
      precision: "Le ton est trop distant.",
      reprise: [],
    });
    const { d } = deps(b, scenario({ arbitre: [durcit] }), [propre]);
    await executerExamen(EXAMEN, d);
    expect(b.examen).toMatchObject({
      verdict: "a_refaire",
      motif: "arb_ton",
      precisionArbitre: "Le ton est trop distant.",
    });

    appels = [];
    const b2 = fausseBase();
    const { d: d2 } = deps(
      b2,
      scenario({ geo: [specialiste({}, ["geo_contradiction"])], arbitre: [CONFIRME] }),
      [propre],
    );
    await executerExamen(EXAMEN, d2);
    expect(b2.examen["verdict"]).toBe("a_refaire");
    expect(appels.some((a) => a.modele === "claude-opus-5-5")).toBe(false);
  });

  it("12 · plafond de la page insuffisant pour un tour ⇒ non rendu plafond_page, aucun appel du tour", async () => {
    plafonds.verifierPlafonds.mockResolvedValue({ ok: false, motif: "plafond_page" } as never);
    const b = fausseBase();
    const { d, am } = deps(b, scenario(), [propre]);
    await executerExamen(EXAMEN, d);
    expect(b.examen).toMatchObject({ verdict: "non_rendu", motif: "plafond_page" });
    expect(am).not.toHaveBeenCalled();
  });

  it("13 · SEO en panne (500) ⇒ non rendu, l'arbitre n'est pas appelé", async () => {
    const b = fausseBase();
    const { d } = deps(b, scenario({ seo: [new ErreurModele("http_500")] }), [propre]);
    await executerExamen(EXAMEN, d);
    expect(b.examen).toMatchObject({ verdict: "non_rendu", motif: "http_500" });
    expect(appels.some((a) => a.modele === "claude-opus-5-5")).toBe(false);
    expect(b.avis.some((a) => a["agent"] === "seo" && a["rendu"] === false)).toBe(true);
  });

  it("14 · une section de version will n'est jamais envoyée en reprise", async () => {
    const b = fausseBase("en_attente", [
      {
        section: "presentation",
        texte: PRESENTATION,
        version: "will",
        statut: "en_vigueur",
        changeLeFond: false,
        creeLe: D,
      },
    ]);
    const s = scenario({
      seo: [specialiste({ presentation: ["seo_sujet_flou"] })],
      arbitre: [reprise("presentation", ["sujet_flou"])],
    });
    const { d } = deps(b, s, [propre]);
    await executerExamen(EXAMEN, d);
    expect(appels.some((a) => a.systeme.includes("CONSIGNES DE REPRISE"))).toBe(false);
    expect(b.examen["verdict"]).toBe("a_refaire");
  });

  it("15 · une deuxième tâche pour le même examen est ignorée", async () => {
    const b = fausseBase();
    const { d, am } = deps(b, scenario(), [propre]);
    expect(await executerExamen(EXAMEN, d)).toBe("terminee");
    const avant = am.mock.calls.length;
    expect(await executerExamen(EXAMEN, d)).toBe("ignoree");
    expect(am.mock.calls.length).toBe(avant);
    // Prise conditionnelle : si la ligne est déjà `en_cours`, la seconde tâche ne la prend pas.
    const b2 = fausseBase("en_cours");
    expect(await executerExamen(EXAMEN, deps(b2, scenario(), [propre]).d)).toBe("ignoree");
  });

  it("16 · table absente (P2021) ⇒ en attente de migration, aucune exception", async () => {
    const b = fausseBase();
    (b.db["teamPageExamen"] as { findUnique: unknown }).findUnique = vi.fn(async () => {
      throw Object.assign(new Error("absente"), { code: "P2021" });
    });
    const { d, am } = deps(b, scenario(), [propre]);
    await expect(executerExamen(EXAMEN, d)).resolves.toBe("attente_migration");
    expect(am).not.toHaveBeenCalled();
  });

  it("17 · aucun texte de la page dans `erreur`, les journaux, les avis ni les événements", async () => {
    const b = fausseBase();
    const s = scenario({
      seo: [specialiste({ presentation: ["seo_sujet_flou"] })],
      arbitre: [reprise("presentation", ["sujet_flou"])],
      redaction: [new ErreurModele("tronque")],
    });
    const { d } = deps(b, s, [propre]);
    await executerExamen(EXAMEN, d);
    expect(b.examen["verdict"]).toBe("non_rendu");
    expect(b.examen["erreur"]).toBe("tronque");
    const sortie = JSON.stringify([
      b.examen,
      b.avis,
      b.evenements,
      (console.warn as unknown as { mock: { calls: unknown[] } }).mock.calls,
      (console.error as unknown as { mock: { calls: unknown[] } }).mock.calls,
    ]);
    expect(sortie).not.toContain(SECRET);
  });

  it("18 · le coût est enregistré une fois par appel ; le total de l'examen en est la somme", async () => {
    const b = fausseBase();
    const { d, am } = deps(b, scenario(), [propre]);
    await executerExamen(EXAMEN, d);
    expect(plafonds.enregistrerCout).toHaveBeenCalledTimes(am.mock.calls.length);
    const attendu =
      2 * computeClaudeCost("claude-sonnet-5-5", 1000, 500) +
      computeClaudeCost("claude-opus-5-5", 1000, 500);
    expect(Number(b.examen["coutUsd"])).toBeCloseTo(attendu, 6);
  });
});

describe("regard visuel de la photo (RED-4j)", () => {
  const IMAGE = { mediaType: "image/webp" as const, base64: "QUJD" };
  /** Allume le regard visuel et répond aux appels qui portent une image. */
  function avecVision(d: DepsExamen, reponse: string | Error, photo: typeof IMAGE | null = IMAGE) {
    const images: AppelModele[] = [];
    const reste = d.appelerModele;
    d.appelerModele = async (a) => {
      if (!a.image) return reste(a);
      images.push(a);
      if (reponse instanceof Error) throw reponse;
      return { texte: reponse, jetonsEntree: 1500, jetonsSortie: 100 };
    };
    d.visionActive = async () => true;
    d.lirePhoto = async () => photo;
    return images;
  }
  const codesImage = (codes: string[]) => JSON.stringify({ page: { codes } });

  it("éteint (cas par défaut) : aucun appel avec image, aucun avis « image »", async () => {
    const b = fausseBase();
    const { d, am } = deps(b, scenario(), [propre]);
    await executerExamen(EXAMEN, d);
    expect(am.mock.calls.every(([a]) => !a.image)).toBe(true);
    expect(b.avis.some((a) => a["agent"] === "image")).toBe(false);
    expect(b.examen["verdict"]).toBe("prete");
  });

  it("allumé : la photo p640 part seule (ni texte de la page, ni prénom), avis écrit, coût compté", async () => {
    const b = fausseBase();
    const { d } = deps(b, scenario(), [propre]);
    const images = avecVision(d, codesImage([]));
    await executerExamen(EXAMEN, d);
    expect(images).toHaveLength(1);
    expect(images[0]!.image).toEqual(IMAGE);
    expect(images[0]!.message).toBe("Voici la photo.");
    expect(images[0]!.systeme).not.toContain("Camille");
    expect(images[0]!.systeme).not.toContain(SECRET);
    expect(images[0]!.effort).toBe("low");
    expect(b.avis.find((a) => a["agent"] === "image")).toMatchObject({ rendu: true });
    expect(b.examen["verdict"]).toBe("prete");
    expect(String(b.examen["versionsConsignes"])).toContain("pc-examen-image-v1");
    const attendu =
      2 * computeClaudeCost("claude-sonnet-5-5", 1000, 500) +
      computeClaudeCost("claude-opus-5-5", 1000, 500) +
      computeClaudeCost("claude-sonnet-5-5", 1500, 100);
    expect(Number(b.examen["coutUsd"])).toBeCloseTo(attendu, 6);
  });

  it("img_plusieurs_personnes ⇒ à refaire, cause photo, aucune reprise", async () => {
    const b = fausseBase();
    const { d } = deps(b, scenario(), [propre]);
    avecVision(d, codesImage(["img_plusieurs_personnes"]));
    await executerExamen(EXAMEN, d);
    expect(b.examen).toMatchObject({ verdict: "a_refaire", cause: "photo", reprises: 0 });
    expect(appels.some((a) => a.systeme.includes("CONSIGNES DE REPRISE"))).toBe(false);
  });

  it("un code hors de la liste du regard visuel est ignoré et compté", async () => {
    const b = fausseBase();
    const { d } = deps(b, scenario(), [propre]);
    avecVision(d, codesImage(["img_apparence"]));
    await executerExamen(EXAMEN, d);
    expect(b.examen["verdict"]).toBe("prete");
    expect(b.avis.find((a) => a["agent"] === "image")).toMatchObject({ codesInconnus: 1 });
  });

  it("réponse illisible, panne ou photo absente du disque : jamais bloquant, avis non rendu", async () => {
    const cas: Array<{ reponse: string | Error; photo: typeof IMAGE | null }> = [
      { reponse: "pas du json", photo: IMAGE },
      { reponse: new ErreurModele("http_500"), photo: IMAGE },
      { reponse: codesImage([]), photo: null },
    ];
    for (const c of cas) {
      const b = fausseBase();
      const { d } = deps(b, scenario(), [propre]);
      avecVision(d, c.reponse, c.photo);
      await executerExamen(EXAMEN, d);
      expect(b.examen["verdict"]).toBe("prete");
      expect(b.avis.find((a) => a["agent"] === "image")).toMatchObject({ rendu: false });
    }
  });

  it("une seule fois par examen, même avec une reprise (deux tours)", async () => {
    const b = fausseBase();
    const s = scenario({
      seo: [specialiste({ presentation: ["seo_sujet_flou"] }), PROPRE_SPEC],
      arbitre: [reprise("presentation", ["sujet_flou"]), CONFIRME],
    });
    const { d } = deps(b, s, [propre, (sur) => avecSurcharges(sur)]);
    const images = avecVision(d, codesImage([]));
    await executerExamen(EXAMEN, d);
    expect(b.examen).toMatchObject({ verdict: "prete", tours: 2 });
    expect(images).toHaveLength(1);
  });

  it("le coût du regard visuel est inclus dans la réservation du plafond", async () => {
    const sans = fausseBase();
    const a = deps(sans, scenario(), [propre]);
    await executerExamen(EXAMEN, a.d);
    const premierSans = plafonds.verifierPlafonds.mock.calls[0]![1] as number;
    plafonds.verifierPlafonds.mockClear();
    const avec = fausseBase();
    const c = deps(avec, scenario(), [propre]);
    avecVision(c.d, codesImage([]));
    await executerExamen(EXAMEN, c.d);
    const premierAvec = plafonds.verifierPlafonds.mock.calls[0]![1] as number;
    expect(premierAvec).toBeGreaterThan(premierSans);
  });

  it("sans photo sur la page : aucun appel avec image", async () => {
    const b = fausseBase();
    const { d } = deps(b, scenario(), [
      () => dossierPropre(undefined, { photo: { ...propre().dossier.photo, presente: false } }),
    ]);
    const images = avecVision(d, codesImage([]));
    await executerExamen(EXAMEN, d);
    expect(images).toHaveLength(0);
  });

  it("8 · relecture d'écriture éteinte par défaut ⇒ aucun appel, aucun avis « ecriture »", async () => {
    const base = fausseBase();
    const { d, am } = deps(base, scenario(), [propre]);
    await executerExamen(EXAMEN, d);
    expect(appels.some((a) => a.systeme.startsWith("Tu es relecteur d'écriture"))).toBe(false);
    expect(am).toHaveBeenCalled();
    expect(base.avis.some((a) => a["agent"] === "ecriture")).toBe(false);
  });

  it("9 · relecture d'écriture allumée ⇒ avis écrit, verdict transmis à l'arbitre, décision inchangée", async () => {
    const base = fausseBase();
    const { d } = deps(
      base,
      scenario({
        ecriture: [
          JSON.stringify({
            style: 2,
            naturel: 3,
            codes: ["ecr_formule_creuse"],
            precision: "Formules creuses.",
          }),
        ],
      }),
      [propre],
    );
    d.relectureEcritureActive = async () => true;
    await executerExamen(EXAMEN, d);
    const e = appels.find((a) => a.systeme.startsWith("Tu es relecteur d'écriture"))!;
    expect(e.modele).not.toBe("claude-sonnet-5-5");
    const arb = appels.find((a) => a.systeme.startsWith("Tu es l'arbitre"))!;
    expect(arb.message).toContain("<relecture_ecriture>");
    expect(arb.message).toContain("ecr_formule_creuse");
    const ligne = base.avis.find((a) => a["agent"] === "ecriture")!;
    expect(ligne["rendu"]).toBe(true);
    expect(ligne["codes"]).toEqual({ page: ["ecr_formule_creuse"] });
    expect(base.examen["verdict"]).toBe("prete");
  });

  it("10 · panne de la relecture d'écriture ⇒ examen mené à terme sans elle", async () => {
    const base = fausseBase();
    const { d } = deps(base, scenario({ ecriture: [new ErreurModele("delai")] }), [propre]);
    d.relectureEcritureActive = async () => true;
    await executerExamen(EXAMEN, d);
    const arb = appels.find((a) => a.systeme.startsWith("Tu es l'arbitre"))!;
    expect(arb.message).not.toContain("<relecture_ecriture>");
    expect(base.avis.find((a) => a["agent"] === "ecriture")!["rendu"]).toBe(false);
    expect(base.examen["verdict"]).toBe("prete");
  });
});
