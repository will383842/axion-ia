import { beforeEach, describe, expect, it, vi } from "vitest";

// Chantier « e-mails Kbis » (PR 2) : à la signature, `enregistrerDeclarations` réécrit le JSON
// `declarations`. Les clés techniques `_…` (marqueur « registre muet », sa raison) survivent.
vi.mock("server-only", () => ({}));

const p = vi.hoisted(() => ({ findUnique: vi.fn(), update: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: (...a: unknown[]) => p.findUnique(...a),
      update: (...a: unknown[]) => p.update(...a),
    },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string | null) => v,
  decryptPii: (v: string | null) => v,
  ENTETE_OCTETS_V1: Buffer.from("AXB1"),
  chiffrerOctetsPii: (b: Buffer) => b,
  dechiffrerOctetsPii: (b: Buffer) => b,
}));
vi.mock("@/server/careers/clamav", () => ({ analyserOctets: vi.fn() }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "h" }));
vi.mock("../retrait", () => ({ retraitDe: vi.fn(), argentEnJeu: vi.fn() }));

import { enregistrerDeclarations } from "../donnees";
import { CLE_KBIS_DEMANDE_AT } from "../marqueur-registre";
import { CLE_REGISTRE_INDISPONIBLE, CLE_REGISTRE_RAISON } from "../signature-regles";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

beforeEach(() => vi.clearAllMocks());

const ecrit = () => p.update.mock.calls[0]![0].data.declarations as Record<string, string>;

describe("la signature préserve les clés techniques", () => {
  it("garde le marqueur ET la raison, remplace les cases", async () => {
    p.findUnique.mockResolvedValue({
      declarations: {
        ancienne_case: "2026-10-01",
        [CLE_REGISTRE_INDISPONIBLE]: "2026-12-01T10:00:00.000Z",
        [CLE_REGISTRE_RAISON]: "introuvable",
      },
    });
    await enregistrerDeclarations(ID, ["dec_1", "dec_2"]);
    const d = ecrit();
    expect(d[CLE_REGISTRE_INDISPONIBLE]).toBe("2026-12-01T10:00:00.000Z");
    expect(d[CLE_REGISTRE_RAISON]).toBe("introuvable");
    expect(d.dec_1).toBeTypeOf("string");
    expect(d).not.toHaveProperty("ancienne_case");
  });

  it("préserve toute clé qui commence par `_`, jamais une case ordinaire", async () => {
    p.findUnique.mockResolvedValue({ declarations: { _autre_cle: "x", ordinaire: "y" } });
    await enregistrerDeclarations(ID, ["dec_1"]);
    expect(ecrit()._autre_cle).toBe("x");
    expect(ecrit()).not.toHaveProperty("ordinaire");
  });

  it("registre confirmé à la signature : marqueur et raison sont retirés", async () => {
    p.findUnique.mockResolvedValue({
      declarations: {
        [CLE_REGISTRE_INDISPONIBLE]: "2026-12-01T10:00:00.000Z",
        [CLE_REGISTRE_RAISON]: "indisponible",
        _autre_cle: "x",
      },
    });
    await enregistrerDeclarations(ID, ["dec_1"], { registreConfirme: true });
    const d = ecrit();
    expect(d).not.toHaveProperty(CLE_REGISTRE_INDISPONIBLE);
    expect(d).not.toHaveProperty(CLE_REGISTRE_RAISON);
    expect(d._autre_cle).toBe("x");
  });

  it("registre confirmé : l'ancienne date de demande Kbis part aussi", async () => {
    p.findUnique.mockResolvedValue({
      declarations: {
        [CLE_REGISTRE_INDISPONIBLE]: "2026-12-01T10:00:00.000Z",
        [CLE_KBIS_DEMANDE_AT]: "2026-11-01T10:00:00.000Z",
        _autre_cle: "x",
      },
    });
    await enregistrerDeclarations(ID, ["dec_1"], { registreConfirme: true });
    expect(ecrit()).not.toHaveProperty(CLE_KBIS_DEMANDE_AT);
    expect(ecrit()._autre_cle).toBe("x");
  });

  it("sans confirmation du registre : la date de demande Kbis survit", async () => {
    p.findUnique.mockResolvedValue({ declarations: { [CLE_KBIS_DEMANDE_AT]: "2026-11-01" } });
    await enregistrerDeclarations(ID, ["dec_1"]);
    expect(ecrit()[CLE_KBIS_DEMANDE_AT]).toBe("2026-11-01");
  });
});
