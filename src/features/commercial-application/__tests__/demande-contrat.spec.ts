// Le cœur du clic « Je souhaite devenir apporteur d'affaires – recevoir mon contrat » (2026-12-08).
// Signature invalide, corbeille → réponse neutre ; dossier existant → rien ; sinon UNE trace,
// UNE alerte console, UN e-mail d'alerte, et un second clic ne refait rien.

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (v: string) => `h:${v}` }));

const db = vi.hoisted(() => ({
  fiche: null as null | {
    id: string;
    deletedAt: Date | null;
    details: unknown;
    contactEmailHash: string | null;
  },
  dossier: null as unknown,
}));
const tx = vi.hoisted(() => ({
  verrou: vi.fn(async () => []),
  lire: vi.fn(),
  maj: vi.fn(async (..._a: unknown[]) => ({})),
  journal: vi.fn(async (..._a: unknown[]) => ({})),
}));
vi.mock("@/lib/prisma", () => {
  const client = {
    submission: {
      findUnique: vi.fn(async () => db.fiche),
      update: (...a: unknown[]) => tx.maj(...a),
    },
    apporteurReseau: { findFirst: vi.fn(async () => db.dossier) },
    activityLog: { create: (...a: unknown[]) => tx.journal(...a) },
    $queryRaw: (...a: unknown[]) => (tx.verrou as (...x: unknown[]) => unknown)(...a),
  };
  return {
    prisma: {
      ...client,
      $transaction: async (fn: (t: unknown) => unknown) =>
        fn({
          ...client,
          submission: {
            findUnique: (...a: unknown[]) => tx.lire(...a),
            update: (...a: unknown[]) => tx.maj(...a),
          },
        }),
    },
  };
});

