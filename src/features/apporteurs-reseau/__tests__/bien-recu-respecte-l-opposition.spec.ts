/**
 * Registre d'opposition (art. 3.3 bis d) : contrôlé avant TOUT e-mail à l'entreprise, y compris
 * au clic « Bien reçu » de la console. L'adresse opposée : la ligne n'est pas prise, rien ne part.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  opposition: vi.fn(),
  envoyer: vi.fn(),
  transaction: vi.fn(),
  updateMany: vi.fn(),
}));

vi.mock("../offre-acceptee", async (orig) => ({
  ...(await orig<typeof import("../offre-acceptee")>()),
  presentationNeeDUneAcceptation: async () => false,
}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: unknown) => v,
  encryptPii: (v: unknown) => v,
}));
vi.mock("../opposition-adresse", () => ({ adresseEnOpposition: m.opposition }));
vi.mock("../envois", () => ({
  avecTexteLibre: (p: Record<string, unknown>) => p,
  envoyer: m.envoyer,
}));
vi.mock("../reservation-presentation", () => ({
  lireReservations: async () => new Map(),
  suitLaRegleRendezVous: () => true,
  tableAbsente: () => false,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: m.transaction,
    presentationEntreprise: {
      updateMany: m.updateMany,
      findUnique: async () => ({
        id: "p1",
        statut: "reservee",
        contactEnvoyeAt: null,
        siren: "123456789",
        denomination: "Boulangerie Test",
        recueAt: new Date("2026-12-10T08:00:00Z"),
        personneNom: "Marie Martin",
        personneEmail: "marie@exemple.test",
        apporteur: {
          id: "a1",
          prenom: "Claire",
          nom: "Durand",
          email: "claire@exemple.test",
          signatureApporteur: null,
        },
      }),
    },
  },
}));

import { appliquerReponse, MESSAGE_OPPOSITION } from "../reponse-presentation";

const o = { civilite: "" as const, nomFamille: "" };

beforeEach(() => vi.clearAllMocks());

describe("« Bien reçu » et le registre d'opposition", () => {
  it("adresse opposée : refus, ligne non prise, aucun e-mail", async () => {
    m.opposition.mockResolvedValue(true);
    const r = await appliquerReponse("p1", "bien_recu", o);
    expect(r).toEqual({ ok: false, message: MESSAGE_OPPOSITION });
    expect(m.opposition).toHaveBeenCalledWith("marie@exemple.test");
    expect(m.transaction).not.toHaveBeenCalled();
    expect(m.updateMany).not.toHaveBeenCalled();
    expect(m.envoyer).not.toHaveBeenCalled();
  });

  it("un refus à l'apporteur ne consulte pas le registre (rien n'est écrit à l'entreprise)", async () => {
    m.opposition.mockResolvedValue(true);
    m.updateMany.mockResolvedValue({ count: 1 });
    m.envoyer.mockResolvedValue("envoye");
    const r = await appliquerReponse("p1", "hors_champ", o);
    expect(r.ok).toBe(true);
    expect(m.opposition).not.toHaveBeenCalled();
  });

  it("le message ne contient aucun point d'exclamation", () => {
    expect(MESSAGE_OPPOSITION).not.toContain("!");
  });
});
