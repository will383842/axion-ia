// @vitest-environment node
/**
 * Contrôle des fichiers reçus : dépôt, ouverture dans la console, publication.
 * Vrai disque, vrai client antivirus, antivirus simulé sur un port local.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { FauxClamd, type EtatSimule } from "./faux-clamd";

const m = vi.hoisted(() => ({
  apres: [] as Array<() => Promise<void>>,
  signaler: vi.fn(async (_v: { issue: string }, _origine?: unknown): Promise<void> => undefined),
  auth: vi.fn(),
  candidature: vi.fn(),
  submission: vi.fn(),
  avis: { findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  avisCollab: { findUnique: vi.fn(), updateMany: vi.fn() },
  journal: vi.fn(async (_a: { data: { action: string; changes?: unknown } }) => ({})),
  publierPhoto: vi.fn(async (_b: Buffer, _id: string) => "/photo-publique.webp"),
}));

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (f: () => Promise<void>) => void m.apres.push(f),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: vi.fn() }));
vi.mock("@/server/securite/alertes-fichiers", () => ({ signalerVerdict: m.signaler }));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    jobApplication: { findUnique: m.candidature },
    submission: { findUnique: m.submission },
    customerReview: m.avis,
    collaboratorReview: m.avisCollab,
    activityLog: { create: m.journal },
  },
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/lib/commercial-application/est-apporteur", () => ({ estApporteur: () => true }));
vi.mock("@/lib/commercial-application/cv-candidat", () => ({
  lireCvCandidat: (d: { chemin: string }) => ({
    fichier: { storagePath: d.chemin, nomOriginal: "cv.pdf" },
  }),
}));
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: vi.fn() }));
vi.mock("@/server/reviews/photo-storage", () => ({
  storeReviewPhotoPublic: m.publierPhoto,
  deleteReviewPhotoPublic: vi.fn(),
}));
vi.mock("@/server/reviews/publication", () => ({ notifierPublicationAvis: vi.fn() }));
vi.mock("@/server/reviews/refus", () => ({ notifierRefusAvisClient: vi.fn() }));

const clamd = new FauxClamd();
const dossier = mkdtempSync(join(tmpdir(), "fichiers-recus-"));
const OCTETS = Buffer.from("%PDF-1.7 contenu d'essai");
const ID = "11111111-1111-4111-8111-111111111111";

let stockage: typeof import("../cv-storage");
let chemin = "";

type Gestionnaire = (r: Request, c: { params: Promise<never> }) => Promise<Response>;
const routes: Record<string, () => Promise<{ GET: unknown }>> = {
  "CV de candidature": () =>
    import("@/app/[locale]/(admin)/[adminPrefix]/contacts/candidatures/[id]/cv/route"),
  "photo de candidature": () =>
    import("@/app/[locale]/(admin)/[adminPrefix]/contacts/candidatures/[id]/photo/route"),
  "CV d'apporteur": () =>
    import("@/app/[locale]/(admin)/[adminPrefix]/contacts/commercial/[id]/cv/route"),
  "photo d'avis": () => import("@/app/[locale]/(admin)/[adminPrefix]/avis/[id]/photo/route"),
};
const NOMS = Object.keys(routes);

async function ouvrir(nom: string): Promise<Response> {
  const { GET } = await routes[nom]!();
  return (GET as Gestionnaire)(new Request("http://x/f"), {
    params: Promise.resolve({ locale: "fr", adminPrefix: "a", id: ID }) as Promise<never>,
  });
}

beforeAll(async () => {
  await clamd.demarrer();
  vi.stubEnv("CLAMAV_HOST", "127.0.0.1");
  vi.stubEnv("CLAMAV_PORT", String(clamd.port));
  vi.stubEnv("CV_STORAGE_PATH", dossier);
  stockage = await import("../cv-storage");
  // Premier chargement : hors du délai des tests.
  for (const charger of Object.values(routes)) await charger();
  await import("@/features/admin-reviews/actions");
  await import("@/features/admin-avis-collaborateurs/actions");
}, 60_000);

afterAll(async () => {
  await clamd.arreter();
  vi.unstubAllEnvs();
  rmSync(dossier, { recursive: true, force: true });
});

beforeEach(async () => {
  vi.clearAllMocks();
  await clamd.passer("sain");
  vi.stubEnv("CV_ANTIVIRUS_OUVERTURE", "true");
  chemin = await stockage.storeCv(OCTETS, "piece.pdf");
  clamd.recus = [];
  m.apres.length = 0;
  m.auth.mockResolvedValue({ user: { id: "u1", email: "a@exemple.fr", role: "super_admin" } });
  const pieces = {
    cvStoragePath: chemin,
    cvOriginalName: "cv.pdf",
    photoStoragePath: chemin,
    photoMimeType: "image/png",
  };
  m.candidature.mockResolvedValue(pieces);
  m.submission.mockResolvedValue({ details: { chemin } });
  m.avis.findUnique.mockResolvedValue({
    ...pieces,
    id: ID,
    authorFirstName: "Paul",
    authorLastInitial: "M",
    photoUrl: null,
  });
  m.avis.updateMany.mockResolvedValue({ count: 1 });
  m.avisCollab.findUnique.mockResolvedValue({
    ...pieces,
    id: ID,
    auteurPrenom: "Marie",
    auteurInitiale: "D.",
    photoUrl: null,
  });
  m.avisCollab.updateMany.mockResolvedValue({ count: 1 });
});

describe("dépôt", () => {
  it.each<EtatSimule>(["sain", "infecte", "lent", "absent", "illisible"])(
    "antivirus %s : le fichier est enregistré, sans attendre l'analyse",
    async (etat) => {
      await clamd.passer(etat);
      const c = await stockage.storeCv(OCTETS, "depot.pdf", "photo d'avis client");
      expect(readFileSync(c)).toEqual(OCTETS);
      expect(clamd.recus).toHaveLength(0);
      expect(m.apres).toHaveLength(1);
      if (etat === "lent") return;
      await m.apres[0]!();
      expect(m.signaler).toHaveBeenCalledTimes(1);
      const issue = etat === "sain" || etat === "infecte" ? etat : "indisponible";
      expect(m.signaler.mock.calls[0]![0].issue).toBe(issue);
      expect(m.signaler.mock.calls[0]![1]).toEqual({
        circuit: "photo d'avis client",
        conserve: true,
      });
      expect(existsSync(c)).toBe(true);
    },
  );

  it("le dossier est lu au moment du signalement : il naît après le fichier", async () => {
    await clamd.passer("infecte");
    let id: string | null = null;
    await stockage.storeCv(OCTETS, "depot.pdf", "candidature", () =>
      id ? { type: "JobApplication", id } : null,
    );
    id = ID;
    await m.apres[0]!();
    expect(m.signaler.mock.calls[0]![1]).toEqual({
      circuit: "candidature",
      conserve: true,
      dossier: { type: "JobApplication", id: ID },
    });
  });

  it("le travail d'après réponse attend le signalement ; le dépôt, jamais", async () => {
    let finir = (): void => undefined;
    m.signaler.mockImplementationOnce(() => new Promise<void>((r) => (finir = r)));
    // Rend la main alors que rien n'est encore signalé.
    await stockage.storeCv(OCTETS, "depot.pdf");
    expect(m.signaler).not.toHaveBeenCalled();
    let termine = false;
    const travail = m.apres[0]!().then(() => (termine = true));
    await vi.waitFor(() => expect(m.signaler).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(termine).toBe(false);
    finir();
    await travail;
  });

  it("signalement en échec : ni le dépôt ni le travail d'après réponse ne lèvent", async () => {
    m.signaler.mockRejectedValueOnce(new Error("panne"));
    await expect(stockage.storeCv(OCTETS, "depot.pdf")).resolves.toBeTruthy();
    await expect(m.apres[0]!()).resolves.toBeUndefined();
  });

  it("l'analyse porte sur les octets reçus, interrupteur éteint compris", async () => {
    vi.stubEnv("CV_ANTIVIRUS_OUVERTURE", "");
    await stockage.storeCv(OCTETS, "depot.pdf");
    await m.apres[0]!();
    expect(clamd.recus).toEqual([OCTETS]);
  });
});

describe("lecture contrôlée", () => {
  it("réponse trop lente : « muet » dans le délai", async () => {
    await clamd.passer("lent");
    expect(await stockage.lireCvVerifie(chemin, "essai", { delaiMs: 150 })).toEqual({
      etat: "muet",
    });
  });

  it("fichier absent du disque : l'erreur de lecture remonte, sans analyse", async () => {
    await expect(stockage.lireCvVerifie(join(dossier, "rien.pdf"), "essai")).rejects.toThrow();
    expect(clamd.recus).toHaveLength(0);
  });
});

describe.each(NOMS)("ouverture : %s", (nom) => {
  it("sain : servi", async () => {
    const r = await ouvrir(nom);
    expect(r.status).toBe(200);
    expect(Buffer.from(await r.arrayBuffer())).toEqual(OCTETS);
    expect(clamd.recus).toEqual([OCTETS]);
    // Le lien de la console ne porte pas `download` : c'est la route qui impose le téléchargement.
    if (nom.startsWith("CV")) {
      expect(r.headers.get("content-disposition")).toMatch(/^attachment; filename="/);
    }
  });

  it("infecté : 409, jamais servi, conservé sur le disque", async () => {
    await clamd.passer("infecte");
    const r = await ouvrir(nom);
    expect(r.status).toBe(409);
    expect(await r.text()).not.toContain("contenu d'essai");
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(r.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(m.journal).not.toHaveBeenCalled();
    expect(readFileSync(chemin)).toEqual(OCTETS);
    await vi.waitFor(() => expect(m.signaler).toHaveBeenCalledTimes(1));
    expect(m.signaler.mock.calls[0]![1]).toMatchObject({ dossier: { id: ID } });
  });

  it.each<EtatSimule>(["absent", "illisible"])("%s : 503, puis 200 au retour", async (etat) => {
    await clamd.passer(etat);
    const r = await ouvrir(nom);
    expect(r.status).toBe(503);
    expect(r.headers.get("Retry-After")).toBeTruthy();
    expect(readFileSync(chemin)).toEqual(OCTETS);
    await clamd.passer("sain");
    expect((await ouvrir(nom)).status).toBe(200);
  });

  it.each(["", "false", "1"])(
    "interrupteur « %s » : servi sans interroger l'antivirus",
    async (valeur) => {
      vi.stubEnv("CV_ANTIVIRUS_OUVERTURE", valeur);
      await clamd.passer("infecte");
      const r = await ouvrir(nom);
      expect(r.status).toBe(200);
      expect(Buffer.from(await r.arrayBuffer())).toEqual(OCTETS);
      expect(clamd.recus).toHaveLength(0);
    },
  );

  it("fichier absent du disque : 404", async () => {
    rmSync(chemin);
    expect((await ouvrir(nom)).status).toBe(404);
  });
});

describe.each(["client", "collaborateur"] as const)("publication d'un avis %s", (public_) => {
  const table = () => (public_ === "client" ? m.avis : m.avisCollab);
  async function publier() {
    const f = new FormData();
    f.set("id", ID);
    const vide = { ok: false as const, error: "" };
    if (public_ === "client") {
      const { publishReviewAction } = await import("@/features/admin-reviews/actions");
      return publishReviewAction(vide, f);
    }
    const { publierAvisCollaborateurAction } =
      await import("@/features/admin-avis-collaborateurs/actions");
    return publierAvisCollaborateurAction(vide, f);
  }
  const ecrit = () => table().updateMany.mock.calls[0]?.[0].data;

  it("sain : publié avec sa photo", async () => {
    expect(await publier()).toEqual({ ok: true });
    expect(ecrit()).toMatchObject({ status: "published", photoUrl: "/photo-publique.webp" });
  });

  it("infecté : publié sans la photo, tracé, fichier conservé", async () => {
    await clamd.passer("infecte");
    expect(await publier()).toEqual({ ok: true, photoEcartee: true });
    expect(m.publierPhoto).not.toHaveBeenCalled();
    expect(ecrit().photoUrl).toBeUndefined();
    expect(JSON.stringify(m.journal.mock.calls)).toContain("ecartee");
    expect(existsSync(chemin)).toBe(true);
  });

  it.each<EtatSimule>(["absent", "illisible"])(
    "%s : rien n'est publié, on demande de réessayer",
    async (etat) => {
      await clamd.passer(etat);
      const r = await publier();
      expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Réessayez") });
      expect(table().updateMany).not.toHaveBeenCalled();
      expect(m.publierPhoto).not.toHaveBeenCalled();
    },
  );

  it("interrupteur éteint : publié comme avant", async () => {
    vi.stubEnv("CV_ANTIVIRUS_OUVERTURE", "");
    await clamd.passer("absent");
    expect(await publier()).toEqual({ ok: true });
    expect(ecrit()).toMatchObject({ photoUrl: "/photo-publique.webp" });
  });
});

describe("vérification au dépôt (envoi depuis la console)", () => {
  it.each([
    ["sain", "ok"],
    ["infecte", "infecte"],
    ["absent", "muet"],
    ["illisible", "muet"],
  ] as const)("contrôle allumé, antivirus %s : %s", async (etat, attendu) => {
    await clamd.passer(etat);
    await expect(stockage.verifierAuDepot(OCTETS, "essai")).resolves.toBe(attendu);
  });

  it("contrôle allumé, antivirus trop lent : muet", async () => {
    await clamd.passer("lent");
    await expect(stockage.verifierAuDepot(OCTETS, "essai", 200)).resolves.toBe("muet");
  });

  it("contrôle éteint : accepté sans attendre, analyse après la réponse", async () => {
    vi.stubEnv("CV_ANTIVIRUS_OUVERTURE", "");
    await clamd.passer("infecte");
    await expect(stockage.verifierAuDepot(OCTETS, "essai")).resolves.toBe("ok");
    expect(clamd.recus).toHaveLength(0);
    expect(m.apres).toHaveLength(1);
    await m.apres[0]!();
    expect(m.signaler.mock.calls.at(-1)![1]).toEqual({ circuit: "essai", conserve: true });
  });
});

describe("photo d'avis déposée en console", () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 1, 2]);
  async function deposer() {
    const f = new FormData();
    f.set("id", ID);
    f.set("photo", new File([new Uint8Array(PNG)], "p.png", { type: "image/png" }));
    const { uploadReviewPhotoAction } = await import("@/features/admin-reviews/actions");
    return uploadReviewPhotoAction({ ok: false, error: "" }, f);
  }
  beforeEach(() => m.avis.update.mockResolvedValue({ photoKind: "portrait", slug: null }));

  it("saine : publiée", async () => {
    expect(await deposer()).toEqual({ ok: true });
    expect(m.publierPhoto).toHaveBeenCalledTimes(1);
  });

  it.each<[EtatSimule, string]>([
    ["infecte", "L'antivirus a refusé ce fichier"],
    ["absent", "réessayez"],
  ])("antivirus %s : rien n'est publié ni modifié, message clair", async (etat, message) => {
    await clamd.passer(etat);
    const r = await deposer();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining(message) });
    expect(m.publierPhoto).not.toHaveBeenCalled();
    expect(m.avis.update).not.toHaveBeenCalled();
  });

  it("interrupteur éteint : publiée comme avant, analyse après la réponse", async () => {
    vi.stubEnv("CV_ANTIVIRUS_OUVERTURE", "");
    await clamd.passer("absent");
    expect(await deposer()).toEqual({ ok: true });
    expect(m.apres).toHaveLength(1);
  });
});
