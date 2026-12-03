// @vitest-environment node
// G9-11 : refus ajoutés après le rejeu L0c (aucun appel réel).

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

import { controlerFiche, type FicheReecrite } from "../controles-fiche";

import { charger } from "./charger-script";
import { CONTEXTE_AUDIT, FICHE_AUDIT } from "./fiches-exemples";

const manquements = (fiche: Partial<FicheReecrite>) =>
  controlerFiche({ ...FICHE_AUDIT, ...fiche }, CONTEXTE_AUDIT);
const criteres = (fiche: Partial<FicheReecrite>) => [
  ...new Set(manquements(fiche).map((m) => m.critere)),
];

describe("adresses dans les textes", () => {
  it("refuse « (/fr/contact) » au critère 35, avec l'extrait", () => {
    const description = `${FICHE_AUDIT.description} Écrivez-nous (/fr/contact).`;
    expect(manquements({ description })).toMatchObject([
      { critere: 35, champ: "description", extrait: "/fr/contact" },
    ]);
  });

  it.each(["caption", "description"] as const)(
    "ne prend pas l'adresse pour du jargon (%s)",
    (champ) => {
      const texte = `${FICHE_AUDIT[champ]} Voir (/fr/implementation).`;
      expect(criteres({ [champ]: texte })).toEqual([35]);
    },
  );
});

describe("tournures refusées", () => {
  it.each([
    "Un tri par priorité, sans rien promettre.",
    "Un avis donné sans promesse.",
    "Un texte est écrit, nous ne le reprenons pas.",
    "La fiche ne cite pas ce texte.",
    "Cette fiche ne reprend rien.",
  ])("refuse au critère 23 « %s »", (caption) => {
    expect(criteres({ caption })).toContain(23);
  });

  it("accepte « la fiche client n'est pas à jour »", () => {
    expect(criteres({ caption: "La fiche client n'est pas à jour." })).not.toContain(23);
  });
});

describe("partout en France", () => {
  const caption = "Nous venons partout en France.";

  it("exige le lien des implantations", () => {
    expect(criteres({ caption })).toEqual([35]);
    expect(criteres({ caption, liens: [...FICHE_AUDIT.liens, "/fr/implantations"] })).toEqual([]);
  });
});

describe("FAQ de licence", () => {
  it.each([
    "Cette image est-elle réutilisable ?",
    "Puis-je réutiliser ce visuel ?",
    "Sous quelle licence est cette image ?",
    "L'image est-elle libre de droits ?",
    "Puis-je réutiliser ce logo ?",
    "Peut-on réutiliser sous CC BY ?",
  ])("refuse au critère 33 « %s »", (question) => {
    const faq = [FICHE_AUDIT.faq[0]!, { question, reponse: "Oui, avec le crédit." }];
    expect(criteres({ faq })).toEqual([33]);
  });

  it.each([
    "Faut-il acheter des licences ChatGPT ?",
    "Peut-on réutiliser nos modèles de devis ?",
    "Les textes faits par l'IA relèvent-ils du droit d'auteur ?",
  ])("accepte « %s »", (question) => {
    const faq = [FICHE_AUDIT.faq[0]!, { question, reponse: "Cela dépend du contrat." }];
    expect(criteres({ faq })).not.toContain(33);
  });
});

describe("fiche « chaos-ordre » du rejeu L0c", () => {
  it("est refusée", () => {
    const slug = "axion-ia-audit-ia-chaos-ordre-performance-gain-temps-couts-carre";
    const fiche = JSON.parse(
      readFileSync(
        path.resolve(
          process.cwd(),
          `src/server/image-bank/reecriture/__tests__/fixtures/l0c/${slug}.json`,
        ),
        "utf8",
      ),
    ) as FicheReecrite;
    const rates = controlerFiche(fiche, { slug, module: "audits", villeSlug: null });
    expect(rates.map((m) => m.critere)).toEqual(expect.arrayContaining([23, 33, 35]));
  });
});

describe("lecture de la réponse", () => {
  it("ne valide que le dernier objet complet, sans repli", async () => {
    const { extraireJson } = await charger("roles/commun.mjs");
    expect(extraireJson('{"a":1}\n{"b":2}')).toEqual({ b: 2 });
    const exigeA = (o: { a?: number }) => {
      if (o.a === undefined) throw new Error("a absent");
      return o;
    };
    expect(() => extraireJson('{"a":1}\n{"b":2}', exigeA)).toThrow(/a absent/);
    expect(() => extraireJson('{"a":1}\n{"b":2')).toThrow(/Aucun objet JSON/);
    expect(() => extraireJson('{"a":1}\n{"b":2,}')).toThrow(/Aucun objet JSON/);
    expect(extraireJson('Voici {ceci} : {"a":"} \\" {"}')).toEqual({ a: '} " {' });
    expect(() => extraireJson('{"a":{"b":1}')).toThrow(/Aucun objet JSON/);
  });

  it("joint le début de la réponse brute à l'erreur", async () => {
    const { appelerJson } = await charger("roles/commun.mjs");
    const appel = async () => ({ texte: `pas de JSON ${"x".repeat(3000)}`, coutUsd: 0 });
    const erreur: Error = await appelerJson(appel, {}, (o: unknown) => o).catch((e: Error) => e);
    expect(erreur.message).toContain("Réponse brute : pas de JSON");
    expect(erreur.message.length).toBeLessThan(2200);
  });
});

describe("relecture du pilote", () => {
  it.each([
    ["lyon", "/fr/implantations/auvergne-rhone-alpes/lyon"],
    [null, "aucun"],
  ])("reçoit le lien de ville (%s)", async (villeSlug, attendu) => {
    const { relire } = await charger("roles/pilote.mjs");
    const appel = vi.fn(async (_requete: { contenu: Array<{ text?: string }> }) => ({
      texte: JSON.stringify({ validee: true }),
      coutUsd: 0,
    }));
    const page = { ...CONTEXTE_AUDIT, villeSlug, texteImage: "", actuel: { title: "t" } };
    const image = { type: "image" };
    await relire({ appel, fiche: FICHE_AUDIT, page, image });
    const texte = appel.mock.calls[0]![0].contenu.flatMap((b) => b.text ?? []).join("\n");
    expect(texte).toContain(`Lien de ville autorisé (page indexée) : ${attendu}`);
  });
});
