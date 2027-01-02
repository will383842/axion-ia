/** Train 18 : règle en vigueur, champ d'application, cohérence (cas réels des cinq articles). */
import { describe, expect, it } from "vitest";
import { detecterInterdits } from "@/lib/contenu/interdits-publication";
import { motifsAutorite } from "../fact-check/autorites-sans-source";
import {
  CONSEIL_DE_VERIFICATION,
  conditionsAbsentes,
  estPerimee,
  estRegle,
  estSourceOfficielle,
} from "../fact-check/regles-en-vigueur";
import { reparerDefautsDuVerificateur } from "./reparation-fond";
import { collecterFaits, SYSTEM_COLLECTEUR, type FaitSource } from "./roles/collecteur-faits";
import {
  CompteurCout,
  verifierReglesMarque,
  type AppelModele,
  type RequeteModele,
  type SourceLue,
} from "./roles/commun";
import { redigerArticle, type ArticleRedige, type EntreeRedaction } from "./roles/redacteur";
import { verifierFaits, type EntreeVerification } from "./roles/verificateur-faits";
import { aSignaler, verifierPhrasesCiblees } from "./roles/verification-ciblee";

const LE = new Date("2027-01-02T09:00:00Z");
const TVA =
  "Si la TVA due sur l'année est inférieure à 4 000 €, déclaration et paiement sont trimestriels.";
const AXONAUT: SourceLue = {
  url: "https://axonaut.com/blog/tva",
  titre: "Axonaut",
  texte: `${TVA} Article mis à jour en 2026.`,
};
const IMPOTS: SourceLue = {
  url: "https://www.impots.gouv.fr/professionnel/tva",
  titre: "Impôts",
  texte: `${TVA} Ce rythme vaut pour les entreprises au régime réel, sur option. Page vérifiée le 1er janvier 2027.`,
};
const page = (n: number): SourceLue => ({
  url: `https://site${n}.fr/page`,
  titre: "x",
  texte: `Un atelier note ses heures chaque soir dans un carnet numéro ${n}. Publié en 2026.`,
});
const brut = (p: SourceLue, extrait: string, o: object = {}) => ({
  enonce: extrait,
  valeur: null,
  extrait,
  url: p.url,
  editeur: p.titre,
  datePublication: "2026-06-01",
  confiance: "haute",
  texteReference: false,
  ...o,
});
const neutre = (n: number) => brut(page(n), page(n).texte!.split(". ")[0]! + ".");

/** Une réponse par appel ; garde les requêtes. */
function appels(...reponses: Array<{ texte: unknown; sources?: SourceLue[] }>) {
  const requetes: RequeteModele[] = [];
  const appel: AppelModele = async (r) => {
    requetes.push(r);
    const x = reponses[Math.min(requetes.length, reponses.length) - 1]!;
    return { texte: JSON.stringify(x.texte), coutUsd: 0.05, sources: x.sources ?? [] };
  };
  return { appel, requetes };
}
const collecter = (appel: AppelModele) =>
  collecterFaits(
    { sujet: "Trésorerie", questionsFactuelles: ["q ?"], sujetSensible: false, maintenant: LE },
    appel,
    new CompteurCout(),
  );

const fait = (o: Partial<FaitSource>): FaitSource => ({
  enonce: "x",
  valeur: null,
  extrait: "x",
  url: IMPOTS.url,
  editeur: "Impôts",
  datePublication: "2026-12-20",
  confiance: "haute",
  texteReference: false,
  ...o,
});
const EXTRAIT_MEDIATEUR =
  "Le médiateur de l'énergie peut être saisi par les entreprises de moins de 10 salariés dont le chiffre d'affaires n'excède pas 2 M€.";
const MEDIATEUR = fait({
  enonce: "Le médiateur de l'énergie peut être saisi par une entreprise.",
  extrait: EXTRAIT_MEDIATEUR,
  url: "https://www.energie-mediateur.fr/saisir",
  editeur: "Médiateur national de l'énergie",
});

