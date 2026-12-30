// @vitest-environment node
/**
 * Fichiers qui partent ensuite par e-mail (document joint aux apporteurs, document
 * d'intervention, document de console, questionnaire) : contrôlés avant d'être enregistrés ou
 * publiés. Vrai client antivirus, antivirus simulé sur un port local.
 */
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { FauxClamd, type EtatSimule } from "@/server/careers/__tests__/faux-clamd";

const m = vi.hoisted(() => ({
  journal: vi.fn(async (_a: { data: { action: string } }) => ({})),
  envoyer: vi.fn(async (_kind: string) => true),
  silences: new Set<string>(),
  depot: vi.fn(),
  version: vi.fn(),
  majVersion: vi.fn(),
  docConsole: vi.fn(),
  docSociete: vi.fn(),
  auth: vi.fn(),
  transaction: vi.fn(),
  notifier: vi.fn(async () => ({ enqueued: 0 })),
  lireR2: vi.fn(),
  questionnaire: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => undefined,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("@/server/documents-organisme/documents-organisme", () => ({
  archivageDocumentsOrganismeActif: vi.fn(async () => false),
  verrouillerVersionDocument: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    activityLog: { create: m.journal },
    documentAnnexeVersion: { findMany: vi.fn(async () => []) },
    documentEnvoyeVersion: { findMany: vi.fn(async () => []) },
    interventionDocumentVersion: { findUnique: m.version, updateMany: m.majVersion },
    consoleDocument: { findUnique: m.docConsole, findFirst: vi.fn(), create: m.docConsole },
    societeDocument: { findUnique: m.docSociete, findFirst: vi.fn(), create: m.docSociete },
    $transaction: m.transaction,
  },
}));
vi.mock("@/server/securite/alertes", () => ({ actives: () => true, envoyer: m.envoyer }));
vi.mock("@/server/securite/compteurs", () => ({
  ajouter: vi.fn(async () => 1),
  poserUneFois: vi.fn(async (cle: string) => !m.silences.has(cle) && !!m.silences.add(cle)),
  prendre: vi.fn(async () => 0),
  raccourcir: vi.fn(),
  seuilAtteint: vi.fn(async () => false),
}));
vi.mock("@/lib/r2-storage", () => ({
  isR2Configured: () => true,
  enteteObjetR2: async (cle: string) =>
    cle.startsWith("interventions/") ? { taille: 10, etag: "e" } : null,
  getObjectBufferR2: vi.fn(async () => null),
  uploadToR2: vi.fn(),
  fluxObjetGeneralR2: m.lireR2,
  getSignedUploadUrlR2: vi.fn(),
  deleteFromR2: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/annexes-versions", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/annexes-versions")>()),
  versionCourante: vi.fn(async () => null),
  deposerVersionAnnexe: m.depot,
}));
vi.mock("@/features/apporteurs-reseau/signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/server/actions/intervention-documents/_guards", () => ({
  requireAdminWrite: vi.fn(),
  requireAdminPublish: vi.fn(async () => ({ userId: "u1", email: "", role: "admin" })),
}));
vi.mock("@/server/intervention-documents/notifications", () => ({ notifyNewVersion: m.notifier }));
vi.mock("@/server/intervention-documents/activity-log", () => ({
  logActivity: async (a: { action: string }) => m.journal({ data: a }),
}));
vi.mock("@/features/dossier-client/acces", async (original) => ({
  ...(await original<object>()),
  exigerAccesEchanges: vi.fn(async () => ({ userId: "u1", role: "super_admin" })),
}));
vi.mock("@/features/questionnaire-preaudit/serveur", () => ({
  clore: vi.fn(),
  deposerQuestionnaire: m.questionnaire,
  deposerQuestionnaireClient: vi.fn(),
  lireDeLaRencontre: vi.fn(),
  lireDuClientSansRendezVous: vi.fn(),
  marquerLu: vi.fn(),
}));

const clamd = new FauxClamd();
const dossier = mkdtempSync(join(tmpdir(), "documents-envoyes-"));
const PDF = Buffer.from("%PDF-1.7 contenu d'essai");
const ID = "11111111-1111-4111-8111-111111111111";

let annexes: typeof import("@/features/apporteurs-reseau/documents-annexes-console");
let publication: typeof import("@/server/actions/intervention-documents/documents.actions");
let console_: typeof import("@/server/console-documents/storage");
let questionnaire: typeof import("@/features/questionnaire-preaudit/actions");

beforeAll(async () => {
  await clamd.demarrer();
  vi.stubEnv("CLAMAV_HOST", "127.0.0.1");
  vi.stubEnv("CLAMAV_PORT", String(clamd.port));
  vi.stubEnv("CONSOLE_DOCS_PATH", dossier);
  annexes = await import("@/features/apporteurs-reseau/documents-annexes-console");
  publication = await import("@/server/actions/intervention-documents/documents.actions");
  console_ = await import("@/server/console-documents/storage");
  questionnaire = await import("@/features/questionnaire-preaudit/actions");
}, 60_000);

