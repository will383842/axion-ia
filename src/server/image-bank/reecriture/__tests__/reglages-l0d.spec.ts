// @vitest-environment node
// G9-11 : refus ajoutés après le rejeu L0d (aucun appel réel).

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

import type { Module } from "../../taxonomy";
import { controlerFiche, type ContexteFiche, type FicheReecrite } from "../controles-fiche";
import { construireGuide } from "../guide-langage-dirigeant";

import { charger } from "./charger-script";
import { CONTEXTE_AUDIT, FICHE_AUDIT } from "./fiches-exemples";

const ficheDe = (slug: string): FicheReecrite =>
  JSON.parse(
    readFileSync(
      path.resolve(
        process.cwd(),
        `src/server/image-bank/reecriture/__tests__/fixtures/l0d/${slug}.json`,
      ),
      "utf8",
    ),
  ) as FicheReecrite;

const CINQ_HEURES = "axion-ia-5-heures-saisie-supprimees-gain-temps-entreprise-ia-banniere";
const CONTRAT = "axion-ia-analyse-contrat-clauses-risque-68-pages-2-minutes-ia-banniere";
const CHAOS = "axion-ia-audit-ia-chaos-ordre-performance-gain-temps-couts-carre";
const CHOIX = "axion-ia-audit-ia-choix-rentable-benefices-immediats-roi-garanti-carre";

const rejouer = (slug: string, module: Module, contexte: Partial<ContexteFiche> = {}) =>
  controlerFiche(ficheDe(slug), { slug, module, villeSlug: null, ...contexte });

describe("fiches finales du rejeu L0d", () => {
  it("refuse la phrase de 28 mots du résumé, avec la phrase en extrait", () => {
    const rate = rejouer(CINQ_HEURES, "implementations").find((m) => m.champ === "aiSummary");
    expect(rate).toMatchObject({
      critere: 23,
      message: "phrase de 28 mots (20 au plus)",
      bloquant: false,
    });
    expect(rate?.extrait).toMatch(/^Axion-IA aide les PME .+ façon de travailler\.$/);
  });

  it("refuse « trois » quand le texte de l'image porte « 3 »", () => {
    const lettres = (texteImage?: string) =>
      rejouer(CONTRAT, "implementations", texteImage === undefined ? {} : { texteImage }).filter(
        (m) => m.message === "chiffre de l'image écrit en lettres",
      );
    expect(lettres("3 clauses à risque")).toEqual(
      expect.arrayContaining([expect.objectContaining({ critere: 1, extrait: "trois" })]),
    );
    expect(lettres()).toEqual([]);
    expect(lettres("non transcrit : lisez-le sur l'image")).toEqual([]);
  });

  it("laisse passer « quatre pastilles » quand l'image ne porte pas de 4", () => {
    expect(JSON.stringify(ficheDe(CHAOS))).toContain("quatre pastilles");
    const rates = rejouer(CHAOS, "audits", { texteImage: "3 étapes en 14 jours" });
    expect(rates.filter((m) => m.critere === 1 && m.extrait === "quatre")).toEqual([]);
  });

  it("refuse « que nous ne reprenons pas » et l'ouverture égale à la situation", () => {
    const rates = rejouer(CHOIX, "audits");
    expect(rates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          critere: 23,
          extrait: "nous ne reprenons pas",
          bloquant: false,
        }),
        expect.objectContaining({ critere: 30, champ: "description", bloquant: false }),
      ]),
    );
  });
});

