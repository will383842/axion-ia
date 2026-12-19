/**
 * Verdict n° 2 : « Bien reçu » envoie l'e-mail 7.2 à l'entreprise. Sur une présentation née de l'acceptation d'une offre
 * de priorité (avenant [X].3 et [X].7), il est refusé : rien n'est pris, rien ne part. Les autres réponses et les
 * présentations ordinaires ne changent pas.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  opposition: vi.fn(),
  envoyer: vi.fn(),
  transaction: vi.fn(),
  updateMany: vi.fn(),
  nee: vi.fn(async (_id: string) => false),
}));

vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: unknown) => v,
  encryptPii: (v: unknown) => v,
}));
vi.mock("../offre-acceptee", async (orig) => ({
  ...(await orig<typeof import("../offre-acceptee")>()),
  presentationNeeDUneAcceptation: m.nee,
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
import { MESSAGE_VAUT_ECHANGE } from "../offre-acceptee";

const o = { civilite: "" as const, nomFamille: "" };

beforeEach(() => {
  vi.clearAllMocks();
  m.nee.mockResolvedValue(false);
  m.opposition.mockResolvedValue(false);
});

describe("« Bien reçu » sur une présentation née d'une acceptation d'offre", () => {
  it("refusé : aucune écriture, aucun e-mail à l'entreprise", async () => {
    m.nee.mockResolvedValue(true);
    const r = await appliquerReponse("p1", "bien_recu", o);
    expect(r).toEqual({ ok: false, message: MESSAGE_VAUT_ECHANGE });
    expect(m.nee).toHaveBeenCalledWith("p1");
    expect(m.transaction).not.toHaveBeenCalled();
    expect(m.updateMany).not.toHaveBeenCalled();
    expect(m.envoyer).not.toHaveBeenCalled();
  });

  it("présentation ordinaire : le garde-fou laisse passer (le contrôle suivant, l'opposition, répond)", async () => {
    m.opposition.mockResolvedValue(true);
    const r = await appliquerReponse("p1", "bien_recu", o);
    expect(m.nee).toHaveBeenCalledWith("p1");
    expect(r).toEqual({ ok: false, message: MESSAGE_OPPOSITION });
  });

  it("une autre réponse (refus) ne consulte pas l'origine : le geste n'envoie rien de 7.2", async () => {
    m.nee.mockResolvedValue(true);
    m.updateMany.mockResolvedValue({ count: 1 });
    m.envoyer.mockResolvedValue("envoye");
    await appliquerReponse("p1", "hors_champ", o);
    expect(m.nee).not.toHaveBeenCalled();
  });
});