const verifier = (
  o: Partial<EntreeVerification>,
  affirmations: unknown[] = [],
  suite: { sources?: SourceLue[]; contradictions?: unknown[] } = {},
) =>
  verifierFaits(
    {
      directAnswer: "Un conseil simple.",
      bodyHtml: "<h2>Que faire ?</h2><p>Relisez vos factures.</p>",
      faq: [],
      faits: [],
      testerLien: async (u) => ({ statut: 200, urlFinale: u }),
      maintenant: LE,
      ...o,
    },
    async () => ({
      texte: JSON.stringify({
        affirmations,
        ...(suite.contradictions ? { contradictions: suite.contradictions } : {}),
      }),
      coutUsd: 0.1,
      sources: suite.sources ?? [],
    }),
    new CompteurCout(),
  ).then((r) => {
    if (r.verdict === "illisible") throw new Error(r.raison);
    return r;
  });

describe("reconnaître une règle", () => {
  it.each([
    TVA,
    "Le médiateur de l'énergie peut être saisi gratuitement.",
    "Le médiateur peut être saisi.",
    "L'accise se paie au kWh.",
    "Vous pouvez saisir le médiateur.",
    "La durée légale du travail est de 35 heures.",
    "Le SMIC horaire est de 12 €.",
    "Le tarif réglementé est fixé deux fois par an.",
    "Conservez vos factures pendant dix ans.",
    "L'employeur doit tenir un document unique.",
    "La facturation électronique devient obligatoire en septembre.",
  ])("règle : %s", (p) => expect(estRegle(p)).toBe(true));

  it.each([
    "Vérifiez la TVA avec votre expert-comptable.",
    "Quel est le taux de TVA ?",
    "L'outil coûte 1 200 € hors taxes.",
    "37 % des dirigeants suivent leur TVA chaque semaine, selon un sondage.",
    "Votre fournisseur envoie une facture chaque mois.",
    "Les délais de paiement pèsent sur la trésorerie.",
    "L'atelier gagne 4 heures par semaine.",
    "Le règlement de la facture arrive à 30 jours.",
    "La loi de Pareto aide à trier.",
    "L'outil aide à saisir la TVA sur chaque facture.",
    "Préparer la TVA prend 3 heures au comptable.",
    "Le code de l'outil doit être relu.",
  ])("pas une règle : %s", (p) => expect(estRegle(p)).toBe(false));

  it("source officielle : l'hôte exact, jamais une ressemblance", () => {
    expect(estSourceOfficielle("https://bofip.impots.gouv.fr/x")).toBe(true);
    expect(estSourceOfficielle("https://www.cre.fr/x")).toBe(true);
    expect(estSourceOfficielle("https://impots.gouv.fr.exemple.com/x")).toBe(false);
    expect(estSourceOfficielle("https://moncre.fr/x")).toBe(false);
    expect(estSourceOfficielle(AXONAUT.url)).toBe(false);
  });

  it("validité : ce que le texte dit de sa propre fin", () => {
    expect(estPerimee("Applicable jusqu'au 31 décembre 2026.", LE)).toBe(true);
    expect(estPerimee("Applicable jusqu'au 31 décembre 2027.", LE)).toBe(false);
    expect(estPerimee("En 2026, le plafond est de 47 100 €.", LE)).toBe(true);
    expect(estPerimee("Depuis le 1er janvier 2024, le taux est de 20 %.", LE)).toBe(false);
  });
});

describe("conseil de remplacement", () => {
  it.each(Object.entries(CONSEIL_DE_VERIFICATION))(
    "%s : ni règle, ni chiffre, ni défaut de marque",
    (_d, c) => {
      expect(estRegle(c)).toBe(false);
      expect(c).not.toMatch(/\p{N}/u);
      expect(verifierReglesMarque(c)).toEqual([]);
      expect(motifsAutorite(c)).toEqual([]);
      expect(detecterInterdits(c, { actualite: false, financementPublicAutorise: false })).toEqual(
        [],
      );
    },
  );
});

