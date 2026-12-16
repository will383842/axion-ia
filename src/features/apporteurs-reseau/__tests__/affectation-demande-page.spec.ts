// [Partie B, PR 10 et 11] Affectation automatique d'une demande de page : réservation datée de la RÉCEPTION.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => {
  const tx = {
    $executeRaw: vi.fn(async (..._a: unknown[]) => 1),
    presentationEntreprise: { create: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn() },
    presentationReservation: { create: vi.fn() },
    teamMemberDemande: { update: vi.fn(), findUnique: vi.fn() },
    teamMemberSuivi: { findMany: vi.fn() },
  };
  return {
    tx,
    interrupteur: vi.fn(),
    demande: vi.fn(),
    avenant: vi.fn(),
    suivis: vi.fn(),
    submission: vi.fn(),
    demandeUpdate: vi.fn(),
    libre: vi.fn(),
    occupants: vi.fn(),
    affectable: vi.fn(),
    regle: vi.fn(),
  };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: (f: (t: unknown) => unknown) => f(h.tx),
    teamMemberDemande: {
      findUnique: (...a: unknown[]) => h.demande(...a),
      update: (...a: unknown[]) => h.demandeUpdate(...a),
    },
    teamPageAvenant: { findFirst: (...a: unknown[]) => h.avenant(...a) },
    teamMemberSuivi: { findMany: (...a: unknown[]) => h.suivis(...a) },
    submission: { findUnique: (...a: unknown[]) => h.submission(...a) },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string) => `c(${v})`,
  decryptPii: (v: string) => v,
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (v: string) => `h(${v})` }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { affectationAutoPage: "equipe.affectation_auto_page" },
  interrupteurEquipeActif: (...a: unknown[]) => h.interrupteur(...a),
}));
vi.mock("@/server/equipe/demandes/entreprise-libre", () => ({
  entrepriseDejaClienteALaReception: (...a: unknown[]) => h.libre(...a),
}));
vi.mock("../affectation-forcee", () => ({
  collaborateurAffectable: (...a: unknown[]) => h.affectable(...a),
  avenantDe: async () => null,
}));
vi.mock("../annuaire", () => ({ lireEtablissementParSiret: async () => ({ ok: false }) }));
vi.mock("../etablissement-presentation", () => ({ enregistrerEtablissement: vi.fn() }));
vi.mock("../interrupteur-rendez-vous", () => ({ validationParRendezVousActive: () => true }));
vi.mock("../occupation", () => ({ lireAutresOccupants: (...a: unknown[]) => h.occupants(...a) }));
vi.mock("../reservation-presentation", () => ({ lireReservations: async () => new Map() }));
vi.mock("../regle-attribution", async (orig) => {
  const vrai = await orig<typeof import("../regle-attribution")>();
  return { ...vrai, regleDe: (...a: unknown[]) => h.regle(...a) };
});

import { evaluerEtAppliquerAffectation } from "../affectation-demande-page";

const RECUE = new Date("2026-12-14T09:00:00Z"); // lundi
const SIRET = "73282932000074";

function demande(extra: Record<string, unknown> = {}) {
  return {
    id: "d1",
    apporteurId: "a1",
    submissionId: "s1",
    siret: SIRET,
    creeAt: RECUE,
    affectation: null,
    presentationId: null,
    ...extra,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  h.interrupteur.mockResolvedValue(true);
  h.demande.mockResolvedValue(demande());
  h.avenant.mockResolvedValue({ id: "av" });
  h.suivis.mockResolvedValue([]);
  h.submission.mockResolvedValue({
    companyName: "Dupont SARL",
    contactName: "Marie Dupont",
    contactEmail: "marie@dupont.fr",
    contactPhone: null,
  });
  h.libre.mockResolvedValue(false);
  h.occupants.mockResolvedValue({ autres: [], reservations: new Map() });
  h.affectable.mockResolvedValue({ signature: {} });
  h.regle.mockReturnValue("reservation");
  h.tx.presentationEntreprise.create.mockResolvedValue({ id: "p1" });
  h.tx.presentationEntreprise.findUnique.mockResolvedValue({ recueAt: RECUE });
  // Relecture dans la transaction, après le verrou : par défaut, l'état lu avant.
  h.tx.teamMemberDemande.findUnique.mockImplementation(async () => await h.demande());
  h.tx.teamMemberSuivi.findMany.mockImplementation(async () => await h.suivis());
});

