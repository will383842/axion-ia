/**
 * C27sexies : la FORME ne fait plus jamais échouer un article, quel que soit le rôle.
 * Un test par rôle avec une réponse réaliste mal formée (synonyme français, clé en trop, texte trop long,
 * liste trop longue) qui doit aboutir en UN seul appel ; puis les règles de FOND, qui refusent toujours.
 */
import { describe, expect, it, vi } from "vitest";
import { CompteurCout, lireJson, listeFermee, type AppelModele, type SourceLue } from "./commun";
import { z } from "zod";
import { chercherBesoins, type EntreeChercheur } from "./chercheur-besoins";
import { collecterFaits, type FaitSource } from "./collecteur-faits";
import { verifierFaits, type EntreeVerification } from "./verificateur-faits";
import { critiquerArticle, type EntreeExpert } from "./expert-critique";
import { redigerArticle, type EntreeRedaction } from "./redacteur";
import { editerForme, type EntreeEdition } from "./editeur-forme";
import { reformulerAlt } from "./texte-alternatif";
import type { StructureBrief } from "./strateg-brief";
import type { Brief } from "../../equipe/brief";

const mots = (n: number, b = "m") => Array.from({ length: n }, (_, i) => `${b}${i % 7}`).join(" ");
const unAppel = (o: unknown, extra: Partial<{ sources: SourceLue[] }> = {}) =>
  vi.fn<AppelModele>(async () => ({
    texte: typeof o === "string" ? o : JSON.stringify(o),
    coutUsd: 0.1,
    ...extra,
  }));

describe("normalisation générique de forme (commun)", () => {
  const schema = z
    .object({ t: z.string().max(20), l: z.array(z.number()).max(2), v: listeFermee(["a", "b"]) })
    .strict();
  it("coupe texte et liste, retire la clé en trop, note chaque correction", () => {
    const r = lireJson(
      JSON.stringify({ t: "un texte. " + "très long ".repeat(10), l: [1, 2, 3], v: "A", zzz: 1 }),
      schema,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valeur.t.length).toBeLessThanOrEqual(20);
    expect(r.valeur.l).toEqual([1, 2]);
    expect(r.formeCorrigee).toHaveLength(3);
  });
  it("ne touche pas au fond : valeur hors liste et champ manquant restent refusés", () => {
    expect(lireJson('{"t":"x","l":[],"v":"c"}', schema).ok).toBe(false);
    expect(lireJson('{"t":"x","l":[]}', schema).ok).toBe(false);
  });
  it("ne coupe jamais une url, un extrait ni une valeur", () => {
    const s = z.object({ url: z.string().max(5), extrait: z.string().max(5) }).strict();
    expect(lireJson('{"url":"https://trop-long.fr","extrait":"trop long"}', s).ok).toBe(false);
  });
});

// ── R1 chercheur ────────────────────────────────────────────────────────────
describe("forme tolérée : chercheur (R1)", () => {
  const entree: EntreeChercheur = {
    questionsDirigeants: [
      {
        question: "Comment automatiser les notes de frais dans une PME ?",
        reference: "liste Will",
      },
    ],
    themesAgreges: [],
    searchConsole: null,
    pagesLues: [],
    urlCouvrante: () => null,
  };
  it("synonymes français, clé en trop et référence trop longue : retenu en un seul appel", async () => {
    const appel = unAppel({
      commentaire: "voici",
      besoins: [
        {
          question: "Comment automatiser les notes de frais dans une PME ?",
          source: "Dirigeant PME",
          sourceRef: "liste Will " + "x".repeat(600),
          intention: "Informationnelle",
          profil: "grand groupe",
          force: 4,
          note: "en trop",
        },
      ],
    });
    const r = await chercherBesoins(entree, appel, new CompteurCout());
    expect(appel).toHaveBeenCalledTimes(1);
    expect(r.erreur).toBeNull();
    expect(r.besoins).toHaveLength(1);
    expect(r.besoins[0]).toMatchObject({ intention: "information", profil: "grand_groupe" });
  });
});