describe("nombres composés et phrases", () => {
  const manquements = (caption: string, texteImage = "") =>
    controlerFiche({ ...FICHE_AUDIT, caption }, { ...CONTEXTE_AUDIT, texteImage });

  it.each([
    ["Soixante-huit pages à relire.", "68 pages"],
    ["Quatre-vingt-dix dossiers en attente.", "90"],
    ["Vingt et un dossiers en attente.", "21"],
  ])("refuse « %s » face à « %s »", (caption, texteImage) => {
    expect(manquements(caption, texteImage).map((m) => m.critere)).toEqual([1]);
  });

  const phrase = (mots: number) => `${Array.from({ length: mots }, () => "mot").join(" ")} : .`;

  it("accepte vingt mots", () => {
    expect(manquements(phrase(20))).toEqual([]);
  });

  it.each([21, 30])("avertit sans refuser à %i mots", (mots) => {
    expect(manquements(phrase(mots))).toMatchObject([{ critere: 23, bloquant: false }]);
  });

  it("refuse au-delà de trente mots", () => {
    const rates = manquements(phrase(31));
    expect(rates.map((m) => m.critere)).toEqual([23]);
    expect(rates[0]).not.toHaveProperty("bloquant");
  });
});

describe("consignes", () => {
  const page = {
    ...CONTEXTE_AUDIT,
    lot: "LP",
    lieu: "",
    texteImage: "",
    actuel: { title: "t" },
  };

  it("au rédacteur", async () => {
    const { demandeRedaction } = await charger("roles/redacteur.mjs");
    const texte = demandeRedaction({
      page,
      consignePilote: { ouverture: "devis en retard" },
      anglesPris: [],
      retours: [],
      precedente: null,
    });
    expect(texte).toContain("même écrit en lettres");
    expect(texte).toContain("Ne commentez ni la fiche ni ce que vous ne reprenez pas.");
    expect(texte).toContain("L'ouverture du pilote est une situation : écrivez votre propre");
  });

  it("aux contrôleurs et dans le guide", async () => {
    const { HORS_IMAGE } = await charger("roles/commun.mjs");
    expect(HORS_IMAGE).toContain("ne relèvent pas du critère 8");
    expect(HORS_IMAGE).toContain("compte comme une promesse");
    expect(construireGuide()).toContain("Réservé à la Journée IA : « dans vos locaux »");
    expect(construireGuide()).not.toContain("on vient dans vos locaux");
  });

  async function relire(reponse: object) {
    const { relire } = await charger("roles/pilote.mjs");
    const appel = vi.fn(async (_requete: { contenu: Array<{ text?: string }> }) => ({
      texte: JSON.stringify(reponse),
      coutUsd: 0,
    }));
    const verdict = await relire({ appel, fiche: FICHE_AUDIT, page, image: { type: "image" } });
    const texte = appel.mock.calls[0]![0].contenu.flatMap((b) => b.text ?? []).join("\n");
    return { verdict, texte };
  }

  it("au pilote, qui rend le numéro du critère", async () => {
    const { verdict, texte } = await relire({ validee: false, criteres: ["8"] });
    expect(texte).toContain("Longueurs et chiffres vérifiés par script, ne les rejugez pas.");
    expect(texte).toContain('"criteres":[n]');
    expect(verdict.criteres).toEqual([8]);
    expect((await relire({ validee: false, criteres: [99] })).verdict.criteres).toEqual([]);
  });

  it.each([
    [[8], 8],
    [[], 23],
  ])("la chaîne reprend le numéro du pilote (%j)", async (criteres, attendu) => {
    const { etatNeuf, traiterFiche } = await charger("chaine.mjs");
    const avis = Object.fromEntries(Array.from({ length: 36 }, (_, i) => [i + 1, { ok: true }]));
    const appel = async ({ contenu }: { contenu: Array<{ text?: string }> }) => {
      const texte = contenu.flatMap((b) => b.text ?? []).join("\n");
      const reponse = texte.startsWith("Rôle : rédacteur")
        ? FICHE_AUDIT
        : texte.startsWith("Rôle : pilote")
          ? { validee: false, raisons: ["non"], criteres }
          : { avis, reformulation: "savoir où part le temps" };
      return { texte: JSON.stringify(reponse), coutUsd: 0 };
    };
    const etat = await traiterFiche({
      appel,
      page,
      image: { type: "image" },
      etat: etatNeuf(page),
      acceptees: [],
      anglesPris: [],
      consignePilote: null,
      sauver: () => {},
    });
    expect(etat.historique[0].retours).toMatchObject([{ critere: attendu, pilote: true }]);
  });
});
