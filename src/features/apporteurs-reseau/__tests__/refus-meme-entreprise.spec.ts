/**
 * Une entreprise qui a le même SIREN que celle de l'apporteur est refusée AVANT toute création :
 * aucune écriture en base, aucun e-mail, message neutre.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  create: vi.fn(),
  transaction: vi.fn(),
  registre: vi.fn(),
  envoi: vi.fn(),
  apporteur: { statut: "signe", siren: "111111111" } as Record<string, unknown>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string | null) => v,
  decryptPii: (v: string | null) => v,
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (v: string) => v }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn(), captureException: vi.fn() }));
vi.mock("../envois", () => ({ envoyer: (...a: unknown[]) => h.envoi(...a) }));
vi.mock("../occupation", () => ({ priseEnChargeSocieteOccupe: vi.fn(async () => false) }));
vi.mock("../registre-presentation", () => ({
  constaterRegistre: (...a: unknown[]) => h.registre(...a),
  enregistrerConstat: vi.fn(async () => undefined),
}));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(),
  lireEtablissementParSiret: vi.fn(),
}));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async () => new Map(),
    enregistrerEtablissement: vi.fn(async () => undefined),
  };
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: async () => h.apporteur },
    apporteurAvenant: { findFirst: async () => null, findMany: async () => [] },
    $transaction: (...a: unknown[]) => {
      h.transaction(...a);
      return (a[0] as (t: unknown) => unknown)({
        presentationEntreprise: { create: h.create, findMany: async () => [] },
        presentationReservation: { findMany: async () => [], create: vi.fn() },
        presentationEtablissement: { findMany: async () => [] },
        teamMemberDemande: { findMany: async () => [] },
        $executeRaw: async () => 0,
      });
    },
  },
}));

import {
  creerPresentation,
  MESSAGE_COORDONNEES_APPORTEUR,
  MESSAGE_EQUIPE_COORDONNEES_APPORTEUR,
  MESSAGE_EQUIPE_ENTREPRISE_APPORTEUR,
} from "../presentations";

const MAINTENANT = new Date("2026-12-10T09:00:00Z");
const SAISIE = {
  apporteurId: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  siret: "73282932000074", // SIREN 732829320
  denomination: "Boulangerie Martin",
  personneNom: "Claire Durand",
  personneFonction: null,
  personneEmail: "claire@exemple.fr",
  personneTelephone: null,
  besoin: null,
  dateEchange: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  h.create.mockResolvedValue({ id: "p1" });
  h.registre.mockResolvedValue({ etat: "active", ville: null });
  h.apporteur = { statut: "signe", signatureApporteur: null, siren: "732829320" };
});

describe("refus d'une entreprise qui est celle de l'apporteur", () => {
  it("même SIREN : refus avant toute écriture, registre non lu", async () => {
    const r = await creerPresentation(SAISIE, MAINTENANT);
    expect(r.ok).toBe(false);
    expect(h.transaction).not.toHaveBeenCalled();
    expect(h.create).not.toHaveBeenCalled();
    expect(h.registre).not.toHaveBeenCalled();
    expect(h.envoi).not.toHaveBeenCalled();
  });

  it("SIRET d'un autre établissement du même SIREN : refusé", async () => {
    const r = await creerPresentation({ ...SAISIE, siret: "73282932000090" }, MAINTENANT);
    expect(r.ok).toBe(false);
    expect(h.create).not.toHaveBeenCalled();
    expect(h.transaction).not.toHaveBeenCalled();
    expect(h.envoi).not.toHaveBeenCalled();
  });

  it("le message est neutre : ni SIREN, ni vérification, ni contrôle, ni numéro", async () => {
    const r = await creerPresentation(SAISIE, MAINTENANT);
    if (r.ok) throw new Error("refus attendu");
    expect(r.message).not.toMatch(/siren|siret|v[ée]rif|contr[ôo]l|raison|732829320/i);
    // Même sortie que le refus par e-mail ou téléphone.
    expect(r.refus).toBe("coordonnees_apporteur");
    expect(r.message).toBe(MESSAGE_COORDONNEES_APPORTEUR);
  });

  it("identique au refus par coordonnées : même message, même sortie, rien de plus", async () => {
    const memeSiren = await creerPresentation(SAISIE, MAINTENANT);
    // Refus par coordonnées : e-mail de la personne = e-mail de l'apporteur, SIREN différent.
    h.apporteur = {
      statut: "signe",
      signatureApporteur: null,
      siren: "999999999",
      emailHash: SAISIE.personneEmail,
    };
    const parCoordonnees = await creerPresentation(SAISIE, MAINTENANT);
    expect(parCoordonnees.ok).toBe(false);
    // Côté apporteur : rien ne distingue les deux refus (le motif précis n'est que pour l'équipe).
    const { messageEquipe: eqSiren, ...visibleSiren } = memeSiren as Record<string, unknown>;
    const { messageEquipe: eqCoord, ...visibleCoord } = parCoordonnees as Record<string, unknown>;
    expect(visibleSiren).toEqual(visibleCoord);
    // Côté console : l'équipe, elle, sait lequel des deux.
    expect(eqSiren).toBe(MESSAGE_EQUIPE_ENTREPRISE_APPORTEUR);
    expect(eqCoord).toBe(MESSAGE_EQUIPE_COORDONNEES_APPORTEUR);
    expect(eqSiren).not.toBe(eqCoord);
  });

  it("apporteur sans SIREN : la déclaration passe", async () => {
    h.apporteur = { statut: "signe", signatureApporteur: null, siren: null };
    const r = await creerPresentation(SAISIE, MAINTENANT);
    expect(r).toMatchObject({ ok: true, id: "p1" });
    expect(h.create).toHaveBeenCalledTimes(1);
  });

  it("autre entreprise : la déclaration passe", async () => {
    h.apporteur = { statut: "signe", signatureApporteur: null, siren: "999999999" };
    const r = await creerPresentation(SAISIE, MAINTENANT);
    expect(r).toMatchObject({ ok: true, id: "p1" });
  });
});