// ── R3 collecteur ───────────────────────────────────────────────────────────
const pages: SourceLue[] = [
  {
    url: "https://www.insee.fr/fr/statistiques/1",
    titre: "Insee",
    texte:
      "En 2025, 14 % des PME de 10 salariés ou plus ont utilisé l'IA dans leur activité. Publié en 2026.",
  },
];
const fait = (o: Record<string, unknown> = {}) => ({
  enonce: "14 % des PME ont utilisé l'IA en 2025.",
  valeur: "14 %",
  extrait: "En 2025, 14 % des PME de 10 salariés ou plus ont utilisé l'IA",
  url: pages[0]!.url,
  editeur: "Insee",
  datePublication: "2026-03-10",
  confiance: "haute",
  texteReference: false,
  ...o,
});
const entreeCollecte = {
  sujet: "Adopter l'IA dans une PME de 40 salariés",
  questionsFactuelles: ["Quelle part des PME utilise l'IA ?"],
  sujetSensible: false,
  maintenant: new Date("2026-11-27T10:00:00Z"),
};
describe("forme tolérée : collecteur de faits (R3)", () => {
  it("confiance « élevée », clé en trop, énoncé trop long : fait gardé, un seul appel", async () => {
    const appel = unAppel(
      {
        source_web: "oui",
        faits: [
          fait({
            confiance: "Élevée",
            enonce: "14 % des PME ont utilisé l'IA en 2025. " + "détail ".repeat(200),
            rang: 1,
          }),
        ],
      },
      { sources: pages },
    );
    const r = await collecterFaits(entreeCollecte, appel, new CompteurCout());
    // 1 passe + 1 relance bornée (dossier de moins de 3 hôtes) ; aucune correction JSON payée.
    expect(appel).toHaveBeenCalledTimes(2);
    expect(r.faits).toHaveLength(1);
    expect(r.faits[0]!.confiance).toBe("haute");
    expect(r.faits[0]!.enonce.length).toBeLessThanOrEqual(1000);
  });
  it("RESTE STRICT : extrait introuvable, url non lue, valeur absente de l'extrait → écartés", async () => {
    const r = await collecterFaits(
      entreeCollecte,
      unAppel(
        {
          faits: [
            fait({ extrait: "phrase inexistante dans la page lue" }),
            fait({ url: "https://inventee.fr/x" }),
            fait({ valeur: "99 %" }),
          ],
        },
        { sources: pages },
      ),
      new CompteurCout(),
    );
    expect(r.faits).toHaveLength(0);
    expect(r.ecartes.map((e) => e.raison)).toEqual(
      expect.arrayContaining(["extrait_introuvable", "url_non_lue"]),
    );
    expect(r.verdict).not.toBe("dossier_complet");
  });
  it("RESTE STRICT : une URL trop longue n'est pas coupée en une autre URL", () => {
    const s = lireJson(
      JSON.stringify({ faits: [fait({ url: "https://a.fr/" + "x".repeat(1100) })] }),
      z.object({ faits: z.array(z.object({ url: z.string().max(1000) })) }),
    );
    expect(s.ok).toBe(false);
  });
});

// ── R6 vérificateur ─────────────────────────────────────────────────────────
const faitSource: FaitSource = {
  enonce: "14 % des PME ont utilisé l'IA en 2025.",
  valeur: "14 %",
  extrait: "14 % des PME de 10 salariés ou plus ont utilisé l'IA",
  url: "https://www.insee.fr/fr/statistiques/1",
  editeur: "Insee",
  datePublication: "2026-03-10",
  confiance: "haute",
  texteReference: false,
};
const PHRASE = "En 2025, 14 % des PME ont utilisé l'IA.";
const entreeVerif = (): EntreeVerification => ({
  directAnswer: "Beaucoup de PME utilisent déjà l'IA aujourd'hui, sans bruit.",
  bodyHtml: `<h2>Combien de PME ?</h2><p>${PHRASE} Le reste attend.</p>`,
  faq: [],
  faits: [faitSource],
  testerLien: async () => ({ statut: 200, urlFinale: faitSource.url }),
});
const srcVerif: SourceLue[] = [
  {
    url: faitSource.url,
    titre: "Insee",
    texte: "En 2025, 14 % des PME de 10 salariés ou plus ont utilisé l'IA",
  },
];
const ligne = (o: Record<string, unknown> = {}) => ({
  affirmation: PHRASE,
  section: "0",
  verdict: "Confirmée",
  sourceUrl: faitSource.url,
  extrait: "En 2025, 14 % des PME de 10 salariés ou plus ont utilisé l'IA",
  ...o,
});
describe("forme tolérée : vérificateur de faits (R6)", () => {
  it("verdict « Confirmée », section en texte, clé en trop : vérifié, un seul appel", async () => {
    const appel = unAppel(
      { remarque: "ok", affirmations: [{ ...ligne(), commentaire: "x" }] },
      { sources: srcVerif },
    );
    const r = await verifierFaits(entreeVerif(), appel, new CompteurCout());
    expect(appel).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ verdict: "verifie", corrections: [] });
  });
  it("RESTE STRICT : source inventée → a_retirer ; liste de plus de 80 affirmations non raccourcie", async () => {
    const r = await verifierFaits(
      entreeVerif(),
      unAppel(
        { affirmations: [ligne({ sourceUrl: "https://inventee.fr/x" })] },
        { sources: srcVerif },
      ),
      new CompteurCout(),
    );
    if (r.verdict === "illisible") throw new Error();
    expect(r.tableau[0]).toMatchObject({ verdict: "a_retirer", motif: "source_non_reconnue" });
    const trop = Array.from({ length: 85 }, () => ligne());
    const r2 = await verifierFaits(
      entreeVerif(),
      unAppel({ affirmations: trop }, { sources: srcVerif }),
      new CompteurCout(),
    );
    expect(r2.verdict).toBe("illisible");
  });
});