describe("1. règle en vigueur : collecteur", () => {
  it("la consigne demande si la règle a changé à la date du jour", async () => {
    const { appel, requetes } = appels({ texte: { faits: [] } });
    await collecter(appel);
    expect(requetes[0]!.user).toContain("cette règle a-t-elle changé au 2027-01-02 ?");
    expect(SYSTEM_COLLECTEUR).toContain("bofip.impots.gouv.fr");
  });

  it("une page d'éditeur de 2026 ne fait jamais entrer la règle au dossier", async () => {
    const faits = [brut(AXONAUT, TVA), neutre(1), neutre(2), neutre(3)];
    const { appel, requetes } = appels(
      { texte: { faits }, sources: [AXONAUT, page(1), page(2), page(3)] },
      { texte: { faits: [] } },
    );
    const r = await collecter(appel);
    expect(r.faits.map((f) => f.url)).not.toContain(AXONAUT.url);
    expect(r.ecartes.map((e) => e.raison)).toContain("regle_sans_source_officielle");
    // Le reste demeure : l'article n'est pas perdu.
    expect(r.verdict).toBe("dossier_complet");
    expect(r.faits).toHaveLength(3);
    // Une seule recherche de confirmation, bornée, qui nomme la règle.
    expect(requetes).toHaveLength(2);
    expect(requetes[1]!.user).toContain("4 000 €");
    expect(requetes[1]!.maxRecherches).toBeLessThanOrEqual(3);
    expect(requetes[1]!.maxLectures).toBeLessThanOrEqual(3);
  });

  it("confirmée par impots.gouv.fr pendant la recherche : la règle entre, avec sa portée", async () => {
    const officiel = brut(IMPOTS, TVA, {
      datePublication: "2027-01-01",
      enVigueur: true,
      portee: { pourQui: "entreprises au régime réel", depuis: null, conditions: "sur option" },
    });
    const { appel } = appels(
      {
        texte: { faits: [brut(AXONAUT, TVA), neutre(1), neutre(2), neutre(3)] },
        sources: [AXONAUT, page(1), page(2), page(3)],
      },
      { texte: { faits: [officiel] }, sources: [IMPOTS] },
    );
    const r = await collecter(appel);
    const f = r.faits.find((x) => x.url === IMPOTS.url)!;
    expect(f.enonce).toContain("Pour qui : entreprises au régime réel");
    expect(f.enonce).toContain("Conditions : sur option");
    // La phrase de la page qui porte la condition est jointe : ses chiffres sont citables.
    expect(r.faits.some((x) => x.extrait.includes("régime réel, sur option"))).toBe(true);
  });

  it.each([
    ["changée depuis", { enVigueur: false }, TVA, "regle_non_en_vigueur"],
    [
      "échue",
      { enVigueur: true },
      "La TVA trimestrielle est admise jusqu'au 31 décembre 2026.",
      "regle_non_en_vigueur",
    ],
    ["page de 2026, rien n'est dit", {}, TVA, "regle_non_confirmee"],
  ])("source officielle mais règle %s : écartée", async (_n, o, extrait, raison) => {
    const p = { ...IMPOTS, texte: `${extrait} Publié en 2026.` };
    const { appel } = appels(
      {
        texte: { faits: [brut(p, extrait, o), neutre(1), neutre(2), neutre(3)] },
        sources: [p, page(1), page(2), page(3)],
      },
      { texte: { faits: [] } },
    );
    const r = await collecter(appel);
    expect(r.faits).toHaveLength(3);
    expect(r.ecartes.map((e) => e.raison)).toContain(raison);
  });

  it("la page officielle annonce un changement entré en vigueur : l'ancienne règle est écartée", async () => {
    const p = {
      ...IMPOTS,
      texte: `${TVA} À compter du 1er janvier 2027, la déclaration et le paiement de la TVA deviennent mensuels. Publié en 2026.`,
    };
    const { appel } = appels(
      {
        texte: { faits: [brut(p, TVA, { enVigueur: true }), neutre(1), neutre(2), neutre(3)] },
        sources: [p, page(1), page(2), page(3)],
      },
      { texte: { faits: [] } },
    );
    expect((await collecter(appel)).ecartes.map((e) => e.raison)).toContain("regle_non_en_vigueur");
  });

  it("aucune règle écartée : aucun appel de plus", async () => {
    const { appel, requetes } = appels({
      texte: { faits: [neutre(1), neutre(2), neutre(3)] },
      sources: [page(1), page(2), page(3)],
    });
    await collecter(appel);
    expect(requetes).toHaveLength(1);
  });

  it("panne pendant la confirmation : le dossier de la première passe est gardé", async () => {
    let n = 0;
    const r = await collecter(async () => {
      n += 1;
      if (n > 1) throw new TypeError("fetch failed");
      return {
        texte: JSON.stringify({ faits: [brut(AXONAUT, TVA), neutre(1), neutre(2), neutre(3)] }),
        coutUsd: 0.1,
        sources: [AXONAUT, page(1), page(2), page(3)],
      };
    });
    expect(r.verdict).toBe("dossier_complet");
    expect(r.panne).toBeUndefined();
  });
});

