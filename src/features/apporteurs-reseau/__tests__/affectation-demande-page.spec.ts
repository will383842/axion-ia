// [Partie B, PR 10 et 11] Affectation automatique d'une demande de page : réservation datée de la RÉCEPTION.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => {
  const tx = {
    $executeRaw: vi.fn(async (..._a: unknown[]) => 1),
    presentationEntreprise: { create: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn() },
    presentationReservation: { create: vi.fn(), updateMany: vi.fn() },
    teamMemberDemande: { update: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn() },
    teamMemberSuivi: { findMany: vi.fn(), create: vi.fn() },
  };
  return {
    tx,
    interrupteur: vi.fn(),
    demande: vi.fn(),
    avenant: vi.fn(),
    suivis: vi.fn(),
    submission: vi.fn(),
    demandeUpdate: vi.fn(),
    demandeUpdateMany: vi.fn(),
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
      updateMany: (...a: unknown[]) => h.demandeUpdateMany(...a),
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
vi.mock("../reservation-presentation", async (orig) => {
  const vrai = await orig<typeof import("../reservation-presentation")>();
  return { ...vrai, lireReservations: async () => new Map() };
});
vi.mock("../regle-attribution", async (orig) => {
  const vrai = await orig<typeof import("../regle-attribution")>();
  return { ...vrai, regleDe: (...a: unknown[]) => h.regle(...a) };
});

import { evaluerEtAppliquerAffectation, libererCasATrancher } from "../affectation-demande-page";
import { finReservation } from "../regle-attribution";
import { commandeCouverte } from "../regles";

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
  h.demandeUpdateMany.mockResolvedValue({ count: 1 });
  h.tx.teamMemberDemande.updateMany.mockResolvedValue({ count: 1 });
  h.tx.presentationEntreprise.create.mockResolvedValue({ id: "p1" });
  h.tx.presentationEntreprise.findUnique.mockResolvedValue({ recueAt: RECUE, apporteurId: "a1" });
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
    expect(h.demandeUpdateMany.mock.calls[0]![0].data.affectation).toBe("provisoire");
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
    expect(h.demandeUpdateMany.mock.calls[0]![0].data.siret).toBeUndefined();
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

  it("cas à trancher par égalité d'horodatage : « attribuer » est REFUSÉ (D8), jamais une antériorité", async () => {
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
    // D8 : l'autre réservation est vivante ; attribuer en laisserait deux sur le même SIREN.
    expect(
      await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE, arbitrage: "attribuer" }),
    ).toMatchObject({ ok: false, message: expect.stringContaining("affectation forcée") });
    expect(h.tx.presentationEntreprise.create).not.toHaveBeenCalled();
    expect(h.tx.teamMemberDemande.update).not.toHaveBeenCalled();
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

  /* ───── relecture de la PR 3825 : D1, D2, D6, parcours 2 ───── */

  it("D1 : identification tardive en console puis « attribuer » : la date d'identification est GARDÉE, la déclaration tierce prime", async () => {
    // Réception lundi 14/12 sans SIRET ; un autre apporteur déclare le 21/12 ; la console identifie le 28/12 (au-delà de
    // 5 jours ouvrés) pendant une panne du contrôle : a_trancher, et le SIRET est écrit sur la demande.
    const tiers = {
      id: "x",
      apporteurId: "autre",
      statut: "reservee",
      contactEnvoyeAt: null,
      recueAt: new Date("2026-12-21T09:00:00Z"),
      protegeeJusquAt: null,
    };
    h.occupants.mockResolvedValue({ autres: [tiers], reservations: new Map() });
    h.demande.mockResolvedValue(demande({ siret: null, affectation: "provisoire" }));
    h.libre.mockResolvedValue(null);
    const identifie = new Date("2026-12-28T10:00:00Z");
    const r1 = await evaluerEtAppliquerAffectation("d1", {
      maintenant: identifie,
      siretConsole: SIRET,
    });
    expect(r1).toMatchObject({ ok: true, affectation: "a_trancher" });
    // La date d'identification est conservée.
    const ligne = h.tx.teamMemberSuivi.create.mock.calls[0]![0].data;
    expect(ligne).toMatchObject({ geste: "siret_admin", gesteAt: identifie, siret: SIRET });

    // Lendemain : « Attribuer », le SIRET est désormais sur la demande.
    vi.clearAllMocks();
    h.interrupteur.mockResolvedValue(true);
    h.avenant.mockResolvedValue({ id: "av" });
    h.affectable.mockResolvedValue({ signature: {} });
    h.libre.mockResolvedValue(null);
    h.occupants.mockResolvedValue({ autres: [tiers], reservations: new Map() });
    h.demande.mockResolvedValue(demande({ affectation: "a_trancher" }));
    h.suivis.mockResolvedValue([{ geste: "siret_admin", gesteAt: identifie, siret: SIRET }]);
    const r2 = await evaluerEtAppliquerAffectation("d1", {
      maintenant: new Date("2026-12-29T10:00:00Z"),
      siretConsole: SIRET,
      arbitrage: "attribuer",
    });
    expect(r2).toMatchObject({ ok: true, affectation: "aucune", motif: "reservation_anterieure" });
    expect(h.tx.presentationEntreprise.create).not.toHaveBeenCalled();
    // La date n'est notée qu'une fois.
    expect(h.tx.teamMemberSuivi.create).not.toHaveBeenCalled();
  });

  it("D1 : un geste après une identification tardive ne ramène pas la réservation à la réception", async () => {
    const identifie = new Date("2026-12-28T10:00:00Z");
    h.demande.mockResolvedValue(demande({ affectation: "a_trancher" }));
    h.suivis.mockResolvedValue([{ geste: "siret_admin", gesteAt: identifie, siret: SIRET }]);
    h.libre.mockResolvedValue(false);
    const r = await evaluerEtAppliquerAffectation("d1", {
      maintenant: new Date("2026-12-29T10:00:00Z"),
    });
    expect(r).toMatchObject({ ok: true, presentationId: "p1" });
    expect(h.tx.presentationEntreprise.create.mock.calls[0]![0].data.recueAt).toEqual(identifie);
  });

  it("D2 : demande GARDÉE sans SIRET puis SIRET console pendant une panne du contrôle : a_trancher, aucune réservation", async () => {
    h.demande.mockResolvedValue(demande({ siret: null, affectation: "gardee" }));
    h.suivis.mockResolvedValue([
      { geste: "joint", gesteAt: new Date("2026-12-14T09:30:00Z"), siret: null },
    ]);
    h.libre.mockResolvedValue(null);
    const r = await evaluerEtAppliquerAffectation("d1", {
      maintenant: new Date("2026-12-14T11:00:00Z"),
      siretConsole: SIRET,
    });
    expect(r).toMatchObject({ ok: true, affectation: "a_trancher", motif: "controle_impossible" });
    expect(h.tx.presentationEntreprise.create).not.toHaveBeenCalled();
  });

  it("D2 variante : SIRET saisi par la personne puis geste « joint » dans la priorité : reste à confirmer", async () => {
    h.demande.mockResolvedValue(demande({ siret: null, affectation: "a_trancher" }));
    h.suivis.mockResolvedValue([
      { geste: "siret", gesteAt: new Date("2026-12-14T09:10:00Z"), siret: SIRET },
      { geste: "joint", gesteAt: new Date("2026-12-14T09:20:00Z"), siret: null },
    ]);
    const r = await evaluerEtAppliquerAffectation("d1", {
      maintenant: new Date("2026-12-14T09:20:00Z"),
    });
    expect(r).toMatchObject({ affectation: "a_trancher", motif: "siret_a_confirmer" });
  });

  it("D6 : aucune empreinte d'e-mail sur une demande « aucune »", async () => {
    h.avenant.mockResolvedValue(null);
    await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(h.tx.teamMemberDemande.update.mock.calls[0]![0].data.affectationEmpreinteEmail).toBe(
      undefined,
    );
    h.demande.mockResolvedValue(demande({ siret: null }));
    await evaluerEtAppliquerAffectation("d1", { maintenant: RECUE });
    expect(h.demandeUpdateMany.mock.calls[0]![0].data.affectationEmpreinteEmail).toBe(undefined);
  });

  it("parcours 2 : sans SIRET, l'écriture est conditionnée à l'état lu ; une `perdue` concurrente n'est pas écrasée", async () => {
    h.demande.mockResolvedValueOnce(demande({ siret: null, affectation: "provisoire" }));
    h.demande.mockResolvedValueOnce({ affectation: "perdue", presentationId: null });
    h.demandeUpdateMany.mockResolvedValue({ count: 0 });
    h.suivis.mockResolvedValue([
      { geste: "joint", gesteAt: new Date("2026-12-14T09:20:00Z"), siret: null },
    ]);
    const r = await evaluerEtAppliquerAffectation("d1", {
      maintenant: new Date("2026-12-14T09:20:00Z"),
    });
    expect(h.demandeUpdateMany.mock.calls[0]![0].where).toMatchObject({
      id: "d1",
      affectation: "provisoire",
      siret: null,
      presentationId: null,
    });
    expect(h.demandeUpdate).not.toHaveBeenCalled();
    expect(r).toMatchObject({ ok: true, affectation: "perdue", motif: "deja_perdue" });
  });
});

