/* eslint-disable @typescript-eslint/no-explicit-any -- doubles de base en mémoire */
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Demande de Kbis automatique + relance J+7 (#39, PR 4).
 *
 * Le vrai `envoyer()` est utilisé ; seul l'enfilage (`enqueueEmail`) est remplacé par un double qui
 * pose une ligne `EmailLog` comme le fait le vrai (adresse du destinataire, gabarit, `jobId`,
 * `entityType`). La fiche console relit ensuite ce même journal avec la vraie
 * `lireHistoriqueEmailsApporteur` : c'est la preuve que chaque e-mail auto s'y trouve.
 *
 * Aucune adresse réelle : domaine `.test` (RFC 2606).
 */
type Ligne = Record<string, any>;
const bd = vi.hoisted(() => ({
  apporteurs: [] as Ligne[],
  pieces: [] as Ligne[],
  logs: [] as Ligne[],
  retraits: new Set<string>(),
  registre: { ok: false, raison: "indisponible" } as Ligne,
  registreAppels: 0,
  transactions: 0,
  avantEcriture: undefined as undefined | (() => void),
  seq: 0,
  maintenant: new Date("2026-12-03T10:00:00Z"),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) =>
    typeof v === "string" && v.startsWith("enc:v1:") ? v.slice("enc:v1:".length) : v,
}));
vi.mock("../jeton", () => ({
  urlDossier: (id: string) => `https://secret.test/apporteur/dossier/${id}/JETON-SECRET`,
}));
vi.mock("../siret-apporteur", () => ({ siretDe: async () => null }));
vi.mock("../annuaire", () => ({
  lireRegistre: async () => {
    bd.registreAppels += 1;
    return bd.registre;
  },
}));
vi.mock("@/server/email/envoi-monde", async (importOriginal) => ({
  ...(await importOriginal<any>()),
  retirerEnvoiEchoue: async () => {},
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: async (
    template: string,
    to: string,
    _locale: string,
    payload: Record<string, unknown>,
    o: { jobId?: string; entityType?: string; entityId?: string },
  ) => {
    if (o.jobId && bd.logs.some((l) => l.jobId === o.jobId && l.status !== "failed")) {
      return { enqueued: false };
    }
    bd.seq += 1;
    bd.logs.push({
      id: `log-${bd.seq}`,
      template,
      recipient: to,
      jobId: o.jobId,
      entityType: o.entityType ?? null,
      entityId: o.entityId ?? null,
      status: "pending",
      createdAt: new Date(bd.maintenant.getTime()),
      sentAt: null,
      dueAt: null,
      error: null,
      bounceType: null,
      payload,
      // Le contenu rendu par le worker : l'objet réel du gabarit.
      contenu: {
        subject:
          payload.relance === 1
            ? "Petit rappel : votre Kbis"
            : "Votre dossier : un Kbis et on repart",
        attachmentNames: [],
      },
    });
    return { enqueued: true };
  },
}));
vi.mock("@/lib/prisma", () => {
  const prisma: Record<string, any> = {
    apporteurReseauRetrait: {
      findUnique: async ({ where }: any) =>
        bd.retraits.has(where.apporteurId) ? { retireAt: new Date() } : null,
    },
    apporteurReseau: {
      findMany: async ({ where }: any) =>
        bd.apporteurs.filter(
          (a) => where.statut.in.includes(a.statut) && !a.refuseAt && !a.resilieAt,
        ),
      findUnique: async ({ where }: any) =>
        bd.apporteurs.find((a) => a.id === where.id) ??
        bd.apporteurs.find((a) => a.submissionId === where.submissionId) ??
        null,
      update: async ({ where, data }: any) => {
        const a = bd.apporteurs.find((x) => x.id === where.id)!;
        Object.assign(a, data);
        return a;
      },
      updateMany: async ({ where, data }: any) => {
        bd.avantEcriture?.();
        const a = bd.apporteurs.find((x) => x.id === where.id);
        if (!a || (where.majAt && a.majAt.getTime() !== where.majAt.getTime())) return { count: 0 };
        Object.assign(a, data);
        return { count: 1 };
      },
    },
    submission: { findUnique: async () => null },
    pieceApporteur: {
      count: async ({ where }: any) =>
        bd.pieces.filter(
          (p) =>
            p.apporteurId === where.apporteurId && p.type === where.type && p.remplaceeAt === null,
        ).length,
    },
    emailLog: {
      count: async ({ where }: any) =>
        bd.logs.filter((l) => l.jobId === where.jobId && l.status !== "failed").length,
      findFirst: async ({ where }: any) =>
        bd.logs.find((l) => l.jobId === where.jobId && l.status !== "failed") ?? null,
      findMany: async ({ where, take }: any) =>
        bd.logs
          .filter((l) => where.recipient.in.includes(String(l.recipient).toLowerCase()))
          .filter((l) => !where.template.notIn.includes(l.template))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, take),
    },
  };
  // La transaction passe le même double (lecture + écriture sur la même base en mémoire).
  prisma.$transaction = async (f: (tx: unknown) => unknown) => {
    bd.transactions += 1;
    return f(prisma);
  };
  return { prisma };
});