afterAll(async () => {
  await clamd.arreter();
  vi.unstubAllEnvs();
  rmSync(dossier, { recursive: true, force: true });
});

beforeEach(async () => {
  vi.clearAllMocks();
  m.silences.clear();
  await clamd.passer("sain");
  clamd.recus = [];
  vi.stubEnv("CV_ANTIVIRUS_OUVERTURE", "true");
  m.depot.mockResolvedValue({ dejaDeposee: false });
  m.auth.mockResolvedValue({ user: { id: "u1", role: "super_admin" } });
  m.majVersion.mockResolvedValue({ count: 1 });
  m.transaction.mockResolvedValue(true);
  m.docSociete.mockResolvedValue({ type: "kbis", storagePath: "x", hashSha256: "h" });
  m.version.mockResolvedValue({
    id: ID,
    documentId: "d",
    version: 2,
    statut: "brouillon",
    sourceKey: "interventions/source.pptx",
    pdfKey: "interventions/fige.pdf",
    sourceSizeBytes: 10,
    pdfSizeBytes: 10,
    document: { currentVersionId: null },
  });
  m.lireR2.mockImplementation(async () =>
    (async function* () {
      yield PDF;
    })(),
  );
  m.questionnaire.mockResolvedValue({ ancienLienMort: false, emailsRejetes: 0 });
});

const remplacer = () =>
  annexes.remplacerDocumentAnnexe({
    documentId: "guide-demarrage",
    contenu: PDF,
    type: "application/pdf",
    nomFichier: "guide.pdf",
    deposePar: "console:u1",
  });
const publier = () => publication.publishVersionAction({ versionId: ID });
const marques = () =>
  m.journal.mock.calls.filter((c) => c[0].data.action === "securite.fichier.non_controle");
const messages = () => m.envoyer.mock.calls.filter((c) => c[0].includes("sans contrôle"));

async function deposerQuestionnaireHtml(): Promise<string> {
  const fd = new FormData();
  fd.set("rencontreId", ID);
  const fichier = new File(["<html></html>"], "q.html");
  fd.set("fichier", fichier);
  await expect(questionnaire.deposerQuestionnaireAction(fd)).rejects.toThrow("REDIRECT:");
  return decodeURIComponent((m.redirect.mock.calls.at(-1)?.[0] as string).replace(/\+/g, " "));
}

describe("fichier refusé par l'antivirus", () => {
  beforeEach(() => clamd.passer("infecte"));

  it("document joint aux apporteurs : rien n'est enregistré", async () => {
    const r = await remplacer();
    expect(r.ok).toBe(false);
    expect(r.message).toContain("antivirus a refusé");
    expect(m.depot).not.toHaveBeenCalled();
  });

  it("document d'intervention : pas publié, fichiers détachés, aucun e-mail", async () => {
    const r = await publier();
    expect(r.ok).toBe(false);
    expect(r.error).toContain("antivirus a refusé");
    expect(m.transaction).not.toHaveBeenCalled();
    expect(m.notifier).not.toHaveBeenCalled();
    expect(m.majVersion).toHaveBeenCalledWith({
      where: expect.objectContaining({ id: ID, statut: "brouillon" }),
      data: { sourceKey: null, sourceFormat: null, pdfKey: null },
    });
  });

  it("document de console : rien n'est écrit", async () => {
    const avant = readdirSync(dossier).length;
    await expect(console_.storeConsoleDoc(PDF, "a.pdf")).rejects.toThrow("antivirus a refusé");
    expect(readdirSync(dossier)).toHaveLength(avant);
  });

  const formulaire = (champs: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(champs)) fd.set(k, v);
    fd.set("file", new File([new Uint8Array(PDF)], "a.pdf", { type: "application/pdf" }));
    return fd;
  };

  it("ajout d'un document en console : refus lisible, aucune ligne", async () => {
    const actions = await import("@/server/actions/console-documents/documents.actions");
    const r = await actions.uploadConsoleDocAction(
      formulaire({ section: "autres", title: "Essai" }),
    );
    expect(r).toEqual({ ok: false, error: expect.stringContaining("antivirus a refusé") });
    expect(m.docConsole).not.toHaveBeenCalled();
  });

  it("remplacement d'un document en console : refus lisible, aucune ligne", async () => {
    const d = await import("@/server/documents-organisme/documents-organisme");
    vi.mocked(d.archivageDocumentsOrganismeActif).mockResolvedValueOnce(true);
    m.docConsole.mockResolvedValueOnce({ section: "autres", title: "Essai", sortOrder: 1 });
    const actions = await import("@/server/actions/console-documents/documents.actions");
    const r = await actions.remplacerConsoleDocAction(formulaire({ id: ID }));
    expect(r).toEqual({ ok: false, error: expect.stringContaining("antivirus a refusé") });
    expect(m.transaction).not.toHaveBeenCalled();
    expect(m.docConsole).toHaveBeenCalledTimes(1);
  });

  it("import d'une pièce société : refus lisible, aucune ligne", async () => {
    const actions = await import("@/server/actions/societe-documents/documents.actions");
    const { SOCIETE_DOC_TYPES } = await import("@/server/societe-documents/rubriques");
    const r = await actions.importerSocieteDocAction(
      formulaire({ type: SOCIETE_DOC_TYPES[0]!.key, titre: "Essai" }),
    );
    expect(r).toEqual({ ok: false, error: expect.stringContaining("antivirus a refusé") });
    expect(m.docSociete).not.toHaveBeenCalled();
  });

  it("questionnaire : pas enregistré", async () => {
    expect(await deposerQuestionnaireHtml()).toContain("antivirus a refusé");
    expect(m.questionnaire).not.toHaveBeenCalled();
  });
});

