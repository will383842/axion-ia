/* eslint-disable @typescript-eslint/no-explicit-any -- doublure de Prisma : les clauses `where` sont libres */
// L'archivage automatique des « Sans nouvelles » (2026-12-08, décision du propriétaire).
//
// Ce que ce fichier garantit :
//   · rien n'est effacé — le statut « archivé » existant est posé, jamais de `.delete` ;
//   · toutes les lignes actives de la personne sont rangées, avec marques, journal
//     sans donnée personnelle et relances coupées ;
//   · jamais : un dossier du réseau (tout statut), un échange à venir, la corbeille,
//     une fiche rouverte par Will (la marque reste), une fiche rangée à la main ;
//   · rejouer ne fait rien ; une lecture en échec n'écrit RIEN ;
//   · le retour est automatique dès un signe de vie, sans toucher une fiche
//     ré-archivée à la main ; les relances ne repartent pas.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = {
  id: string;
  contactEmailHash: string | null;
  contactEmail: string;
  submittedAt: Date;
  details: Record<string, unknown>;
  archivedAt: Date | null;
  deletedAt: Date | null;
  status: string;
  needsAttention: boolean;
};

const db = vi.hoisted(() => ({
  lignes: [] as Ligne[],
  /** Dossiers du réseau (tout statut) : { emailHash, submissionId }. */
  dossiers: [] as Array<{ emailHash: string; submissionId: string | null; statut: string }>,
  /** Échanges : { linkedSubmissionId, status, startTime }. */
  evenements: [] as Array<{ linkedSubmissionId: string; status: string; startTime: Date }>,
  journal: [] as Array<Record<string, unknown>>,
  relancesAnnulees: [] as string[],
  suivis: new Map<string, Record<string, unknown>>(),
  suivisErreur: null as Error | null,
  updateManyZero: false,
  /** Réponses entrantes humaines/auto : { submissionId, receivedAt, auto }. */
  reponses: [] as Array<{ submissionId: string; receivedAt: Date; auto: boolean }>,
  reponsesErreur: null as Error | null,
  /** Écritures SQL brutes reçues (texte joint par « ? »). */
  sql: [] as string[],
  effacements: vi.fn(),
}));

const copie = (l: Ligne): Ligne => ({ ...l, details: { ...l.details } });
const dans = (v: unknown, c: { in: unknown[] }) => c.in.includes(v);

vi.mock("@/features/admin-submissions/query", () => ({
  listSubmissionsSchema: { parse: (x: unknown) => x },
  buildSubmissionsWhere: () => ({ __lecture: "actifs-apporteurs" }),
}));