describe("1. règle en vigueur : vérificateur", () => {
  const axonaut = fait({ enonce: TVA, extrait: TVA, url: AXONAUT.url, editeur: "Axonaut" });
  const PHRASE = `Selon Axonaut (2026), ${TVA[0]!.toLowerCase()}${TVA.slice(1)}`;
  const confirme = (o: object = {}) => ({
    affirmation: PHRASE,
    section: 0,
    verdict: "confirme",
    sourceUrl: AXONAUT.url,
    extrait: TVA,
    ...o,
  });

  it("« confirme » sur une page d'éditeur ne suffit pas : corps ET FAQ sont refusés", async () => {
    const r = await verifier(
      {
        bodyHtml: `<h2>Quand payer la TVA ?</h2><p>${PHRASE} Notez vos dates.</p>`,
        faq: [{ question: "Quand déclarer ?", answer: `${PHRASE} Notez vos dates.` }],
        faits: [axonaut],
      },
      [confirme(), confirme({ section: "faq" })],
    );
    const refus = r.corrections.filter((c) => c.verification?.motif === "regle_non_confirmee");
    expect(refus.map((c) => c.section)).toEqual([0, "faq"]);
  });

  it("règle que le modèle n'a pas examinée : refusée aussi", async () => {
    const r = await verifier({
      bodyHtml: "<h2>Un litige ?</h2><p>Le médiateur peut être saisi.</p>",
    });
    expect(r.corrections[0]?.verification).toMatchObject({
      motif: "regle_non_confirmee",
      affirmation: "Le médiateur peut être saisi.",
    });
  });

  it("confirmée par le fisc, au dossier ou lue pendant ce passage : gardée", async () => {
    const corps = `<h2>Quand payer la TVA ?</h2><p>${TVA}</p>`;
    const r1 = await verifier({ bodyHtml: corps, faits: [fait({ enonce: TVA, extrait: TVA })] });
    expect(r1.corrections).toEqual([]);
    const ligne = confirme({ affirmation: TVA, sourceUrl: IMPOTS.url });
    const r2 = await verifier({ bodyHtml: corps }, [ligne], { sources: [IMPOTS] });
    expect(r2.corrections).toEqual([]);
  });

  it("dossier relu d'une autre année : la règle n'est plus confirmée", async () => {
    const vieux = fait({ enonce: TVA, extrait: TVA, lueLe: "2026-12-30" });
    const r = await verifier({ bodyHtml: `<h2>Quand ?</h2><p>${TVA}</p>`, faits: [vieux] });
    expect(r.corrections[0]?.verification?.motif).toBe("regle_non_confirmee");
  });

  it("bloc d'hypothèses, conseil et question : jamais refusés", async () => {
    const r = await verifier({
      bodyHtml:
        "<h2>Quel taux de TVA ?</h2><p>Hypothèses de calcul : 100 pièces, TVA au taux de 20 %.</p><p>Vérifiez votre régime de TVA.</p>",
    });
    expect(r.corrections).toEqual([]);
  });
});

