// Le moteur de l'e-mail « après notre échange » (2026-12-08) : ce que l'aperçu montre est ce qui
// part, et toutes les raisons de ne RIEN envoyer.

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/rgpd-erase", () => ({ ERASED_PLACEHOLDER: "[effacé]" }));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (v: string) => (v ? `h:${v.toLowerCase()}` : null),
}));

const db = vi.hoisted(() => ({
  fiche: null as Record<string, unknown> | null,
  dossier: null as unknown,
  echangePasse: { id: "evt" } as unknown,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { findUnique: vi.fn(async () => db.fiche) },
    apporteurReseau: { findFirst: vi.fn(async () => db.dossier) },
    calendlyEvent: { findFirst: vi.fn(async () => db.echangePasse) },
  },
}));

const envoiIssue = vi.hoisted(() => ({
  lignes: vi.fn(async (f: { id: string }) => [f.id, "autre-ligne"]),
  dernier: vi.fn(async (): Promise<Date | null> => null),
}));
vi.mock("@/features/admin-rendezvous/issue-apporteur-envoi", () => ({
  lignesDeLaPersonne: (...a: unknown[]) => envoiIssue.lignes(...(a as [{ id: string }])),
  dernierEnvoiIssue: (...a: unknown[]) => envoiIssue.dernier(...(a as [])),
}));

const verdict = vi.hoisted(() => ({
  v: { retenu: false } as { retenu: boolean; motif?: string; depuis?: Date | null },
}));
vi.mock("@/server/email/verdict-envoi", () => ({
  verdictAvantEnvoi: vi.fn(async () => verdict.v),
}));
const interdit = vi.hoisted(() => ({ v: { interdit: false } as { interdit: boolean } }));
vi.mock("@/server/calendly/emails-bloques", () => ({
  lireInterdiction: vi.fn(async () => interdit.v),
}));

const PIECES_PAR_DEFAUT = vi.hoisted(() => ({
  attachments: [
    {
      filename: "a.pdf",
      r2Key: "documents-apporteurs/generes/a-0123456789ab.pdf",
      contentType: "application/pdf",
      facultative: true as const,
    },
  ],
  ids: ["rejoindre-le-reseau", "fiche-commissions"],
  manques: [] as string[],
}));
const pieces = vi.hoisted(() => ({
  retour: {
    attachments: [
      {
        filename: "a.pdf",
        r2Key: "documents-apporteurs/generes/a-0123456789ab.pdf",
        contentType: "application/pdf",
        facultative: true,
      },
    ],
    ids: ["rejoindre-le-reseau", "fiche-commissions"],
    manques: [] as string[],
  },
  appel: vi.fn(),
}));
vi.mock("../apres-echange-pieces", () => ({
  piecesApresEchange: vi.fn(async (o: unknown) => {
    pieces.appel(o);
    return pieces.retour;
  }),
}));

const enqueue = vi.hoisted(() => ({
  retour: { enqueued: true } as Record<string, unknown>,
  appel: vi.fn(),
  retire: vi.fn(),
}));
vi.mock("@/server/queue/queues", () => ({
  retirerJobEmailEchoue: vi.fn(async (...a: unknown[]) => {
    enqueue.retire(...a);
    return true;
  }),
  enqueueEmail: vi.fn(async (...a: unknown[]) => {
    enqueue.appel(...a);
    return enqueue.retour;
  }),
}));

import {
  preparerApresEchange,
  envoyerApresEchange,
  MOT_PERSONNEL_MAX_APRES_ECHANGE,
} from "../apres-echange";

const DETAILS_APPORTEUR = { unifiedType: "recrutement", subType: "candidature-commerciale" };
const ID = "11111111-1111-4111-8111-111111111111";
const MAINTENANT = new Date("2026-12-10T10:00:00Z");

function ficheApporteur(sur: Record<string, unknown> = {}) {
  return {
    id: ID,
    locale: "fr",
    contactName: "Camille Martin",
    contactEmail: "camille@exemple.fr",
    contactEmailHash: "h:camille@exemple.fr",
    status: "new",
    archivedAt: null,
    deletedAt: null,
    details: { ...DETAILS_APPORTEUR, ...(sur["details"] as object | undefined) },
    ...sur,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  pieces.retour = { ...PIECES_PAR_DEFAUT, manques: [] };
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
  db.fiche = ficheApporteur();
  db.dossier = null;
  db.echangePasse = { id: "evt" };
  envoiIssue.dernier.mockResolvedValue(null);
  verdict.v = { retenu: false };
  interdit.v = { interdit: false };
  enqueue.retour = { enqueued: true };
});

