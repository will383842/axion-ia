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
  contenu?: { attachmentNames: string[] } | null;
};

const ligne = (o: Partial<Ligne> & Pick<Ligne, "id" | "template" | "createdAt">): Ligne => ({
  jobId: null,
  ...o,
});

const dossier = (id: string, jobId: string | null, le: string): Ligne =>
  ligne({ id, template: "apporteur-dossier-lien", jobId, createdAt: T(le) });

beforeEach(() => {
  vi.clearAllMocks();
  h.apporteur.mockResolvedValue({ submissionId: null });
  h.lignes.mockResolvedValue([]);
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
