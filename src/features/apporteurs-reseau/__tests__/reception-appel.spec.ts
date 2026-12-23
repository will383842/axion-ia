/**
 * Intervalle ouvert à la RÉCEPTION d'une demande `appel_v4` : qui en bénéficie (`receptionSiNeeDuContact`,
 * `lireReceptionsAppel`) et ce que cela change pour un rendez-vous (`rendezVousRecevable`) et pour les signalements
 * (`signalementDejaConnue`, `libelleSignalement`). Les quatre cas : pris après la réception (compte), pris avant
 * (refusé), déclaration tardive ou absente (refusé), toute autre présentation (inchangé).
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { lireReceptionsAppel, receptionSiNeeDuContact } from "../reception-appel";
import { rendezVousRecevable } from "../regle-attribution";
import { signalementDejaConnue } from "../signalements-presentation";
import { demandeRecueLe, libelleSignalement } from "../presentations";

const RECEPTION = new Date("2026-12-10T09:00:00.000Z");
const DECLARATION = new Date("2026-12-10T14:00:00.000Z");
const FIN = new Date("2027-02-08T22:59:59.999Z");
const h = (base: Date, heures: number) => new Date(base.getTime() + heures * 3_600_000);

const elements = () => ({
  presentation: { apporteurId: "a1", recueAt: DECLARATION },
  demande: {
    id: "d1",
    regime: "appel_v4",
    apporteurId: "a1",
    appelContactId: "l1",
    creeAt: RECEPTION,
  },
  ligne: {
    id: "l1",
    demandeId: "d1",
    nature: "contact",
    controle: "a_controler",
    declareAt: DECLARATION,
  },
  forcee: false,
});

describe("receptionSiNeeDuContact : seule une présentation née d'un contact appel_v4 déclaré à temps", () => {
  it("contact déclaré à temps : la date de réception de la demande", () => {
    expect(receptionSiNeeDuContact(elements())).toEqual(RECEPTION);
    const coherent = elements();
    coherent.ligne.controle = "coherent";
    expect(receptionSiNeeDuContact(coherent)).toEqual(RECEPTION);
  });

  it("déclaration tardive (ligne `non_retenue`) : aucune date", () => {
    const e = elements();
    e.ligne.controle = "non_retenue";
    expect(receptionSiNeeDuContact(e)).toBeNull();
  });

  it("déclaration absente (aucun contact noté, ou ligne introuvable) : aucune date", () => {
    const sans = elements();
    sans.demande.appelContactId = null as unknown as string;
    expect(receptionSiNeeDuContact(sans)).toBeNull();
    expect(receptionSiNeeDuContact({ ...elements(), ligne: null })).toBeNull();
  });

  it("toute autre présentation : aucune date", () => {
    const autreRegime = elements();
    autreRegime.demande.regime = "garde_v3";
    const sansRegime = elements();
    sansRegime.demande.regime = null as unknown as string;
    const autreApporteur = elements();
    autreApporteur.presentation.apporteurId = "a2";
    const autreDate = elements();
    autreDate.presentation.recueAt = h(DECLARATION, 1);
    const essai = elements();
    essai.ligne.nature = "essai";
    const autreLigne = elements();
    autreLigne.ligne.demandeId = "d2";
    for (const e of [autreRegime, sansRegime, autreApporteur, autreDate, essai, autreLigne])
      expect(receptionSiNeeDuContact(e)).toBeNull();
    expect(receptionSiNeeDuContact({ ...elements(), forcee: true })).toBeNull();
  });

  it("dates illisibles ou réception postérieure à la déclaration : aucune date (jamais d'élargissement par doute)", () => {
    const illisible = elements();
    illisible.demande.creeAt = new Date(Number.NaN);
    const inversee = elements();
    inversee.demande.creeAt = h(DECLARATION, 1);
    expect(receptionSiNeeDuContact(illisible)).toBeNull();
    expect(receptionSiNeeDuContact(inversee)).toBeNull();
  });
});

describe("lireReceptionsAppel", () => {
  const db = (o: { demandes?: unknown[]; forcees?: unknown[] } = {}) => ({
    teamMemberDemande: {
      findMany: vi.fn(async () => o.demandes ?? [{ ...elements().demande, presentationId: "p1" }]),
    } as never,
    teamMemberDemandeAppel: { findMany: vi.fn(async () => [elements().ligne]) } as never,
    presentationEntreprise: {
      findMany: vi.fn(async () => [{ id: "p1", ...elements().presentation }]),
    } as never,
    apporteurAffectationForcee: { findMany: vi.fn(async () => o.forcees ?? []) } as never,
  });

  it("rend la date pour la présentation née du contact", async () => {
    expect(await lireReceptionsAppel(["p1"], db())).toEqual(new Map([["p1", RECEPTION]]));
  });

  it("affectation forcée, deux demandes sur la même présentation, délégué absent : rien", async () => {
    expect(
      (await lireReceptionsAppel(["p1"], db({ forcees: [{ presentationId: "p1" }] }))).size,
    ).toBe(0);
    const deux = [
      { ...elements().demande, presentationId: "p1" },
      { ...elements().demande, id: "d2", presentationId: "p1" },
    ];
    expect((await lireReceptionsAppel(["p1"], db({ demandes: deux }))).size).toBe(0);
    expect((await lireReceptionsAppel(["p1"], {})).size).toBe(0);
    expect((await lireReceptionsAppel([], db())).size).toBe(0);
  });

  it("table absente (fenêtre app/worker) : aucune date ; toute autre erreur remonte", async () => {
    const absente = db();
    (absente.teamMemberDemande as { findMany: () => Promise<never> }).findMany = async () => {
      throw Object.assign(new Error("absente"), { code: "P2021" });
    };
    expect((await lireReceptionsAppel(["p1"], absente)).size).toBe(0);
    const panne = db();
    (panne.teamMemberDemande as { findMany: () => Promise<never> }).findMany = async () => {
      throw new Error("panne");
    };
    await expect(lireReceptionsAppel(["p1"], panne)).rejects.toThrow("panne");
  });
});

describe("rendezVousRecevable avec la réception d'une demande appel_v4", () => {
  const base = {
    recueAt: DECLARATION,
    reserveeJusquAt: FIN,
    maintenant: h(DECLARATION, 24 * 30),
  };

  it("1. pris à partir de la réception, avant la déclaration : compte (tenu, puis réservation seule)", () => {
    for (const prisAt of [RECEPTION, h(RECEPTION, 2)]) {
      expect(
        rendezVousRecevable({
          ...base,
          prisAt,
          tenuAt: h(DECLARATION, 48),
          receptionDemandeAppel: RECEPTION,
        }),
      ).toEqual({ ok: true });
      expect(
        rendezVousRecevable({
          ...base,
          prisAt,
          tenuAt: null,
          receptionDemandeAppel: RECEPTION,
          modeReservation: true,
        }),
      ).toEqual({ ok: true });
    }
  });

  it("2. pris avant la réception de la demande : refusé", () => {
    const prisAt = new Date(RECEPTION.getTime() - 1);
    expect(
      rendezVousRecevable({
        ...base,
        prisAt,
        tenuAt: h(DECLARATION, 48),
        receptionDemandeAppel: RECEPTION,
      }),
    ).toEqual({ ok: false, motif: "pris_avant_saisie" });
    expect(
      rendezVousRecevable({
        ...base,
        prisAt,
        tenuAt: null,
        receptionDemandeAppel: RECEPTION,
        modeReservation: true,
      }),
    ).toEqual({ ok: false, motif: "pris_avant_saisie" });
  });

  it("3. déclaration tardive ou absente (aucune date de réception) : refusé comme avant", () => {
    const rdv = { ...base, prisAt: h(RECEPTION, 2), tenuAt: h(DECLARATION, 48) };
    expect(rendezVousRecevable(rdv)).toEqual({ ok: false, motif: "pris_avant_saisie" });
    expect(rendezVousRecevable({ ...rdv, receptionDemandeAppel: null })).toEqual({
      ok: false,
      motif: "pris_avant_saisie",
    });
  });

  it("4. toute autre présentation : inchangé (les autres refus restent, date illisible ou postérieure ignorée)", () => {
    const tenuAvantPrise = rendezVousRecevable({
      ...base,
      prisAt: h(RECEPTION, 2),
      tenuAt: h(RECEPTION, 1),
      receptionDemandeAppel: RECEPTION,
    });
    expect(tenuAvantPrise).toEqual({ ok: false, motif: "tenu_avant_prise" });
    expect(
      rendezVousRecevable({
        ...base,
        prisAt: h(RECEPTION, 2),
        tenuAt: null,
        receptionDemandeAppel: RECEPTION,
      }),
    ).toEqual({ ok: false, motif: "pas_encore_tenu" });
    expect(
      rendezVousRecevable({
        ...base,
        prisAt: new Date(FIN.getTime() + 1),
        tenuAt: new Date(FIN.getTime() + 3_600_000),
        maintenant: new Date(FIN.getTime() + 7_200_000),
        receptionDemandeAppel: RECEPTION,
      }),
    ).toEqual({ ok: false, motif: "pris_apres_reservation" });
    // Date illisible, ou postérieure à la saisie : la borne reste la saisie.
    for (const receptionDemandeAppel of [new Date(Number.NaN), h(DECLARATION, 1)]) {
      expect(
        rendezVousRecevable({
          ...base,
          prisAt: h(RECEPTION, 2),
          tenuAt: h(DECLARATION, 48),
          receptionDemandeAppel,
        }),
      ).toEqual({ ok: false, motif: "pris_avant_saisie" });
      expect(
        rendezVousRecevable({
          ...base,
          prisAt: h(DECLARATION, 1),
          tenuAt: h(DECLARATION, 48),
          receptionDemandeAppel,
        }),
      ).toEqual({ ok: true });
    }
  });
});

describe("signalements postérieurs à la réception d'une demande appel_v4", () => {
  it("jamais « déjà connue » d'office ; un élément antérieur le reste", () => {
    expect(
      signalementDejaConnue({ type: "devis_recent", nombre: 1, demandeRecueLe: RECEPTION }),
    ).toBe(false);
    expect(
      signalementDejaConnue({
        type: "devis_signe_non_facture",
        nombre: 1,
        demandeRecueLe: RECEPTION,
      }),
    ).toBe(false);
    expect(
      signalementDejaConnue({ type: "facture_recente", nombre: 1, demandeRecueLe: RECEPTION }),
    ).toBe(false);
    expect(signalementDejaConnue({ type: "devis_recent", nombre: 1 })).toBe(true);
    expect(signalementDejaConnue({ type: "devis_signe_non_facture", nombre: 1 })).toBe(true);
    expect(signalementDejaConnue({ type: "facture_recente", nombre: 1 })).toBe(true);
    // E9b inchangé.
    expect(signalementDejaConnue({ type: "devis_recent", nombre: 1, posterieurA: RECEPTION })).toBe(
      false,
    );
  });

  it("l'équipe lit « Demande reçue le … » (heure de Paris)", () => {
    expect(demandeRecueLe(RECEPTION)).toBe("Demande reçue le 10 décembre 2026 à 10 h");
    expect(demandeRecueLe(new Date("2026-12-10T08:30:00.000Z"))).toBe(
      "Demande reçue le 10 décembre 2026 à 9 h 30",
    );
    const t = libelleSignalement({
      type: "devis_signe_non_facture",
      nombre: 1,
      demandeRecueLe: RECEPTION,
    });
    expect(t).toContain("Demande reçue le 10 décembre 2026 à 10 h");
    expect(t).not.toContain("Déjà cliente");
    expect(
      libelleSignalement({ type: "facture_recente", nombre: 2, demandeRecueLe: RECEPTION }),
    ).not.toContain("Déjà cliente");
    // Antérieur : libellé inchangé.
    expect(libelleSignalement({ type: "devis_signe_non_facture", nombre: 1 })).toBe(
      "1 devis signé(s) pas encore entièrement facturé(s)",
    );
  });
});
