/**
 * @vitest-environment node
 *
 * T-4 : ce qui est écrit est le strict minimum, sans aucun identifiant.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { SECTOR_SLUGS, REGION_SLUGS } from "@/content/observatoire/questions";
import { REPONSES_VALIDES, HASH_OK } from "./_commun";

const { createMock, rlMock, tsMock, adresse } = vi.hoisted(() => ({
  adresse: { valeur: "203.0.113.7" as string | null },
  createMock: vi.fn(),
  rlMock: vi.fn(),
  tsMock: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { barometerResponse: { create: createMock } } }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: rlMock }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => adresse.valeur }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: tsMock }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { ajouterALObservatoire } from "../ajouter-a-l-observatoire";
import { CONSENT_VERSION, SOURCE_SCORE } from "@/lib/score-ia-pme/constantes";

describe("T-4 — ajout minimal", () => {
  beforeEach(() => {
    createMock.mockReset();
    rlMock.mockReset();
    rlMock.mockResolvedValue({ allowed: true });
    tsMock.mockReset();
    tsMock.mockResolvedValue(true);
    adresse.valeur = "203.0.113.7";
  });

  it("vérification refusée ou absente : réponse enregistrée et marquée", async () => {
    tsMock.mockResolvedValue(false);
    const r = await ajouterALObservatoire({
      ...REPONSES_VALIDES,
      useCases: ["automation"],
      tools: ["chatgpt"],
      barriers: ["budget"],
      sector: SECTOR_SLUGS[0],
      region: REGION_SLUGS[0],
      consentement: true,
      consentVersion: CONSENT_VERSION,
      codeRetraitHash: HASH_OK,
      startedAt: Date.now() - 60_000,
    });
    expect(r).toEqual({ ok: true });
    expect(createMock.mock.calls[0]![0].data.source).toBe("score-ia-pme-nv");
  });

  it("envois comptés après vérification : 12 si vérifié, 5 sinon, seaux séparés", async () => {
    const envoyer = () =>
      ajouterALObservatoire({
        ...REPONSES_VALIDES,
        useCases: ["automation"],
        tools: ["chatgpt"],
        barriers: ["budget"],
        sector: SECTOR_SLUGS[0],
        region: REGION_SLUGS[0],
        consentement: true,
        consentVersion: CONSENT_VERSION,
        codeRetraitHash: HASH_OK,
        startedAt: Date.now() - 60_000,
      });
    const compteurs = () =>
      rlMock.mock.calls.map((c) => [c[0] as string, (c[1] as { limit: number }).limit] as const);

    await envoyer();
    const [essai, verifie] = compteurs();
    expect(essai![0]).toMatch(/^score-obs:essai:/);
    expect(essai![1]).toBe(30);
    expect(verifie![1]).toBe(12);
    rlMock.mockClear();
    tsMock.mockResolvedValue(false);
    await envoyer();
    const [, nonVerifie] = compteurs();
    expect(nonVerifie![0]).toMatch(/^score-obs:non-verifie:/);
    expect(nonVerifie![0]).not.toBe(verifie![0]);
    expect(nonVerifie![1]).toBe(5);

    createMock.mockClear();
    tsMock.mockClear();
    rlMock.mockResolvedValue({ allowed: false });
    expect((await envoyer()).ok).toBe(false);
    expect(tsMock).not.toHaveBeenCalled();
    expect(createMock).not.toHaveBeenCalled();
  });

  it("sans adresse lisible, le seau est commun à tous : limites larges", async () => {
    adresse.valeur = null;
    for (const verifie of [true, false]) {
      rlMock.mockClear();
      tsMock.mockResolvedValue(verifie);
      await ajouterALObservatoire({
        ...REPONSES_VALIDES,
        useCases: ["automation"],
        tools: ["chatgpt"],
        barriers: ["budget"],
        sector: SECTOR_SLUGS[0],
        region: REGION_SLUGS[0],
        consentement: true,
        consentVersion: CONSENT_VERSION,
        codeRetraitHash: HASH_OK,
        startedAt: Date.now() - 60_000,
      });
      expect(rlMock.mock.calls.map((c) => (c[1] as { limit: number }).limit)).toEqual([120, 60]);
    }
  });

  it("n'écrit aucun identifiant et tronque les dates au jour", async () => {
    const r = await ajouterALObservatoire({
      ...REPONSES_VALIDES,
      useCases: ["automation"],
      tools: ["chatgpt"],
      barriers: ["budget"],
      sector: SECTOR_SLUGS[0],
      region: REGION_SLUGS[0],
      consentement: true,
      consentVersion: CONSENT_VERSION,
      codeRetraitHash: HASH_OK,
      turnstileToken: "jeton",
      startedAt: Date.now() - 60_000,
    });
    expect(r.ok).toBe(true);
    const { data } = createMock.mock.calls[0]![0] as { data: Record<string, unknown> };
    expect(data.visitorId).toBeNull();
    expect(data.satisfaction).toBeNull();
    expect(data.source).toBe(SOURCE_SCORE);
    expect(data.source).toBe("score-ia-pme");
    expect(data.consentVersion).toBe("obs-score-v2");
    expect(data.codeRetraitHash).toBe(HASH_OK);
    for (const interdit of ["ip", "email", "userAgent", "score", "referer", "nom"]) {
      expect(Object.keys(data)).not.toContain(interdit);
    }
    const brut = JSON.stringify(data);
    expect(brut).not.toContain("203.0.113.7");
    expect(Object.keys(data.rawAnswers as object)).not.toContain("satisfaction");
    for (const k of ["submittedAt", "createdAt"] as const) {
      expect((data[k] as Date).toISOString()).toMatch(/T00:00:00\.000Z$/);
    }
  });

  it("la clé de limite de débit ne contient pas l'IP", async () => {
    await ajouterALObservatoire({
      ...REPONSES_VALIDES,
      useCases: ["automation"],
      tools: ["chatgpt"],
      barriers: ["budget"],
      sector: SECTOR_SLUGS[0],
      region: REGION_SLUGS[0],
      consentement: true,
      consentVersion: CONSENT_VERSION,
      codeRetraitHash: HASH_OK,
      turnstileToken: "jeton",
      startedAt: Date.now() - 60_000,
    });
    const cle = rlMock.mock.calls[0]![0] as string;
    expect(cle.startsWith("score-obs:")).toBe(true);
    expect(cle).not.toContain("203.0.113.7");
  });
});