/* ───── Argent : une entreprise perdue ou libérée ne garde pas de réservation ouverte ───── */

describe("entreprise perdue ou cas libéré : la ligne de réservation est close dans la même transaction", () => {
  type Ligne = { reserveeJusquAt: Date; echueAt: Date | null; valideeAt: Date | null };

  /** La ligne telle que la crée l'affectation, puis les écritures de la transaction rejouées dessus. */
  function ligneApres(): Ligne {
    const l: Ligne = { reserveeJusquAt: finReservation(RECUE), echueAt: null, valideeAt: null };
    for (const [arg] of h.tx.presentationReservation.updateMany.mock.calls as Array<
      [{ where: Record<string, unknown>; data: Partial<Ligne> }]
    >) {
      expect(arg.where).toMatchObject({ presentationId: "p1", valideeAt: null });
      Object.assign(l, arg.data);
    }
    return l;
  }

  /** Ce que fait `lirePresentationsProtegees` puis l'étape des commissions du passage quotidien. */
  function commissionPossible(l: Ligne, signeeAt: Date): boolean {
    if (l.valideeAt) return false; // lue par la première requête seulement (jamais confirmée ici)
    return commandeCouverte({
      signeeAt,
      recueAt: RECUE,
      confirmee: false,
      protegeeJusquAt: null,
      reservation: { reserveeJusquAt: l.reserveeJusquAt, statut: "reservee" },
    });
  }

  const SIGNEE = new Date("2026-12-15T10:00:00Z"); // entre la réception et la perte
  const MAINTENANT = new Date("2026-12-16T09:00:00Z");

  beforeEach(() => {
    h.tx.presentationReservation.updateMany.mockResolvedValue({ count: 1 });
    h.tx.presentationEntreprise.updateMany.mockResolvedValue({ count: 1 });
  });

  it("témoin : sans clôture, la ligne laissée ouverte couvrirait la commande (le défaut)", () => {
    const ouverte: Ligne = {
      reserveeJusquAt: finReservation(RECUE),
      echueAt: null,
      valideeAt: null,
    };
    expect(commissionPossible(ouverte, SIGNEE)).toBe(true);
  });

  it("« elle cède » (réservation antérieure d'un autre) : perdue, et AUCUNE commande n'est couverte", async () => {
    h.demande.mockResolvedValue(demande({ affectation: "provisoire", presentationId: "p1" }));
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
    const r = await evaluerEtAppliquerAffectation("d1", { maintenant: MAINTENANT });
    expect(r).toMatchObject({ ok: true, affectation: "perdue", motif: "reservation_anterieure" });
    expect(h.tx.presentationEntreprise.updateMany.mock.calls[0]![0].data.statut).toBe("terminee");
    const l = ligneApres();
    expect(commissionPossible(l, SIGNEE)).toBe(false);
    expect(commissionPossible(l, RECUE)).toBe(false);
    expect(commissionPossible(l, MAINTENANT)).toBe(false);
    // `echueAt` reste nul : une `terminee` sans échéance ne se rattrape jamais (rendez-vous ni commande), et
    // n'occupe pas l'entreprise en délai de grâce (`lireIdsEnGrace`).
    expect(l.echueAt).toBeNull();
    expect(l.valideeAt).toBeNull();
  });

  it("sans avenant : provisoire → aucune, la réservation est close aussi", async () => {
    h.avenant.mockResolvedValue(null);
    h.demande.mockResolvedValue(demande({ affectation: "provisoire", presentationId: "p1" }));
    await evaluerEtAppliquerAffectation("d1", { maintenant: MAINTENANT });
    expect(commissionPossible(ligneApres(), SIGNEE)).toBe(false);
  });

  it("libererCasATrancher : la présentation est terminée ET sa réservation close, dans la même transaction", async () => {
    h.demande.mockResolvedValue(demande({ affectation: "a_trancher", presentationId: "p1" }));
    const r = await libererCasATrancher("d1", MAINTENANT);
    expect(r).toEqual({ ok: true });
    expect(h.tx.presentationEntreprise.updateMany.mock.calls[0]![0].data.statut).toBe("terminee");
    expect(h.tx.presentationReservation.updateMany).toHaveBeenCalledTimes(1);
    const l = ligneApres();
    expect(commissionPossible(l, SIGNEE)).toBe(false);
    expect(l.echueAt).toBeNull();
  });

  it("une réservation déjà VALIDÉE n'est jamais touchée (filtre valideeAt nul), et rien n'est supprimé", async () => {
    h.demande.mockResolvedValue(demande({ affectation: "a_trancher", presentationId: "p1" }));
    await libererCasATrancher("d1", MAINTENANT);
    expect(h.tx.presentationReservation.updateMany.mock.calls[0]![0].where.valideeAt).toBeNull();
    expect(h.tx.presentationReservation).not.toHaveProperty("delete");
    expect(h.tx.presentationReservation).not.toHaveProperty("deleteMany");
  });

  it("libererCasATrancher : « perdue » s'écrit SOUS CONDITION de l'état lu (a_trancher, même présentation)", async () => {
    h.demande.mockResolvedValue(demande({ affectation: "a_trancher", presentationId: "p1" }));
    await libererCasATrancher("d1", MAINTENANT);
    expect(h.tx.teamMemberDemande.update).not.toHaveBeenCalled();
    const arg = h.tx.teamMemberDemande.updateMany.mock.calls[0]![0];
    expect(arg.where).toEqual({ id: "d1", affectation: "a_trancher", presentationId: "p1" });
    expect(arg.data).toEqual({ affectation: "perdue", affectationAt: MAINTENANT });
    // L'écriture conditionnelle passe AVANT toute clôture : si elle perd, rien n'est terminé ni clos.
    expect(h.tx.teamMemberDemande.updateMany.mock.invocationCallOrder[0]!).toBeLessThan(
      h.tx.presentationReservation.updateMany.mock.invocationCallOrder[0]!,
    );
  });

  it("concurrence : une réévaluation a posé une réservation entre-temps → la libération s'annule, rien n'est écrasé", async () => {
    // Lu `a_trancher` sans présentation ; une évaluation concurrente vient de poser `provisoire` + une réservation.
    // Avant le correctif, l'écriture non conditionnelle rendait la demande « perdue » en laissant cette réservation
    // ouverte : rendez-vous, puis commission, pour une entreprise libérée.
    h.demande.mockResolvedValue(demande({ affectation: "a_trancher", presentationId: null }));
    h.tx.teamMemberDemande.updateMany.mockResolvedValue({ count: 0 });
    const r = await libererCasATrancher("d1", MAINTENANT);
    expect(r).toEqual({ ok: false, message: "Ce cas n'est plus à trancher." });
    expect(h.tx.teamMemberDemande.update).not.toHaveBeenCalled();
    expect(h.tx.presentationEntreprise.updateMany).not.toHaveBeenCalled();
    expect(h.tx.presentationReservation.updateMany).not.toHaveBeenCalled();
  });

  it("idempotence : un second clic sur « libérer » ne réécrit rien", async () => {
    h.demande.mockResolvedValue(demande({ affectation: "perdue", presentationId: "p1" }));
    const r = await libererCasATrancher("d1", MAINTENANT);
    expect(r).toEqual({ ok: false, message: "Ce cas n'est plus à trancher." });
    expect(h.tx.teamMemberDemande.updateMany).not.toHaveBeenCalled();
    expect(h.tx.presentationReservation.updateMany).not.toHaveBeenCalled();
  });
});