// ── R5 expert ───────────────────────────────────────────────────────────────
const sec = (t: string) =>
  `<h2>${t}</h2><p data-aeo="answer">${mots(45, "r")}</p><p>${mots(100)}</p>`;
const entreeExpert = (): EntreeExpert => ({
  titre: "Comment automatiser les notes de frais dans une PME ?",
  lecteur: { profil: "pme", metier: "dirigeant d'une PME de services" },
  secteur: "services",
  directAnswer: mots(48, "d"),
  bodyHtml: [sec("A ?"), sec("B ?"), sec("C ?"), sec("D ?")].join(""),
  faq: [],
  types: ["informatif", "informatif", "informatif", "informatif"],
  gabarit: "analyse",
});
describe("forme tolérée : expert critique (R5)", () => {
  it("verdict « Réécrire », 10 corrections, texte long, clé en trop : lu en un seul appel", async () => {
    const corr = Array.from({ length: 10 }, (_, i) => ({
      section: String(i % 4),
      probleme: "long ".repeat(100),
      attendu: "précis",
      extra: 1,
    }));
    const appel = unAppel({
      verdict: "Réécrire",
      notes: { q1: 4, q2: 4, q3: 4, q4: 4, q5: 2, q6: 4, q8: 3 },
      corrections: corr,
      synthese: "x",
    });
    const r = await critiquerArticle(entreeExpert(), appel, new CompteurCout());
    expect(appel).toHaveBeenCalledTimes(1);
    expect(r.verdict).toBe("reecrire");
    if (r.verdict !== "illisible") expect(r.corrections.length).toBeLessThanOrEqual(10);
  });
  it("corrections de l'expert au-delà du maximum : NON coupées, refusées et relancées", async () => {
    const corr = Array.from({ length: 14 }, (_, i) => ({
      section: String(i % 4),
      probleme: "court",
      attendu: "précis",
    }));
    const appel = unAppel({
      verdict: "Réécrire",
      notes: { q1: 4, q2: 4, q3: 4, q4: 4, q5: 2, q6: 4, q8: 3 },
      corrections: corr,
      synthese: "x",
    });
    const r = await critiquerArticle(entreeExpert(), appel, new CompteurCout());
    expect(appel).toHaveBeenCalledTimes(2);
    expect(r.verdict).toBe("illisible");
  });
  it("RESTE STRICT : une note sous le seuil refuse même si le modèle dit « approuvé »", async () => {
    const r = await critiquerArticle(
      entreeExpert(),
      unAppel({
        verdict: "Approuvé",
        notes: { q1: 2, q2: 4, q3: 4, q4: 4, q5: 4, q6: 4 },
        corrections: [],
      }),
      new CompteurCout(),
    );
    expect(r.verdict).toBe("reecrire");
  });
});

// ── R4 rédacteur et R7 éditeur de forme ─────────────────────────────────────
const planHn = [
  "Quels frais peut-on automatiser en premier ?",
  "Quels justificatifs faut-il conserver ?",
  "Combien de temps faut-il pour déployer ?",
  "Comment former deux référents internes ?",
].map((intitule) => ({ type: "informatif", intitule, question: null, blocAttendu: null }));
const structure = {
  versionStructure: 1,
  intention: "informational",
  gabaritCible: "analyse",
  h1: "Comment automatiser les notes de frais dans une PME ?",
  lecteur: { profil: "pme", metier: "dirigeant" },
  angleUnique: "x",
  lacunesConcurrents: [],
  pagesLues: [],
  formatDominant: "analyse",
  ecartFormat: null,
  questionPrincipale: 0,
  questionsEcartees: [],
  faitsACollecter: [],
  planHn,
  faqPrevue: [],
  apportsReserves: [
    { type: "B", description: "x" },
    { type: "C", description: "y" },
  ],
  appelAction: "diagnostic",
  liensInternes: [],
  fourchetteMots: {
    min: 400,
    max: 1200,
    methode: "repli-gabarit",
    mediane: null,
    pagesRetenues: 0,
  },
} as unknown as StructureBrief;
const brief = {
  motCle: "automatiser notes de frais",
  intention: "information",
  requetesSecondaires: [],
  champSemantique: [],
  entites: [],
  questions: [
    {
      question: "Comment automatiser les notes de frais dans une PME ?",
      origine: "plan-editorial",
      reference: "plan n° 12",
    },
  ],
  urlCible: "https://axion-ia.com/fr/blog/automatiser-notes-de-frais",
  cluster: "/fr/contact",
  type: "neuf",
} as unknown as Brief;
const LIEN = `<a href="https://www.insee.fr/fr/statistiques/1">Insee</a>`;
const section = (t: string, corps: string) =>
  `<h2>${t}</h2><p data-aeo="answer">${mots(45, "r")}</p><p>${corps}</p>`;
