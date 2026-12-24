import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ALL_EXTERNAL_LINKS } from "@/data/external-links/master";
import { detectHallucinations } from "@/data/external-links/helpers";
import { SIGNATURE_AVIS } from "../../brand/expert-bank";
import type { GeneratorOutput } from "../../generators/types";
import {
  completerBriques,
  remettreAdressesDuCatalogue,
  resteDansLArticle,
} from "../completer-briques";
import { validateDataQuality } from "../data-quality-gate";
import { controlerFaitsAvantPublication } from "../faits-avant-publication";

const [L1, L2, L3] = ALL_EXTERNAL_LINKS.filter((l) => !/[&?]/.test(l.url)) as [
  (typeof ALL_EXTERNAL_LINKS)[number],
  (typeof ALL_EXTERNAL_LINKS)[number],
  (typeof ALL_EXTERNAL_LINKS)[number],
];

const REPONSE =
  "Pour relancer vos impayés sans y passer vos soirées, confiez la préparation des messages à un assistant branché sur votre outil de facturation. Il repère les factures en retard, rédige une relance adaptée à chaque client, puis vous la soumet. Vous relisez, vous corrigez si besoin et vous validez chaque envoi.";
const AVIS =
  "Commencez par une seule tâche que votre équipe connaît par cœur, avec une personne qui relit chaque message avant envoi : la confiance vient de l'usage, pas de l'outil.";
const faqItem = (n: string) => ({
  question: `Comment organiser les relances ${n} dans l'équipe ?`,
  answer: `Pour les relances ${n}, une personne garde la main : l'assistant prépare le message, elle le relit puis valide l'envoi au client concerné.`,
});
const NOMS = ["simples", "sensibles", "urgentes", "répétées", "tardives", "partielles"];

const sortie = (p: Partial<GeneratorOutput> = {}): GeneratorOutput =>
  ({
    title: "Comment relancer ses impayés avec l'IA ?",
    metaTitle: "",
    metaDescription: "",
    slug: "relancer-impayes",
    directAnswer: REPONSE,
    bodyHtml: `<h2>Préparer les relances</h2><p>Pour chaque client.</p><h2>Garder la main</h2><p>Suite.</p>`,
    bodyText: "",
    faq: NOMS.slice(0, 5).map(faqItem),
    tags: [],
    totalCostUsd: 0.1,
    citations: [],
    selectedExternalLinkIds: [L1.id, L2.id],
    ...p,
  }) as unknown as GeneratorOutput;

const lancer = (
  s: GeneratorOutput,
  reponse: unknown = {},
  contentType = "blog_article",
  doctrineOk = async () => true,
) => {
  const generer = vi.fn(async (_req: { systemPrompt: string; userPrompt: string }) => ({
    output: JSON.stringify(reponse),
    costUsd: 0.01,
  }));
  return completerBriques({
    contentType,
    sortie: s,
    catalogue: ALL_EXTERNAL_LINKS,
    generer,
    doctrineOk,
  }).then((r) => ({ ...r, generer }));
};

const complet: Partial<GeneratorOutput> = {
  keyTakeaway: "L'assistant prépare les relances, vous validez.",
  expertQuote: { ...SIGNATURE_AVIS, text: AVIS },
  bodyHtml: `<h2>A</h2><p>Par client : <a href="${L1.url}">un</a>, <a href="${L2.url}">deux</a></p>`,
};

