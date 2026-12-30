// Route de notification de déploiement (2026-07-29).
//
// Elle porte un secret partagé et déclenche une alerte : les deux angles à
// couvrir sont donc l'AUTHENTIFICATION (personne ne doit pouvoir faire sonner
// Telegram depuis l'extérieur) et la FIDÉLITÉ du signal (un échec de build ne
// doit jamais être annoncé comme un succès).

import { describe, it, expect, vi, beforeEach } from "vitest";

const notifyMock = vi.fn();
vi.mock("@/server/notifications", () => ({ notify: (...a: unknown[]) => notifyMock(...a) }));

const rateLimitMock = vi.fn();
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...a: unknown[]) => rateLimitMock(...a),
}));

const journalMock = vi.fn();
vi.mock("@/server/deploiement/journal", () => ({
  enregistrerDeploiement: (...a: unknown[]) => journalMock(...a),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { POST } from "../route";

const SECRET = "secret-de-test-suffisamment-long";

function req(body: unknown, opts: { secret?: string | null } = {}): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const s = opts.secret === undefined ? SECRET : opts.secret;
  if (s !== null) headers["X-Revalidate-Secret"] = s;
  return new Request("https://axion-ia.com/api/internal/deploy-notify", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const OK_BODY = {
  success: true,
  sha: "abc12345",
  branch: "main",
  actor: "will383842",
  subject: "feat: quelque chose",
  buildResult: "success",
  deployResult: "success",
  runUrl: "https://github.com/will383842/axion-ia/actions/runs/1",
};

beforeEach(() => {
  vi.clearAllMocks();
  process.env.REVALIDATE_SECRET = SECRET;
  rateLimitMock.mockResolvedValue({ allowed: true });
  notifyMock.mockResolvedValue({ ok: true, channels: {} });
  journalMock.mockResolvedValue({ issue: "saute", motif: "interrupteur_eteint" });
});

describe("POST /api/internal/deploy-notify — authentification", () => {
  it("503 si le secret n'est pas configuré côté serveur (anti-bypass public)", async () => {
    delete process.env.REVALIDATE_SECRET;
    const res = await POST(req(OK_BODY) as never);
    expect(res.status).toBe(503);
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it("401 sans en-tête, et sans jamais notifier", async () => {
    const res = await POST(req(OK_BODY, { secret: null }) as never);
    expect(res.status).toBe(401);
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it("401 avec un mauvais secret", async () => {
    const res = await POST(req(OK_BODY, { secret: "mauvais" }) as never);
    expect(res.status).toBe(401);
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it("429 quand le rate-limit refuse — avant toute notification", async () => {
    rateLimitMock.mockResolvedValueOnce({ allowed: false });
    const res = await POST(req(OK_BODY) as never);
    expect(res.status).toBe(429);
    expect(notifyMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/internal/deploy-notify — fidélité du signal", () => {
  it("succès → DEPLOY_SUCCESS, avec le contexte utile", async () => {
    const res = await POST(req(OK_BODY) as never);
    expect(res.status).toBe(200);
    const call = notifyMock.mock.calls[0]?.[0] as {
      category: string;
      payload: Record<string, unknown>;
      dedupKey: string;
    };
    expect(call.category).toBe("DEPLOY_SUCCESS");
    expect(call.payload).toMatchObject({
      sha: "abc12345",
      branch: "main",
      actor: "will383842",
      subject: "feat: quelque chose",
    });
    // Pas d'`error` sur un succès — sinon le message inquiète pour rien.
    expect(call.payload).not.toHaveProperty("error");
  });

  it("échec → DEPLOY_FAILED, en disant LEQUEL des deux jobs a lâché", async () => {
    await POST(
      req({ ...OK_BODY, success: false, buildResult: "success", deployResult: "failure" }) as never,
    );
    const call = notifyMock.mock.calls[0]?.[0] as {
      category: string;
      payload: { error?: string };
    };
    expect(call.category).toBe("DEPLOY_FAILED");
    // build ≠ deploy : l'info oriente immédiatement le diagnostic.
    expect(call.payload.error).toContain("build=success");
    expect(call.payload.error).toContain("deploy=failure");
  });

  // Un workflow relancé sur le même commit ne doit pas re-sonner.
  it("déduplique par SHA et par sens du résultat", async () => {
    await POST(req(OK_BODY) as never);
    await POST(req({ ...OK_BODY, success: false }) as never);
    const keys = notifyMock.mock.calls.map((c) => (c[0] as { dedupKey: string }).dedupKey);
    expect(keys[0]).toBe("deploy-ok-abc12345");
    expect(keys[1]).toBe("deploy-ko-abc12345");
  });

  it("400 sur JSON illisible ou payload invalide", async () => {
    expect((await POST(req("pas-du-json{{") as never)).status).toBe(400);
    expect((await POST(req({ success: "oui" }) as never)).status).toBe(400);
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it("tolère un payload minimal (seul `success` est requis)", async () => {
    const res = await POST(req({ success: true }) as never);
    expect(res.status).toBe(200);
    const call = notifyMock.mock.calls[0]?.[0] as { payload: { sha: string } };
    expect(call.payload.sha).toBe("inconnu");
  });
});

// ─── P-obs-3a : journal des déploiements en base ──────────────────────────────
describe("POST /api/internal/deploy-notify — journal (P-obs-3a)", () => {
  it("journalise avec cible, runId, prs, sha, succès et branche, et notifie", async () => {
    const res = await POST(req({ ...OK_BODY, cible: "site", runId: "42", prs: [1, 2] }) as never);
    expect(res.status).toBe(200);
    expect(notifyMock).toHaveBeenCalledTimes(1);
    expect(journalMock).toHaveBeenCalledTimes(1);
    expect(journalMock.mock.calls[0]?.[1]).toEqual({
      sha: "abc12345",
      success: true,
      cible: "site",
      runId: "42",
      prs: [1, 2],
      branch: "main",
    });
  });

  it("sans sha dans le corps : notifie, ne journalise pas", async () => {
    const res = await POST(req({ success: true }) as never);
    expect(res.status).toBe(200);
    expect(notifyMock).toHaveBeenCalledTimes(1);
    expect(journalMock).not.toHaveBeenCalled();
  });

  it("ne journalise pas l'alerte du job warm (sha en -warm), mais la notifie", async () => {
    await POST(req({ ...OK_BODY, success: false, sha: "abc12345-warm" }) as never);
    expect(notifyMock).toHaveBeenCalledTimes(1);
    expect(journalMock).not.toHaveBeenCalled();
  });

  it("ne journalise pas l'alerte « plusieurs migrations » du precheck, mais la notifie", async () => {
    await POST(
      req({
        success: false,
        sha: "abc12345",
        branch: "main",
        actor: "precheck",
        buildResult: "skipped",
        deployResult: "plusieurs migrations",
      }) as never,
    );
    expect(notifyMock).toHaveBeenCalledTimes(1);
    expect(journalMock).not.toHaveBeenCalled();
  });

  it("échec puis succès sur le même SHA : les deux appels partent au journal", async () => {
    await POST(req({ ...OK_BODY, success: false }) as never);
    await POST(req(OK_BODY) as never);
    expect(journalMock.mock.calls.map((c) => (c[1] as { success: boolean }).success)).toEqual([
      false,
      true,
    ]);
  });

  it("des champs de journal mal formés ne font jamais perdre l'alerte", async () => {
    const res = await POST(req({ ...OK_BODY, prs: ["x"], runId: "abc", cible: 42 }) as never);
    expect(res.status).toBe(200);
    expect(notifyMock).toHaveBeenCalledTimes(1);
    const trop = await POST(
      req({ ...OK_BODY, prs: Array.from({ length: 101 }, (_, i) => i + 1) }) as never,
    );
    expect(trop.status).toBe(200);
    expect(notifyMock).toHaveBeenCalledTimes(2);
    expect(journalMock.mock.calls[0]?.[1]).toMatchObject({ prs: undefined, runId: undefined });
  });

  it("un run skip_deploy (success + deployResult skipped) est notifié mais pas journalisé", async () => {
    const res = await POST(req({ ...OK_BODY, deployResult: "skipped" }) as never);
    expect(res.status).toBe(200);
    expect(notifyMock).toHaveBeenCalledTimes(1);
    expect(journalMock).not.toHaveBeenCalled();
  });

  it("accepte un corps sans cible, runId ni prs (rétrocompatible)", async () => {
    const res = await POST(req(OK_BODY) as never);
    expect(res.status).toBe(200);
  });

  it("une panne du journal ne casse jamais la notification", async () => {
    journalMock.mockRejectedValueOnce(new Error("boom"));
    const res = await POST(req(OK_BODY) as never);
    expect(res.status).toBe(200);
    expect(notifyMock).toHaveBeenCalled();
  });

  it("une panne du journal est signalée sans donnée (console.warn)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    journalMock.mockRejectedValueOnce(new Error("abc12345 secret"));
    await POST(req(OK_BODY) as never);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("abc12345");
    warn.mockRestore();
  });

  it("ne journalise rien sans authentification", async () => {
    await POST(req(OK_BODY, { secret: "mauvais" }) as never);
    expect(journalMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/internal/deploy-notify — alerte du job warm", () => {
  it("site en ligne mais écart de contrôle : pas « Échec déploiement »", async () => {
    await POST(req({ ...OK_BODY, success: false, sha: "abc12345-gab-warm" }) as never);
    expect((notifyMock.mock.calls[0]?.[0] as { category: string }).category).toBe(
      "CONTROLE_MISE_EN_LIGNE",
    );
    expect(journalMock).not.toHaveBeenCalled();
  });
});

describe("une alerte par panne", () => {
  const KO = { ...OK_BODY, success: false, deployResult: "failure" };

  it("silencieux : journalisé, jamais notifié", async () => {
    const res = await POST(req({ ...KO, silencieux: true }) as never);
    expect(res.status).toBe(200);
    expect(notifyMock).not.toHaveBeenCalled();
    expect(journalMock).toHaveBeenCalledTimes(1);
  });

  it("un échec est envoyé en attendant la réponse, et dit s'il est parti", async () => {
    notifyMock.mockResolvedValueOnce({ ok: true, channels: { telegram: "failed" } });
    const res = await POST(req(KO) as never);
    expect(notifyMock.mock.calls[0]?.[0]).toMatchObject({ sync: true });
    expect(await res.json()).toMatchObject({ livree: false });
  });

  it("parti, ou déjà parti (doublon) : livrée", async () => {
    notifyMock.mockResolvedValueOnce({ ok: true, channels: { telegram: "sent" } });
    expect(await (await POST(req(KO) as never)).json()).toMatchObject({ livree: true });
    notifyMock.mockResolvedValueOnce({ ok: true, deduped: true, channels: {} });
    expect(await (await POST(req(KO) as never)).json()).toMatchObject({ livree: true });
  });
});

it("retour après panne : envoi attendu, et dit s'il est parti", async () => {
  notifyMock.mockResolvedValueOnce({ ok: false, channels: { telegram: "failed" } });
  const res = await POST(req({ ...OK_BODY, retour: true }) as never);
  expect(notifyMock.mock.calls[0]?.[0]).toMatchObject({ sync: true });
  expect(await res.json()).toMatchObject({ livree: false });
});
