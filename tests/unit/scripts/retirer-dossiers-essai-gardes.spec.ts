import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/features/apporteurs-reseau/page-equipe-retrait", () => ({
  retirerPageEquipeDeLApporteur: vi.fn(),
}));
vi.mock("@/server/equipe/photo-variantes", () => ({
  jetonDeUrl: () => null,
  purgerVariantesDuJeton: vi.fn(),
  tousLesNomsDisque: () => [],
}));

import {
  demandeEstEssai,
  refusGarde,
  verifierTous,
} from "../../../scripts/e2e-prod/retirer-dossiers-essai";
import { lireIds } from "../../../scripts/e2e-prod/marquer-dossiers-essai";

const ID1 = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const BON = { nom: "ESSAI", email: "camille+essai@exemple.fr" };

describe("gardes du retrait des dossiers d'essai", () => {
  it("accepte nom ESSAI + adresse +essai@", () => {
    expect(refusGarde(ID1, BON)).toBeNull();
  });
  it("refuse un autre nom", () => {
    expect(refusGarde(ID1, { ...BON, nom: "Dupont" })).toMatch(/PAS un dossier d'essai/);
    expect(refusGarde(ID1, { ...BON, nom: "essai" })).not.toBeNull();
    expect(refusGarde(ID1, { ...BON, nom: null })).not.toBeNull();
  });
  it("refuse une adresse sans +essai@", () => {
    for (const email of [
      "camille@exemple.fr",
      "camille+essai@exemple",
      "essai@exemple.fr",
      "",
      null,
    ]) {
      expect(refusGarde(ID1, { ...BON, email })).not.toBeNull();
    }
  });
  it("refuse un dossier introuvable", () => {
    expect(refusGarde(ID1, null)).toMatch(/introuvable/);
  });
  it("refuse un identifiant qui n'est pas un uuid", () => {
    expect(() => lireIds(["--id", "pas-un-uuid"])).toThrow(/illisible/);
    expect(() => lireIds(["--id"])).toThrow(/illisible/);
    expect(lireIds(["--id", ID1.toUpperCase(), "--appliquer", "--id", ID2])).toEqual([ID1, ID2]);
  });
  it("refus global : un seul id en échec ⇒ erreur, tous les refus listés", async () => {
    const lire = vi.fn(async (id: string) =>
      id === ID1 ? BON : { nom: "Martin", email: "m@x.fr" },
    );
    await expect(verifierTous([ID1, ID2], lire)).rejects.toThrow(
      /rien n'est touché[\s\S]*22222222/,
    );
  });
  it("refuse sans aucun id", async () => {
    await expect(verifierTous([], async () => BON)).rejects.toThrow(/Aucun --id/);
  });
  it("accepte tous les ids valides, dédoublonnés", async () => {
    await expect(verifierTous([ID1, ID1, ID2], async () => BON)).resolves.toEqual([ID1, ID2]);
  });
  it("demande de contact : nom ESSAI et adresse +essai@ exigés", () => {
    expect(demandeEstEssai("ESSAI", "a+essai@x.fr")).toBe(true);
    expect(demandeEstEssai("Camille ESSAI", "a+essai@x.fr")).toBe(true);
    expect(demandeEstEssai("Camille Dupont", "a+essai@x.fr")).toBe(false);
    expect(demandeEstEssai("ESSAI", "a@x.fr")).toBe(false);
    expect(demandeEstEssai(null, null)).toBe(false);
  });
});
