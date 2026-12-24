// Le passage des rappels J+3 / J+5 de l'e-mail « après notre échange » (2026-12-08).

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/lib/rgpd-erase", () => ({ ERASED_PLACEHOLDER: "[effacé]" }));

const db = vi.hoisted(() => ({
  journal: [] as Array<Record<string, unknown>>,
  fiches: [] as Array<Record<string, unknown>>,
  dossiers: [] as Array<Record<string, unknown>>,
  dejaEnvoye: new Set<string>(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: { findMany: vi.fn(async () => db.journal) },
    submission: { findMany: vi.fn(async () => db.fiches) },
    apporteurReseau: { findMany: vi.fn(async () => db.dossiers) },
  },
}));
vi.mock("@/features/apporteurs-reseau/commissions", () => ({
  dejaEnvoye: vi.fn(async (id: string) => db.dejaEnvoye.has(id)),
}));
const verdict = vi.hoisted(() => ({ v: { retenu: false } as Record<string, unknown> }));
vi.mock("@/server/email/verdict-envoi", () => ({
  verdictAvantEnvoi: vi.fn(async () => verdict.v),
}));
const interdit = vi.hoisted(() => ({ v: { interdit: false } }));
vi.mock("@/server/calendly/emails-bloques", () => ({
  lireInterdiction: vi.fn(async () => interdit.v),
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

import { passerRelancesApresEchange } from "../relances-apres-echange";

const ID = "11111111-1111-4111-8111-111111111111";
const T0 = new Date("2026-12-01T10:00:00Z");
const apres = (jours: number) => new Date(T0.getTime() + jours * 86_400_000);

const detailsApporteur = { unifiedType: "recrutement", subType: "candidature-commerciale" };
function fiche(sur: Record<string, unknown> = {}) {
  return {
    id: ID,
    locale: "fr",
    contactName: "Camille Martin",
    contactEmail: "camille@exemple.fr",
    contactEmailHash: "h:camille",
    status: "new",
    archivedAt: null,
    deletedAt: null,
    details: { ...detailsApporteur },
    ...sur,
  };
}
const envoi = (sur: Record<string, unknown> = {}) => ({
  id: "log-1",
  entityId: ID,
  sentAt: T0,
  jobId: `apporteur-apres-echange-h-camille`,
  bounceType: null,
  ...sur,
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
  db.journal = [envoi()];
  db.fiches = [fiche()];
  db.dossiers = [];
  db.dejaEnvoye = new Set();
  verdict.v = { retenu: false };
  interdit.v = { interdit: false };
  enqueue.retour = { enqueued: true };
});

describe("quand ça part", () => {
  it("rien avant J+3", async () => {
    const r = await passerRelancesApresEchange(apres(2));
    expect(enqueue.appel).not.toHaveBeenCalled();
    expect(r.envoyees).toEqual({ j3: 0, j5: 0 });
  });

  it("J+3 : le rappel 1, SANS pièce jointe, avec un lien signé et un job déterministe", async () => {
    const r = await passerRelancesApresEchange(apres(3));
    expect(r.envoyees).toEqual({ j3: 1, j5: 0 });
    const [gabarit, dest, locale, payload, opts] = enqueue.appel.mock.calls[0]!;
    expect(gabarit).toBe("apporteur-apres-echange");
    expect(dest).toBe("camille@exemple.fr");
    expect(locale).toBe("fr");
    expect(payload).toMatchObject({ contactName: "Camille Martin", rappel: 1 });
    expect(String(payload.demandeUrl)).toContain(`/apporteur/dossier/demande-contrat/${ID}/`);
    expect(payload.piecesJointes).toBeUndefined();
    expect(opts.attachments).toBeUndefined();
    expect(opts).toMatchObject({ entityType: "Submission", entityId: ID });
    expect(opts.jobId).toBe("apporteur-apres-echange-rappel-h-camille-log-1-j3");
  });

  it("retire un éventuel job échoué du même rappel avant de ré-ajouter", async () => {
    await passerRelancesApresEchange(apres(3));
    expect(enqueue.retire).toHaveBeenCalledWith(enqueue.appel.mock.calls[0]![4].jobId);
  });

  it("J+5 : le rappel 2 ; J+3 raté : seul le 2 part", async () => {
    await passerRelancesApresEchange(apres(5));
    expect(enqueue.appel.mock.calls[0]![3]).toMatchObject({ rappel: 2 });
    expect(enqueue.appel.mock.calls[0]![4].jobId).toMatch(/-j5$/);
    expect(enqueue.appel).toHaveBeenCalledTimes(1);
  });

  it("un rappel par étape : un job déjà parti n'est pas reposé", async () => {
    db.dejaEnvoye.add("apporteur-apres-echange-rappel-h-camille-log-1-j3");
    await passerRelancesApresEchange(apres(4));
    expect(enqueue.appel).not.toHaveBeenCalled();
  });

  it("l'horloge n'est jamais relancée par un rappel : seul le premier envoi compte", async () => {
    // Le journal ne rend que les envois d'origine (les rappels sont écartés par leur préfixe de job) ;
    // un rappel envoyé à J+3 ne décale pas J+5.
    db.journal = [envoi()];
    await passerRelancesApresEchange(apres(5));
    expect(enqueue.appel.mock.calls[0]![4].jobId).toContain("-log-1-");
  });

  it("à J+10 et au-delà : plus rien", async () => {
    await passerRelancesApresEchange(apres(10));
    await passerRelancesApresEchange(apres(30));
    expect(enqueue.appel).not.toHaveBeenCalled();
  });

  it("partent même si la fiche est « non retenu » ou « sans suite »", async () => {
    db.fiches = [
      fiche({
        details: {
          ...detailsApporteur,
          sansSuiteAt: "2026-12-02T00:00:00.000Z",
          decision: "non_retenu",
        },
      }),
    ];
    await passerRelancesApresEchange(apres(3));
    expect(enqueue.appel).toHaveBeenCalledTimes(1);
  });

  it("deux fiches de la même personne : un seul rappel (le dernier envoi)", async () => {
    db.journal = [envoi({ id: "log-2", sentAt: apres(1) }), envoi({ id: "log-1" })];
    await passerRelancesApresEchange(apres(4.5));
    // Origine = le plus récent (J+1) → J+3.5 : rappel 1 ; un seul envoi pour la personne.
    expect(enqueue.appel).toHaveBeenCalledTimes(1);
    expect(enqueue.appel.mock.calls[0]![4].jobId).toContain("-log-2-");
  });
});

describe("quand ça s'arrête", () => {
  const MOTIFS: Array<[string, () => void]> = [
    [
      "contrat demandé",
      () =>
        (db.fiches = [
          fiche({
            details: { ...detailsApporteur, contratDemande: { le: apres(1).toISOString() } },
          }),
        ]),
    ],
    [
      "dossier ouvert",
      () => (db.dossiers = [{ id: "app-1", submissionId: ID, emailHash: "h:camille" }]),
    ],
    ["corbeille", () => (db.fiches = [fiche({ deletedAt: apres(1) })])],
    [
      "archivée après l'envoi",
      () => (db.fiches = [fiche({ status: "archived", archivedAt: apres(1) })]),
    ],
    ["rebond", () => (verdict.v = { retenu: true, motif: "rebond_dur", depuis: null })],
    ["rebond du journal", () => (db.journal = [envoi({ bounceType: "hard" })])],
    ["opposition", () => (verdict.v = { retenu: true, motif: "oppose", depuis: null })],
    ["adresse interdite", () => (interdit.v = { interdit: true })],
    ["fiche effacée", () => (db.fiches = [fiche({ contactName: "[effacé]" })])],
    ["adresse effacée", () => (db.fiches = [fiche({ contactEmail: "x@erased.local" })])],
    ["fiche disparue", () => (db.fiches = [])],
  ];
  for (const [nom, poser] of MOTIFS) {
    it(nom, async () => {
      poser();
      await passerRelancesApresEchange(apres(3));
      expect(enqueue.appel, nom).not.toHaveBeenCalled();
    });
  }

  it("archivée AVANT l'envoi : on relance quand même", async () => {
    db.fiches = [fiche({ status: "archived", archivedAt: apres(-2) })];
    await passerRelancesApresEchange(apres(3));
    expect(enqueue.appel).toHaveBeenCalledTimes(1);
  });

  it("sans secret en production : aucun lien, aucun envoi", async () => {
    const env = process.env["NODE_ENV"];
    (process.env as Record<string, string | undefined>)["NODE_ENV"] = "production";
    delete process.env["AUTH_SECRET"];
    try {
      await passerRelancesApresEchange(apres(3));
      expect(enqueue.appel).not.toHaveBeenCalled();
    } finally {
      (process.env as Record<string, string | undefined>)["NODE_ENV"] = env;
    }
  });
});

describe("compte rendu", () => {
  it("les écartés sont comptés par motif, jamais par personne", async () => {
    verdict.v = { retenu: true, motif: "oppose", depuis: null };
    const r = await passerRelancesApresEchange(apres(3));
    expect(r.ecartees["oppose"]).toBe(1);
    expect(JSON.stringify(r)).not.toContain("camille");
  });

  it("file en panne ou adresse retenue à l'enfilage : compté, pas d'exception", async () => {
    enqueue.retour = { enqueued: false };
    const r = await passerRelancesApresEchange(apres(3));
    expect(r.envoyees).toEqual({ j3: 0, j5: 0 });
    expect(r.ecartees["non-enfile"]).toBe(1);
  });
});

describe("le rappel sait si le premier e-mail portait des pièces (D26)", () => {
  it.each([
    [{ attachmentNames: ["fiche.pdf"] }, false],
    [{ attachmentNames: [] }, true],
    [null, true],
  ])("copie %o → premierSansPieces %s", async (contenu, attendu) => {
    db.journal = [envoi({ contenu })];
    await passerRelancesApresEchange(apres(3));
    expect(enqueue.appel.mock.calls[0]![3]).toMatchObject({ premierSansPieces: attendu });
  });
});
