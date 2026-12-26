import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * La résiliation ne s'affiche « notifiée » que si l'e-mail est vraiment parti : message honnête,
 * renvoi quotidien automatique (sans doublon : même clé de journal) et renvoi manuel.
 */

const d = vi.hoisted(() => ({
  envoi: "envoye" as string,
  envois: [] as Array<Record<string, unknown>>,
  maj: [] as Array<Record<string, unknown>>,
  lignes: [] as Array<Record<string, unknown>>,
  cree: false,
  logParti: false,
  outbox: null as boolean | null,
  version: "2.9",
  avenants: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("../retrait", () => ({ argentEnJeu: vi.fn(async () => false) }));
vi.mock("../reservation-presentation", () => ({
  lireReservations: vi.fn(async () => new Map()),
  tableAbsente: () => false,
}));
vi.mock("../page-equipe-retrait", () => ({ retirerPageEquipeDeLApporteur: vi.fn() }));
vi.mock("../commissions", () => ({ dejaEnvoye: vi.fn(async () => d.logParti) }));
vi.mock("@/server/email/outbox-service", () => ({ jobIdDejaGare: vi.fn(async () => d.outbox) }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../envois", () => ({
  envoyer: vi.fn(async (e: Record<string, unknown>) => {
    d.envois.push(e);
    return d.envoi;
  }),
}));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    apporteurAvenant: { findMany: vi.fn(async () => d.avenants) },
    apporteurReseau: {
      findUnique: vi.fn(async () => ({
        id: "APP1",
        statut: "signe",
        prenom: "Alice",
        email: "a@b.fr",
        signatureApporteur: { version: d.version },
      })),
    },
    apporteurResiliation: {
      findUnique: vi.fn(async (a: { where: { apporteurId: string } }) =>
        d.cree ? null : (d.lignes.find((l) => l.apporteurId === a.where.apporteurId) ?? null),
      ),
      findMany: vi.fn(async (a: { where?: { emailEffetEnvoyeAt?: null } }) =>
        d.lignes.filter(
          (l) =>
            l.emailNotifEnvoyeAt == null &&
            (a.where?.emailEffetEnvoyeAt !== null || l.emailEffetEnvoyeAt == null),
        ),
      ),
      create: vi.fn(async () => undefined),
      updateMany: vi.fn(async (a: { data: Record<string, unknown> }) => {
        d.maj.push(a.data);
        return { count: 1 };
      }),
    },
    activityLog: { create: vi.fn(async () => undefined) },
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
  };
  return { prisma };
});

import {
  notifierResiliation,
  renvoyerEmailNotification,
  renvoyerEmailsNotificationManques,
} from "../resiliation";

const MAINT = new Date("2026-12-01T08:00:00Z");
const LIGNE = {
  apporteurId: "APP1",
  initiative: "societe",
  fondement: "11.1",
  notifieeLe: new Date("2026-12-01T12:00:00Z"),
  effetLe: new Date("2027-01-01T00:00:00Z"),
  miseEnDemeureLe: null,
  motif: null,
  creeAt: new Date("2026-12-01T08:00:00Z"),
  executeeAt: null,
  emailNotifEnvoyeAt: null,
};

const saisie = {
  apporteurId: "APP1",
  adminId: "adm",
  initiative: "societe" as const,
  fondement: "11.1" as const,
  notifieeLe: new Date("2026-12-01T12:00:00Z"),
  maintenant: MAINT,
};

beforeEach(() => {
  d.envoi = "envoye";
  d.envois.length = 0;
  d.maj.length = 0;
  d.lignes.length = 0;
  d.cree = false;
  d.logParti = false;
  d.outbox = null;
  d.version = "2.9";
  d.avenants = [];
});

describe("notifierResiliation : message honnête selon le résultat de l'e-mail", () => {
  it("e-mail parti : horodatage posé, le message ne signale aucun problème", async () => {
    const r = await notifierResiliation(saisie);
    expect(r.ok).toBe(true);
    expect(d.maj).toContainEqual({ emailNotifEnvoyeAt: MAINT });
    expect(r.message).not.toMatch(/PAS parti/);
  });

  it("e-mail NON parti : horodatage non posé, le message le dit et annonce le renvoi", async () => {
    d.envoi = "indisponible";
    const r = await notifierResiliation(saisie);
    expect(r.ok).toBe(true);
    expect(d.maj).toHaveLength(0);
    expect(r.message).toMatch(/PAS parti/);
    expect(r.message).toMatch(/renvoy/i);
  });

  it("adresse bloquée (retenu) : même message honnête", async () => {
    d.envoi = "retenu";
    const r = await notifierResiliation(saisie);
    expect(r.message).toMatch(/PAS parti/);
  });
});

describe("renvoi quotidien de l'e-mail de notification", () => {
  it("renvoie avec la clé de journal d'origine (aucun doublon) et pose l'horodatage", async () => {
    d.lignes.push({ ...LIGNE });
    expect(await renvoyerEmailsNotificationManques(MAINT)).toBe(1);
    expect(d.envois[0]).toMatchObject({
      gabarit: "apporteur-resiliation-notifiee",
      jobId: "resiliation-notif-APP1",
    });
    expect(d.maj[0]).toEqual({ emailNotifEnvoyeAt: MAINT });
  });

  it("envoi encore impossible : rien n'est posé, repris le lendemain ; rien à faire : silence", async () => {
    d.lignes.push({ ...LIGNE });
    d.envoi = "indisponible";
    expect(await renvoyerEmailsNotificationManques(MAINT)).toBe(0);
    expect(d.maj).toHaveLength(0);
    d.lignes.length = 0;
    d.envois.length = 0;
    expect(await renvoyerEmailsNotificationManques(MAINT)).toBe(0);
    expect(d.envois).toHaveLength(0);
  });
});

