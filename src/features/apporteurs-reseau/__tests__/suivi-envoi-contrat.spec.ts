/**
 * Le SUIVI d'envoi du contrat et des documents (`lireSuiviEnvoiContrat`) : lu au journal des
 * e-mails, en lecture seule. On vérifie surtout les DEUX règles qui se ressemblent et ne se
 * confondent jamais :
 *   · une relance automatique (clé d'envoi préfixée) est COMPTÉE mais n'est JAMAIS l'origine ;
 *   · le lien du dossier manuel, le « Retenu » (entityType Submission) et une clé d'envoi nulle
 *     sont des origines ; le lien de l'espace est tenu à part.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  apporteur: vi.fn(),
  lignes: vi.fn(),
  dateEnvoi: vi.fn(),
}));

// La DATE affichée vient de la règle unique (`lireContratEnvoyeLe`), testée à part.
vi.mock("../contrat-envoye-le", () => ({
  lireContratEnvoyeLeUn: (...a: unknown[]) => h.dateEnvoi(...a),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: (...a: unknown[]) => h.apporteur(...a) },
    emailLog: { findMany: (...a: unknown[]) => h.lignes(...a) },
  },
}));

// Le préfixe réel des relances, sans charger le passage quotidien (lourd).
vi.mock("../passage-quotidien", () => ({
  PREFIXE_JOB_RAPPEL_DOSSIER: "apporteur-dossier-rappel-",
}));

import { joursDuRappel, lireSuiviEnvoiContrat } from "../suivi-envoi-contrat";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const T = (s: string) => new Date(s);

type Ligne = {
  id: string;
  template: string;
  jobId: string | null;
  createdAt: Date;
  status?: string;
  sentAt?: Date | null;
  contenu?: { attachmentNames: string[] } | null;
};

// Par défaut, une ligne du journal est un envoi PARTI : `sent`, `sent_at` = `created_at`.
const ligne = (o: Partial<Ligne> & Pick<Ligne, "id" | "template" | "createdAt">): Ligne => ({
  jobId: null,
  status: "sent",
  sentAt: o.createdAt,
  ...o,
});

const dossier = (id: string, jobId: string | null, le: string): Ligne =>
  ligne({ id, template: "apporteur-dossier-lien", jobId, createdAt: T(le) });

beforeEach(() => {
  vi.clearAllMocks();
  h.apporteur.mockResolvedValue({ submissionId: null });
  h.lignes.mockResolvedValue([]);
  // La règle unique, rejouée sur les lignes lues : envois partis, hors relances et hors espace.
  h.dateEnvoi.mockImplementation(async () => {
    const dernier = h.lignes.mock.results.at(-1);
    const lues: Ligne[] = dernier ? await dernier.value : [];
    const dates = lues
      .filter(
        (l) =>
          l.template !== "apporteur-lien-espace" &&
          l.status === "sent" &&
          l.sentAt &&
          !(l.jobId ?? "").startsWith("apporteur-dossier-rappel-"),
      )
      .map((l) => (l.sentAt as Date).getTime());
    return dates.length ? new Date(Math.max(...dates)) : null;
  });
});

describe("les pièces réellement jointes, lues dans la copie de l'e-mail", () => {
  it("copie sans pièce : `pieces` vaut [] (rien n'est parti en pièce jointe)", async () => {
    h.lignes.mockResolvedValue([
      { ...dossier("origine", null, "2026-10-05T09:00:00Z"), contenu: { attachmentNames: [] } },
    ]);
    const s = await lireSuiviEnvoiContrat(ID);
    expect(s.envoiDossier?.pieces).toEqual([]);
  });

  it("copie avec pièces : leurs noms de fichier", async () => {
    h.lignes.mockResolvedValue([
      {
        ...dossier("origine", null, "2026-10-05T09:00:00Z"),
        contenu: { attachmentNames: ["Livret-apporteur-Axion-IA.pdf", "Inconnu.pdf"] },
      },
    ]);
    const s = await lireSuiviEnvoiContrat(ID);
    expect(s.envoiDossier?.pieces).toEqual(["le livret", "Inconnu.pdf"]);
  });

  it("pas de copie (e-mail en file) : `pieces` absent, on ne devine rien", async () => {
    h.lignes.mockResolvedValue([
      { ...dossier("origine", null, "2026-10-05T09:00:00Z"), contenu: null },
    ]);
    const s = await lireSuiviEnvoiContrat(ID);
    expect(s.envoiDossier).not.toHaveProperty("pieces");
  });

  it("la requête lit les noms de pièces de la copie", async () => {
    await lireSuiviEnvoiContrat(ID);
    const call = h.lignes.mock.calls[0]![0];
    expect(call.select.contenu).toEqual({ select: { attachmentNames: true } });
  });
});

describe("la date vient d'un e-mail absent des envois partis de cette fiche", () => {
  it("pas de lien « Voir l'e-mail » : emailLogId null, la date reste celle de la règle unique", async () => {
    h.lignes.mockResolvedValue([dossier("autre", null, "2026-10-05T09:00:00Z")]);
    h.dateEnvoi.mockResolvedValue(T("2026-11-20T09:00:00Z"));
    const s = await lireSuiviEnvoiContrat(ID);
    expect(s.envoiDossier).toEqual({ le: T("2026-11-20T09:00:00Z"), emailLogId: null });
  });
});

describe("joursDuRappel", () => {
  it("lit le jour dans la clé d'envoi du rappel", () => {
    expect(joursDuRappel("apporteur-dossier-rappel-A1-L1-j3")).toBe(3);
    expect(joursDuRappel("apporteur-dossier-rappel-A1-L1-j7")).toBe(7);
  });

  it("null pour tout autre envoi (lien manuel, clé nulle, suffixe étranger)", () => {
    expect(joursDuRappel("apporteur-dossier-lien-A1-1")).toBeNull();
    expect(joursDuRappel(null)).toBeNull();
    expect(joursDuRappel("apporteur-dossier-rappel-A1-L1-3")).toBeNull();
  });
});

describe("lireSuiviEnvoiContrat", () => {
  it("relances J+3 et J+7 : comptées, mais exclues de l'origine", async () => {
    h.lignes.mockResolvedValue([
      dossier("rel7", "apporteur-dossier-rappel-A1-L1-j7", "2026-10-12T09:00:00Z"),
      dossier("rel3", "apporteur-dossier-rappel-A1-L1-j3", "2026-10-08T09:00:00Z"),
    ]);
    const s = await lireSuiviEnvoiContrat(ID);
    expect(s.relances).toEqual([3, 7]);
    // Une mutation qui retire le filtre ferait d'une relance l'origine.
    expect(s.envoiDossier).toBeNull();
  });

  it("envoi du dossier à la main : c'est l'origine, pas la relance plus récente", async () => {
    h.lignes.mockResolvedValue([
      dossier("rel3", "apporteur-dossier-rappel-A1-L1-j3", "2026-10-08T09:00:00Z"),
      dossier("manuel", "apporteur-dossier-lien-A1-2", "2026-10-05T09:00:00Z"),
    ]);
    const s = await lireSuiviEnvoiContrat(ID);
    expect(s.envoiDossier).toEqual({ le: T("2026-10-05T09:00:00Z"), emailLogId: "manuel" });
    expect(s.relances).toEqual([3]);
  });

  it("clé d'envoi nulle : un envoi d'origine", async () => {
    h.lignes.mockResolvedValue([dossier("origine", null, "2026-10-05T09:00:00Z")]);
    const s = await lireSuiviEnvoiContrat(ID);
    expect(s.envoiDossier).toEqual({ le: T("2026-10-05T09:00:00Z"), emailLogId: "origine" });
  });

  it("le lien de l'espace est tenu à part, même quand le dossier est aussi parti", async () => {
    h.lignes.mockResolvedValue([
      ligne({
        id: "espace",
        template: "apporteur-lien-espace",
        jobId: "apporteur-lien-espace-A1-1",
        createdAt: T("2026-10-09T09:00:00Z"),
      }),
      dossier("dossier", "apporteur-dossier-lien-A1-1", "2026-10-05T09:00:00Z"),
    ]);
    const s = await lireSuiviEnvoiContrat(ID);
    expect(s.envoiDossier?.emailLogId).toBe("dossier");
    expect(s.envoiEspace).toEqual({ le: T("2026-10-09T09:00:00Z"), emailLogId: "espace" });
  });

  it("envoi de l'espace seul : envoiDossier reste nul", async () => {
    h.lignes.mockResolvedValue([
      ligne({
        id: "espace",
        template: "apporteur-lien-espace",
        jobId: "apporteur-lien-espace-A1-1",
        createdAt: T("2026-10-09T09:00:00Z"),
      }),
    ]);
    const s = await lireSuiviEnvoiContrat(ID);
    expect(s.envoiDossier).toBeNull();
    expect(s.envoiEspace?.emailLogId).toBe("espace");
  });

  it("« Retenu » (entityType Submission) : l'e-mail qui porte le lien est une origine", async () => {
    h.apporteur.mockResolvedValue({ submissionId: "sub-1" });
    h.lignes.mockResolvedValue([
      ligne({
        id: "retenu",
        template: "apporteur-issue-retenu",
        jobId: null,
        createdAt: T("2026-10-04T09:00:00Z"),
      }),
    ]);
    const s = await lireSuiviEnvoiContrat(ID);
    expect(s.envoiDossier).toEqual({ le: T("2026-10-04T09:00:00Z"), emailLogId: "retenu" });
    // La lecture du journal inclut bien le « Retenu » de la fiche candidat reliée.
    const call = h.lignes.mock.calls[0]![0] as { where: { OR: unknown[] } };
    expect(call.where.OR).toContainEqual({
      template: "apporteur-issue-retenu",
      entityType: "Submission",
      entityId: "sub-1",
    });
  });

  it("sans fiche candidat reliée : le « Retenu » n'est pas cherché", async () => {
    h.apporteur.mockResolvedValue({ submissionId: null });
    await lireSuiviEnvoiContrat(ID);
    const call = h.lignes.mock.calls[0]![0] as { where: { OR: unknown[] } };
    expect(call.where.OR).toHaveLength(2);
    expect(JSON.stringify(call.where.OR)).not.toContain("apporteur-issue-retenu");
  });

  it("ne lit que les lignes en attente ou envoyées, les plus récentes d'abord", async () => {
    await lireSuiviEnvoiContrat(ID);
    const call = h.lignes.mock.calls[0]![0] as {
      where: { status: unknown };
      orderBy: unknown;
      take: number;
    };
    expect(call.where.status).toEqual({ in: ["pending", "sent"] });
    expect(call.orderBy).toEqual({ createdAt: "desc" });
    expect(call.take).toBeGreaterThanOrEqual(20);
  });
});

describe("« Contrat envoyé le » : seulement ce qui est PARTI", () => {
  it("une ligne en attente n'est jamais datée : « en cours d'envoi »", async () => {
    h.lignes.mockResolvedValue([
      ligne({
        id: "p",
        template: "apporteur-dossier-lien",
        createdAt: T("2026-10-05T09:00:00Z"),
        status: "pending",
        sentAt: null,
      }),
    ]);
    const s = await lireSuiviEnvoiContrat(ID);
    expect(s.envoiDossier).toBeNull();
    expect(s.envoiDossierEnCours).toBe(true);
  });

  it("la date est `sent_at`, pas `created_at`", async () => {
    h.lignes.mockResolvedValue([
      ligne({
        id: "o",
        template: "apporteur-dossier-lien",
        createdAt: T("2026-10-05T09:00:00Z"),
        sentAt: T("2026-10-05T09:07:00Z"),
      }),
    ]);
    const s = await lireSuiviEnvoiContrat(ID);
    expect(s.envoiDossier?.le).toEqual(T("2026-10-05T09:07:00Z"));
    expect(s.envoiDossier?.emailLogId).toBe("o");
  });
});
