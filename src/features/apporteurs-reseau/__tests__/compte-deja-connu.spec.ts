/** `compte-deja-connu.ts` : quelles autres fiches portent déjà ce compte, sans jamais rendre l'IBAN. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { apporteurReseau: { findMany: h.findMany } } }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v.replace(/^chiffre:/, "") }));

import { empreinteIban } from "@/lib/iban-empreinte";

import { apporteursAyantCeCompte } from "../compte-deja-connu";

// Numéros d'exemple, aucun compte réel.
const IBAN = "FR76 0000 0000 0000 0000 0000 001";
const AUTRE = "FR76 0000 0000 0000 0000 0000 002";

beforeEach(() => {
  h.findMany.mockReset();
  vi.stubEnv("IBAN_EMPREINTE_SECRET", "secret-de-test");
});

describe("apporteursAyantCeCompte", () => {
  it("rend les seules fiches au même compte, espaces et casse ignorés, sans l'IBAN", async () => {
    h.findMany.mockResolvedValue([
      { id: "meme", iban: `chiffre:${IBAN}` },
      { id: "meme-sans-espace", iban: `chiffre:${IBAN.replace(/ /g, "").toLowerCase()}` },
      { id: "autre", iban: `chiffre:${AUTRE}` },
    ]);
    expect(await apporteursAyantCeCompte(empreinteIban(IBAN)!, "moi")).toEqual([
      "meme",
      "meme-sans-espace",
    ]);
  });

  it("écarte la fiche elle-même et les fiches sans compte, dès la requête", async () => {
    h.findMany.mockResolvedValue([]);
    expect(await apporteursAyantCeCompte(empreinteIban(IBAN)!, "moi")).toEqual([]);
    expect(h.findMany.mock.calls[0]![0].where).toEqual({
      id: { not: "moi" },
      iban: { not: null },
    });
  });

  it("un compte purgé ou vide ne correspond à rien", async () => {
    h.findMany.mockResolvedValue([
      { id: "purgee", iban: "purge" },
      { id: "vide", iban: "" },
    ]);
    expect(await apporteursAyantCeCompte(empreinteIban("purge")!, "moi")).toEqual([]);
  });
});
