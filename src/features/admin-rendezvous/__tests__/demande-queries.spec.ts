// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ trouver: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { rendezVousDemande: { findUnique: h.trouver } } }));

import { encryptPii } from "@/lib/pii-crypto";
import { lireDemandeRendezVous } from "../demande-queries";

beforeEach(() => {
  vi.clearAllMocks();
  process.env["PII_ENCRYPTION_KEY"] = "c".repeat(64);
});

describe("lireDemandeRendezVous (console)", () => {
  it("déchiffre l'entreprise et le mot, libelle la porte", async () => {
    h.trouver.mockResolvedValue({
      entrepriseChiffree: encryptPii("Atelier Dupont"),
      unMotChiffre: encryptPii("Former six personnes"),
      porte: "demande-diagnostic",
    });
    expect(await lireDemandeRendezVous("u")).toEqual({
      entreprise: "Atelier Dupont",
      unMot: "Former six personnes",
      porte: "Demander un diagnostic",
    });
    expect(h.trouver.mock.calls[0]![0].where).toEqual({ eventUri: "u" });
  });
  it("aucun eventUri, aucune ligne, ou ligne vidée par un effacement : null (la carte ne s'affiche pas)", async () => {
    expect(await lireDemandeRendezVous(null)).toBeNull();
    h.trouver.mockResolvedValue(null);
    expect(await lireDemandeRendezVous("u")).toBeNull();
    h.trouver.mockResolvedValue({ entrepriseChiffree: null, unMotChiffre: null, porte: null });
    expect(await lireDemandeRendezVous("u")).toBeNull();
  });
  it("clé absente : jamais de texte de remplacement affiché comme si c'était la saisie", async () => {
    h.trouver.mockResolvedValue({
      entrepriseChiffree: encryptPii("ACME"),
      unMotChiffre: null,
      porte: "rendez-vous",
    });
    delete process.env["PII_ENCRYPTION_KEY"];
    const r = await lireDemandeRendezVous("u");
    expect(r?.entreprise).toBeNull();
    expect(r?.porte).toBe("Prendre rendez-vous");
  });
  it("table absente ou base indisponible : null, la fiche ne tombe pas", async () => {
    h.trouver.mockRejectedValue(new Error("P2021"));
    expect(await lireDemandeRendezVous("u")).toBeNull();
  });
});
