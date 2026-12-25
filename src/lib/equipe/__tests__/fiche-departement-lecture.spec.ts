import { beforeEach, describe, expect, it, vi } from "vitest";

const actif = vi.fn();
const lire = vi.fn();
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { fichesDepartementAffichage: "equipe.fiches_departement_affichage" },
  interrupteurEquipeActif: (...a: unknown[]) => actif(...a),
}));
vi.mock("@/server/equipe/fiche-departement/stockage", () => ({
  lireFichePubliee: (...a: unknown[]) => lire(...a),
}));

import { lireFicheDepartementAffichee } from "../fiche-departement-lecture";

describe("lireFicheDepartementAffichee", () => {
  beforeEach(() => {
    actif.mockReset();
    lire.mockReset();
    delete process.env.DATABASE_URL;
  });
  it("interrupteur éteint : null, la base n'est pas lue", async () => {
    actif.mockResolvedValue(false);
    expect(await lireFicheDepartementAffichee("38")).toBeNull();
    expect(lire).not.toHaveBeenCalled();
  });
  it("interrupteur allumé : rend la fiche", async () => {
    actif.mockResolvedValue(true);
    lire.mockResolvedValue({ code: "38" });
    expect(await lireFicheDepartementAffichee("38")).toEqual({ code: "38" });
  });
  it("normalise le code brut avant de lire la fiche", async () => {
    actif.mockResolvedValue(true);
    lire.mockImplementation(async (c: string) => ({ code: c }));
    expect(await lireFicheDepartementAffichee("1")).toEqual({ code: "01" });
    expect(await lireFicheDepartementAffichee("2a")).toEqual({ code: "2A" });
    expect(await lireFicheDepartementAffichee(" 38")).toEqual({ code: "38" });
  });
  it("code invalide, vide ou absent : null", async () => {
    actif.mockResolvedValue(true);
    expect(await lireFicheDepartementAffichee("99")).toBeNull();
    expect(await lireFicheDepartementAffichee("../x")).toBeNull();
    expect(await lireFicheDepartementAffichee("")).toBeNull();
    expect(await lireFicheDepartementAffichee(null)).toBeNull();
  });
  it("panne : null, jamais d'exception", async () => {
    actif.mockRejectedValue(new Error("down"));
    expect(await lireFicheDepartementAffichee("38")).toBeNull();
    actif.mockResolvedValue(true);
    lire.mockRejectedValue(new Error("down"));
    expect(await lireFicheDepartementAffichee("38")).toBeNull();
  });
  it("base stub.invalid : null", async () => {
    process.env.DATABASE_URL = "postgresql://s:s@stub.invalid:5432/s";
    actif.mockResolvedValue(true);
    expect(await lireFicheDepartementAffichee("38")).toBeNull();
  });
});
