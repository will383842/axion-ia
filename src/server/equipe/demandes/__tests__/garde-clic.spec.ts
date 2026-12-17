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
  fiche: {
    companyName: "Atelier Démo",
    contactName: "Camille Démo",
    contactEmail: "camille@exemple.invalid",
    contactPhone: null,
  } as Record<string, unknown>,
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    gardeDemandes: "equipe.garde_demandes",
    indisponibilites: "equipe.indisponibilites",
  },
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
      $transaction: async (f: (t: typeof tx) => Promise<unknown>) => f(tx),
      teamMemberEvent: { create: async () => ({}) },
    },
  };
});

import { enregistrerClicGarde, MESSAGE_APRES_HEURE } from "../garde-clic";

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
    rappelPersonneAt: null,
    repriseAt: null,
    presentationId: null,
    ...p,
  };
}

const entree = (
  issue: "joint" | "message_laisse" | "second_joint" | "second_pas_joint",
  maintenant: Date,
) => ({
  demandeId: "d1",
  apporteurId: "a1",
  issue,
  maintenant,
});

beforeEach(() => {
  etat.allume = true;
  etat.occupants = [];
  etat.ligne = base();
  etat.ecritures = [];
  etat.gagneLaCourse = true;
  etat.fiche = {
    companyName: "Atelier Démo",
    contactName: "Camille Démo",
    contactEmail: "camille@exemple.invalid",
    contactPhone: null,
  };
});