const prep = (o: Partial<Parameters<typeof preparerApresEchange>[0]> = {}) =>
  preparerApresEchange({ submissionId: ID, pourEnvoi: false, maintenant: MAINTENANT, ...o });

describe("preparerApresEchange — les refus", () => {
  it("fiche absente ou dans la corbeille", async () => {
    db.fiche = null;
    expect(await prep()).toMatchObject({ ok: false });
    db.fiche = ficheApporteur({ deletedAt: new Date() });
    expect(await prep()).toMatchObject({ ok: false });
  });

  it("fiche effacée ou adresse illisible", async () => {
    db.fiche = ficheApporteur({ contactName: "[effacé]" });
    expect(await prep()).toMatchObject({ ok: false, message: expect.stringContaining("effacée") });
    db.fiche = ficheApporteur({ contactEmail: "x@erased.local" });
    expect(await prep()).toMatchObject({ ok: false });
  });

  it("ce n'est pas un candidat apporteur", async () => {
    db.fiche = ficheApporteur({ details: { unifiedType: "contact", subType: "general" } });
    expect(await prep()).toMatchObject({ ok: false });
  });

  it("fiche archivée : désarchivez-la d'abord", async () => {
    db.fiche = ficheApporteur({ status: "archived" });
    const r = await prep();
    expect(r).toMatchObject({
      ok: false,
      message: expect.stringContaining("Fiche archivée : désarchivez-la d'abord"),
    });
    db.fiche = ficheApporteur({ archivedAt: new Date() });
    expect(await prep()).toMatchObject({ ok: false });
  });

  it("dossier apporteur déjà ouvert ou contrat déjà parti : rien à envoyer", async () => {
    db.dossier = { id: "app-1" };
    expect(await prep()).toEqual({
      ok: false,
      message: "Le contrat est déjà parti ou le dossier est ouvert : rien à envoyer.",
    });
  });

  it("contrat déjà demandé par le candidat", async () => {
    db.fiche = ficheApporteur({
      details: { ...DETAILS_APPORTEUR, contratDemande: { le: "2026-12-09T10:00:00.000Z" } },
    });
    const r = await prep();
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("Contrat à envoyer") });
  });

  it("déjà envoyé : « Déjà envoyé le JJ/MM »", async () => {
    envoiIssue.dernier.mockResolvedValue(new Date("2026-12-08T09:00:00Z"));
    const r = await prep();
    expect(r).toMatchObject({
      ok: false,
      message: expect.stringContaining("Déjà envoyé le 08/12"),
    });
  });

  it("opposition, rebond ou mise à l'écart : rien ne part", async () => {
    for (const motif of ["oppose", "rebond_dur", "ecarte_effacement"]) {
      verdict.v = { retenu: true, motif, depuis: null };
      expect(await prep(), motif).toMatchObject({ ok: false });
    }
  });

  it("adresse interdite", async () => {
    interdit.v = { interdit: true };
    expect(await prep()).toMatchObject({ ok: false });
  });
});

