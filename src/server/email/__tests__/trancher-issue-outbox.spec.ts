/**
 * S6-SORTIE — « Vérifié : parti » / « Vérifié : non parti » sur un envoi de la corbeille d'issue
 * inconnue.
 *
 * La vraie action, la vraie règle et la vraie sonde de `queues.ts` tournent ; la base (en mémoire,
 * avec annulation de transaction), BullMQ et les gardes sont simulés. Aucun e-mail réel.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type Rangee = Record<string, unknown>;

const h = vi.hoisted(() => ({
  lignes: [] as Array<Record<string, unknown>>,
  journaux: [] as Array<Record<string, unknown>>,
  ecritures: 0,
  lectures: 0,
  role: "super_admin",
  ecritureRefusee: false,
  /** Simule une autre écriture sur la ligne, juste après celle du journal. */
  apresJournal: null as null | (() => void),
  devisStatut: "brouillon",
  connexion: { status: "ready" },
  job: null as null | { etat: string },
  add: vi.fn(),
  trace: vi.fn(),
  revalider: vi.fn(),
}));

function colle(r: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([k, v]) => {
    if (k === "OR") return (v as Array<Record<string, unknown>>).some((w) => colle(r, w));
    if (v instanceof Date) return (r[k] as Date | null)?.getTime() === v.getTime();
    if (v !== null && typeof v === "object") {
      const c = v as { in?: unknown[]; lt?: Date };
      if (c.in) return c.in.includes(r[k]);
      if (c.lt) return r[k] instanceof Date && (r[k] as Date) < c.lt;
      throw new Error(`condition non simulée : ${k}`);
    }
    return r[k] === v;
  });
}

vi.mock("@/lib/prisma", () => {
  const table = (rangees: () => Array<Record<string, unknown>>) => ({
    findMany: async ({ where }: { where: Rangee }) => {
      h.lectures++;
      return rangees()
        .filter((r) => colle(r, where))
        .map((r) => ({ ...r }));
    },
    findFirst: async ({ where }: { where: Rangee }) => {
      h.lectures++;
      const r = [...rangees()].reverse().find((x) => colle(x, where));
      return r ? { ...r } : null;
    },
    findUnique: async ({ where }: { where: Rangee }) => {
      h.lectures++;
      const r = rangees().find((x) => colle(x, where));
      return r ? { ...r } : null;
    },
    updateMany: async ({ where, data }: { where: Rangee; data: Rangee }) => {
      const vises = rangees().filter((r) => colle(r, where));
      for (const r of vises) Object.assign(r, data);
      h.ecritures += vises.length;
      return { count: vises.length };
    },
  });
  const emailOutbox = table(() => h.lignes);
  const emailLog = table(() => h.journaux);
  const journalRefusable = {
    ...emailLog,
    updateMany: async (a: { where: Rangee; data: Rangee }) => {
      if (h.ecritureRefusee) return { count: 0 };
      const r = await emailLog.updateMany(a);
      h.apresJournal?.();
      return r;
    },
  };
  // Transactions à la file, avec annulation : ce que Postgres fait de deux écritures concurrentes
  // sur la même ligne.
  let file: Promise<unknown> = Promise.resolve();
  return {
    prisma: {
      emailOutbox,
      emailLog,
      devis: { findUnique: async () => ({ statut: h.devisStatut }) },
      $transaction: (fn: (tx: unknown) => Promise<unknown>) => {
        const tour = file.then(async () => {
          const copie = [h.lignes, h.journaux].map((t) => t.map((r) => ({ ...r })));
          let ligneEcrite = false;
          const boite = {
            ...emailOutbox,
            updateMany: async (a: { where: Rangee; data: Rangee }) => {
              const r = await emailOutbox.updateMany(a);
              ligneEcrite ||= r.count > 0;
              return r;
            },
          };
          try {
            return await fn({ emailOutbox: boite, emailLog: journalRefusable });
          } catch (e) {
            if (ligneEcrite) h.lignes.forEach((r, i) => Object.assign(r, copie[0]![i]));
            h.journaux.forEach((r, i) => Object.assign(r, copie[1]![i]));
            throw e;
          }
        });
        file = tour.catch(() => undefined);
        return tour;
      },
    },
  };
});