describe("2. champ d'application", () => {
  const corps = (p: string) => `<h2>Un litige ?</h2><p>${p}</p>`;
  const SANS = "Le médiateur de l'énergie peut être saisi par votre entreprise.";

  it("condition de la source absente de la phrase : refusée, et la condition est nommée", async () => {
    const r = await verifier({ bodyHtml: corps(SANS), faits: [MEDIATEUR] });
    expect(r.corrections[0]).toMatchObject({
      section: 0,
      verification: { motif: "condition_absente", affirmation: SANS },
    });
    expect(r.corrections[0]!.attendu).toContain("taille");
    expect(r.corrections[0]!.attendu).toContain("chiffre d'affaires");
  });

  it("condition dite dans la phrase : gardée", async () => {
    const r = await verifier({ bodyHtml: corps(EXTRAIT_MEDIATEUR), faits: [MEDIATEUR] });
    expect(r.corrections).toEqual([]);
    expect(
      conditionsAbsentes("Une microentreprise peut saisir le médiateur.", EXTRAIT_MEDIATEUR),
    ).toEqual([]);
  });

  it("le rédacteur reçoit l'extrait de la règle, et la consigne d'en écrire les conditions", async () => {
    let user = "";
    const entree = {
      brief: { motCle: "énergie", intention: "information", questions: [] },
      structure: {
        h1: "Que faire ?",
        lecteur: {},
        faitsACollecter: [],
        planHn: [{ type: "informatif", intitule: "Un litige ?" }],
        gabaritCible: "analyse",
        liensInternes: [],
        fourchetteMots: { min: 1, max: 100 },
        faqPrevue: [],
        angleUnique: "a",
      },
      faits: [MEDIATEUR],
      maintenant: LE,
    } as unknown as EntreeRedaction;
    await redigerArticle(
      entree,
      async (r) => {
        user = r.user;
        return {
          texte: '{"directAnswer":"a","bodyHtml":"<h2>Un litige ?</h2><p>b</p>"}',
          coutUsd: 0,
        };
      },
      new CompteurCout(),
    );
    expect(user).toContain("moins de 10 salariés");
    expect(user).toContain("RÈGLES DE DROIT");
  });

  it("après l'éditeur : une règle est rejugée, et ne passe pas sans sa condition", async () => {
    expect(aSignaler("Le médiateur peut être saisi.")).toBe(true);
    const texte = { directAnswer: "", bodyHtml: corps(SANS), faq: [], faits: [MEDIATEUR] };
    const r = await verifierPhrasesCiblees(
      texte,
      [{ phrase: SANS, section: 0 }],
      async () => ({
        texte: JSON.stringify({
          phrases: [
            {
              phrase: SANS,
              verdict: "confirme",
              sourceUrl: MEDIATEUR.url,
              extrait: EXTRAIT_MEDIATEUR,
            },
          ],
        }),
        coutUsd: 0,
      }),
      new CompteurCout(),
    );
    expect(r.validees).toEqual([]);
  });
});