describe("preparerApresEchange — ce qui part", () => {
  it("l'e-mail : gabarit, destinataire, charge (lien signé, pièces réellement jointes, mot personnel)", async () => {
    const r = await prep({ motPersonnel: "  Ravi de notre échange.  " });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.envoi.gabarit).toBe("apporteur-apres-echange");
    expect(r.envoi.destinataire).toBe("camille@exemple.fr");
    expect(r.envoi.payload["contactName"]).toBe("Camille Martin");
    expect(String(r.envoi.payload["demandeUrl"])).toContain(
      `/apporteur/dossier/demande-contrat/${ID}/`,
    );
    expect(r.envoi.payload["piecesJointes"]).toEqual(["rejoindre-le-reseau", "fiche-commissions"]);
    expect(r.envoi.payload["motPersonnel"]).toBe("Ravi de notre échange.");
    expect(r.envoi.attachments).toEqual(pieces.retour.attachments);
    // L'aperçu et l'envoi n'ont pas la même charge d'effets : seul l'envoi dépose sur R2.
    expect(pieces.appel).toHaveBeenCalledWith(expect.objectContaining({ pourEnvoi: false }));
    await prep({ pourEnvoi: true });
    expect(pieces.appel).toHaveBeenLastCalledWith(expect.objectContaining({ pourEnvoi: true }));
  });

  it("le mot personnel est borné", async () => {
    const r = await prep({ motPersonnel: "x".repeat(MOT_PERSONNEL_MAX_APRES_ECHANGE + 50) });
    if (!r.ok) throw new Error("attendu ok");
    expect(String(r.envoi.payload["motPersonnel"]).length).toBe(MOT_PERSONNEL_MAX_APRES_ECHANGE);
  });

  it("aucune pièce n'est promise quand rien n'est joint (e-mail quand même prêt)", async () => {
    pieces.retour = { attachments: [], ids: [], manques: ["la fiche Loi IA"] };
    const r = await prep();
    if (!r.ok) throw new Error("attendu ok");
    expect(r.envoi.payload["piecesJointes"]).toEqual([]);
    expect(r.manques).toEqual(["la fiche Loi IA"]);
  });

  it("aucun échange passé : avertissement non bloquant", async () => {
    db.echangePasse = null;
    const r = await prep();
    if (!r.ok) throw new Error("attendu ok");
    expect(r.avertissement).toContain("Aucun échange passé");
  });

  it("sans secret en production, le lien n'existe pas : refus net, rien ne part", async () => {
    const env = process.env["NODE_ENV"];
    (process.env as Record<string, string | undefined>)["NODE_ENV"] = "production";
    delete process.env["AUTH_SECRET"];
    try {
      expect(await prep()).toMatchObject({ ok: false });
    } finally {
      (process.env as Record<string, string | undefined>)["NODE_ENV"] = env;
    }
  });
});

describe("envoyerApresEchange", () => {
  async function prete() {
    const r = await prep({ pourEnvoi: true });
    if (!r.ok) throw new Error("attendu ok");
    return r;
  }

  it("met l'e-mail en file avec un identifiant de job déterministe, sans « : »", async () => {
    const r = await envoyerApresEchange(await prete());
    expect(r).toEqual({ statut: "envoye" });
    const [gabarit, dest, locale, payload, opts] = enqueue.appel.mock.calls[0]!;
    expect(gabarit).toBe("apporteur-apres-echange");
    expect(dest).toBe("camille@exemple.fr");
    expect(locale).toBe("fr");
    expect(payload).toMatchObject({ piecesJointes: ["rejoindre-le-reseau", "fiche-commissions"] });
    expect(opts).toMatchObject({
      entityType: "Submission",
      entityId: ID,
      attachments: pieces.retour.attachments,
    });
    expect(opts.jobId).toBe("apporteur-apres-echange-h-camille@exemple.fr");
    expect(opts.jobId).not.toContain(":");
  });

  it("deux envois de suite posent le même job : BullMQ ignore le second", async () => {
    await envoyerApresEchange(await prete());
    await envoyerApresEchange(await prete());
    expect(enqueue.appel.mock.calls[0]![4].jobId).toBe(enqueue.appel.mock.calls[1]![4].jobId);
  });

  it("retire un éventuel job échoué du même identifiant AVANT de ré-ajouter", async () => {
    enqueue.retire.mockClear();
    await envoyerApresEchange(await prete());
    expect(enqueue.retire).toHaveBeenCalledWith(enqueue.appel.mock.calls.at(-1)![4].jobId);
  });

  it("en validation, retenu, file indisponible", async () => {
    enqueue.retour = { enqueued: false, garePourValidation: true };
    expect(await envoyerApresEchange(await prete())).toEqual({ statut: "en-validation" });
    enqueue.retour = { enqueued: false, retenu: true };
    expect(await envoyerApresEchange(await prete())).toEqual({ statut: "retenu" });
    enqueue.retour = { enqueued: false };
    expect(await envoyerApresEchange(await prete())).toEqual({ statut: "file-indisponible" });
    enqueue.appel.mockImplementationOnce(() => {
      throw new Error("redis");
    });
    expect(await envoyerApresEchange(await prete())).toEqual({ statut: "file-indisponible" });
  });
});
