// @vitest-environment node
/**
 * « E-mails envoyés » : un rôle sans la rubrique « Apporteurs d'affaires » ne reçoit ni adresse,
 * ni objet, ni corps d'un e-mail envoyé à un candidat apporteur ou à un apporteur. La ligne reste
 * comptée. Vraies règles de droit ; la base et la file sont simulées.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { hashEmailForLookup } from "@/lib/security/email-hash";

const CANDIDAT = "candidat@example.invalid";
const APPORTEUR = "apporteur@example.invalid";
const ANCIENNE = "ancienne@example.invalid";
const CLIENT = "client@example.invalid";
const FICHE_CANDIDAT = "11111111-1111-4111-8111-111111111111";
const INTERNE = "interne@example.invalid";
const DETAILS = { unifiedType: "recrutement", subType: "candidature-commerciale" };

const d = vi.hoisted(() => ({
  role: "editor",
  journal: [] as Record<string, unknown>[],
  panneReconnaissance: false,
  reponses: [] as Record<string, unknown>[],
  comptees: vi.fn(),
  update: vi.fn(async () => ({ count: 1 })),
  retry: vi.fn(),
}));

type Where = Record<string, unknown> | undefined;

/** Juste ce qu'il faut de `where` pour le périmètre : `AND`, `OR`, `NOT`, `notIn`, `startsWith`. */
function repond(l: Record<string, unknown>, where: Where): boolean {
  return Object.entries(where ?? {}).every(([cle, v]) => {
    if (cle === "createdAt" || cle === "failedAt") return true;
    if (cle === "AND") return (v as Where[]).every((w) => repond(l, w));
    if (cle === "OR") return (v as Where[]).some((w) => repond(l, w));
    if (cle === "NOT") return !repond(l, v as Where);
    if (v === null || typeof v !== "object") return l[cle] === v;
    const f = v as { contains?: string; notIn?: unknown[]; startsWith?: string; not?: unknown };
    if (f.contains !== undefined) return String(l[cle]).includes(f.contains);
    if (f.notIn !== undefined) return !f.notIn.includes(l[cle]);
    if (f.startsWith !== undefined) return String(l[cle] ?? "").startsWith(f.startsWith);
    if ("not" in f) return l[cle] !== f.not;
    return true;
  });
}

vi.mock("@/lib/prisma", () => {
  const trouver = async (a: { where?: Where; skip?: number; take?: number }) =>
    d.journal.filter((l) => repond(l, a.where)).slice(a.skip ?? 0, (a.skip ?? 0) + (a.take ?? 1e6));
  const emailLog = {
    findMany: trouver,
    findFirst: async () => null,
    findUnique: async (a: { where: { id: string } }) =>
      d.journal.find((l) => l.id === a.where.id) ?? null,
    count: async (a: { where?: Where }) => d.journal.filter((l) => repond(l, a.where)).length,
    groupBy: async (a: { by: string[]; where?: Where }) => {
      const groupes = new Map<string, Record<string, unknown> & { _count: { _all: number } }>();
      for (const l of d.journal.filter((x) => repond(x, a.where))) {
        const valeurs = Object.fromEntries(a.by.map((c) => [c, l[c]]));
        const cle = JSON.stringify(valeurs);
        const g = groupes.get(cle) ?? { ...valeurs, _count: { _all: 0 } };
        g._count._all += 1;
        groupes.set(cle, g);
      }
      return [...groupes.values()];
    },
    updateMany: d.update,
  };
  return {
    prisma: {
      emailLog,
      $transaction: async (cb: (tx: unknown) => unknown) =>
        cb({ emailLog, $queryRaw: async () => [{ locked: true }] }),
      apporteurReseau: {
        findMany: async () => {
          if (d.panneReconnaissance) throw new Error("base illisible");
          return [{ emailHash: hashEmailForLookup(APPORTEUR) }];
        },
      },
      apporteurChangementEmail: {
        findMany: async () => [
          { ancienEmailHash: hashEmailForLookup(ANCIENNE), nouvelEmailHash: null },
        ],
      },
      submission: {
        findMany: async () => [
          {
            id: FICHE_CANDIDAT,
            contactEmail: "enc:v1:xx",
            contactEmailHash: hashEmailForLookup(CANDIDAT),
            details: DETAILS,
          },
          {
            id: "s2",
            contactEmail: "enc:v1:yy",
            contactEmailHash: hashEmailForLookup(CLIENT),
            details: {},
          },
        ],
      },
      emailLogContent: {
        findUnique: async () => ({ subject: "Objet", html: "<p>Corps</p>", text: "Corps" }),
      },
      submissionReply: {
        findUnique: async (a: { where: { id: string } }) =>
          d.reponses.find((r) => r.id === a.where.id) ?? null,
        findMany: async () => d.reponses,
        count: async (a: unknown) => {
          d.comptees(a);
          return d.reponses.length;
        },
      },
      jobApplicationReply: { findMany: async () => [], count: async () => 0 },
      trainingSession: { findUnique: async () => null },
    },
  };
});
vi.mock("@/features/admin-emails/rattachement-client", () => ({
  clientsDesLignes: async () => new Map(),
  clientFiltre: async () => null,
  idsLiesAuClient: async () => [],
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: "u1", role: d.role }),
  logQualiopiActivity: async () => {},
}));
vi.mock("@/server/email/suppression", () => ({
  verdictAvantEnvoi: async () => ({ retenu: false }),
}));
vi.mock("@/server/queue/queues", () => ({
  emailsQueue: { getJob: async () => ({ getState: async () => "failed", retry: d.retry }) },
}));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/lib/refonte/apercu", () => ({ lireApercu: async () => false }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { chargerEmails, resumerEchecsRenvoyables, type FiltresEmails } from "../query";
import { renvoyerEchecsEnLotAction, renvoyerEmailAction } from "../actions";
import { lireReponseManuelle, listerReponsesManuelles } from "../reponses-manuelles";
import { SOURCES_LECTURE } from "@/server/email/lecture-plein-ecran";