vi.mock("@/lib/prisma", () => {
  const submission = {
    findMany: vi.fn(async ({ where }: { where: Record<string, any> }) => {
      if (where["__lecture"]) {
        return db.lignes
          .filter((l) => l.deletedAt === null && l.archivedAt === null)
          .map(copie)
          .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
      }
      if (where["details"]) {
        return db.lignes
          .filter(
            (l) =>
              l.archivedAt !== null &&
              l.deletedAt === null &&
              l.status === "archived" &&
              l.details[where["details"].path[0]] === where["details"].equals,
          )
          .map(copie)
          .sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
      }
      if (where["OR"]) {
        return db.lignes
          .filter((l) =>
            (where["OR"] as Array<Record<string, any>>).some((c) =>
              c["id"] ? dans(l.id, c["id"]) : l.contactEmailHash === c["contactEmailHash"],
            ),
          )
          .map(copie);
      }
      if (where["contactEmailHash"]) {
        return db.lignes
          .filter(
            (l) => l.deletedAt === null && dans(l.contactEmailHash, where["contactEmailHash"]),
          )
          .map(copie);
      }
      throw new Error("lecture inattendue");
    }),
    findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
      const l = db.lignes.find((x) => x.id === where.id);
      return l ? copie(l) : null;
    }),
    delete: db.effacements,
    deleteMany: db.effacements,
  };
  const activityLog = {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      db.journal.push(data);
      return data;
    }),
    delete: db.effacements,
    deleteMany: db.effacements,
  };
  const apporteurReseau = {
    count: vi.fn(
      async ({ where }: { where: { OR: Array<Record<string, any>> } }) =>
        db.dossiers.filter((d) =>
          where.OR.some(
            (c) =>
              (c["emailHash"] !== undefined && c["emailHash"] === d.emailHash) ||
              (c["submissionId"] && dans(d.submissionId, c["submissionId"])),
          ),
        ).length,
    ),
  };
  const calendlyEvent = {
    count: vi.fn(
      async ({
        where,
      }: {
        where: { linkedSubmissionId: { in: string[] }; startTime: { gt: Date } };
      }) =>
        db.evenements.filter(
          (e) =>
            dans(e.linkedSubmissionId, where.linkedSubmissionId) &&
            e.status !== "canceled" &&
            e.startTime > where.startTime.gt,
        ).length,
    ),
  };
  const submissionInboundReply = {
    count: vi.fn(
      async ({
        where,
      }: {
        where: { submissionId: { in: string[] }; auto: boolean; receivedAt: { gt: Date } };
      }) => {
        if (db.reponsesErreur) throw db.reponsesErreur;
        return db.reponses.filter(
          (r) =>
            dans(r.submissionId, where.submissionId) &&
            r.auto === where.auto &&
            r.receivedAt > where.receivedAt.gt,
        ).length;
      },
    ),
  };
  // `UPDATE` brut : `details` est fusionné / amputé EN BASE, jamais réécrit en entier.
  const $executeRaw = vi.fn(async (strings: TemplateStringsArray, ...v: any[]) => {
    const sql = strings.join("?");
    db.sql.push(sql);
    if (db.updateManyZero) return 0;
    if (sql.includes('"archived_at" IS NULL')) {
      const [maintenant, marques, id, statutAvant] = v as [Date, string, string, string];
      const l = db.lignes.find(
        (x) =>
          x.id === id && x.archivedAt === null && x.deletedAt === null && x.status === statutAvant,
      );
      if (!l) return 0;
      Object.assign(l, {
        status: "archived",
        archivedAt: maintenant,
        needsAttention: false,
        details: { ...l.details, ...JSON.parse(marques) },
      });
      return 1;
    }
    const [statut, cleA, cleM, cleS, id, archivedAt] = v as [
      string,
      string,
      string,
      string,
      string,
      Date,
    ];
    const l = db.lignes.find(
      (x) =>
        x.id === id && x.status === "archived" && x.archivedAt?.getTime() === archivedAt.getTime(),
    );
    if (!l) return 0;
    const details = { ...l.details };
    for (const k of [cleA, cleM, cleS]) delete details[k];
    Object.assign(l, { status: statut, archivedAt: null, details });
    return 1;
  });
  const client = {
    submission,
    activityLog,
    apporteurReseau,
    calendlyEvent,
    submissionInboundReply,
    $executeRaw,
  };
  return {
    prisma: { ...client, $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(client)) },
  };
});

vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("../invitation-apporteur", () => ({
  lireSuiviInvitationListe: vi.fn(async () => {
    if (db.suivisErreur) throw db.suivisErreur;
    return db.suivis;
  }),
}));
vi.mock("../etape-apporteur-liste", () => ({
  lireDossiersApporteurListe: vi.fn(async () => new Map()),
}));
vi.mock("../relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: vi.fn(async (adresse: string) => {
    db.relancesAnnulees.push(adresse);
    return 0;
  }),
}));

import { archiverSansNouvelles, rouvrirSansNouvelles } from "../archivage-sans-nouvelles";
import {
  MARQUE_ARCHIVAGE_AUTO,
  MARQUE_ARCHIVAGE_AUTO_MOTIF,
  MARQUE_ARCHIVAGE_AUTO_STATUT,
} from "@/lib/commercial-application/etape-suivi-apporteur";

const APPORTEUR = { unifiedType: "recrutement", subType: "candidature-commerciale" };
const MAINTENANT = new Date("2026-12-08T10:00:00Z");
const jours = (n: number) => new Date(MAINTENANT.getTime() - n * 86_400_000);

function ligne(id: string, hash: string | null, over: Partial<Ligne> = {}): Ligne {
  return {
    id,
    contactEmailHash: hash,
    contactEmail: `${id}@exemple.fr`,
    submittedAt: jours(60),
    details: { ...APPORTEUR },
    archivedAt: null,
    deletedAt: null,
    status: "in_progress",
    needsAttention: true,
    ...over,
  };
}
/** Lien parti il y a `n` jours, rien depuis. */
function suiviLien(n: number, extra: Record<string, unknown> = {}) {
  return { invitation: jours(n), relances: [], echange: null, ...extra };
}
const lire = (id: string) => db.lignes.find((l) => l.id === id) as Ligne;

