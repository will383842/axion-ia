import { describe, it, expect } from "vitest";
import { inscriptionsDuClient, refusEntrepriseManquante } from "../inscriptions-du-client";

const inter = { interEntreprises: true, clientId: "a", financementType: null };
const intra = { ...inter, interEntreprises: false };
const i = (clientId: string | null, over: Record<string, unknown> = {}) => ({
  clientId,
  statut: "planifiee",
  financementType: null,
  trainee: { nom: `N-${clientId}`, prenom: "Alex" },
  ...over,
});

describe("inscriptionsDuClient", () => {
  it("inter : un inscrit sans employeur n'est rattaché à personne, pas même au client de session", () => {
    const tous = [i("a"), i("b"), i(null)];
    expect(inscriptionsDuClient(inter, tous, "a")).toEqual([tous[0]]);
    expect(inscriptionsDuClient(inter, tous, "b")).toEqual([tous[1]]);
    expect(inscriptionsDuClient(inter, tous, null)).toEqual([]);
  });

  it("intra : la liste d'origine, inchangée", () => {
    const tous = [i("a"), i("b"), i(null)];
    expect(inscriptionsDuClient(intra, tous, "a")).toBe(tous);
  });
});

describe("refusEntrepriseManquante", () => {
  it("intra : jamais de refus", () => {
    expect(refusEntrepriseManquante(intra, [i(null)])).toBeNull();
  });

  it("inter : le financement hérité de la session vaut pour l'inscription", () => {
    expect(
      refusEntrepriseManquante({ ...inter, financementType: "france_travail" }, [i(null)]),
    ).toBeNull();
    expect(
      refusEntrepriseManquante({ ...inter, financementType: "opco" }, [i(null)]),
    ).not.toBeNull();
  });

  it("inter : le refus ne cite que les personnes à compléter, pas celles d'une autre entreprise", () => {
    const refus = refusEntrepriseManquante(inter, [i("b"), i(null), i(null, { statut: "exclu" })]);
    expect(refus?.motif).toContain("Indiquez l'entreprise de : Alex N-null.");
    expect(refus?.motif).not.toContain("N-b");
    expect(refus?.motifJournal).toContain("1 inscription(s)");
  });
});