const ligne = (n: number, recipient: string, plus: Record<string, unknown> = {}) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  template: "contact-confirmed",
  recipient,
  status: "failed",
  attempts: 1,
  error: `550 refus pour ${recipient}`,
  entityType: null,
  entityId: null,
  providerMessageId: null,
  sentAt: null,
  failedAt: new Date(),
  dueAt: null,
  createdAt: new Date(),
  jobId: `j${n}`,
  marketing: false,
  bounceType: null,
  bounceReason: null,
  contenu: { subject: `Objet pour ${recipient}` },
  ...plus,
});

const FILTRES: FiltresEmails = {
  jours: 30,
  statut: null,
  gabarit: null,
  destinataire: null,
  sessionId: null,
  page: 1,
};

const FERMES = ["editor", "reader", "inconnu"];
const OUVERTS = ["super_admin", "admin", "responsable_qualite", "secretaire"];

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@db.example:5432/x");
  d.role = "editor";
  d.panneReconnaissance = false;
  d.journal = [
    ligne(1, CANDIDAT),
    ligne(2, APPORTEUR),
    ligne(3, ANCIENNE),
    ligne(4, "autre@example.invalid", { template: "apporteur-lien-espace" }),
    ligne(5, CLIENT),
  ];
});

const texte = (x: unknown) => JSON.stringify(x);
const SECRETS = [CANDIDAT, APPORTEUR, ANCIENNE, "autre@example.invalid"];

describe.each(FERMES)("rôle %s : sans la rubrique", (role) => {
  it("journal : lignes comptées, sans adresse, objet, motif ni job", async () => {
    const r = await chargerEmails(FILTRES, role);
    expect(r.total).toBe(5);
    expect(r.parStatut.echecs).toBe(5);
    expect(r.lignes.filter((l) => l.protege)).toHaveLength(4);
    for (const s of SECRETS) expect(texte(r)).not.toContain(s);
    expect(r.lignes.find((l) => !l.protege)?.recipient).toBe(CLIENT);
  });

  it("recherche par destinataire : une ligne protégée ne répond pas, totaux compris", async () => {
    for (const s of [...SECRETS, "candidat", "apporteur"]) {
      const r = await chargerEmails({ ...FILTRES, destinataire: s }, role);
      expect([r.total, r.lignes.length, r.gabarits.length, r.parStatut.echecs]).toEqual([
        0, 0, 0, 0,
      ]);
    }
    const tous = await chargerEmails({ ...FILTRES, destinataire: "example" }, role);
    expect([tous.total, tous.pages, tous.parStatut.echecs]).toEqual([1, 1, 1]);
  });

  it("recherche : la pagination se calcule après l'exclusion", async () => {
    d.journal = [
      ...Array.from({ length: 60 }, (_, i) => ligne(i + 10, CANDIDAT)),
      ...Array.from({ length: 51 }, (_, i) => ligne(i + 100, CLIENT)),
    ];
    const r = await chargerEmails({ ...FILTRES, destinataire: "example", page: 2 }, role);
    expect([r.total, r.pages, r.lignes.length]).toEqual([51, 2, 1]);
  });

  it("bandeau des échecs : ne compte et ne nomme que le reste", async () => {
    const r = await resumerEchecsRenvoyables(role);
    expect([r.total, r.destinatairesDistincts]).toEqual([1, 1]);
    for (const s of [...SECRETS, CLIENT]) expect(texte(r.motif)).not.toContain(s);
  });

  it("reconnaissance en panne : tout est masqué", async () => {
    d.panneReconnaissance = true;
    const r = await chargerEmails(FILTRES, role);
    expect(r.lignes.every((l) => l.protege && l.recipient === "")).toBe(true);
  });
});

