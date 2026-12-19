/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  allume: true,
  occupants: [] as Array<Record<string, unknown>>,
  ligne: null as Record<string, unknown> | null,
  ecritures: [] as Array<{ table: string; data: Record<string, unknown> }>,
  gagneLaCourse: true,
  fenetreAutre: false,
  premierRang: false,
  fiche: {
    companyName: "Atelier Démo",
    contactName: "Camille Démo",
    contactEmail: "camille@exemple.invalid",
    contactPhone: null,
  } as Record<string, unknown>,
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "equipe.garde_demandes" },
  interrupteurEquipeActif: async () => etat.allume,
}));
vi.mock("../garde", () => ({ gardeActive: async () => etat.allume }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v, encryptPii: (v: string) => v }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: () => "h".repeat(64) }));
vi.mock("@/features/apporteurs-reseau/serialisation", () => ({
  OPTIONS_SERIALIZABLE: {},
  avecRelanceSerialisation: (f: () => Promise<unknown>) => f(),
}));
vi.mock("@/features/apporteurs-reseau/occupation", () => ({
  lireAutresOccupants: async () => ({ autres: etat.occupants, reservations: new Map() }),
}));
vi.mock("@/features/apporteurs-reseau/reservation-presentation", () => ({
  lireReservations: async () => new Map(),
}));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  lireAvenantEnregistre: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-rendez-vous", () => ({
  validationParRendezVousActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/etablissement-presentation", () => ({
  enregistrerEtablissement: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/file-attente", () => ({
  fenetreOuverteParUnAutre: async () => etat.fenetreAutre,
}));
vi.mock("@/features/apporteurs-reseau/reponse-presentation", () => ({
  premierRangEnAttenteQuiSeraitInforme: async () => etat.premierRang,
}));
vi.mock("@/features/apporteurs-reseau/regle-attribution", () => ({
  finReservation: (d: Date) => new Date(d.getTime() + 60 * 86_400_000),
  presentationOccupe: () => true,
  versReservationProvisoire: () => null,
  regleDe: () => "rendez_vous",
}));

vi.mock("@/lib/prisma", () => {
  const ecrire = (table: string) => async (a: { data: Record<string, unknown> }) => {
    etat.ecritures.push({ table, data: a.data });
    return { id: "p1" };
  };
  const tx = {
    $executeRaw: async () => 0,
    teamMemberDemande: {
      findFirst: async () => etat.ligne,
      updateMany: async (a: { data: Record<string, unknown>; where: Record<string, unknown> }) => {
        const clic = "rappelPersonneAt" in a.data;
        if (clic && !etat.gagneLaCourse) return { count: 0 };
        etat.ecritures.push({ table: "demande", data: a.data });
        return { count: 1 };
      },
    },
    teamMemberSuivi: { create: ecrire("suivi") },
    presentationEntreprise: { findMany: async () => [], create: ecrire("presentation") },
    presentationReservation: { create: ecrire("reservation") },
    submission: {
      findUnique: async () => etat.fiche,
    },
    apporteurReseau: { findUnique: async () => ({ signatureApporteur: null }) },
  };
  return {
    prisma: {
      ...tx,
      // T1 : une vraie transaction ANNULE ses écritures sur exception (sinon « rien n'est écrit » ne prouve rien).
      $transaction: async (f: (t: typeof tx) => Promise<unknown>) => {
        const avant = etat.ecritures.length;
        try {
          return await f(tx);
        } catch (e) {
          etat.ecritures.length = avant;
          throw e;
        }
      },
      teamMemberEvent: { create: async () => ({}) },
    },
  };
});

import { enregistrerClicGarde, MESSAGE_APRES_HEURE, MESSAGE_NON_RESERVABLE } from "../garde-clic";

const LIMITE = new Date("2026-12-16T17:00:00.000Z");
const RECUE = new Date("2026-12-16T09:00:00.000Z");

function base(p: Record<string, unknown> = {}) {
  return {
    id: "d1",
    memberId: "m1",
    siret: null,
    siren: "123456789",
    submissionId: "s1",
    creeAt: RECUE,
    gardeJusquAt: LIMITE,
    promesseClientAt: new Date("2026-12-16T18:00:00.000Z"),
    rappelPersonneAt: null,
    repriseAt: null,
    presentationId: null,
    ...p,
  };
}

const entree = (maintenant: Date) => ({
  demandeId: "d1",
  apporteurId: "a1",
  issue: "acceptee" as const,
  maintenant,
});