vi.mock("bullmq", () => ({
  Queue: class {
    add = h.add;
    getJob = async () => {
      const job = h.job;
      return job ? { getState: async () => job.etat, data: {} } : undefined;
    };
    waitUntilReady = async () => undefined;
    removeRepeatable = vi.fn();
    getRepeatableJobs = vi.fn().mockResolvedValue([]);
  },
}));
vi.mock("@/server/queue/connection", () => ({
  getBullConnection: () => h.connexion,
  getBullConnectionOrThrow: () => h.connexion,
  isBullmqDisabled: () => false,
}));
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => h.revalider(...a) }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: h.role } }) }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => {
    if (h.role === "lecteur") throw new Error("forbidden");
    return { userId: "adm-1", role: h.role };
  },
  logQualiopiActivity: (...a: unknown[]) => h.trace(...a),
}));

import { trancherIssueOutboxAction } from "@/server/actions/qualiopi/email-outbox-issue";
import { emailDevisEnAttente } from "@/server/qualiopi/devis/email-devis-en-attente";
import { listerIssuesInconnues } from "@/server/email/trancher-issue-outbox";
import { sonderEnvoiOutbox } from "@/server/queue/queues";
import { PREFIXE_ISSUE_INCONNUE } from "@/lib/email/reponse-manuelle-etat";
import { prisma } from "@/lib/prisma";

const ID = "11111111-1111-4111-8111-111111111111";
const CLE = `outbox-${ID}`;
const LIEN = "https://exemple.test/portail/signer/FAUX-JETON-EVIDENT-0000-0000-0000";

const ligne = () => h.lignes[0]!;
const journal = () => h.journaux[0]!;
const trancher = (verdict: "parti" | "non_parti") => trancherIssueOutboxAction({ id: ID, verdict });
const listees = async () => (await listerIssuesInconnues()).lignes.map((l) => l.id);

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env["DATABASE_URL"];
  const approuveAt = new Date(Date.now() - 60 * 60_000);
  h.lignes = [
    {
      id: ID,
      template: "devis-envoi",
      recipient: "client@exemple.test",
      sujet: "Votre devis",
      payload: { signatureUrl: LIEN },
      statut: "approuve",
      approuveAt,
      approuveById: "adm-1",
      envoyeAt: null,
      effaceLe: null,
      entityType: "Devis",
      entityId: "devis-1",
    },
  ];
  h.journaux = [
    {
      id: "log-1",
      jobId: CLE,
      status: "failed",
      error: `${PREFIXE_ISSUE_INCONNUE}read ECONNRESET`,
      failedAt: null,
      sentAt: null,
    },
  ];
  h.ecritures = 0;
  h.lectures = 0;
  h.role = "super_admin";
  h.ecritureRefusee = false;
  h.apresJournal = null;
  h.devisStatut = "brouillon";
  h.connexion.status = "ready";
  h.job = { etat: "failed" };
});