describe("renvoi manuel", () => {
  it("renvoie, pose l'horodatage et le dit", async () => {
    d.lignes.push({ ...LIGNE });
    const r = await renvoyerEmailNotification("APP1", MAINT);
    expect(r.ok).toBe(true);
    expect(d.envois[0]).toMatchObject({ jobId: "resiliation-notif-APP1" });
    expect(d.maj[0]).toEqual({ emailNotifEnvoyeAt: MAINT });
  });

  it("échec : message d'erreur, rien de posé", async () => {
    d.lignes.push({ ...LIGNE });
    d.envoi = "indisponible";
    const r = await renvoyerEmailNotification("APP1", MAINT);
    expect(r.ok).toBe(false);
    expect(d.maj).toHaveLength(0);
  });

  it("aucune résiliation, ou e-mail déjà parti : rien n'est envoyé", async () => {
    expect((await renvoyerEmailNotification("APP1", MAINT)).ok).toBe(false);
    d.lignes.push({ ...LIGNE, emailNotifEnvoyeAt: MAINT });
    expect((await renvoyerEmailNotification("APP1", MAINT)).ok).toBe(false);
    expect(d.envois).toHaveLength(0);
  });
});

describe("garé « à valider » : pris en charge, jamais regaré", () => {
  it("à la notification : message « en attente de validation », pas « PAS parti »", async () => {
    d.envoi = "en-validation";
    const r = await notifierResiliation(saisie);
    expect(r.message).not.toMatch(/PAS parti/);
    expect(r.message).toMatch(/validation/i);
  });

  it("déjà garé dans la corbeille : le passage quotidien et le bouton n'envoient rien de plus", async () => {
    d.lignes.push({ ...LIGNE });
    d.outbox = true;
    expect(await renvoyerEmailsNotificationManques(MAINT)).toBe(0);
    expect((await renvoyerEmailNotification("APP1", MAINT)).ok).toBe(false);
    expect(d.envois).toHaveLength(0);
  });

  it("déjà parti au journal mais horodatage raté : on le pose, on ne renvoie pas", async () => {
    d.lignes.push({ ...LIGNE });
    d.logParti = true;
    await renvoyerEmailsNotificationManques(MAINT);
    expect(d.envois).toHaveLength(0);
    expect(d.maj).toContainEqual({ emailNotifEnvoyeAt: MAINT });
  });
});

describe("résiliation exécutée : la notification ne repart pas après l'e-mail d'effet", () => {
  it("e-mail d'effet déjà parti : aucun renvoi, ni quotidien ni manuel", async () => {
    d.lignes.push({ ...LIGNE, executeeAt: MAINT, emailEffetEnvoyeAt: MAINT });
    expect(await renvoyerEmailsNotificationManques(MAINT)).toBe(0);
    expect((await renvoyerEmailNotification("APP1", MAINT)).ok).toBe(false);
    expect(d.envois).toHaveLength(0);
  });
});

describe("phrase des réservations maintenues : seulement si le contrat en vigueur la rend vraie", () => {
  const charge = async () => {
    d.lignes.push({ ...LIGNE });
    await renvoyerEmailsNotificationManques(MAINT);
    return d.envois[0]!.payload as Record<string, unknown>;
  };
  const avenant = (statut: string, enregistreAt: Date | null) => ({
    statut,
    apporteurId: "APP1",
    versionCible: "2.11",
    enregistreAt,
    proposeAt: new Date("2026-11-01T10:00:00Z"),
  });

  it("2.11 signée : la charge le dit", async () => {
    d.version = "2.11";
    const c = await charge();
    expect(c.reservationsMaintenues).toBe(true);
    expect(c).not.toHaveProperty("maintienParEngagement");
  });

  it("2.9 et avenant n° 2 enregistré avant la fin : la charge le dit", async () => {
    d.avenants = [avenant("enregistre", new Date("2026-11-10T10:00:00Z"))];
    expect((await charge()).reservationsMaintenues).toBe(true);
  });

  it("2.9 sans avenant : champ absent", async () => {
    expect(await charge()).not.toHaveProperty("reservationsMaintenues");
  });

  it.each(["propose", "accepte", "decline", "retire"])(
    "2.9, avenant n° 2 « %s » : maintenues par engagement",
    async (statut) => {
      d.avenants = [avenant(statut, null)];
      expect(await charge()).toMatchObject({
        reservationsMaintenues: true,
        maintienParEngagement: true,
      });
    },
  );

  it("2.9, avenant n° 2 proposé après la notification : champs absents", async () => {
    d.avenants = [{ ...avenant("decline", null), proposeAt: new Date("2026-12-02T10:00:00Z") }];
    const c = await charge();
    expect(c).not.toHaveProperty("reservationsMaintenues");
    expect(c).not.toHaveProperty("maintienParEngagement");
  });
});