describe.each(OUVERTS)("rôle %s : rien ne change", (role) => {
  it("journal, recherche et bandeau complets", async () => {
    const r = await chargerEmails(FILTRES, role);
    expect(r.lignes.map((l) => l.recipient)).toContain(CANDIDAT);
    expect(r.lignes.some((l) => l.protege)).toBe(false);
    expect((await chargerEmails({ ...FILTRES, destinataire: "candidat" }, role)).total).toBe(1);
    expect((await resumerEchecsRenvoyables(role)).total).toBe(5);
  });
});

describe("renvoi par le rédacteur", () => {
  it("à l'unité : refusé pour un candidat ou un apporteur, sans écriture", async () => {
    for (const l of d.journal.slice(0, 4)) {
      const r = await renvoyerEmailAction({ id: l.id as string });
      expect(r).toEqual({ ok: false, error: "Cet e-mail ne se renvoie pas avec votre rôle." });
    }
    expect(d.update).not.toHaveBeenCalled();
    expect(d.retry).not.toHaveBeenCalled();
  });

  it("en lot : seuls les autres repartent", async () => {
    const r = await renvoyerEchecsEnLotAction({
      confirmation: "oui",
      attendus: 1,
      jusquA: new Date().toISOString(),
    });
    expect(r).toMatchObject({ ok: true, renvoyes: 1, destinataires: 1 });
    expect(d.retry).toHaveBeenCalledTimes(1);
  });

  it("en lot par un administrateur : tout repart", async () => {
    d.role = "admin";
    const r = await renvoyerEchecsEnLotAction({
      confirmation: "oui",
      attendus: 5,
      jusquA: new Date().toISOString(),
    });
    expect(r).toMatchObject({ ok: true, renvoyes: 5 });
  });
});

describe("réponses écrites à la main", () => {
  const reponse = (id: string, toEmail: string, details: object) => ({
    id,
    submissionId: `s-${id}`,
    subject: `Objet pour ${toEmail}`,
    toEmail,
    deliveryStatus: "sent",
    repliedAt: new Date(),
    repliedByName: "Équipe",
    submission: { details },
  });
  beforeEach(() => {
    d.reponses = [
      reponse("a", "sans-fiche@example.invalid", DETAILS),
      reponse("b", APPORTEUR, {}),
      reponse("c", CLIENT, {}),
    ];
  });

  it.each(["editor", "reader"])("%s : comptées, sans adresse ni objet", async (role) => {
    const r = await listerReponsesManuelles({}, role);
    expect(r.total).toBe(3);
    expect(texte(r)).not.toContain("sans-fiche@");
    expect(texte(r)).not.toContain(APPORTEUR);
    expect(texte(r)).toContain(CLIENT);
  });

  it("rédacteur : l'adresse complète d'un candidat ne se cherche pas", async () => {
    const r = await listerReponsesManuelles({ recherche: CANDIDAT }, "editor");
    expect([r.total, r.lignes.length]).toEqual([0, 0]);
    expect(d.comptees).not.toHaveBeenCalled();
  });

  it("administrateur : tout est lisible", async () => {
    expect(texte(await listerReponsesManuelles({}, "admin"))).toContain("sans-fiche@");
  });
});

