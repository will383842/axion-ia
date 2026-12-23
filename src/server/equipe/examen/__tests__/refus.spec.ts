/**
 * @vitest-environment node
 */
// RED-4i : `refusExamen`, la source unique des refus de mise en ligne fondés sur l'examen.
import { describe, expect, it } from "vitest";

import { vi } from "vitest";

const d = vi.hoisted(() => ({ dossier: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../dossier", () => ({ construireDossierPage: d.dossier }));

import {
  avisExamen,
  AVIS_AUCUN_EXAMEN,
  AVIS_EXAMEN_PERIME,
  codesConseils,
  MESSAGE_CONTROLE_IMPOSSIBLE,
  messageDonneePrivee,
  MESSAGE_EXAMEN_NON_PRETE,
  preparerRefusNouveau,
  refusExamen,
  refusProtection,
  type EtatExamenPourPublication,
} from "../refus";

const prete = (o: Partial<EtatExamenPourPublication> = {}): EtatExamenPourPublication => ({
  interrupteurActif: true,
  examen: { id: "e", etat: "termine", verdict: "prete", empreinteDossier: "A" },
  empreinteActuelle: "A",
  ...o,
});

describe("refusExamen", () => {
  it("le message est celui de la fiche, mot pour mot, et dit quoi faire", () => {
    expect(MESSAGE_EXAMEN_NON_PRETE).toBe(
      "La page ne peut pas encore être mise en ligne : la relecture automatique ne l'a pas déclarée prête. Ouvrez la fiche, cliquez sur « Relancer l'examen », attendez le résultat, puis réessayez.",
    );
  });
  it("interrupteur éteint ⇒ jamais de refus (PUB-1a inchangé)", () => {
    expect(refusExamen(prete({ interrupteurActif: false, examen: null }))).toBeNull();
  });
  it("prête et fraîche ⇒ pas de refus", () => {
    expect(refusExamen(prete())).toBeNull();
  });
  it("aucun examen, en cours, à refaire, bloquée, non rendu ⇒ refus", () => {
    expect(refusExamen(prete({ examen: null }))).toBe(MESSAGE_EXAMEN_NON_PRETE);
    for (const [etat, verdict] of [
      ["en_cours", null],
      ["termine", "a_refaire"],
      ["termine", "bloquee"],
      ["termine", "non_rendu"],
    ] as const) {
      expect(
        refusExamen(prete({ examen: { id: "e", etat, verdict, empreinteDossier: "A" } })),
      ).toBe(MESSAGE_EXAMEN_NON_PRETE);
    }
  });
  it("périmée (la page a changé) ou empreinte inconnue ⇒ refus", () => {
    expect(refusExamen(prete({ empreinteActuelle: "B" }))).toBe(MESSAGE_EXAMEN_NON_PRETE);
    expect(refusExamen(prete({ empreinteActuelle: null }))).toBe(MESSAGE_EXAMEN_NON_PRETE);
  });
});

describe("avisExamen : des conseils, jamais un refus", () => {
  it("examen éteint, ou prêt et frais : aucun avis", () => {
    expect(avisExamen(prete({ interrupteurActif: false, examen: null }))).toEqual([]);
    expect(avisExamen(prete())).toEqual([]);
  });
  it("aucun examen, page changée : une phrase", () => {
    expect(avisExamen(prete({ examen: null }))).toEqual([AVIS_AUCUN_EXAMEN]);
    expect(avisExamen(prete({ empreinteActuelle: "B" }))).toEqual([AVIS_EXAMEN_PERIME]);
  });
  it("à refaire ou bloquée : les phrases fixes des raisons", () => {
    const base = { id: "e", etat: "termine", empreinteDossier: "A" };
    expect(
      avisExamen(
        prete({ examen: { ...base, verdict: "a_refaire", raisons: [{ code: "arb_ton" }] } }),
      ),
    ).toEqual(["Le ton de la page n'est pas assez direct, concret et chaleureux."]);
    expect(
      avisExamen(prete({ examen: { ...base, verdict: "bloquee", codesGardes: ["prix"] } })),
    ).toEqual(["Un prix, un montant ou une commission apparaît dans la page."]);
  });
});

describe("refusProtection", () => {
  const dossier = (personne: string[], page: string[] = []) => ({
    etatGardes: { textesPersonne: personne, textesPage: page, villePropre: null },
  });
  it.each([
    ["SIREN", "Mon SIREN : 123 456 789"],
    ["e-mail", "Écrivez à camille@exemple.fr"],
    ["téléphone", "Appelez le 06 12 34 56 78"],
  ])("%s : refus, dans un texte de la personne comme de la page", async (_nom, texte) => {
    for (const [x, champ] of [
      [dossier([texte]), "Réponses au questionnaire"],
      [dossier([], [texte]), "Texte de la page"],
    ] as const) {
      d.dossier.mockResolvedValue(x);
      expect(await refusProtection("m")).toBe(messageDonneePrivee(champ));
    }
  });
  it.each(["Un accompagnement à 500 €", "Voir https://exemple.fr", "Suivez-moi sur LinkedIn"])(
    "%s : ne bloque pas",
    async (texte) => {
      d.dossier.mockResolvedValue(dossier([texte], [texte]));
      expect(await refusProtection("m")).toBeNull();
    },
  );
  it("dossier absent ou illisible : refus", async () => {
    d.dossier.mockResolvedValue(null);
    expect(await refusProtection("m")).toBe(MESSAGE_CONTROLE_IMPOSSIBLE);
    d.dossier.mockRejectedValue(new Error("base"));
    expect(await refusProtection("m")).toBe(MESSAGE_CONTROLE_IMPOSSIBLE);
    expect(MESSAGE_CONTROLE_IMPOSSIBLE).toBe(
      "Le contrôle des textes n'a pas pu se faire. Réessayez.",
    );
  });
  it("texte affiché : le refus nomme le champ sans recopier la donnée", async () => {
    d.dossier.mockResolvedValue({
      etatGardes: {
        textesPersonne: [],
        textesPage: [],
        villePropre: null,
        textesAffiches: [{ champ: "Compétences", texte: "IA, 06 12 34 56 78" }],
      },
    });
    const refus = await refusProtection("m");
    expect(refus).toBe(messageDonneePrivee("Compétences"));
    expect(refus).toContain("« Compétences »");
    expect(refus).not.toContain("06");
  });
});

describe("codesConseils : des codes, jamais un texte", () => {
  it("rend les codes des raisons ou le code de la situation", () => {
    expect(codesConseils(prete())).toEqual([]);
    expect(codesConseils(prete({ examen: null }))).toEqual(["aucun_examen"]);
    expect(codesConseils(prete({ empreinteActuelle: "B" }))).toEqual(["examen_perime"]);
    expect(
      codesConseils(
        prete({
          examen: {
            id: "e",
            etat: "termine",
            verdict: "a_refaire",
            empreinteDossier: "A",
            raisons: [{ code: "arb_ton" }, { code: "texte libre" }],
          },
        }),
      ),
    ).toEqual(["arb_ton"]);
  });
});

describe("preparerRefusNouveau : seul un texte nouveau est refusé", () => {
  const etat = (champ: string, texte: string) => ({
    etatGardes: {
      textesPersonne: [],
      textesPage: [],
      villePropre: null,
      textesAffiches: [{ champ, texte }],
    },
  });
  it("un champ renommé, au texte inchangé, passe", async () => {
    d.dossier.mockResolvedValueOnce(etat("Compétences", "IA, 06 12 34 56 78"));
    const controler = await preparerRefusNouveau("m", {} as never);
    d.dossier.mockResolvedValueOnce(etat("Savoir-faire", "IA, 06 12 34 56 78"));
    expect(await controler()).toBeNull();
  });
});