describe("completerBriques", () => {
  it("article complet : rendu tel quel, aucun appel au modèle", async () => {
    const s = sortie(complet);
    const r = await lancer(s);
    expect(r.sortie).toBe(s);
    expect(r.generer).not.toHaveBeenCalled();
    expect(r.manquantes).toEqual([]);
  });

  it("tout manque : un seul appel, et la porte réelle passe", async () => {
    const r = await lancer(sortie({ directAnswer: "Trop court.", faq: [] }), {
      directAnswer: REPONSE,
      expertTake: AVIS,
      faq: NOMS.map(faqItem),
      sources: [
        { source: 0, section: 1 },
        { source: 1, section: 0 },
      ],
    });
    expect(r.generer).toHaveBeenCalledTimes(1);
    expect(r.manquantes).toEqual([]);
    expect(
      validateDataQuality({
        contentType: "blog_article",
        keyTakeaway: r.sortie.keyTakeaway ?? null,
        expertQuote: r.sortie.expertQuote ?? null,
        faqJson: r.sortie.faq,
        directAnswer: r.sortie.directAnswer,
        citationCount: detectHallucinations(r.sortie.bodyHtml).valid.length,
      }).ok,
    ).toBe(true);
    expect(r.sortie.faq).toHaveLength(5);
    expect(r.sortie.totalCostUsd).toBeCloseTo(0.11);
    // Chaque lecture est posée dans SA section, et le contrôle des faits ne retient pas l'article.
    const [, premiere, seconde] = r.sortie.bodyHtml.split("<h2>");
    expect(premiere).toContain(L2.url);
    expect(seconde).toContain(L1.url);
    expect(
      controlerFaitsAvantPublication({
        contentType: "blog_article",
        output: r.sortie as unknown as Record<string, unknown>,
        inputPayload: null,
      } as never).action,
    ).not.toBe("retenir");
  });

  it("l'avis est signé d'Axion-IA.com, jamais d'une personne ; « je » et chiffre refusés", async () => {
    const ok = await lancer(sortie({ ...complet, expertQuote: undefined as never }), {
      expertTake: AVIS,
    });
    expect(ok.sortie.expertQuote).toEqual({ ...SIGNATURE_AVIS, text: AVIS });
    for (const expertTake of [
      `Je conseille ceci. ${AVIS}`,
      `J'ai vu cela souvent. ${AVIS}`,
      `${AVIS} Le gain atteint 40 %.`,
      "Trop court pour la porte.",
    ]) {
      const r = await lancer(sortie({ ...complet, expertQuote: undefined as never }), {
        expertTake,
      });
      expect(r.sortie.expertQuote, expertTake).toBeUndefined();
      expect(r.generer).toHaveBeenCalledTimes(2);
      expect(r.manquantes.join()).toMatch(/citation expert/);
    }
  });

  it("un texte refusé par la doctrine n'est pas posé", async () => {
    const r = await lancer(
      sortie({ ...complet, expertQuote: undefined as never }),
      { expertTake: AVIS },
      "blog_article",
      async () => false,
    );
    expect(r.sortie.expertQuote).toBeUndefined();
  });

  it("point clé : tiré de la réponse directe, sans appel", async () => {
    const r = await lancer(sortie({ ...complet, keyTakeaway: "Trop court" }));
    expect(r.generer).not.toHaveBeenCalled();
    expect(REPONSE.startsWith(r.sortie.keyTakeaway!)).toBe(true);
  });

  it("FAQ : les intertitres-questions du corps servent d'abord, sans appel", async () => {
    const corps = NOMS.slice(0, 5)
      .map(faqItem)
      .map((f) => `<h2>${f.question}</h2><p data-aeo="answer">${f.answer}</p>`)
      .join("");
    const r = await lancer(
      sortie({ ...complet, faq: [], bodyHtml: `${corps}${complet.bodyHtml}` }),
    );
    expect(r.generer).not.toHaveBeenCalled();
    expect(r.sortie.faq.map((f) => f.question)).toEqual(
      NOMS.slice(0, 5).map((n) => faqItem(n).question),
    );
  });

  it("guide : la FAQ est complétée dans `faqJson` (lu par la publication), l'outline est gardé", async () => {
    const r = await lancer(
      sortie({ ...complet, faq: [], faqJson: { outline: [1], faq: [{ q: "?", a: "x" }] } }),
      { faq: NOMS.map(faqItem) },
      "guide_pilier",
    );
    expect(r.manquantes).toEqual([]);
    expect(r.sortie.faqJson).toMatchObject({ outline: [1] });
  });

  it("FAQ : réponses répétées, chiffrées ou trop courtes refusées", async () => {
    const f = faqItem("simples");
    const r = await lancer(sortie({ ...complet, faq: [] }), {
      faq: [
        f,
        { ...faqItem("urgentes"), answer: f.answer },
        { ...faqItem("tardives"), answer: "Oui." },
        { ...faqItem("répétées"), answer: `${f.answer} Cela prend 3 jours.` },
      ],
    });
    expect(r.sortie.faq).toEqual([f]);
    expect(r.manquantes.join()).toMatch(/FAQ valide insuffisante \(1\/4\)/);
  });

  it("sources : seules celles proposées à la rédaction ; aucune ne convient = aucune posée", async () => {
    const s = sortie({ ...complet, bodyHtml: "<h2>A</h2><p>Texte.</p>" });
    const r = await lancer(s, { sources: [] });
    expect(r.sortie.bodyHtml).toBe(s.bodyHtml);
    expect(r.generer).toHaveBeenCalledTimes(1);
    const prompt = r.generer.mock.calls[0]![0].userPrompt;
    expect(prompt).toContain(L1.title);
    expect(prompt.match(/^\d+\. .*\(.*\)$/gm)).toHaveLength(2);
    // Numéro hors liste : ignoré.
    const hors = await lancer(s, { sources: [{ source: 9, section: 0 }] });
    expect(hors.sortie.bodyHtml).toBe(s.bodyHtml);
    // Source retirée par un relecteur : jamais reproposée.
    const retiree = await lancer({ ...s, sourcesRetirees: [L1.url, L2.url] }, {});
    expect(retiree.generer).not.toHaveBeenCalled();
  });

  it("actualité : ni avis, ni point clé, ni lien ajouté", async () => {
    const r = await lancer(sortie(), {}, "blog_from_rss");
    expect(r.generer).not.toHaveBeenCalled();
    expect(r.sortie.expertQuote).toBeUndefined();
  });

  it("panne du modèle : l'article ressort, jamais d'exception", async () => {
    const r = await completerBriques({
      contentType: "blog_article",
      sortie: sortie(),
      catalogue: ALL_EXTERNAL_LINKS,
      generer: async () => {
        throw new Error("panne");
      },
      doctrineOk: async () => true,
    });
    expect(r.sortie.keyTakeaway).toBeTruthy();
    expect(r.manquantes.length).toBeGreaterThan(0);
  });

  it.each([
    ["réponse directe en liste", { directAnswer: ["a"] }],
    ["point clé en objet", { keyTakeaway: { a: 1 } }],
    ["corps absent", { bodyHtml: undefined }],
    ["FAQ absente", { faq: null }],
  ])("sortie mal typée (%s) : aucune exception, l'article ressort", async (_nom, p) => {
    const r = await lancer(sortie(p as never), {}, "guide_pilier");
    expect(r.sortie.title).toBe(sortie().title);
    expect(r.manquantes.length).toBeGreaterThan(0);
  });

  it("quantité en lettres ou nom absent de l'article : avis, FAQ et réponse refusés", async () => {
    const f = faqItem("simples");
    const r = await lancer(
      sortie({ ...complet, directAnswer: "Court.", faq: [], expertQuote: undefined as never }),
      {
        directAnswer: `${REPONSE} Vous gagnez dix heures.`,
        expertTake: `${AVIS} Chez Dupont Bâtiment, cela a marché.`,
        faq: [{ ...f, answer: `${f.answer} La moitié des équipes le font.` }, faqItem("tardives")],
      },
    );
    expect(r.sortie.directAnswer).toBe("Court.");
    expect(r.sortie.expertQuote).toBeUndefined();
    expect(r.sortie.faq).toEqual([faqItem("tardives")]);
  });

  it("texte corrigé par un relecteur : corps intact et aucun appel", async () => {
    const s = sortie({ correctionHumaine: { pointsNonTraites: [], appliques: 1 } });
    const r = await lancer(s, { expertTake: AVIS });
    expect(r.generer).not.toHaveBeenCalled();
    expect(r.sortie.bodyHtml).toBe(s.bodyHtml);
    expect(r.sortie.expertQuote).toBeUndefined();
  });
});