describe.each(["absent", "illisible"] as EtatSimule[])("antivirus muet (%s)", (etat) => {
  beforeEach(() => clamd.passer(etat));

  it("document joint : accepté, marqué, équipe prévenue", async () => {
    const r = await remplacer();
    expect(r.ok).toBe(true);
    expect(r.message).toContain("sans contrôle");
    expect(m.depot).toHaveBeenCalledTimes(1);
    expect(marques()).toHaveLength(1);
    expect(messages()).toHaveLength(1);
  });

  it("document d'intervention : publié, marqué, équipe prévenue", async () => {
    const r = await publier();
    expect(r.ok).toBe(true);
    expect(r.avertissement).toContain("sans contrôle");
    expect(m.transaction).toHaveBeenCalledTimes(1);
    expect(marques()).toHaveLength(1);
    expect(messages()).toHaveLength(1);
  });

  it("document de console : enregistré, marqué", async () => {
    await expect(console_.storeConsoleDoc(PDF, "a.pdf")).resolves.toHaveProperty("storagePath");
    expect(marques()).toHaveLength(1);
  });

  it("questionnaire : enregistré, marqué", async () => {
    expect(await deposerQuestionnaireHtml()).toContain("sans contrôle");
    expect(m.questionnaire).toHaveBeenCalledTimes(1);
    expect(marques()).toHaveLength(1);
  });
});

it("fichier d'intervention illisible au stockage : publié comme non contrôlé", async () => {
  m.lireR2.mockRejectedValue(new Error("stockage"));
  const r = await publier();
  expect(r.ok).toBe(true);
  expect(r.avertissement).toContain("sans contrôle");
});

describe("document d'intervention", () => {
  it("antivirus figé : les deux fichiers attendus ensemble, sous la coupure du relais", async () => {
    await clamd.passer("lent");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      let fini = false;
      const p = publier().then((r) => ((fini = true), r));
      for (let i = 0; i < 60 && !fini; i++) {
        await vi.advanceTimersByTimeAsync(1_000);
        await new Promise((r) => setImmediate(r));
      }
      expect(fini).toBe(true);
      expect((await p).avertissement).toContain("sans réponse");
    } finally {
      vi.useRealTimers();
    }
  });

  it("fichier trop gros : message exact, un seul message à l'équipe, marque posée", async () => {
    await clamd.passer("coupe");
    const r = await publier();
    expect(r.avertissement).toContain("trop gros");
    expect(r.avertissement).not.toContain("sans réponse");
    expect(marques()).toHaveLength(1);
    await vi.waitFor(() => expect(m.envoyer).toHaveBeenCalled());
    await new Promise((res) => setTimeout(res, 50));
    expect(m.envoyer).toHaveBeenCalledTimes(1);
  });
});

it("fichier sain : publié sans réserve ni marque, les deux fichiers analysés", async () => {
  expect(await publier()).toEqual({ ok: true, version: 2 });
  expect(clamd.recus).toEqual([PDF, PDF]);
  expect(marques()).toHaveLength(0);
});

it("interrupteur éteint : rien n'est relu ni refusé", async () => {
  vi.stubEnv("CV_ANTIVIRUS_OUVERTURE", "");
  await clamd.passer("infecte");
  expect(await publier()).toEqual({ ok: true, version: 2 });
  expect(m.lireR2).not.toHaveBeenCalled();
  expect((await remplacer()).ok).toBe(true);
  await expect(console_.storeConsoleDoc(PDF, "a.pdf")).resolves.toHaveProperty("storagePath");
  expect(await deposerQuestionnaireHtml()).toContain("Testez-le");
  expect(marques()).toHaveLength(0);
});