describe("clic « Je l'ai eu » / « Message laissé »", () => {
  it("avant l'heure limite : note le clic, le geste, et RÉSERVE 60 jours depuis la réception", async () => {
    const r = await enregistrerClicGarde(entree("joint", new Date("2026-12-16T10:00:00.000Z")));
    expect(r).toEqual({ ok: true, deja: false });
    const tables = etat.ecritures.map((e) => e.table);
    expect(tables).toEqual(["demande", "suivi", "presentation", "reservation", "demande"]);
    expect(etat.ecritures[0]!.data).toMatchObject({ rappelPersonneIssue: "joint" });
    expect(etat.ecritures[1]!.data).toMatchObject({ geste: "joint" });
    const pres = etat.ecritures[2]!.data;
    expect(pres).toMatchObject({ statut: "reservee", recueAt: RECUE });
    expect((etat.ecritures[3]!.data.reserveeJusquAt as Date).getTime()).toBe(
      RECUE.getTime() + 60 * 86_400_000,
    );
  });

  it("message laissé : geste « pas joint », second essai prévu", async () => {
    await enregistrerClicGarde(entree("message_laisse", new Date("2026-12-16T15:00:00.000Z")));
    expect(etat.ecritures[0]!.data).toMatchObject({ rappelPersonneIssue: "message_laisse" });
    expect(etat.ecritures[0]!.data.secondEssaiAvantAt).toBeInstanceOf(Date);
    expect(etat.ecritures[1]!.data).toMatchObject({ geste: "pas_joint", choix: "message_laisse" });
  });

  it("à l'heure limite pile ou après : REFUSÉ, rien n'est écrit, même sans passage de reprise", async () => {
    for (const t of ["2026-12-16T17:00:00.000Z", "2026-12-16T17:02:00.000Z"]) {
      const r = await enregistrerClicGarde(entree("joint", new Date(t)));
      expect(r).toMatchObject({ ok: false, raison: "apres_heure", message: MESSAGE_APRES_HEURE });
    }
    expect(etat.ecritures).toHaveLength(0);
  });

  it("après la reprise écrite : refusé", async () => {
    etat.ligne = base({ repriseAt: LIMITE });
    const r = await enregistrerClicGarde(entree("joint", new Date("2026-12-16T16:00:00.000Z")));
    expect(r).toMatchObject({ ok: false, raison: "apres_heure" });
    expect(etat.ecritures).toHaveLength(0);
  });

  it("perd la course contre la reprise : aucune présentation", async () => {
    etat.gagneLaCourse = false;
    const r = await enregistrerClicGarde(entree("joint", new Date("2026-12-16T16:59:59.000Z")));
    expect(r).toMatchObject({ ok: false, raison: "apres_heure" });
    expect(etat.ecritures.filter((e) => e.table === "presentation")).toHaveLength(0);
  });

  it("second clic : « déjà noté », aucune seconde présentation", async () => {
    etat.ligne = base({
      rappelPersonneAt: new Date("2026-12-16T10:00:00.000Z"),
      presentationId: "p1",
    });
    const r = await enregistrerClicGarde(entree("joint", new Date("2026-12-16T11:00:00.000Z")));
    expect(r).toEqual({ ok: true, deja: true });
    expect(etat.ecritures).toHaveLength(0);
  });

  it("une autre personne occupe déjà l'entreprise (apparue après la réception) : le clic est NOTÉ, sans présentation, jamais refusé", async () => {
    etat.occupants = [
      { id: "x", apporteurId: "autre", statut: "reservee", recueAt: RECUE, protegeeJusquAt: null },
    ];
    const r = await enregistrerClicGarde(entree("joint", new Date("2026-12-16T10:00:00.000Z")));
    expect(r).toEqual({ ok: true, deja: false });
    expect(etat.ecritures[0]!.data).toMatchObject({ rappelPersonneIssue: "joint" });
    expect(etat.ecritures.filter((e) => e.table === "presentation")).toHaveLength(0);
    expect(JSON.stringify(r)).not.toContain("autre");
  });

  it("fiche client incomplète (e-mail invalide) : le clic est NOTÉ, sans présentation, jamais refusé", async () => {
    etat.fiche = { ...etat.fiche, contactEmail: "pas-un-email" };
    const r = await enregistrerClicGarde(entree("joint", new Date("2026-12-16T10:00:00.000Z")));
    expect(r).toEqual({ ok: true, deja: false });
    expect(etat.ecritures.map((e) => e.table)).toEqual(["demande", "suivi"]);
  });

  it("fiche client incomplète (nom absent) : même traitement", async () => {
    etat.fiche = { ...etat.fiche, contactName: "" };
    const r = await enregistrerClicGarde(
      entree("message_laisse", new Date("2026-12-16T10:00:00.000Z")),
    );
    expect(r).toEqual({ ok: true, deja: false });
    expect(etat.ecritures.filter((e) => e.table === "presentation")).toHaveLength(0);
  });

  it("sans SIREN : le clic est noté, aucune présentation (la table l'exige)", async () => {
    etat.ligne = base({ siren: null });
    const r = await enregistrerClicGarde(entree("joint", new Date("2026-12-16T10:00:00.000Z")));
    expect(r.ok).toBe(true);
    expect(etat.ecritures.filter((e) => e.table === "presentation")).toHaveLength(0);
  });

  it("interrupteur éteint : aucun effet", async () => {
    etat.allume = false;
    const r = await enregistrerClicGarde(entree("joint", new Date("2026-12-16T10:00:00.000Z")));
    expect(r).toMatchObject({ ok: false, raison: "indisponible" });
    expect(etat.ecritures).toHaveLength(0);
  });

  it("issue inconnue : refus", async () => {
    const r = await enregistrerClicGarde({
      ...entree("joint", new Date("2026-12-16T10:00:00.000Z")),
      issue: "x" as never,
    });
    expect(r).toMatchObject({ ok: false, raison: "refus" });
  });
});

describe("après un message laissé", () => {
  it("« Toujours pas joint » : note le second essai, la réservation reste", async () => {
    const r = await enregistrerClicGarde(
      entree("second_pas_joint", new Date("2026-12-17T09:00:00.000Z")),
    );
    expect(r).toEqual({ ok: true, deja: false });
    expect(etat.ecritures[0]!.data).toMatchObject({ secondEssaiIssue: "pas_joint" });
    expect(etat.ecritures.some((e) => e.table === "presentation")).toBe(false);
  });
});