describe("resteDansLArticle", () => {
  const article = "Relances sous Pennylane : prévoyez deux heures par semaine pour votre PME.";
  it.each([
    "Une équipe gagne dix heures par semaine.",
    "Le gain atteint quarante-cinq pour cent.",
    "La moitié des dirigeants s'y mettent.",
    "L'outil divise le temps de saisie par deux.",
    "Un changement constaté par Martin Leroy.",
    "Le constat est celui de McKinsey.",
    // Phrases de la relecture de la PR 4578.
    "Trois entreprises sur quatre ont déjà adopté cette méthode.",
    "Neuf dirigeants sur dix la jugent plus simple.",
    "Deux clients nous l'ont confirmé : la méthode tient.",
    "Microsoft recommande cette méthode de relance.",
    "Vous doublez votre productivité.",
    "Un salarié gagne une heure par jour.",
    "Vous triplerez vos encaissements.",
    "Vous économisez une demi-journée.",
    "Un dirigeant témoigne de ce changement.",
  ])("refuse : %s", (t) => expect(resteDansLArticle(t, article)).toBe(false));
  it.each([
    "Avec Pennylane, prévoyez deux heures par semaine.",
    "L'IA prépare, vous validez. Votre PME garde la main avec Axion-IA.com.",
    "Une seule tâche suffit : Commencez par les relances.",
    "Commencez par une tâche connue, puis relisez chaque message avant envoi.",
    "La méthode propose une relance, vous la validez.",
    "Évitez les doublons et relisez une fois par semaine.",
    "Une heure suffit pour poser les règles.",
    AVIS,
  ])("accepte : %s", (t) => expect(resteDansLArticle(t, article)).toBe(true));
});