beforeEach(() => {
  etat.allume = true;
  etat.occupants = [];
  etat.ligne = base();
  etat.ecritures = [];
  etat.gagneLaCourse = true;
  etat.fenetreAutre = false;
  etat.premierRang = false;
  etat.fiche = {
    companyName: "Atelier Démo",
    contactName: "Camille Démo",
    contactEmail: "camille@exemple.invalid",
    contactPhone: null,
  };
});

describe("« Je prends cette demande » (acceptation de l'offre)", () => {
  it("avant l'heure limite : note l'acceptation et vaut déclaration : RÉSERVE 60 jours depuis l'ACCEPTATION ; AUCUN geste « joint »", async () => {
    const clic = new Date("2026-12-16T10:00:00.000Z");
    const r = await enregistrerClicGarde(entree(clic));
    expect(r).toEqual({ ok: true, deja: false });
    const tables = etat.ecritures.map((e) => e.table);
    // Avenant [X].3 : l'acceptation vaut échange, elle n'écrit aucun geste « joint » (ni aucun suivi).
    expect(tables).toEqual(["demande", "presentation", "reservation", "demande"]);
    expect(etat.ecritures.some((e) => e.table === "suivi")).toBe(false);
    expect(etat.ecritures[0]!.data).toMatchObject({
      rappelPersonneAt: clic,
      rappelPersonneIssue: "acceptee",
    });
    // La réception reste sur la présentation (rang) ; la réservation court depuis l'acceptation (avenant [X].4).
    expect(etat.ecritures[1]!.data).toMatchObject({ statut: "reservee", recueAt: RECUE });
    expect((etat.ecritures[2]!.data.reserveeJusquAt as Date).getTime()).toBe(
      clic.getTime() + 60 * 86_400_000,
    );
    expect((etat.ecritures[2]!.data.reserveeJusquAt as Date).getTime()).not.toBe(
      RECUE.getTime() + 60 * 86_400_000,
    );
  });

  it("un clic tardif dans la journée ne raccourcit pas la réservation : elle part de l'acceptation, jamais de la réception", async () => {
    const clic = new Date("2026-12-16T16:30:00.000Z");
    await enregistrerClicGarde(entree(clic));
    const res = etat.ecritures.find((e) => e.table === "reservation")!;
    expect((res.data.reserveeJusquAt as Date).getTime()).toBe(clic.getTime() + 60 * 86_400_000);
  });

  it("à l'heure limite pile ou après : REFUSÉ, rien n'est écrit, même sans passage de reprise", async () => {
    for (const t of ["2026-12-16T17:00:00.000Z", "2026-12-16T17:02:00.000Z"]) {
      const r = await enregistrerClicGarde(entree(new Date(t)));
      expect(r).toMatchObject({ ok: false, raison: "apres_heure", message: MESSAGE_APRES_HEURE });
    }
    expect(etat.ecritures).toHaveLength(0);
  });

  it("après la reprise écrite : refusé", async () => {
    etat.ligne = base({ repriseAt: LIMITE });
    const r = await enregistrerClicGarde(entree(new Date("2026-12-16T16:00:00.000Z")));
    expect(r).toMatchObject({ ok: false, raison: "apres_heure" });
    expect(etat.ecritures).toHaveLength(0);
  });

  it("perd la course contre la reprise : aucune présentation", async () => {
    etat.gagneLaCourse = false;
    const r = await enregistrerClicGarde(entree(new Date("2026-12-16T16:59:59.000Z")));
    expect(r).toMatchObject({ ok: false, raison: "apres_heure" });
    expect(etat.ecritures.filter((e) => e.table === "presentation")).toHaveLength(0);
  });

  it("second clic : « déjà noté », aucune seconde présentation", async () => {
    etat.ligne = base({
      rappelPersonneAt: new Date("2026-12-16T10:00:00.000Z"),
      presentationId: "p1",
    });
    const r = await enregistrerClicGarde(entree(new Date("2026-12-16T11:00:00.000Z")));
    expect(r).toEqual({ ok: true, deja: true });
    expect(etat.ecritures).toHaveLength(0);
  });

  it("une autre personne occupe déjà l'entreprise (apparue après la réception) : refusé avec un message vrai, RIEN n'est écrit", async () => {
    etat.occupants = [
      { id: "x", apporteurId: "autre", statut: "reservee", recueAt: RECUE, protegeeJusquAt: null },
    ];
    const r = await enregistrerClicGarde(entree(new Date("2026-12-16T10:00:00.000Z")));
    expect(r).toMatchObject({
      ok: false,
      raison: "non_reservable",
      message: MESSAGE_NON_RESERVABLE,
    });
    // T1 : la transaction est annulée, y compris l'écriture de l'acceptation elle-même : ZÉRO écriture.
    expect(etat.ecritures).toHaveLength(0);
    expect(JSON.stringify(r)).not.toContain("autre");
  });

  // Verdict n° 3 (C4), avenant [X].10 : les quinze jours du premier rang (art. 3.5) interdisent aussi l'acceptation.
  it.each([
    ["une ligne `informee` d'un autre court encore", "fenetreAutre"],
    ["un premier rang en attente serait informé maintenant", "premierRang"],
  ] as const)("%s : refusé (non_reservable), ZÉRO écriture", async (_nom, cle) => {
    etat[cle] = true;
    const r = await enregistrerClicGarde(entree(new Date("2026-12-16T10:00:00.000Z")));
    expect(r).toMatchObject({
      ok: false,
      raison: "non_reservable",
      message: MESSAGE_NON_RESERVABLE,
    });
    expect(etat.ecritures).toHaveLength(0);
  });

  it("fiche client incomplète (e-mail invalide ou nom absent) : l'acceptation n'est PAS refusée, la réservation naît", async () => {
    for (const fiche of [{ contactEmail: "pas-un-email" }, { contactName: "" }]) {
      etat.ecritures = [];
      etat.fiche = { ...etat.fiche, ...fiche };
      const r = await enregistrerClicGarde(entree(new Date("2026-12-16T10:00:00.000Z")));
      expect(r).toEqual({ ok: true, deja: false });
      expect(etat.ecritures.filter((e) => e.table === "presentation")).toHaveLength(1);
      expect(etat.ecritures.filter((e) => e.table === "reservation")).toHaveLength(1);
    }
  });

  it("sans SIREN : l'acceptation est ENREGISTRÉE (SIRET à trouver), sans présentation ni réservation, jamais refusée", async () => {
    etat.ligne = base({ siren: null });
    const r = await enregistrerClicGarde(entree(new Date("2026-12-16T10:00:00.000Z")));
    expect(r).toEqual({ ok: true, deja: false });
    expect(etat.ecritures.map((e) => e.table)).toEqual(["demande"]);
    expect(etat.ecritures[0]!.data).toMatchObject({ rappelPersonneIssue: "acceptee" });
    expect(
      etat.ecritures.some((e) => e.table === "presentation" || e.table === "reservation"),
    ).toBe(false);
  });

  it("la transaction annule vraiment : une erreur après l'écriture de l'acceptation ne laisse AUCUNE écriture (T1)", async () => {
    etat.fiche = new Proxy(
      {},
      {
        get() {
          throw new Error("panne");
        },
      },
    ) as Record<string, unknown>;
    const r = await enregistrerClicGarde(entree(new Date("2026-12-16T10:00:00.000Z")));
    expect(r).toMatchObject({ ok: false });
    expect(etat.ecritures).toHaveLength(0);
  });

  it("interrupteur éteint (décision A) : une offre DÉJÀ posée reste prenable jusqu'à son heure limite", async () => {
    etat.allume = false;
    const r = await enregistrerClicGarde(entree(new Date("2026-12-16T10:00:00.000Z")));
    expect(r).toEqual({ ok: true, deja: false });
    expect(etat.ecritures.find((e) => e.table === "demande")?.data).toMatchObject({
      rappelPersonneIssue: "acceptee",
    });
  });

  it("interrupteur éteint, après l'heure limite : refusé comme d'habitude, rien n'est écrit", async () => {
    etat.allume = false;
    const r = await enregistrerClicGarde(entree(LIMITE));
    expect(r).toMatchObject({ ok: false, raison: "apres_heure" });
    expect(etat.ecritures).toHaveLength(0);
  });

  it("DOUBLON (sans promesse client) : le clic est refusé, rien n'est écrit (aucune offre à prendre)", async () => {
    etat.ligne = base({ promesseClientAt: null });
    const r = await enregistrerClicGarde(entree(new Date("2026-12-16T10:00:00.000Z")));
    expect(r).toMatchObject({ ok: false, raison: "refus" });
    expect(etat.ecritures).toHaveLength(0);
  });

  it("issue inconnue (ancien « joint », « message_laisse ») : refus", async () => {
    const r = await enregistrerClicGarde({
      ...entree(new Date("2026-12-16T10:00:00.000Z")),
      issue: "x" as never,
    });
    expect(r).toMatchObject({ ok: false, raison: "refus" });
  });
});