import { lireHistoriqueEmailsApporteur } from "../requetes-console";
import {
  PLAFOND_KBIS_AUTO,
  PLAFOND_LECTURES_REGISTRE,
  jobIdKbis,
  jobIdKbisRelance,
  passerKbisAuto,
} from "../kbis-auto";

const J = 86_400_000;
const T0 = new Date("2026-12-03T10:00:00Z");

const dossier = (id: string, extra: Ligne = {}): Ligne => ({
  id,
  statut: "a_verifier",
  prenom: "enc:v1:Camille",
  nom: "enc:v1:Durand",
  email: `enc:v1:${id}@exemple.test`,
  siren: "123456789",
  siret: null,
  majAt: new Date("2026-12-02T09:00:00Z"),
  versionLien: 1,
  refuseAt: null,
  resilieAt: null,
  submissionId: null,
  creeAt: new Date("2026-11-01T10:00:00Z"),
  declarations: {
    _registre_indisponible: "2026-12-02T09:00:00.000Z",
    _registre_raison: "indisponible",
  },
  ...extra,
});

const passer = (t: Date) => {
  bd.maintenant = t;
  return passerKbisAuto(t);
};

describe("passerKbisAuto", () => {
  beforeEach(() => {
    bd.apporteurs = [dossier("app-1")];
    bd.pieces = [];
    bd.logs = [];
    bd.retraits = new Set();
    bd.registre = { ok: false, raison: "indisponible" };
    bd.registreAppels = 0;
    bd.transactions = 0;
    bd.avantEcriture = undefined;
    bd.seq = 0;
    process.env.APPORTEURS_KBIS_AUTO = "true";
  });

  it("interrupteur éteint (absent) → rien lu, rien envoyé", async () => {
    delete process.env.APPORTEURS_KBIS_AUTO;
    const b = await passer(T0);
    expect(b.suspendu).toBe(true);
    expect(bd.logs).toHaveLength(0);
    expect(bd.registreAppels).toBe(0);
    process.env.APPORTEURS_KBIS_AUTO = "TRUE";
    expect((await passer(T0)).suspendu).toBe(true);
  });

  it("SIREN introuvable au registre → écarté, aucun e-mail (un Kbis ne suffit pas)", async () => {
    bd.registre = { ok: false, raison: "introuvable" };
    const b = await passer(T0);
    expect(b.demandes).toBe(0);
    expect(bd.logs).toHaveLength(0);
  });

  it("deux passages = UNE seule demande, au bon gabarit, avec repli compatible", async () => {
    const a = await passer(T0);
    const b = await passer(new Date(T0.getTime() + 3_600_000));
    expect(a.demandes).toBe(1);
    expect(b.demandes).toBe(0);
    expect(bd.logs).toHaveLength(1);
    const l = bd.logs[0]!;
    expect(l.template).toBe("apporteur-kbis-a-deposer");
    expect(l.jobId).toBe(jobIdKbis("app-1"));
    expect(l.recipient).toBe("app-1@exemple.test");
    expect(l.payload.gabaritRepli).toBe("apporteur-dossier-a-completer");
    expect(l.payload.piecesARetransmettre).toHaveLength(1);
  });

  it("e-mail groupé pièces + Kbis déjà parti (_kbis_demande_at) → aucun envoi automatique, aucune lecture du registre", async () => {
    bd.apporteurs = [
      dossier("app-1", {
        declarations: {
          _registre_indisponible: "2026-12-02T09:00:00.000Z",
          _registre_raison: "indisponible",
          _kbis_demande_at: "2026-12-03T08:00:00.000Z",
        },
      }),
    ];
    const b = await passer(T0);
    expect(b.demandes).toBe(0);
    expect(bd.logs).toHaveLength(0);
    expect(bd.registreAppels).toBe(0);
  });

  it("relance à J+7 une seule fois, jamais à J+14", async () => {
    await passer(T0);
    await passer(new Date(T0.getTime() + 6 * J));
    expect(bd.logs).toHaveLength(1);
    const r = await passer(new Date(T0.getTime() + 7 * J));
    expect(r.relances).toBe(1);
    expect(bd.logs).toHaveLength(2);
    expect(bd.logs[1]!.jobId).toBe(jobIdKbisRelance("app-1"));
    expect(bd.logs[1]!.payload.relance).toBe(1);
    const apres = await passer(new Date(T0.getTime() + 14 * J));
    expect(apres.relances).toBe(0);
    expect(bd.logs).toHaveLength(2);
  });

  it("registre revenu OK → rien envoyé et marqueur retiré", async () => {
    bd.registre = {
      ok: true,
      entreprise: { siren: "123456789", active: true, francaise: true, naf: "6202A" },
    };
    const b = await passer(T0);
    expect(b.registreRevenu).toBe(1);
    expect(bd.logs).toHaveLength(0);
    expect(bd.apporteurs[0]!.declarations).toEqual({});
  });

  it("registre revenu mais admission refusée → rien envoyé non plus", async () => {
    bd.registre = {
      ok: true,
      entreprise: { siren: "123456789", active: false, francaise: true, naf: null },
    };
    await passer(T0);
    expect(bd.logs).toHaveLength(0);
  });

  it.each(["introuvable", "siren_invalide"])(
    "registre « %s » → écarté, aucun envoi (un Kbis n'y change rien)",
    async (raison) => {
      bd.registre = { ok: false, raison };
      const b = await passer(T0);
      expect(b.ecartes).toBe(1);
      expect(b.demandes).toBe(0);
      expect(bd.logs).toHaveLength(0);
    },
  );

  it("marqueur « introuvable » + registre en panne à ce passage → aucun e-mail", async () => {
    bd.apporteurs = [
      dossier("app-1", {
        declarations: {
          _registre_indisponible: "2026-12-02T09:00:00.000Z",
          _registre_raison: "introuvable",
        },
      }),
    ];
    bd.registre = { ok: false, raison: "indisponible" };
    const b = await passer(T0);
    expect(b.demandes).toBe(0);
    expect(b.ecartes).toBe(1);
    expect(bd.logs).toHaveLength(0);
  });

  it("marqueur « indisponible » + registre indisponible → un e-mail", async () => {
    const b = await passer(T0);
    expect(b.demandes).toBe(1);
    expect(bd.logs).toHaveLength(1);
  });

  it("ancien marqueur sans raison → traité comme indisponible", async () => {
    bd.apporteurs = [
      dossier("app-1", { declarations: { _registre_indisponible: "2026-12-02T09:00:00.000Z" } }),
    ];
    const b = await passer(T0);
    expect(b.demandes).toBe(1);
  });

  it("ordre : les « introuvable » passent en dernier sous le plafond", async () => {
    const introuvable = {
      _registre_indisponible: "2026-12-02T09:00:00.000Z",
      _registre_raison: "introuvable",
    };
    bd.apporteurs = [
      ...Array.from({ length: 5 }, (_, i) => dossier(`intro-${i}`, { declarations: introuvable })),
      ...Array.from({ length: PLAFOND_KBIS_AUTO }, (_, i) => dossier(`vrai-${i}`)),
    ];
    const b = await passer(T0);
    expect(b.demandes).toBe(PLAFOND_KBIS_AUTO);
    expect(bd.logs.every((l) => String(l.entityId).startsWith("vrai-"))).toBe(true);
    expect(bd.registreAppels).toBe(PLAFOND_KBIS_AUTO);
  });

  it("pas de relance à J+7 si la demande a rebondi", async () => {
    await passer(T0);
    bd.logs[0]!.bounceType = "hard";
    const r = await passer(new Date(T0.getTime() + 7 * J));
    expect(r.relances).toBe(0);
    expect(bd.logs).toHaveLength(1);
  });

  it("plafond de lectures du registre : 50 par passage, même sans aucun envoi", async () => {
    bd.registre = { ok: false, raison: "introuvable" };
    bd.apporteurs = Array.from({ length: PLAFOND_LECTURES_REGISTRE + 9 }, (_, i) =>
      dossier(`app-${i}`),
    );
    const b = await passer(T0);
    expect(bd.registreAppels).toBe(PLAFOND_LECTURES_REGISTRE);
    expect(b.lectures).toBe(PLAFOND_LECTURES_REGISTRE);
    expect(bd.logs).toHaveLength(0);
  });

  it("retirerMarqueur : transaction, et une saisie concurrente n'est pas écrasée", async () => {
    bd.registre = {
      ok: true,
      entreprise: { siren: "123456789", active: true, francaise: true, naf: "6202A" },
    };
    await passer(T0);
    expect(bd.transactions).toBe(1);
    expect(bd.apporteurs[0]!.declarations).toEqual({});

    // Saisie concurrente : la fiche change entre la lecture et l'écriture → rien n'est écrit.
    bd.apporteurs = [dossier("app-2")];
    bd.avantEcriture = () => {
      bd.apporteurs[0]!.majAt = new Date("2026-12-03T09:59:00Z");
      bd.apporteurs[0]!.declarations = { saisie: "concurrente", _registre_indisponible: "x" };
    };
    await passer(T0);
    expect(bd.apporteurs[0]!.declarations).toEqual({
      saisie: "concurrente",
      _registre_indisponible: "x",
    });
  });

  it("Kbis déjà déposé → rien (et pas même de lecture du registre)", async () => {
    bd.pieces = [{ apporteurId: "app-1", type: "immatriculation", remplaceeAt: null }];
    const b = await passer(T0);
    expect(b.ecartes).toBe(1);
    expect(bd.logs).toHaveLength(0);
    expect(bd.registreAppels).toBe(0);
  });

  it.each([
    ["retirée du réseau", () => bd.retraits.add("app-1")],
    ["refusée", () => Object.assign(bd.apporteurs[0]!, { statut: "refuse", refuseAt: new Date() })],
    ["signée", () => Object.assign(bd.apporteurs[0]!, { statut: "signe" })],
    [
      "résiliée",
      () => Object.assign(bd.apporteurs[0]!, { statut: "resilie", resilieAt: new Date() }),
    ],
  ])("fiche %s → rien", async (_n, preparer) => {
    preparer();
    await passer(T0);
    expect(bd.logs).toHaveLength(0);
  });

  it("sans marqueur → rien", async () => {
    bd.apporteurs = [dossier("app-1", { declarations: {} })];
    expect((await passer(T0)).examines).toBe(0);
  });

  it("rattrapage : a_verifier ancien servi, en cours marqué depuis plus de 60 jours non", async () => {
    const vieux = { _registre_indisponible: new Date(T0.getTime() - 90 * J).toISOString() };
    bd.apporteurs = [
      dossier("verif", { declarations: vieux }),
      dossier("cours", { statut: "dossier_en_cours", declarations: vieux }),
      dossier("recent", { statut: "a_completer" }),
    ];
    await passer(T0);
    expect(bd.logs.map((l) => l.entityId).sort()).toEqual(["recent", "verif"]);
  });

  it("plafond par passage : 50 dossiers, le reste attend", async () => {
    bd.apporteurs = Array.from({ length: PLAFOND_KBIS_AUTO + 7 }, (_, i) => dossier(`app-${i}`));
    const b = await passer(T0);
    expect(b.demandes).toBe(PLAFOND_KBIS_AUTO);
    const suite = await passer(new Date(T0.getTime() + 3_600_000));
    expect(suite.demandes).toBe(7);
  });

  it("🔑 HISTORIQUE : la demande ET la relance apparaissent dans la fiche (objet réel, date)", async () => {
    await passer(T0);
    await passer(new Date(T0.getTime() + 7 * J));
    const histo = await lireHistoriqueEmailsApporteur("app-1", "app-1@exemple.test");
    expect(histo.map((e) => e.template)).toEqual([
      "apporteur-kbis-a-deposer",
      "apporteur-kbis-a-deposer",
    ]);
    expect(histo.map((e) => e.objet).sort()).toEqual([
      "Petit rappel : votre Kbis",
      "Votre dossier : un Kbis et on repart",
    ]);
    expect(histo.every((e) => e.destinataire === "app-1@exemple.test")).toBe(true);
    expect(histo[0]!.date.getTime()).toBeGreaterThan(histo[1]!.date.getTime());
  });
});