describe("remettreAdressesDuCatalogue", () => {
  it("barre finale ou utm en trop : remise à l'écriture du catalogue ; autre page intacte", () => {
    const variante = L3.url.endsWith("/") ? L3.url.slice(0, -1) : `${L3.url}/`;
    const html = `<a href="${variante}?UTM_Source=x&utm_medium=y">a</a><a href="${new URL(L3.url).origin}/autre-page-inconnue">b</a>`;
    expect(detectHallucinations(html).valid).toHaveLength(0);
    const r = remettreAdressesDuCatalogue(html, ALL_EXTERNAL_LINKS);
    expect(detectHallucinations(r).valid).toEqual([L3.id]);
    expect(r).toContain("/autre-page-inconnue");
  });
});

describe("branchement", () => {
  it("le worker de génération appelle l'étape", () => {
    const w = readFileSync(resolve("src/server/queue/workers/content-gen-worker.ts"), "utf8");
    expect(w).toContain("await completerBriques({");
  });
  it("tout générateur qui demande un avis écrit les minimums dans son prompt", () => {
    const dossier = resolve("src/server/content-gen/generators");
    const concernes = readdirSync(dossier)
      .filter((f) => f.endsWith(".ts"))
      .map((f) => [f, readFileSync(resolve(dossier, f), "utf8")] as const)
      .filter(([, s]) => s.includes("buildExpertQuote("));
    expect(concernes.length).toBeGreaterThanOrEqual(10);
    for (const [f, s] of concernes) {
      expect(s, f).toContain("- ${CONSIGNE_POINT_CLE}");
      expect(s, f).toContain("- ${CONSIGNE_AVIS}");
      expect(s, f).toContain("- ${CONSIGNE_FAQ_VALIDE}");
    }
  });
});