describe.each(["editor", "reader"])("%s : chaque protection a son test", (role) => {
  const lire = (l: Record<string, unknown> | undefined) =>
    SOURCES_LECTURE["envoye"]!.charger(l?.["id"] as string, { role });

  it("plein écran d'un e-mail ordinaire envoyé à un candidat : refus", async () => {
    expect(await lire(d.journal[0]!)).toMatchObject({ ok: false, statut: 403 });
    expect(await lire(d.journal[4]!)).toMatchObject({ ok: true });
  });

  it("réponse écrite à la main à un candidat : illisible ; l'administrateur la lit", async () => {
    const id = "reponse0000000000000000a";
    d.reponses = [
      {
        id,
        submissionId: FICHE_CANDIDAT,
        repliedAt: new Date(),
        repliedByName: "Équipe",
        toEmail: CANDIDAT,
        subject: "Objet",
        bodyHtml: "<p>Corps</p>",
        bodyText: "Corps",
        deliveryStatus: "sent",
        sentAt: null,
        failedAt: null,
        errorMsg: null,
        internalNote: null,
        submission: { ficheClientId: null, details: DETAILS },
      },
    ];
    expect(await lireReponseManuelle("demande", id, role)).toBeNull();
    expect(await lireReponseManuelle("demande", id, "admin")).toMatchObject({ id });
  });

  it("adresse inconnue, rattachée à la fiche d'un candidat : masquée", async () => {
    d.journal = [
      ligne(1, "inconnue@example.invalid", {
        entityType: "Submission",
        entityId: FICHE_CANDIDAT,
      }),
    ];
    const r = await chargerEmails(FILTRES, role);
    expect(r.lignes.map((l) => l.protege)).toEqual([true]);
    expect(texte(r)).not.toContain("inconnue@");
  });

  it.each([
    ["récapitulatif de candidature", { template: "candidature-commercial-recap" }],
    ["accusé d'une démarche", { template: "lead-apporteur-recu" }],
    ["prise de contact avec une entreprise", { template: "entreprise-prise-de-contact-apporteur" }],
    [
      "copie interne d'un message",
      { template: "alerte-demande-client", entityType: "Submission", entityId: "autre-fiche" },
    ],
    ["accusé d'une candidature sans rattachement", { template: "candidature-recue" }],
    ["rappel d'entretien", { template: "candidature-entretien-rappel" }],
    ["information du vivier", { template: "vivier-information" }],
    ["rattachement à un candidat", { entityType: "CandidatApporteur", entityId: "x" }],
    ["rattachement à une commission", { entityType: "CommissionApporteur", entityId: "x" }],
    ["rattachement à une présentation", { entityType: "PresentationEntreprise", entityId: "x" }],
    ["rattachement à une candidature", { entityType: "JobApplication", entityId: "x" }],
  ])("%s : masqué, introuvable, non renvoyable", async (_nom, plus) => {
    d.role = role;
    d.journal = [
      ligne(1, INTERNE, { ...plus, contenu: { subject: "Prénom Nom" } }),
      ligne(2, INTERNE),
      ligne(3, CLIENT, { template: "alerte-demande-client" }),
    ];
    const r = await chargerEmails(FILTRES, role);
    expect(r.lignes.map((l) => Boolean(l.protege))).toEqual([true, false, false]);
    expect(texte(r)).not.toContain("Prénom Nom");
    expect(await lire(d.journal[0]!)).toMatchObject({ ok: false, statut: 403 });
    expect(await renvoyerEmailAction({ id: d.journal[0]!.id as string })).toMatchObject({
      ok: false,
    });
    expect(d.retry).not.toHaveBeenCalled();
    // La recherche de l'adresse interne garde les lignes ordinaires, et elles seules.
    const trouve = await chargerEmails({ ...FILTRES, destinataire: "interne" }, role);
    expect([trouve.total, trouve.lignes[0]?.id]).toEqual([1, d.journal[1]!.id]);
  });
});

describe.each(OUVERTS)("rôle %s : les rattachements restent lisibles", (role) => {
  it("candidature et commission : adresse, objet et corps", async () => {
    d.journal = [
      ligne(1, INTERNE, { entityType: "JobApplication", entityId: "x" }),
      ligne(2, INTERNE, { entityType: "CommissionApporteur", entityId: "x" }),
    ];
    const r = await chargerEmails({ ...FILTRES, destinataire: "interne" }, role);
    expect([r.total, r.lignes.map((l) => l.recipient)]).toEqual([2, [INTERNE, INTERNE]]);
    expect(
      await SOURCES_LECTURE["envoye"]!.charger(d.journal[0]!["id"] as string, { role }),
    ).toMatchObject({ ok: true });
  });
});