describe("réparation : la règle sort du corps ET de la FAQ, le reste demeure", () => {
  const entree = (gabaritCible = "analyse") =>
    ({
      brief: { motCle: "tva", intention: "information", questions: [] },
      structure: {
        h1: "h",
        lecteur: {},
        faitsACollecter: [],
        planHn: [{ type: "reponse", intitule: "Quand payer la taxe ?" }],
        gabaritCible,
        liensInternes: [],
        fourchetteMots: { min: 1, max: 2000 },
        faqPrevue: [],
        angleUnique: "a",
      },
      faits: [],
      maintenant: LE,
    }) as unknown as EntreeRedaction;
  const LONG =
    "Une équipe qui range ses dossiers avec méthode retrouve chaque pièce sans chercher et répond plus vite à ses clients. ";
  const article = (corps: string, faq: ArticleRedige["faq"]): ArticleRedige => ({
    directAnswer: LONG.repeat(2).trim(),
    bodyHtml: `<h2>Quand payer la taxe ?</h2><p>${LONG.repeat(6)}</p>${corps}`,
    faq,
    h1DansSortieBrute: false,
  });
  const refus = (section: number | "faq") => ({
    section,
    probleme: "affirmation non confirmée",
    attendu: "x",
    verification: { affirmation: TVA, motif: "regle_non_confirmee" },
  });
  const tout = (a: ArticleRedige) => JSON.stringify(a);

  it("phrase répétée à l'identique, une seule signalée : les deux partent", () => {
    const q = (n: number) => ({ question: `Question ${n} ?`, answer: LONG.trim() });
    const a = article(`<p>${LONG}${TVA}</p>`, [
      { question: "Quand déclarer ?", answer: `${LONG}${TVA}` },
      ...[1, 2, 3, 4].map(q),
    ]);
    const r = reparerDefautsDuVerificateur(entree(), a, [refus(0)]);
    expect(r.ok && tout(r.article)).not.toContain("4 000");
    expect(r.ok && r.article.faq).toHaveLength(5);
  });

  it("FAQ au minimum, réponse d'une phrase : remplacée par un conseil sans chiffre", () => {
    const q = (n: number) => ({ question: `Question ${n} ?`, answer: LONG.trim() });
    const a = article("", [{ question: "Quand déclarer ?", answer: TVA }, ...[1, 2, 3, 4].map(q)]);
    const r = reparerDefautsDuVerificateur(entree(), a, [refus("faq")]);
    if (!r.ok) throw new Error(r.raison);
    expect(r.article.faq).toHaveLength(5);
    expect(r.article.faq[0]!.answer).toMatch(/^Vérifiez la règle en vigueur/);
    expect(r.article.faq[0]!.answer).not.toMatch(/\d/);
    expect(r.gardes).toEqual([]);
  });

  it("paragraphe d'une seule phrase : conseil aussi", () => {
    const r = reparerDefautsDuVerificateur(entree(), article(`<p>${TVA}</p>`, []), [refus(0)]);
    if (!r.ok) throw new Error(r.raison);
    expect(r.article.bodyHtml).toMatch(/<p>Vérifiez la règle en vigueur[^<]*<\/p>/);
    expect(tout(r.article)).not.toContain("4 000");
  });
});

describe("3. cohérence interne", () => {
  const A = "Ces lignes fixes ne baissent pas quand vous consommez moins.";
  const B = "Une partie de la facture se compte au volume consommé.";
  const bodyHtml = `<h2>Que payez-vous ?</h2><p>${A}</p><h2>Et le volume ?</h2><p>${B}</p>`;

  it("la consigne demande de comparer les passages entre eux", async () => {
    let system = "";
    await verifierFaits(
      {
        directAnswer: "",
        bodyHtml,
        faq: [],
        faits: [],
        testerLien: async (u) => ({ statut: 200, urlFinale: u }),
      },
      async (r) => ((system = r.system), { texte: '{"affirmations":[]}', coutUsd: 0 }),
      new CompteurCout(),
    );
    expect(system).toContain("contradictions");
  });

  it("deux passages réels qui se contredisent : signalés, avec les deux phrases", async () => {
    const r = await verifier({ bodyHtml }, [], {
      contradictions: [{ passageA: A, passageB: B, fait: "part fixe ou variable", fautif: null }],
    });
    const avis = r.avertissements!.find((c) => c.verification?.motif === "contradiction_interne")!;
    expect(avis.probleme).toContain("contradiction_interne");
    expect(avis.attendu).toContain(A);
    expect(avis.attendu).toContain(B);
    expect(r.corrections).toEqual([]);
  });

  it("le passage que le dossier contredit est refusé", async () => {
    const r = await verifier({ bodyHtml }, [], {
      contradictions: [{ passageA: A, passageB: B, fait: "part fixe ou variable", fautif: "A" }],
    });
    expect(r.corrections).toMatchObject([
      { section: 0, verification: { affirmation: A, motif: "contradiction_interne" } },
    ]);
  });

  it("passage introuvable ou identique : rien n'est inventé", async () => {
    const r = await verifier({ bodyHtml }, [], {
      contradictions: [
        { passageA: A, passageB: "Une phrase que l'article ne porte pas.", fait: "x", fautif: "A" },
        { passageA: A, passageB: A, fait: "x", fautif: "A" },
      ],
    });
    expect(r.corrections).toEqual([]);
    expect(r.avertissements ?? []).toEqual([]);
  });
});
