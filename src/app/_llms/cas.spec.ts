/** Les pages de cas concrets dans les fichiers lus par les IA : seulement les cas ouverts et enrichis. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  allume: true,
  cas: [] as Array<{ id: string; slug: string }>,
  titres: {} as Record<string, string>,
  panne: false,
  chargements: 0,
}));

vi.mock("@/lib/cas-concrets/cle", () => ({ casConcretsAllumes: () => etat.allume }));
vi.mock("@/lib/cas-concrets/etat-effectif", () => ({
  etatEffectifOuPlancher: async () => ({ allume: true, vagues: [] }),
}));
vi.mock("@/lib/cas-concrets/publication", () => ({
  casPublies: () => {
    etat.chargements += 1;
    if (etat.panne) throw new Error("catalogue illisible");
    return etat.cas;
  },
}));
vi.mock("@/lib/cas-concrets/chargeur-enrichis", () => ({
  enrichiParId: (id: string) => (etat.titres[id] ? { titre_question: etat.titres[id] } : null),
}));
vi.mock("@/lib/cas-concrets/seo", () => ({ cheminCas: (s: string) => `/cas-concrets/${s}` }));

import { casPourLlms, mentionCasLlms, sectionCasLlms } from "./cas";

const SITE = "https://axion-ia.com";
const ouvrir = (...titres: string[]) => {
  etat.cas = titres.map((_, i) => ({ id: `T-${i}`, slug: `cas-${i}` }));
  etat.titres = Object.fromEntries(titres.map((t, i) => [`T-${i}`, t]));
};
const tout = async () => {
  const cas = await casPourLlms();
  return { cas, mention: mentionCasLlms(cas), section: sectionCasLlms(cas, SITE) };
};

describe("cas concrets dans les fichiers llms", () => {
  beforeEach(() => {
    etat.allume = true;
    etat.panne = false;
    etat.chargements = 0;
    ouvrir();
  });

  it("clé éteinte : rien, et rien n'est chargé", async () => {
    ouvrir("Comment relancer un devis ?");
    etat.allume = false;
    expect(await tout()).toEqual({ cas: [], mention: "", section: "" });
    expect(etat.chargements).toBe(0);
  });

  it("aucun cas ouvert : ni mention ni section", async () => {
    expect(await tout()).toEqual({ cas: [], mention: "", section: "" });
  });

  it("un cas : singulier, titre-question et adresse française", async () => {
    ouvrir("Comment relancer un devis ?");
    const { mention, section } = await tout();
    expect(mention).toBe(" Une page répond à une question précise.");
    expect(section).toContain("## Cas concrets : une question, une réponse\n\n");
    expect(section).toContain("Exemples types, non tirés de clients réels");
    expect(section).toContain(`- [Comment relancer un devis ?](${SITE}/fr/cas-concrets/cas-0)\n\n`);
  });

  it("plusieurs cas : le nombre et une ligne par cas, dans l'ordre ; un cas sans enrichi est omis", async () => {
    ouvrir("Comment relancer un devis ?", "Comment trier les courriels ?");
    etat.cas.push({ id: "T-nu", slug: "cas-nu" });
    const { mention, section } = await tout();
    expect(mention).toBe(" 2 pages répondent chacune à une question précise.");
    expect(section.split("\n").filter((l) => l.startsWith("- "))).toEqual([
      `- [Comment relancer un devis ?](${SITE}/fr/cas-concrets/cas-0)`,
      `- [Comment trier les courriels ?](${SITE}/fr/cas-concrets/cas-1)`,
    ]);
  });

  it("un titre hors de ce canal est écarté de la section", async () => {
    ouvrir("Comment relancer un devis ?", "Comment préparer un dossier OPCO ?");
    const { section } = await tout();
    expect(section).toContain("cas-0");
    expect(section).not.toContain("OPCO");
    ouvrir("Comment préparer un dossier OPCO ?");
    expect((await tout()).section).toBe("");
  });

  it("une adresse hors de ce canal est écartée, même sous un titre propre", async () => {
    ouvrir("Comment préparer le budget ?");
    etat.cas = [{ id: "T-0", slug: "budget-suivi-chaque-mois" }];
    expect((await tout()).section).toBe("");
  });

  it("panne de lecture : liste vide et erreur journalisée", async () => {
    ouvrir("Comment relancer un devis ?");
    etat.panne = true;
    const erreur = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await tout()).toEqual({ cas: [], mention: "", section: "" });
    expect(erreur).toHaveBeenCalledWith("[llms.txt] cas concrets omis :", expect.any(Error));
    erreur.mockRestore();
  });
});