beforeEach(() => {
  db.lignes = [];
  db.dossiers = [];
  db.evenements = [];
  db.journal = [];
  db.relancesAnnulees = [];
  db.suivis = new Map();
  db.suivisErreur = null;
  db.updateManyZero = false;
  db.reponses = [];
  db.reponsesErreur = null;
  db.sql = [];
  db.effacements.mockClear();
});

describe("l'archivage des « Sans nouvelles » n'efface rien", () => {
  it("range toutes les lignes actives de la personne, avec marques, journal et relances coupées", async () => {
    db.lignes = [ligne("a1", "h1"), ligne("a2", "h1", { status: "new", submittedAt: jours(61) })];
    db.suivis.set("a1", suiviLien(40));
    const r = await archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(r).toMatchObject({ personnesArchivees: 1, archivees: 2, abandonnees: 0, ecrit: true });
    for (const id of ["a1", "a2"]) {
      const l = lire(id);
      expect(l.status).toBe("archived");
      expect(l.archivedAt).toEqual(MAINTENANT);
      expect(l.needsAttention).toBe(false);
      expect(l.details[MARQUE_ARCHIVAGE_AUTO]).toBe(MAINTENANT.toISOString());
      expect(l.details[MARQUE_ARCHIVAGE_AUTO_MOTIF]).toBe("sans-nouvelles");
      // les données de la fiche survivent
      expect(l.details["unifiedType"]).toBe("recrutement");
    }
    expect(lire("a1").details[MARQUE_ARCHIVAGE_AUTO_STATUT]).toBe("in_progress");
    expect(lire("a2").details[MARQUE_ARCHIVAGE_AUTO_STATUT]).toBe("new");
    expect(db.journal).toHaveLength(2);
    expect(db.journal[0]).toMatchObject({
      action: "submission.archivage_auto",
      adminUserId: null,
      changes: { motif: "sans-nouvelles", jours: 40 },
    });
    // aucune donnée personnelle au journal
    expect(JSON.stringify(db.journal)).not.toContain("exemple.fr");
    expect(db.relancesAnnulees.sort()).toEqual(["a1@exemple.fr", "a2@exemple.fr"]);
    expect(db.effacements).not.toHaveBeenCalled();
  });

  it("29 jours : rien ; une relance ou une réponse récente : rien", async () => {
    db.lignes = [ligne("a", "h1"), ligne("b", "h2"), ligne("c", "h3")];
    db.suivis.set("a", suiviLien(29));
    db.suivis.set("b", suiviLien(60, { relances: [jours(10)] }));
    db.suivis.set("c", suiviLien(60, { reponse: jours(3) }));
    const r = await archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(r.archivees).toBe(0);
    expect(db.lignes.every((l) => l.archivedAt === null)).toBe(true);
  });

  it("l'essai à blanc compte et n'écrit rien", async () => {
    db.lignes = [ligne("a", "h1")];
    db.suivis.set("a", suiviLien(45));
    const r = await archiverSansNouvelles({ appliquer: false, maintenant: MAINTENANT });
    expect(r).toMatchObject({ personnesArchivees: 1, archivees: 1, ecrit: false });
    expect(lire("a").archivedAt).toBeNull();
    expect(db.journal).toHaveLength(0);
    expect(db.relancesAnnulees).toHaveLength(0);
  });

  it("laisse intacts : dossier du réseau (tout statut), échange à venir, corbeille, fiche rouverte, rangée à la main", async () => {
    db.lignes = [
      ligne("dossier", "h-dossier"),
      ligne("a-venir", "h-venir"),
      ligne("corbeille", "h-corbeille"),
      ligne("corbeille-sœur", "h-corbeille", { deletedAt: jours(2), status: "new" }),
      ligne("rouverte", "h-rouverte", {
        details: { ...APPORTEUR, [MARQUE_ARCHIVAGE_AUTO]: jours(20).toISOString() },
      }),
      // une sœur rangée à la main n'empêche pas de ranger les lignes actives…
      ligne("main-active", "h-main"),
      ligne("main-rangee", "h-main", { archivedAt: jours(5), status: "archived" }),
    ];
    for (const id of ["dossier", "a-venir", "corbeille", "rouverte", "main-active"]) {
      db.suivis.set(id, suiviLien(50));
    }
    db.dossiers = [{ emailHash: "h-dossier", submissionId: null, statut: "refuse" }];
    db.evenements = [{ linkedSubmissionId: "a-venir", status: "active", startTime: jours(-2) }];
    const r = await archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(lire("dossier").archivedAt).toBeNull();
    expect(lire("a-venir").archivedAt).toBeNull();
    expect(lire("corbeille").archivedAt).toBeNull();
    expect(lire("rouverte").archivedAt).toBeNull();
    expect(lire("rouverte").details[MARQUE_ARCHIVAGE_AUTO]).toBe(jours(20).toISOString());
    expect(r.abandonnees).toBe(3 + 1); // dossier, à venir, corbeille, rouverte
    // …mais la ligne rangée à la main garde SES dates et SES marques
    expect(lire("main-active").status).toBe("archived");
    expect(lire("main-rangee").archivedAt).toEqual(jours(5));
    expect(lire("main-rangee").details[MARQUE_ARCHIVAGE_AUTO]).toBeUndefined();
    expect(db.effacements).not.toHaveBeenCalled();
  });

  it("un échange annulé ou passé ne retient pas la fiche", async () => {
    db.lignes = [ligne("a", "h1")];
    db.suivis.set("a", suiviLien(50));
    db.evenements = [
      { linkedSubmissionId: "a", status: "canceled", startTime: jours(-3) },
      { linkedSubmissionId: "a", status: "active", startTime: jours(10) },
    ];
    const r = await archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(r.archivees).toBe(1);
  });

  it("le deuxième passage ne fait rien", async () => {
    db.lignes = [ligne("a", "h1")];
    db.suivis.set("a", suiviLien(40));
    await archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    db.journal = [];
    db.relancesAnnulees = [];
    const r = await archiverSansNouvelles({
      appliquer: true,
      maintenant: new Date(MAINTENANT.getTime() + 3_600_000),
    });
    expect(r).toMatchObject({ personnesExaminees: 0, archivees: 0 });
    expect(db.journal).toHaveLength(0);
    expect(db.relancesAnnulees).toHaveLength(0);
  });

  it("une lecture en échec arrête tout : zéro écriture", async () => {
    db.lignes = [ligne("a", "h1")];
    db.suivis.set("a", suiviLien(40));
    db.suivisErreur = new Error("base lente");
    await expect(
      archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT }),
    ).rejects.toThrow("base lente");
    expect(lire("a").archivedAt).toBeNull();
    expect(db.journal).toHaveLength(0);
  });

  it("une écriture à 0 ligne n'est ni compté, ni journalisé, ni suivi de relances annulées", async () => {
    db.lignes = [ligne("a", "h1")];
    db.suivis.set("a", suiviLien(40));
    db.updateManyZero = true;
    const r = await archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(r).toMatchObject({ personnesArchivees: 0, archivees: 0 });
    expect(db.journal).toHaveLength(0);
    expect(db.relancesAnnulees).toHaveLength(0);
  });

  it("une panne des relances ne défait pas l'archivage", async () => {
    const { annulerRelancesLeadApporteur } = await import("../relances-lead-apporteur");
    vi.mocked(annulerRelancesLeadApporteur).mockRejectedValueOnce(new Error("redis"));
    db.lignes = [ligne("a", "h1")];
    db.suivis.set("a", suiviLien(40));
    const r = await archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(r.archivees).toBe(1);
    expect(lire("a").status).toBe("archived");
  });

  it("une personne qui a répondu il y a moins de 30 jours n'est pas archivée", async () => {
    db.lignes = [ligne("a", "h1")];
    db.suivis.set("a", suiviLien(40));
    db.reponses = [{ submissionId: "a", receivedAt: jours(5), auto: false }];
    const r = await archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(r).toMatchObject({ archivees: 0, abandonnees: 1 });
    expect(lire("a").archivedAt).toBeNull();
    expect(db.journal).toHaveLength(0);
  });

  it("une réponse automatique ou ancienne de plus de 30 jours ne retient pas", async () => {
    db.lignes = [ligne("a", "h1"), ligne("b", "h2")];
    db.suivis.set("a", suiviLien(60));
    db.suivis.set("b", suiviLien(60));
    db.reponses = [
      { submissionId: "a", receivedAt: jours(5), auto: true },
      { submissionId: "b", receivedAt: jours(40), auto: false },
    ];
    const r = await archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(r.archivees).toBe(2);
  });

  it("une réponse reçue sur la ligne SŒUR (déjà rangée à la main) retient aussi la personne", async () => {
    db.lignes = [
      ligne("a", "h1"),
      ligne("a-sœur", "h1", { archivedAt: jours(5), status: "archived" }),
    ];
    db.suivis.set("a", suiviLien(40));
    db.reponses = [{ submissionId: "a-sœur", receivedAt: jours(3), auto: false }];
    const r = await archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(r.archivees).toBe(0);
    expect(lire("a").archivedAt).toBeNull();
  });

  it("la lecture des réponses en échec : l'erreur remonte, rien n'est écrit", async () => {
    db.lignes = [ligne("a", "h1")];
    db.suivis.set("a", suiviLien(40));
    db.reponsesErreur = new Error("table des réponses illisible");
    await expect(
      archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT }),
    ).rejects.toThrow("table des réponses illisible");
    expect(lire("a").archivedAt).toBeNull();
    expect(db.sql).toHaveLength(0);
    expect(db.journal).toHaveLength(0);
  });

  it("un échange à venir sur une ligne SŒUR déjà rangée retient la personne", async () => {
    db.lignes = [
      ligne("a", "h1"),
      ligne("a-sœur", "h1", { archivedAt: jours(5), status: "archived" }),
    ];
    db.suivis.set("a", suiviLien(40));
    db.evenements = [{ linkedSubmissionId: "a-sœur", status: "active", startTime: jours(-2) }];
    const r = await archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(r).toMatchObject({ archivees: 0, abandonnees: 1 });
    expect(lire("a").archivedAt).toBeNull();
  });

  it("`details` s'écrit par fusion SQL : une clé posée entre la lecture et l'écriture survit", async () => {
    db.lignes = [ligne("a", "h1")];
    db.suivis.set("a", suiviLien(40));
    // posée APRÈS la lecture du début du passage : seule une fusion en base la garde
    const { prisma } = await import("@/lib/prisma");
    const vrai = prisma.$transaction;
    vi.spyOn(prisma, "$transaction").mockImplementation(((fn: any) => {
      lire("a").details["poseeEntreTemps"] = "oui";
      return vrai.call(prisma, fn);
    }) as any);
    await archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(lire("a").details["poseeEntreTemps"]).toBe("oui");
    expect(lire("a").details[MARQUE_ARCHIVAGE_AUTO]).toBe(MAINTENANT.toISOString());
    expect(db.sql).toHaveLength(1);
    expect(db.sql[0]).toContain("COALESCE");
    expect(db.sql[0]).toContain('"archived_at" IS NULL');
    expect(db.sql[0]).toContain('"deleted_at" IS NULL');
    vi.restoreAllMocks();
  });

  it("aucune écriture ne passe par `updateMany` sur `details`", () => {
    const src = readFileSync(join(__dirname, "..", "archivage-sans-nouvelles.ts"), "utf8");
    expect(src).not.toMatch(/submission\.updateMany/);
  });

  it("aucun `.delete(` dans le module", () => {
    const src = readFileSync(join(__dirname, "..", "archivage-sans-nouvelles.ts"), "utf8");
    expect(src).not.toMatch(/\.delete\s*\(|\.deleteMany\s*\(/);
  });
});