const corps = () =>
  planHn
    .map((p, i) =>
      section(
        p.intitule,
        i === 1 ? `En 2025, 14 % des PME ont utilisé l'IA (${LIEN}, 2026). ${mots(60)}` : mots(110),
      ),
    )
    .join("");
const direct = `En 2025, 14 % des PME ont utilisé l'IA selon l'Insee. ${mots(36, "d")}`;
const faqLongue = Array.from({ length: 24 }, (_, i) => ({
  question: `Question ${i} ?`,
  answer: mots(40, "f"),
}));

describe("forme tolérée : rédacteur (R4) et éditeur de forme (R7)", () => {
  it("rédacteur : clé en trop et FAQ de 20 entrées : article rendu en un seul appel", async () => {
    const appel = unAppel({
      directAnswer: direct,
      bodyHtml: corps(),
      faq: faqLongue.slice(0, 20),
      titre: "en trop",
      meta: "x",
    });
    const e: EntreeRedaction = {
      brief,
      structure,
      faits: [faitSource],
      maintenant: new Date("2026-11-27T10:00:00Z"),
    };
    const r = await redigerArticle(e, appel, new CompteurCout());
    expect(appel).toHaveBeenCalledTimes(1);
    expect(r.verdict).toBe("redige");
    if (r.verdict === "redige") expect(r.article.faq.length).toBeLessThanOrEqual(20);
  });
  it("éditeur de forme : clé en trop et FAQ de 20 entrées : lu sans illisible", async () => {
    const e = {
      brief: { questions: [], motCle: "automatiser notes de frais" },
      structure,
      faits: [faitSource],
      maintenant: new Date("2026-11-27T10:00:00Z"),
      article: { directAnswer: direct, bodyHtml: corps(), faq: [], h1DansSortieBrute: false },
    } as unknown as EntreeEdition;
    const appel = unAppel({
      directAnswer: direct,
      bodyHtml: corps(),
      faq: faqLongue.slice(0, 20),
      remarque: "x",
    });
    const r = await editerForme(e, appel, new CompteurCout());
    expect(appel).toHaveBeenCalledTimes(1);
    expect(r.verdict).not.toBe("illisible");
  });
  // Contenu rédigé : jamais coupé en silence. Rougit si `tableauxIntacts: ["faq"]` est retiré.
  it("rédacteur : FAQ de 24 entrées NON coupée, refusée par le schéma et relancée (2 appels, illisible)", async () => {
    const appel = unAppel({ directAnswer: direct, bodyHtml: corps(), faq: faqLongue });
    const e: EntreeRedaction = {
      brief,
      structure,
      faits: [faitSource],
      maintenant: new Date("2026-11-27T10:00:00Z"),
    };
    const r = await redigerArticle(e, appel, new CompteurCout());
    expect(appel).toHaveBeenCalledTimes(2);
    expect(r.verdict).toBe("illisible");
  });
  it("éditeur de forme : FAQ de 24 entrées NON coupée, refusée par le schéma et relancée", async () => {
    const e = {
      brief: { questions: [], motCle: "automatiser notes de frais" },
      structure,
      faits: [faitSource],
      maintenant: new Date("2026-11-27T10:00:00Z"),
      article: { directAnswer: direct, bodyHtml: corps(), faq: [], h1DansSortieBrute: false },
    } as unknown as EntreeEdition;
    const appel = unAppel({ directAnswer: direct, bodyHtml: corps(), faq: faqLongue });
    const r = await editerForme(e, appel, new CompteurCout());
    expect(appel).toHaveBeenCalledTimes(2);
    expect(r.verdict).toBe("illisible");
  });
});

// ── R-alt ───────────────────────────────────────────────────────────────────
describe("forme tolérée : texte alternatif (R-alt)", () => {
  it("clé en trop : l'alt est lu", async () => {
    const appel = vi.fn<AppelModele>(async () => ({
      texte: '{"alt":"Un ordinateur sur un bureau","confiance":0.9}',
      coutUsd: 0.003,
    }));
    const r = await reformulerAlt(
      { description: "a laptop", titre: "Piloter ses tâches" },
      appel,
      new CompteurCout(),
    );
    expect(r.erreur).toBeNull();
    expect(r.alt).toBe("Un ordinateur sur un bureau");
  });
});
