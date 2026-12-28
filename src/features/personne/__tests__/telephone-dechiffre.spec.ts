// Le téléphone de la fiche personne est stocké CHIFFRÉ (`encryptPii`) : il doit être rendu en clair,
// jamais en `enc:v…`, et jamais sous la forme du texte « clé manquante ».

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const chercherSubmissions = vi.fn(async (_a: unknown) => [] as unknown[]);

vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { findMany: (a: unknown) => chercherSubmissions(a) },
    jobApplication: { findMany: async () => [] },
    rencontreParticipant: { findMany: async () => [] },
    rencontre: { findMany: async () => [] },
  },
}));

const { lireFichePersonne } = await import("../fiche-personne");
const { encryptPii } = await import("@/lib/pii-crypto");

const EMPREINTE = "b".repeat(64);
const CLE = "ab".repeat(32);

function demande(id: string, phone: string | null, email: string | null, jour: number) {
  return {
    id,
    type: "contact",
    details: { unifiedType: "contact" },
    submittedAt: new Date(`2026-12-${String(jour).padStart(2, "0")}T10:00:00Z`),
    contactName: null,
    contactPhone: phone,
    ficheClientId: null,
    contactEmail: email,
  };
}

describe("lireFichePersonne : téléphone et adresse de la demande", () => {
  beforeEach(() => {
    vi.stubEnv("PII_ENCRYPTION_KEY", CLE);
    chercherSubmissions.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("rend le numéro en clair, pas son chiffré", async () => {
    const chiffre = encryptPii("+33 6 12 34 56 78");
    expect(chiffre).not.toContain("+33");
    chercherSubmissions.mockResolvedValue([demande("s1", chiffre, encryptPii("a@exemple.fr"), 12)]);
    const f = await lireFichePersonne(EMPREINTE, true);
    expect(f.telephone).toBe("+33 6 12 34 56 78");
  });

  it("écarte le texte « clé manquante » (null, pas un faux numéro)", async () => {
    const chiffre = encryptPii("+33 6 12 34 56 78");
    chercherSubmissions.mockResolvedValue([demande("s1", chiffre, null, 12)]);
    vi.stubEnv("PII_ENCRYPTION_KEY", "");
    const f = await lireFichePersonne(EMPREINTE, true);
    expect(f.telephone).toBeNull();
  });

  it("prend la première adresse lisible, de la plus récente à la plus ancienne", async () => {
    chercherSubmissions.mockResolvedValue([
      demande("s2", null, null, 12),
      demande("s1", null, encryptPii("ancienne@exemple.fr"), 10),
    ]);
    const f = await lireFichePersonne(EMPREINTE, true);
    expect(f.adresseDemande).toBe("ancienne@exemple.fr");
  });
});