describe("affectation automatique d'une demande de page", () => {
  it("interrupteur éteint : aucune lecture, aucune écriture", async () => {
    h.interrupteur.mockResolvedValue(false);
    const r = await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(r.ok).toBe(false);
    expect(h.demande).not.toHaveBeenCalled();
  });

  it("avec SIRET, avenant v2 accepté, entreprise libre : réservation DATÉE DE LA RÉCEPTION", async () => {
    const maintenant = new Date("2026-12-14T09:05:00Z");
    const r = await evaluerEtAppliquerAffectation("d1", { maintenant });
    expect(r).toMatchObject({ ok: true, affectation: "provisoire", presentationId: "p1" });
    const data = h.tx.presentationEntreprise.create.mock.calls[0]![0].data;
    expect(data.recueAt).toEqual(RECUE);
    expect(data.statut).toBe("reservee");
    expect(data.note).toContain("Demande reçue par la page");
    expect(h.tx.presentationReservation.create.mock.calls[0]![0].data.regle).toBe("reservation");
    expect(h.tx.teamMemberDemande.update.mock.calls[0]![0].data).toMatchObject({
      affectation: "provisoire",
      presentationId: "p1",
    });
  });

  it("verrou par SIREN pris avant toute lecture des occupants", async () => {
    await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(h.tx.$executeRaw.mock.invocationCallOrder[0]!).toBeLessThan(
      h.occupants.mock.invocationCallOrder[0]!,
    );
  });

  it("sans avenant v2 accepté : règle actuelle, aucune réservation", async () => {
    h.avenant.mockResolvedValue(null);
    const r = await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(r).toMatchObject({ ok: true, affectation: "aucune", motif: "avenant_non_accepte" });
    expect(h.tx.presentationEntreprise.create).not.toHaveBeenCalled();
  });

  it("entreprise déjà cliente : pas de réservation", async () => {
    h.libre.mockResolvedValue(true);
    const r = await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(r).toMatchObject({ ok: true, affectation: "aucune", motif: "deja_cliente" });
    expect(h.tx.presentationEntreprise.create).not.toHaveBeenCalled();
  });

  it("réservation ANTÉRIEURE d'un autre : elle garde l'entreprise", async () => {
    h.occupants.mockResolvedValue({
      autres: [
        {
          id: "x",
          apporteurId: "autre",
          statut: "confirmee",
          contactEnvoyeAt: null,
          recueAt: new Date("2026-12-10T09:00:00Z"),
          protegeeJusquAt: new Date("2027-06-10T09:00:00Z"),
        },
      ],
      reservations: new Map(),
    });
    const r = await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(r).toMatchObject({ ok: true, affectation: "aucune", motif: "reservation_anterieure" });
    expect(h.tx.presentationEntreprise.create).not.toHaveBeenCalled();
  });

  it("contrôle impossible : à trancher, rien n'est inventé", async () => {
    h.libre.mockResolvedValue(null);
    const r = await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(r).toMatchObject({ ok: true, affectation: "a_trancher" });
    expect(h.tx.presentationEntreprise.create).not.toHaveBeenCalled();
  });

  it("priorité dépassée sans geste : la réservation reste, rien n'est clos", async () => {
    h.demande.mockResolvedValue(demande({ affectation: "provisoire", presentationId: "p1" }));
    const r = await evaluerEtAppliquerAffectation("d1", {
      maintenant: new Date("2026-12-16T09:00:00Z"),
    });
    expect(r).toMatchObject({ ok: true, affectation: "provisoire" });
    expect(h.tx.presentationEntreprise.updateMany).not.toHaveBeenCalled();
    expect(h.libre).not.toHaveBeenCalled();
  });

  it("un premier geste « pas joint » dans la priorité garde l'entreprise", async () => {
    h.demande.mockResolvedValue(demande({ affectation: "provisoire", presentationId: "p1" }));
    h.suivis.mockResolvedValue([
      { geste: "pas_joint", gesteAt: new Date("2026-12-14T11:00:00Z"), siret: null },
    ]);
    const r = await evaluerEtAppliquerAffectation("d1", {
      maintenant: new Date("2026-12-20T09:00:00Z"),
    });
    expect(r).toMatchObject({ ok: true, affectation: "gardee" });
  });

  it("SANS SIRET : affectation posée sur la demande, aucune présentation", async () => {
    h.demande.mockResolvedValue(demande({ siret: null }));
    const r = await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(r).toMatchObject({
      ok: true,
      affectation: "provisoire",
      motif: "sans_siret",
      presentationId: null,
    });
    expect(h.tx.presentationEntreprise.create).not.toHaveBeenCalled();
    expect(h.demandeUpdate.mock.calls[0]![0].data.affectation).toBe("provisoire");
  });

  it("SIRET complété en console : la réservation naît DATÉE DE LA RÉCEPTION, pas de l'identification", async () => {
    h.demande.mockResolvedValue(demande({ siret: null, affectation: "provisoire" }));
    const r = await evaluerEtAppliquerAffectation("d1", {
      maintenant: new Date("2026-12-14T10:00:00Z"),
      siretConsole: SIRET,
    });
    expect(r).toMatchObject({ ok: true, affectation: "provisoire", presentationId: "p1" });
    expect(h.tx.presentationEntreprise.create.mock.calls[0]![0].data.recueAt).toEqual(RECUE);
  });

  it("SIRET saisi par la PERSONNE : a_trancher (confirmation en console), jamais réservation directe", async () => {
    h.demande.mockResolvedValue(demande({ siret: null }));
    h.suivis.mockResolvedValue([
      { geste: "prevu", gesteAt: new Date("2026-12-14T09:30:00Z"), siret: SIRET },
    ]);
    const r = await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(r).toMatchObject({
      ok: true,
      affectation: "a_trancher",
      motif: "siret_a_confirmer",
      presentationId: null,
    });
    expect(h.tx.presentationEntreprise.create).not.toHaveBeenCalled();
    expect(h.demandeUpdate.mock.calls[0]![0].data.siret).toBeUndefined();
  });

  it("le même SIRET confirmé en console devient une réservation datée de la réception", async () => {
    h.demande.mockResolvedValue(demande({ siret: null, affectation: "a_trancher" }));
    const r = await evaluerEtAppliquerAffectation("d1", {
      maintenant: new Date("2026-12-14T10:00:00Z"),
      siretConsole: SIRET,
    });
    expect(r).toMatchObject({ ok: true, presentationId: "p1" });
    expect(h.tx.presentationEntreprise.create.mock.calls[0]![0].data.recueAt).toEqual(RECUE);
  });

  it("le contrôle « déjà cliente » est daté de la RÉCEPTION, jamais de l'évaluation", async () => {
    await evaluerEtAppliquerAffectation("d1", { maintenant: new Date("2026-12-20T09:00:00Z") });
    expect(h.libre).toHaveBeenCalledWith(SIRET, RECUE);
  });

  it("une réservation d'un autre POSTÉRIEURE à la réception ne rend pas l'entreprise « déjà cliente »", async () => {
    h.occupants.mockResolvedValue({
      autres: [
        {
          id: "x",
          apporteurId: "autre",
          statut: "reservee",
          contactEnvoyeAt: null,
          recueAt: new Date("2026-12-14T09:30:00Z"),
          protegeeJusquAt: null,
        },
      ],
      reservations: new Map(),
    });
    const r = await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(r).toMatchObject({ ok: true, affectation: "provisoire", presentationId: "p1" });
  });

  it("deux évaluations concurrentes : la demande est relue après le verrou, pas de seconde présentation", async () => {
    h.tx.teamMemberDemande.findUnique.mockResolvedValue({
      affectation: "provisoire",
      presentationId: "p9",
    });
    const r = await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(r).toMatchObject({ ok: true, presentationId: "p9" });
    expect(h.tx.presentationEntreprise.create).not.toHaveBeenCalled();
    expect(h.tx.$executeRaw.mock.invocationCallOrder[0]!).toBeLessThan(
      h.tx.teamMemberDemande.findUnique.mock.invocationCallOrder[0]!,
    );
  });

  it("sans avenant : une demande provisoire avec présentation passe à aucune ET la présentation est close", async () => {
    h.avenant.mockResolvedValue(null);
    h.demande.mockResolvedValue(demande({ affectation: "provisoire", presentationId: "p1" }));
    const r = await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(r).toMatchObject({ ok: true, affectation: "aucune", motif: "avenant_non_accepte" });
    expect(h.tx.presentationEntreprise.updateMany.mock.calls[0]![0].data.statut).toBe("terminee");
  });

  it("sans avenant : une demande GARDÉE reste gardée, sa présentation n'est pas close", async () => {
    h.avenant.mockResolvedValue(null);
    h.demande.mockResolvedValue(demande({ affectation: "gardee", presentationId: "p1" }));
    h.suivis.mockResolvedValue([
      { geste: "joint", gesteAt: new Date("2026-12-14T10:00:00Z"), siret: null },
    ]);
    const r = await evaluerEtAppliquerAffectation("d1", {
      maintenant: new Date("2026-12-30T09:00:00Z"),
    });
    expect(r).toMatchObject({ ok: true, affectation: "gardee" });
    expect(h.tx.presentationEntreprise.updateMany).not.toHaveBeenCalled();
  });

  it("contrôle impossible : une demande GARDÉE ne part pas en a_trancher", async () => {
    h.libre.mockResolvedValue(null);
    h.demande.mockResolvedValue(demande({ affectation: "gardee", presentationId: "p1" }));
    h.suivis.mockResolvedValue([
      { geste: "pas_joint", gesteAt: new Date("2026-12-14T10:00:00Z"), siret: null },
    ]);
    const r = await evaluerEtAppliquerAffectation("d1", {
      maintenant: new Date("2026-12-30T09:00:00Z"),
    });
    expect(r).toMatchObject({ ok: true, affectation: "gardee" });
  });

  it("nouvelle affectation : le collaborateur doit être affectable HORS préavis et accord retiré", async () => {
    h.affectable.mockResolvedValue(null);
    const r = await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(r.ok).toBe(false);
    expect(h.affectable).toHaveBeenCalledWith("a1", RECUE, { nouvelleAffectationAuto: true });
    expect(h.tx.presentationEntreprise.create).not.toHaveBeenCalled();
  });

  it("cas à trancher par égalité d'horodatage : « attribuer » départage, jamais une antériorité", async () => {
    const egal = {
      id: "x",
      apporteurId: "autre",
      statut: "reservee",
      contactEnvoyeAt: null,
      recueAt: RECUE,
      protegeeJusquAt: null,
    };
    h.demande.mockResolvedValue(demande({ affectation: "a_trancher" }));
    h.occupants.mockResolvedValue({ autres: [egal], reservations: new Map() });
    expect(
      await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE, arbitrage: "attribuer" }),
    ).toMatchObject({ affectation: "provisoire", presentationId: "p1" });
    h.tx.presentationEntreprise.create.mockClear();
    h.occupants.mockResolvedValue({
      autres: [{ ...egal, recueAt: new Date("2026-12-14T08:00:00Z") }],
      reservations: new Map(),
    });
    expect(
      await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE, arbitrage: "attribuer" }),
    ).toMatchObject({ affectation: "aucune", motif: "reservation_anterieure" });
  });

  it("cas à trancher par contrôle impossible : « attribuer » vaut vérification humaine, pas pour un déjà-client avéré", async () => {
    h.demande.mockResolvedValue(demande({ affectation: "a_trancher" }));
    h.libre.mockResolvedValue(null);
    expect(
      await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE, arbitrage: "attribuer" }),
    ).toMatchObject({ affectation: "provisoire" });
    h.libre.mockResolvedValue(true);
    expect(
      await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE, arbitrage: "attribuer" }),
    ).toMatchObject({ motif: "deja_cliente" });
  });

  it("« attribuer » sans cas à trancher n'a aucun effet", async () => {
    h.occupants.mockResolvedValue({
      autres: [
        {
          id: "x",
          apporteurId: "autre",
          statut: "reservee",
          contactEnvoyeAt: null,
          recueAt: RECUE,
          protegeeJusquAt: null,
        },
      ],
      reservations: new Map(),
    });
    expect(
      await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE, arbitrage: "attribuer" }),
    ).toMatchObject({ affectation: "a_trancher", motif: "horodatage_egal" });
  });

  it("l'empreinte de l'e-mail de l'entreprise est posée à l'affectation (jamais l'adresse)", async () => {
    await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    const data = h.tx.teamMemberDemande.update.mock.calls[0]![0].data;
    expect(data.affectationEmpreinteEmail).toBe("h(marie@dupont.fr)");
    // Seule l'empreinte est écrite : aucune autre colonne ne porte l'adresse.
    const { affectationEmpreinteEmail: _e, ...reste } = data;
    expect(JSON.stringify(reste)).not.toContain("marie@dupont.fr");
  });

  it("`perdue` est terminale : aucune réévaluation", async () => {
    h.demande.mockResolvedValue(demande({ affectation: "perdue" }));
    const r = await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(r).toMatchObject({ ok: true, affectation: "perdue" });
    expect(h.suivis).not.toHaveBeenCalled();
  });
});