const alertes = vi.hoisted(() => ({
  creer: vi.fn(async (..._a: unknown[]) => ({})),
  interne: vi.fn(async (..._a: unknown[]) => true),
}));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  creerOuDedup: (...a: unknown[]) => alertes.creer(...a),
}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({
  alerteInterne: (...a: unknown[]) => alertes.interne(...a),
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { enregistrerDemandeContrat } from "../demande-contrat";
import { lienDemandeContrat } from "../jeton-demande-contrat";

const ID = "11111111-1111-4111-8111-111111111111";
const MAINTENANT = new Date("2026-12-10T10:00:00Z");
const sig = (id = ID) => (lienDemandeContrat(id, MAINTENANT) ?? "").split("/").pop() ?? "";

beforeEach(() => {
  vi.clearAllMocks();
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
  db.fiche = {
    id: ID,
    deletedAt: null,
    details: { unifiedType: "recrutement" },
    contactEmailHash: "h:x",
  };
  db.dossier = null;
  tx.lire.mockResolvedValue({ details: { unifiedType: "recrutement" } });
});

const clic = (o: { signature?: string; id?: string } = {}) =>
  enregistrerDemandeContrat({
    submissionId: o.id ?? ID,
    signature: o.signature ?? sig(),
    maintenant: MAINTENANT,
  });

describe("réponse neutre", () => {
  it("signature invalide, expirée ou d'une autre fiche : {ok:false}, rien lu, rien écrit, aucune alerte", async () => {
    for (const signature of [
      "",
      "x.y",
      "1." + "A".repeat(43),
      sig("22222222-2222-4222-8222-222222222222"),
    ]) {
      expect(await clic({ signature })).toEqual({ ok: false });
    }
    const tard = new Date(MAINTENANT.getTime() + 61 * 86_400_000);
    expect(
      await enregistrerDemandeContrat({ submissionId: ID, signature: sig(), maintenant: tard }),
    ).toEqual({ ok: false });
    expect(tx.maj).not.toHaveBeenCalled();
    expect(alertes.creer).not.toHaveBeenCalled();
  });

  it("fiche absente ou dans la corbeille : {ok:false}", async () => {
    db.fiche = null;
    expect(await clic()).toEqual({ ok: false });
    db.fiche = { id: ID, deletedAt: new Date(), details: {}, contactEmailHash: null };
    expect(await clic()).toEqual({ ok: false });
    expect(tx.maj).not.toHaveBeenCalled();
  });

  it("identifiant mal formé : {ok:false}", async () => {
    expect(await clic({ id: "pas-un-uuid" })).toEqual({ ok: false });
  });
});

describe("dossier déjà ouvert", () => {
  it("« déjà en route » : aucune trace, aucune alerte", async () => {
    db.dossier = { id: "app-1" };
    expect(await clic()).toEqual({ ok: true, etat: "deja-en-route" });
    expect(tx.maj).not.toHaveBeenCalled();
    expect(alertes.creer).not.toHaveBeenCalled();
    expect(alertes.interne).not.toHaveBeenCalled();
  });
});

describe("premier clic", () => {
  it("écrit contratDemande, journalise, lève UNE alerte console et UN e-mail d'alerte", async () => {
    const r = await clic();
    expect(r).toEqual({ ok: true, etat: "enregistree" });
    const maj = tx.maj.mock.calls[0]![0] as {
      where: { id: string };
      data: { details: Record<string, unknown> };
    };
    expect(maj.where.id).toBe(ID);
    expect(maj.data.details["unifiedType"]).toBe("recrutement");
    expect(maj.data.details["contratDemande"]).toEqual({ le: MAINTENANT.toISOString() });
    // Journal sans donnée personnelle.
    const log = tx.journal.mock.calls[0]![0] as { data: Record<string, unknown> };
    expect(log.data).toMatchObject({
      action: "apporteur.contrat_demande",
      targetType: "submission",
      targetId: ID,
    });
    expect(JSON.stringify(log.data)).not.toContain("@");
    // Alerte console.
    expect(alertes.creer).toHaveBeenCalledTimes(1);
    expect(alertes.creer).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "apporteur_contrat_demande",
        niveau: "important",
        titre: "Un candidat demande son contrat",
        message: expect.stringContaining("Contrat à envoyer"),
        cibleType: "CandidatApporteur",
        cibleId: ID,
      }),
    );
    // E-mail d'alerte interne, jobId déterministe.
    expect(alertes.interne).toHaveBeenCalledTimes(1);
    expect(alertes.interne).toHaveBeenCalledWith(
      expect.objectContaining({
        jobId: `apporteur-contrat-demande-${ID}`,
        code: "apporteur_contrat_demande",
        cibleId: ID,
      }),
    );
  });

  it("le second clic : « déjà enregistrée », ni écriture ni alerte", async () => {
    tx.lire.mockResolvedValue({ details: { contratDemande: { le: "2026-12-09T10:00:00.000Z" } } });
    expect(await clic()).toEqual({ ok: true, etat: "deja" });
    expect(tx.maj).not.toHaveBeenCalled();
    expect(alertes.creer).not.toHaveBeenCalled();
    expect(alertes.interne).not.toHaveBeenCalled();
  });

  it("une alerte qui échoue ne fait pas échouer le clic (la trace est écrite)", async () => {
    alertes.creer.mockRejectedValueOnce(new Error("alerte"));
    alertes.interne.mockRejectedValueOnce(new Error("mail"));
    expect(await clic()).toEqual({ ok: true, etat: "enregistree" });
  });

  it("fiche qui disparaît entre-temps (corbeille dans la transaction) : {ok:false}", async () => {
    tx.lire.mockResolvedValue(null);
    expect(await clic()).toEqual({ ok: false });
    expect(tx.maj).not.toHaveBeenCalled();
  });
});

describe("fiche rangée aux Archivés", () => {
  it("le clic la ramène dans la liste, avec trace", async () => {
    tx.lire.mockResolvedValue({
      details: { unifiedType: "recrutement" },
      status: "archived",
      archivedAt: new Date("2026-12-01T00:00:00Z"),
    });
    expect(await clic()).toEqual({ ok: true, etat: "enregistree" });
    const maj = tx.maj.mock.calls[0]![0] as { data: Record<string, unknown> };
    expect(maj.data["status"]).toBe("in_progress");
    expect(maj.data["archivedAt"]).toBeNull();
    const log = tx.journal.mock.calls[0]![0] as { data: { changes: Record<string, unknown> } };
    expect(log.data.changes["sortieDesArchives"]).toBe(true);
  });
});