describe("S6-SORTIE — trancher un envoi d'issue inconnue", () => {
  it("1) « parti » libère le devis et masque le lien en base", async () => {
    const approuveAt = ligne()["approuveAt"];
    expect(await listees()).toEqual([ID]);
    await expect(emailDevisEnAttente(prisma, "devis-1")).resolves.toBe(true);

    await expect(trancher("parti")).resolves.toEqual({ data: { devisBrouillonId: "devis-1" } });

    await expect(emailDevisEnAttente(prisma, "devis-1")).resolves.toBe(false);
    expect(ligne()).toMatchObject({ statut: "envoye", envoyeAt: approuveAt });
    expect(journal()).toMatchObject({ status: "sent", sentAt: approuveAt, error: null });
    expect(JSON.stringify(ligne()["payload"])).not.toContain("FAUX-JETON");
    // Devis resté brouillon : pas de rechargement, le message doit rester à l'écran.
    expect(h.revalider).not.toHaveBeenCalled();
  });

  it("2) « non parti » : retour « à relire », journal annulé, rien n'est enfilé", async () => {
    await expect(trancher("non_parti")).resolves.toEqual({ data: { devisBrouillonId: null } });
    expect(ligne()).toMatchObject({ statut: "a_valider", approuveAt: null, approuveById: null });
    expect(ligne()["payload"]).toEqual({ signatureUrl: LIEN });
    expect(journal()).toMatchObject({
      status: "cancelled",
      error: "Vérifié à la main : non parti",
    });
    expect(h.add).not.toHaveBeenCalled();
    expect(h.revalider).toHaveBeenCalled();
  });

  it("3) tâche redevenue présente : refus, zéro écriture", async () => {
    h.job = { etat: "waiting" };
    await expect(trancher("non_parti")).resolves.toHaveProperty("error");
    expect(h.ecritures).toBe(0);
  });

  it("4) file injoignable : refus, zéro écriture ; la liste s'affiche quand même", async () => {
    h.connexion.status = "reconnecting";
    const r = await trancher("parti");
    expect(r).toEqual({ error: expect.stringContaining("La file d'envoi ne répond pas") });
    expect(h.ecritures).toBe(0);
    await expect(listerIssuesInconnues()).resolves.toMatchObject({
      fileInjoignable: true,
      lignes: [{ id: ID }],
    });
  });

  it("5) deux gestes opposés en même temps : un seul gagne", async () => {
    const res = await Promise.all([trancher("parti"), trancher("non_parti")]);
    expect(res.filter((r) => "data" in r)).toHaveLength(1);
    expect(h.ecritures).toBe(2);
    const paire = [ligne()["statut"], journal()["status"]];
    expect([
      ["envoye", "sent"],
      ["a_valider", "cancelled"],
    ]).toContainEqual(paire);
  });

  it("6) journal changé entre-temps (0 ligne) : la ligne n'est pas modifiée non plus", async () => {
    h.ecritureRefusee = true;
    await expect(trancher("parti")).resolves.toHaveProperty("error");
    expect(ligne()).toMatchObject({ statut: "approuve", payload: { signatureUrl: LIEN } });
    expect(h.ecritures).toBe(0);
    expect(h.trace).not.toHaveBeenCalled();
  });

  describe.each(["parti", "non_parti"] as const)("« %s »", (verdict) => {
    it.each([
      ["refusée, charge vidée", () => Object.assign(ligne(), { statut: "refuse", payload: {} })],
      ["approuvée de nouveau", () => (ligne()["approuveAt"] = new Date(Date.now() - 30 * 60_000))],
    ])(
      "6 bis) ligne %s pendant la transaction : journal revenu, ligne intacte",
      async (_nom, changer) => {
        const journalLu = { ...journal() };
        let changee: Rangee = {};
        h.apresJournal = () => {
          changer();
          changee = { ...ligne() };
        };
        await expect(trancher(verdict)).resolves.toHaveProperty("error");
        expect(journal()).toEqual(journalLu);
        expect(ligne()).toEqual(changee);
        expect(h.trace).not.toHaveBeenCalled();
      },
    );
  });

  it("7 bis) ligne effacée : refus et absente de la liste", async () => {
    ligne()["effaceLe"] = new Date();
    expect(await listees()).toEqual([]);
    await expect(trancher("parti")).resolves.toEqual({
      error: expect.stringContaining("introuvable"),
    });
    expect(h.ecritures).toBe(0);
  });

  describe.each([
    ["devis-envoi", { signatureUrl: LIEN }],
    ["visio-email-suivi", {}],
    ["piece-exemplaire-signe", {}],
    ["convention-envoi", { lienSignatureALEnvoi: {} }],
  ])("accès aux échanges : %s %j", (template, payload) => {
    beforeEach(() => Object.assign(ligne(), { template, payload }));

    it.each(["editor", "secretaire", "responsable_qualite"])(
      "11) %s : refusé, zéro écriture, zéro trace",
      async (role) => {
        h.role = role;
        for (const verdict of ["parti", "non_parti"] as const) {
          await expect(trancher(verdict)).resolves.toEqual({
            error: expect.stringContaining("réservé à la direction"),
          });
        }
        expect(h.ecritures).toBe(0);
        expect(h.trace).not.toHaveBeenCalled();
      },
    );

    it("12) admin : accepté", async () => {
      h.role = "admin";
      await expect(trancher("non_parti")).resolves.toHaveProperty("data");
      expect(ligne()["statut"]).toBe("a_valider");
    });
  });

  it.each(["facture-envoi", "convention-envoi"])(
    "13 bis) %s : le droit sur le PDF est exigé, zéro écriture",
    async (template) => {
      Object.assign(ligne(), { template, payload: {} });
      h.role = "editor";
      for (const verdict of ["parti", "non_parti"] as const) {
        await expect(trancher(verdict)).resolves.toEqual({
          error: expect.stringContaining("son PDF"),
        });
      }
      expect(h.ecritures).toBe(0);
      expect(h.trace).not.toHaveBeenCalled();
    },
  );

  it("13) gabarit non gardé : ouvert à editor", async () => {
    Object.assign(ligne(), { template: "contact-confirmed", payload: {} });
    h.role = "editor";
    await expect(trancher("non_parti")).resolves.toHaveProperty("data");
    expect(ligne()["statut"]).toBe("a_valider");
  });

  it("14) le journal de la liste est lu en une seule requête", async () => {
    const autre = "22222222-2222-4222-8222-222222222222";
    h.lignes.push({ ...ligne(), id: autre });
    h.journaux.push({ ...journal(), id: "log-2", jobId: `outbox-${autre}` });
    h.lectures = 0;
    expect(await listees()).toEqual([ID, autre]);
    // Une lecture des lignes, une du journal.
    expect(h.lectures).toBe(2);
  });

  it.each([
    ["échec franc", () => (journal()["error"] = "550 boîte inconnue")],
    ["moins de 15 minutes", () => (ligne()["approuveAt"] = new Date(Date.now() - 5 * 60_000))],
  ])("7) %s : absente de la liste et refusée par l'action", async (_nom, preparer) => {
    expect(await listees()).toEqual([ID]);
    preparer();
    expect(await listees()).toEqual([]);
    await expect(trancher("parti")).resolves.toHaveProperty("error");
    expect(h.ecritures).toBe(0);
  });

  it("8) rôle sans écriture : refus avant toute lecture", async () => {
    h.role = "lecteur";
    await expect(trancher("parti")).rejects.toThrow("forbidden");
    expect(h.lectures).toBe(0);
  });

  it("8 bis) gabarit formateur indépendant : réservé au super-admin", async () => {
    h.role = "admin";
    ligne()["template"] = "formateur-contrat-a-signer";
    await expect(trancher("parti")).resolves.toEqual({
      error: expect.stringContaining("super-admin"),
    });
    expect(h.ecritures).toBe(0);
  });

  it("9) la trace ne porte ni adresse ni lien", async () => {
    await trancher("parti");
    expect(h.trace).toHaveBeenCalledTimes(1);
    const entree = h.trace.mock.calls[0]![0] as { action: string; changes: unknown };
    expect(entree.action).toBe("email.outbox.issue_tranchee");
    expect(entree.changes).toEqual({ template: "devis-envoi", verdict: "parti" });
    expect(JSON.stringify(entree)).not.toMatch(/@|https?:|FAUX-JETON/);
  });

  it("10) après « non parti », la sonde d'envoi rend « à faire »", async () => {
    await trancher("non_parti");
    await expect(sonderEnvoiOutbox(CLE)).resolves.toBe("a_faire");
  });
});
