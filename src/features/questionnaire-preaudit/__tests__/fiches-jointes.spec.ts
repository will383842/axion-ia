/**
 * Les fiches jointes : liste blanche dérivée du catalogue, cache R2 immuable, rendus concurrents,
 * limite de poids, R2 absent. Rendu PDF et R2 SIMULÉS : rien n'est rendu ni envoyé.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn() }));

const r2 = vi.hoisted(() => ({
  isR2Configured: vi.fn(() => true),
  enteteObjetR2: vi.fn(),
  uploadToR2: vi.fn(),
}));
vi.mock("@/lib/r2-storage", () => r2);
const rendu = vi.hoisted(() => ({ fiche: vi.fn(), affiche: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/supports/fiche-prospect-pdf", () => ({
  rendreFichePdf: rendu.fiche,
}));
vi.mock("@/features/apporteurs-reseau/supports/affiche-journee-ia-pdf", () => ({
  rendreAfficheJourneeIaPdf: rendu.affiche,
}));

import { CATALOGUE_FICHES } from "@/features/apporteurs-reseau/supports/catalogue";
import {
  FICHES_JOIGNABLES,
  LIMITE_PJ_QUESTIONNAIRE_OCTETS,
  clesValides,
  preparerPiecesJointes,
} from "../fiches-jointes";

const SHA = "0123456789abcdef0123456789abcdef01234567";
const pdf = (n: number): Buffer => Buffer.alloc(n, 1);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("BUILD_SHA", SHA);
  r2.isR2Configured.mockReturnValue(true);
  r2.enteteObjetR2.mockResolvedValue(null);
  r2.uploadToR2.mockResolvedValue({ key: "k", etag: null, sizeBytes: 0 });
  rendu.fiche.mockImplementation(async () => pdf(1000));
  rendu.affiche.mockImplementation(async () => pdf(2000));
});
afterEach(() => vi.unstubAllEnvs());

describe("la liste blanche", () => {
  it("vient du catalogue : client, validée par Will, jamais « prochaine-etape »", () => {
    const attendu = CATALOGUE_FICHES.filter(
      (f) => f.audience === "client" && f.valideeParWill && f.cle !== "prochaine-etape",
    ).map((f) => f.cle);
    expect(FICHES_JOIGNABLES.map((f) => f.cle)).toEqual(attendu);
    expect(attendu).toContain("journee-ia");
  });

  it("clesValides : inconnues et non-textes ignorés, doublons retirés, ordre du catalogue", () => {
    const ordre = FICHES_JOIGNABLES.map((f) => f.cle);
    expect(
      clesValides(["audit", "n-importe-quoi", "services", "audit", 42, null, "prochaine-etape"]),
    ).toEqual(ordre.filter((c) => c === "audit" || c === "services"));
    expect(clesValides([])).toEqual([]);
  });
});

describe("le cache R2 immuable", () => {
  it("absent : rendu puis dépôt sous supports-client/v1/<BUILD_SHA>/<clé>.pdf", async () => {
    const [p] = await preparerPiecesJointes(["audit"]);
    expect(p).toMatchObject({
      filename: "axion-ia-com-audit.pdf",
      r2Key: `supports-client/v1/${SHA}/audit.pdf`,
      contentType: "application/pdf",
      taille: 1000,
    });
    expect(rendu.fiche).toHaveBeenCalledTimes(1);
    expect(r2.uploadToR2).toHaveBeenCalledWith(
      `supports-client/v1/${SHA}/audit.pdf`,
      expect.any(Buffer),
      "application/pdf",
    );
  });

  it("présent : ni rendu ni dépôt, la taille vient de R2", async () => {
    r2.enteteObjetR2.mockResolvedValue({ taille: 4321, etag: "e" });
    const [p] = await preparerPiecesJointes(["audit"]);
    expect(p!.taille).toBe(4321);
    expect(rendu.fiche).not.toHaveBeenCalled();
    expect(r2.uploadToR2).not.toHaveBeenCalled();
  });

  it("l'affiche Journée IA passe par son propre rendu", async () => {
    const [p] = await preparerPiecesJointes(["journee-ia"]);
    expect(p!.taille).toBe(2000);
    expect(rendu.affiche).toHaveBeenCalledTimes(1);
    expect(rendu.fiche).not.toHaveBeenCalled();
  });

  it("BUILD_SHA absent ou « dev » : clé dev-<empreinte 16>, stable", async () => {
    vi.stubEnv("BUILD_SHA", "dev");
    const [a] = await preparerPiecesJointes(["audit"]);
    vi.stubEnv("BUILD_SHA", "");
    const [b] = await preparerPiecesJointes(["audit"]);
    expect(a!.r2Key).toMatch(/^supports-client\/v1\/dev-[0-9a-f]{16}\/audit\.pdf$/);
    expect(b!.r2Key).toBe(a!.r2Key);
  });

  it("deux demandes simultanées de la même fiche : un seul rendu", async () => {
    let fin!: () => void;
    rendu.fiche.mockImplementation(() => new Promise<Buffer>((ok) => (fin = () => ok(pdf(500)))));
    const a = preparerPiecesJointes(["audit"]);
    const b = preparerPiecesJointes(["audit"]);
    await vi.waitFor(() => expect(rendu.fiche).toHaveBeenCalledTimes(1));
    fin();
    const [ra, rb] = await Promise.all([a, b]);
    expect(rendu.fiche).toHaveBeenCalledTimes(1);
    expect(ra[0]!.taille).toBe(500);
    expect(rb[0]!.taille).toBe(500);
  });

  it("un rendu en échec est retiré : la demande suivante réessaie", async () => {
    rendu.fiche.mockRejectedValueOnce(new Error("boum"));
    await expect(preparerPiecesJointes(["audit"])).rejects.toThrow("boum");
    const [p] = await preparerPiecesJointes(["audit"]);
    expect(p!.taille).toBe(1000);
    expect(rendu.fiche).toHaveBeenCalledTimes(2);
  });
});

describe("limite et R2", () => {
  it("somme au-dessus de 7 Mio : refus lisible, rien n'est rendu en trop", async () => {
    r2.enteteObjetR2.mockResolvedValue({ taille: 3 * 1_048_576, etag: "e" });
    await expect(preparerPiecesJointes(["audit", "services", "formation"])).rejects.toThrow(
      /au plus 7 Mo/,
    );
    expect(LIMITE_PJ_QUESTIONNAIRE_OCTETS).toBe(7 * 1_048_576);
  });

  it("somme sous la limite : acceptée", async () => {
    r2.enteteObjetR2.mockResolvedValue({ taille: 1_048_576, etag: "e" });
    const p = await preparerPiecesJointes(["audit", "services", "formation"]);
    expect(p).toHaveLength(3);
  });

  it("R2 non configuré avec des fiches : refus clair ; sans fiche : liste vide", async () => {
    r2.isR2Configured.mockReturnValue(false);
    await expect(preparerPiecesJointes(["audit"])).rejects.toThrow(/stockage des fichiers/);
    await expect(preparerPiecesJointes([])).resolves.toEqual([]);
    expect(rendu.fiche).not.toHaveBeenCalled();
  });
});
