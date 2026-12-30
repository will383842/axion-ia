/**
 * Essai 10 : les consignes réellement envoyées aux rôles, pour deux sujets différents, sans appel
 * payant, et la proposition de la maison recopiée qui passe les contrôles existants.
 */
import { describe, expect, it } from "vitest";
import { CONDITION_GARANTIE, GARANTIE_PHRASE } from "@/content/journee-ia-commun";
import essai from "./__fixtures__/essai-10-c575.json";
import { CompteurCout, type AppelModele } from "./roles/commun";
import { editerForme } from "./roles/editeur-forme";
import { PARAGRAPHE_JOURNEE_IA } from "./roles/offre-maison";
import { analyserArticle, redigerArticle, type EntreeRedaction } from "./roles/redacteur";
import { verifierFaits } from "./roles/verificateur-faits";

const BASE = {
  brief: essai.brief,
  structure: essai.structure,
  faits: essai.faits,
  maintenant: new Date(essai.maintenant),
  consignes: { conviction: true, registre: "direct" },
} as unknown as EntreeRedaction;

const AUTRE = {
  ...BASE,
  structure: { ...BASE.structure, h1: "Comment tenir le planning d'une association sportive ?" },
  faits: [],
} as EntreeRedaction;

/** Appel factice : garde la demande, répond un texte illisible (rien n'est payé). */
function espion(): { appel: AppelModele; demandes: Parameters<AppelModele>[0][] } {
  const demandes: Parameters<AppelModele>[0][] = [];
  const appel: AppelModele = async (d) => {
    demandes.push(d);
    return { texte: "{}", coutUsd: 0, sources: [] };
  };
  return { appel, demandes };
}

describe.each([
  ["usinage, avec faits", BASE],
  ["association, sans source", AUTRE],
])("consignes envoyées au rédacteur : %s", (_nom, entree) => {
  it("gain en tête, parti pris, faits utiles seulement, gestes puis proposition", async () => {
    const { appel, demandes } = espion();
    await redigerArticle(entree, appel, new CompteurCout());
    const { system, user } = demandes[0]!;
    expect(user).toContain(entree.structure.h1);
    for (const attendu of [
      "Elle et le premier H2 disent ce que le dirigeant y gagne",
      "le cas où le lecteur ferait mieux de ne pas le faire",
      "(ancien slogan supprimé), même variée",
      "Un fait du dossier ne sert que s'il aide le lecteur à décider",
      "2 ou 3 gestes",
      `<p>${PARAGRAPHE_JOURNEE_IA}</p>`,
    ]) {
      expect(system).toContain(attendu);
    }
    expect(system).toContain(GARANTIE_PHRASE);
    expect(system).toContain(CONDITION_GARANTIE);
  });
});

const AVEC_OFFRE = {
  ...essai.article,
  bodyHtml: `${essai.article.bodyHtml}<p>${PARAGRAPHE_JOURNEE_IA}</p>`,
};

describe("la proposition recopiée mot pour mot", () => {
  const defauts = (html: string) =>
    analyserArticle(BASE, { ...essai.article, bodyHtml: html, h1DansSortieBrute: false })
      .filter((c) => c.probleme.startsWith("chiffre_"))
      .map((c) => c.attendu);

  it("n'est pas lue comme des chiffres sans source ; une variante l'est toujours", () => {
    expect(defauts(AVEC_OFFRE.bodyHtml)).toEqual(defauts(essai.article.bodyHtml));
    expect(
      defauts(AVEC_OFFRE.bodyHtml.replace("vous est remboursée", "vous est offerte")),
    ).not.toEqual(defauts(essai.article.bodyHtml));
  });

  it("n'est pas retirée par le vérificateur, même jugée sans source", async () => {
    const affirmations = [
      ...essai.affirmations,
      ...[GARANTIE_PHRASE, CONDITION_GARANTIE].map((affirmation) => ({
        section: 6,
        affirmation,
        verdict: "confirme",
      })),
    ];
    const appel: AppelModele = async () => ({
      texte: JSON.stringify({ affirmations }),
      coutUsd: 0,
      sources: [],
    });
    const r = await verifierFaits(
      {
        directAnswer: AVEC_OFFRE.directAnswer,
        bodyHtml: AVEC_OFFRE.bodyHtml,
        faq: AVEC_OFFRE.faq,
        faits: BASE.faits,
        intertitresDuPlan: essai.structure.planHn.map((p) => p.intitule),
        testerLien: async (url) => ({ statut: 200, urlFinale: url }),
      },
      appel,
      new CompteurCout(),
    );
    if (r.verdict === "illisible") throw new Error(r.raison);
    const dites = JSON.stringify(r.tableau);
    expect(dites).not.toContain("remboursée");
    expect(dites).not.toContain("Condition : le décideur");
  });
});

describe("avis de l'expert confiés à l'éditeur", () => {
  const article = { ...essai.article, h1DansSortieBrute: false };
  const avis = [
    { section: "global" as const, probleme: "gain tardif", attendu: "le gain d'abord" },
  ];

  it("partent avec l'appel déjà prévu ; sans avis, rien n'est ajouté", async () => {
    const avec = espion();
    await editerForme({ ...BASE, article, avis }, avec.appel, new CompteurCout());
    expect(avec.demandes[0]!.user).toContain("global : gain tardif (le gain d'abord)");
    const sans = espion();
    await editerForme({ ...BASE, article }, sans.appel, new CompteurCout());
    expect(sans.demandes[0]!.user).not.toContain("avis-du-lecteur");
  });
});
