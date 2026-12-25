/**
 * Lot porte : ce qui empêchait un bon article de passer. Aucun appel payant, tout en mémoire.
 * Chaque test rougit si la garde qu'il nomme est retirée.
 */
import { describe, expect, it, vi } from "vitest";
import { analyserArticle, type EntreeRedaction } from "./redacteur";
import { CompteurCout, type AppelModele, type SourceLue } from "./commun";
import { collecterFaits } from "./collecteur-faits";
import { creerAppelModeleChaine } from "../branchement/appel-modele-io";
import { MODELES_ROLES } from "./commun";
import { pointCleDepuis } from "../contrat-porte";

const mots = (n: number, m = "mot") =>
  Array.from({ length: n }, (_, i) => `${m}${i % 7}`).join(" ");

const plan = [
  { type: "informatif", intitule: "Combien coûte une formation ?", question: 0, blocAttendu: null },
  {
    type: "informatif",
    intitule: "Comment former les référents ?",
    question: 1,
    blocAttendu: null,
  },
];
const entree = (liensInternes: string[] = ["/fr/roi"]): EntreeRedaction =>
  ({
    brief: { motCle: "budget IA", questions: [] },
    structure: {
      h1: "Budget IA : chiffrer coûts et gains en PME",
      planHn: plan,
      faqPrevue: [],
      liensInternes,
      fourchetteMots: { min: 100, max: 5000 },
      gabaritCible: "guide",
    },
    faits: [
      {
        url: "https://www.insee.fr/a",
        enonce: "e",
        extrait: "x",
        valeur: null,
        datePublication: "2026-03-10",
      },
    ],
    maintenant: new Date("2026-12-21T10:00:00Z"),
  }) as unknown as EntreeRedaction;

const section = (t: string, extra = "") =>
  `<h2>${t}</h2><p data-aeo="answer">${mots(45, "rep")}</p><p>${mots(40)} ${extra}</p>`;
const article = (extra = "", avant = "") => ({
  directAnswer: mots(48, "direct"),
  bodyHtml: `${avant}${section(plan[0]!.intitule, extra)}${section(plan[1]!.intitule)}`,
  faq: [],
  h1DansSortieBrute: false,
});
const problemes = (e: EntreeRedaction, a: ReturnType<typeof article>) =>
  analyserArticle(e, a).map((p) => p.probleme);

describe("lot porte · rédacteur", () => {
  it("un lien interne permis par le brief est accepté", () => {
    const p = problemes(entree(), article('<a href="/fr/roi">le retour sur investissement</a>'));
    expect(p).not.toContain("lien_non_autorise");
  });

  it("un lien interne hors brief reste refusé, et UNE seule fois (plus de double comptage)", () => {
    const e = entree();
    const a = article("", '<p>Intro <a href="/fr/inventee">x</a></p>');
    const liens = analyserArticle(e, a).filter((p) => p.probleme === "lien_non_autorise");
    expect(liens).toHaveLength(1);
    expect(liens[0]!.section).toBe("global");
  });

  it("les marqueurs <!--apport:X--> sont permis", () => {
    const a = article("<!--apport:A-->Un exemple concret de PME.<!--/apport-->");
    expect(problemes(entree(), a)).not.toContain("texte_cache");
  });

  it("tout AUTRE commentaire HTML reste refusé comme texte caché", () => {
    for (const c of [
      "<!-- réponse cachée -->",
      "<!--apport:E-->x<!--/apport-->",
      "<!--apport:A extra-->",
      "<!-- apport:A -->",
    ]) {
      expect(problemes(entree(), article(c)), c).toContain("texte_cache");
    }
  });

  it("un chiffre hors dossier de preuves reste refusé", () => {
    expect(problemes(entree(), article("Selon une étude, 73 % des PME l'ont fait."))).toContain(
      "chiffre_hors_dossier",
    );
  });

  it("le point clé est tiré de la réponse directe (5 mots au moins), sans mot ajouté", () => {
    expect(pointCleDepuis("Un budget IA se chiffre en trois temps simples. Puis on arbitre.")).toBe(
      "Un budget IA se chiffre en trois temps simples.",
    );
    expect(pointCleDepuis("Oui. Mais seulement avec un cadre clair et mesuré.")).toBe(
      "Oui. Mais seulement avec un cadre clair et mesuré.",
    );
    expect(pointCleDepuis("  ")).toBeUndefined();
  });
});