describe("le retour automatique", () => {
  /** Range « a » (hash h1) puis rend la main. */
  async function rangee(): Promise<void> {
    db.lignes = [ligne("a", "h1", { status: "qualifying" })];
    db.suivis.set("a", suiviLien(40));
    await archiverSansNouvelles({ appliquer: true, maintenant: jours(5) });
    db.journal = [];
    db.relancesAnnulees = [];
  }

  it("rien de neuf : la fiche reste rangée", async () => {
    await rangee();
    const r = await rouvrirSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(r.rouvertes).toBe(0);
    expect(lire("a").status).toBe("archived");
  });

  it("une réservation après l'archivage rouvre la fiche : statut d'avant, marques retirées, journal", async () => {
    await rangee();
    db.suivis.set("a", {
      invitation: jours(40),
      relances: [],
      echange: "reserve",
      echangeLe: jours(-3),
    });
    const r = await rouvrirSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(r).toMatchObject({ rouvertes: 1, personnes: 1 });
    const l = lire("a");
    expect(l.status).toBe("qualifying");
    expect(l.archivedAt).toBeNull();
    expect(l.details[MARQUE_ARCHIVAGE_AUTO]).toBeUndefined();
    expect(l.details[MARQUE_ARCHIVAGE_AUTO_MOTIF]).toBeUndefined();
    expect(l.details[MARQUE_ARCHIVAGE_AUTO_STATUT]).toBeUndefined();
    expect(l.details["unifiedType"]).toBe("recrutement");
    expect(db.journal).toEqual([
      expect.objectContaining({
        action: "submission.desarchivage_auto",
        changes: { motif: "signe-de-vie", signe: "etape" },
      }),
    ]);
    // les relances retirées ne repartent pas
    expect(db.relancesAnnulees).toHaveLength(0);
    expect(db.effacements).not.toHaveBeenCalled();
  });

  it("une réponse de la personne après l'archivage", async () => {
    await rangee();
    db.suivis.set("a", suiviLien(40, { reponse: jours(1) }));
    expect(
      (await rouvrirSansNouvelles({ appliquer: true, maintenant: MAINTENANT })).rouvertes,
    ).toBe(1);
    expect(db.journal[0]).toMatchObject({ changes: { motif: "signe-de-vie", signe: "action" } });
  });

  it("une nouvelle candidature de la même personne après l'archivage", async () => {
    await rangee();
    db.lignes.push(ligne("b", "h1", { submittedAt: jours(1), status: "new" }));
    expect(
      (await rouvrirSansNouvelles({ appliquer: true, maintenant: MAINTENANT })).rouvertes,
    ).toBe(1);
    expect(db.journal[0]).toMatchObject({
      changes: { motif: "signe-de-vie", signe: "candidature" },
    });
    expect(lire("a").status).toBe("qualifying");
  });

  it("une fiche ré-archivée à la main (autre date) n'est pas touchée, même avec un signe de vie", async () => {
    await rangee();
    lire("a").archivedAt = jours(1); // Will l'a rouverte puis rangée : la marque ne correspond plus
    db.suivis.set("a", suiviLien(40, { reponse: jours(0.5) }));
    const r = await rouvrirSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(r.rouvertes).toBe(0);
    expect(lire("a").status).toBe("archived");
    expect(lire("a").archivedAt).toEqual(jours(1));
  });

  it("une fiche classée « sans suite » à la main reste rangée", async () => {
    await rangee();
    lire("a").details["sansSuiteAt"] = jours(1).toISOString();
    db.suivis.set("a", suiviLien(40, { reponse: jours(0.5) }));
    expect(
      (await rouvrirSansNouvelles({ appliquer: true, maintenant: MAINTENANT })).rouvertes,
    ).toBe(0);
  });

  it("une écriture à 0 ligne n'est pas comptée", async () => {
    await rangee();
    db.suivis.set("a", suiviLien(40, { reponse: jours(1) }));
    db.updateManyZero = true;
    const r = await rouvrirSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(r.rouvertes).toBe(0);
    expect(db.journal).toHaveLength(0);
  });

  it("l'essai à blanc compte sans écrire ; une lecture en échec n'écrit rien", async () => {
    await rangee();
    db.suivis.set("a", suiviLien(40, { reponse: jours(1) }));
    const r = await rouvrirSansNouvelles({ appliquer: false, maintenant: MAINTENANT });
    expect(r).toMatchObject({ rouvertes: 1, ecrit: false });
    expect(lire("a").status).toBe("archived");
    db.suivisErreur = new Error("base lente");
    await expect(
      rouvrirSansNouvelles({ appliquer: true, maintenant: MAINTENANT }),
    ).rejects.toThrow();
    expect(lire("a").status).toBe("archived");
  });

  it("une fiche rouverte à la main garde sa marque : jamais ré-archivée", async () => {
    await rangee();
    // Will désarchive : statut et date remis, marque laissée en place.
    Object.assign(lire("a"), { archivedAt: null, status: "in_progress" });
    const r = await archiverSansNouvelles({ appliquer: true, maintenant: MAINTENANT });
    expect(r.archivees).toBe(0);
    expect(lire("a").archivedAt).toBeNull();
  });
});