describe("lot porte · collecteur", () => {
  const pages: SourceLue[] = ["a", "b", "c"].map((x) => ({
    url: `https://www.site-${x}.fr/page`,
    titre: x,
    texte: `Le dirigeant n'a pas à choisir seul : l'équipe décide ensemble.  Publié en 2026.`,
  }));
  const fait = (i: number, extrait: string) => ({
    enonce: "Le dirigeant n'a pas à choisir seul.",
    valeur: null,
    extrait,
    url: pages[i]!.url,
    editeur: `Site ${i}`,
    datePublication: "2026-03-10",
    confiance: "haute",
    texteReference: false,
  });
  const entreeC = {
    sujet: "Budget IA",
    questionsFactuelles: ["q ?"],
    sujetSensible: false,
    maintenant: new Date("2026-12-21T10:00:00Z"),
  };

  it("apostrophe courbe, espace insécable et espaces multiples dans l'extrait : fait accepté", async () => {
    const appel: AppelModele = async () => ({
      texte: JSON.stringify({
        faits: [
          fait(0, "Le dirigeant n’a pas à choisir seul"),
          fait(1, "Le dirigeant n'a\u00a0pas  à choisir seul"),
          fait(2, "l’équipe décide ensemble"),
        ],
      }),
      coutUsd: 0.1,
      sources: pages,
    });
    const r = await collecterFaits(entreeC, appel, new CompteurCout());
    expect(r.ecartes).toEqual([]);
    expect(r.faits).toHaveLength(3);
    expect(r.verdict).toBe("dossier_complet");
  });

  it("règles non tenues (1 seul hôte) : UNE relance bornée, puis verdict ; les règles sont annoncées", async () => {
    const appel = vi.fn<AppelModele>(async () => ({
      texte: JSON.stringify({ faits: [fait(0, "Le dirigeant n’a pas à choisir seul")] }),
      coutUsd: 0.1,
      sources: pages,
    }));
    const r = await collecterFaits(entreeC, appel, new CompteurCout());
    expect(appel).toHaveBeenCalledTimes(2);
    expect(r.verdict).toBe("dossier_insuffisant");
    const system = appel.mock.calls[0]![0].system;
    expect(system).toMatch(/AAAA-MM-JJ/);
    expect(system).toMatch(/3 sources|au moins 3/);
    expect(system).toMatch(/36 mois/);
  });
});

describe("lot porte · pause_turn", () => {
  it("un tour en pause est repris (borné), les passes sont soldées et leurs textes réunis", async () => {
    const reponses = [
      {
        content: [{ type: "text", text: "début " }],
        stop_reason: "pause_turn",
        usage: { input_tokens: 1000, output_tokens: 100 },
      },
      {
        content: [{ type: "text", text: "fin" }],
        stop_reason: "end_turn",
        usage: { input_tokens: 1000, output_tokens: 100 },
      },
    ];
    let n = 0;
    const appeler = vi.fn(async (_c: Record<string, unknown>) => reponses[n++]!);
    const reserver = vi.fn(async () => ({
      model: "m",
      reservation: { id: "R", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
    }));
    const solder = vi.fn(async () => undefined);
    const appel = creerAppelModeleChaine("j", "blog_article", {
      appeler,
      reserver: reserver as never,
      solder,
      env: { DATABASE_URL: "postgresql://u:p@db.interne:5432/x" },
    });
    const r = await appel({
      system: "s",
      user: "u",
      maxTokens: 1000,
      role: "redacteur",
      modele: MODELES_ROLES.redacteur,
    });
    expect(appeler).toHaveBeenCalledTimes(2);
    expect(reserver).toHaveBeenCalledTimes(2);
    expect(solder).toHaveBeenCalledTimes(2);
    expect(r.texte).toBe("début \nfin");
    expect(r.arret).toBe("end_turn");
    const suite = appeler.mock.calls[1]![0] as { messages: Array<{ role: string }> };
    expect(suite.messages.map((m) => m.role)).toEqual(["user", "assistant"]);
  });

  it("jamais plus de 2 reprises", async () => {
    const appeler = vi.fn(async (_c: Record<string, unknown>) => ({
      content: [{ type: "text", text: "x" }],
      stop_reason: "pause_turn",
      usage: { input_tokens: 10, output_tokens: 10 },
    }));
    const appel = creerAppelModeleChaine("j", "blog_article", {
      appeler,
      reserver: (async () => ({
        model: "m",
        reservation: { id: "R", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
      })) as never,
      solder: vi.fn(async () => undefined),
      env: { DATABASE_URL: "postgresql://u:p@db.interne:5432/x" },
    });
    await appel({
      system: "s",
      user: "u",
      maxTokens: 1000,
      role: "redacteur",
      modele: MODELES_ROLES.redacteur,
    });
    expect(appeler).toHaveBeenCalledTimes(3);
  });
});
