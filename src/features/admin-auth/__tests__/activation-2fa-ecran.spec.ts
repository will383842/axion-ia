/**
 * Écran d'activation de la 2FA : secret réutilisé, essais limités, QR code
 * lisible, écriture conditionnée à la valeur lue (deux onglets).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import jsQR from "jsqr";
import sharp from "sharp";
import { current2FACode } from "@/lib/auth-2fa";
import { chiffrerSecret2FA, lireSecret2FA } from "@/lib/auth-2fa-secret";

const ID = "admin-1";

const h = vi.hoisted(() => ({
  base: { secret: null as string | null, enabled: false },
  ecritures: [] as unknown[],
  prisma: {
    adminUser: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    activityLog: { create: vi.fn() },
    adminCodeSecours: {
      updateMany: vi.fn(async () => ({ count: 0 })),
      createMany: vi.fn(async () => ({ count: 10 })),
    },
    $transaction: vi.fn(),
  },
  limite: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/auth", () => {
  const auth = vi.fn(async () => ({ user: { id: "admin-1" } }));
  return {
    auth,
    authActivation: auth,
    unstable_update: vi.fn(),
    signIn: vi.fn(),
    signOut: vi.fn(),
  };
});
vi.mock("@/lib/auth-password", () => ({ verifyPasswordSafe: vi.fn(async () => true) }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: h.limite,
  consulterRateLimit: vi.fn(),
  enregistrerTentative: vi.fn(),
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: vi.fn(async () => "203.0.113.1") }));
vi.mock("@/lib/redis", () => {
  const vus = new Set<string>();
  return {
    redis: {
      set: vi.fn(async (cle: string) => (vus.has(cle) ? null : (vus.add(cle), "OK"))),
    },
  };
});
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "secret de test pour les codes de secours 0123456789");
  process.env["PII_ENCRYPTION_KEY"] = "a".repeat(64);
  vi.clearAllMocks();
  h.base.secret = null;
  h.base.enabled = false;
  h.ecritures.length = 0;
  h.limite.mockResolvedValue({ allowed: true, panne: false });
  h.prisma.adminUser.findUnique.mockImplementation(async () => ({
    email: "admin@example.com",
    status: "active",
    twoFactorEnabled: h.base.enabled,
    twoFactorSecret: h.base.secret,
  }));
  h.prisma.adminUser.updateMany.mockImplementation(
    async (a: {
      where: { twoFactorSecret: string | null; twoFactorEnabled?: boolean };
      data: { twoFactorSecret?: string; twoFactorEnabled?: boolean };
    }) => {
      h.ecritures.push(a);
      if (h.base.secret !== a.where.twoFactorSecret) return { count: 0 };
      if (a.where.twoFactorEnabled === false && h.base.enabled) return { count: 0 };
      if (a.data.twoFactorSecret) h.base.secret = a.data.twoFactorSecret;
      if (a.data.twoFactorEnabled) h.base.enabled = true;
      return { count: 1 };
    },
  );
  h.prisma.adminUser.update.mockResolvedValue({});
  h.prisma.activityLog.create.mockResolvedValue({});
  h.prisma.$transaction.mockImplementation(async (arg: unknown) =>
    typeof arg === "function"
      ? (arg as (tx: unknown) => unknown)(h.prisma)
      : Promise.all(arg as []),
  );
});

function formulaire(code: string): FormData {
  const f = new FormData();
  f.set("code", code);
  return f;
}

describe("ouverture de l'écran", () => {
  it("deux ouvertures donnent le même secret", async () => {
    const { setup2FAStartAction } = await import("../actions");
    const a = await setup2FAStartAction();
    const b = await setup2FAStartAction();
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(b.secret).toBe(a.secret);
    expect(h.prisma.adminUser.updateMany).toHaveBeenCalledTimes(1);
  });

  it("un secret en attente illisible est régénéré", async () => {
    h.base.secret = chiffrerSecret2FA("autre-compte", "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP");
    const { setup2FAStartAction } = await import("../actions");
    const res = await setup2FAStartAction();
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.secret).not.toBe("JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP");
    expect(lireSecret2FA(ID, h.base.secret)).toBe(res.secret);
  });

  it("deux onglets : une écriture perdue relit et affiche le secret gagnant", async () => {
    const gagnant = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
    // L'autre onglet écrit entre notre lecture et notre écriture.
    h.prisma.adminUser.updateMany.mockImplementationOnce(async () => {
      h.base.secret = chiffrerSecret2FA(ID, gagnant);
      return { count: 0 };
    });
    const { setup2FAStartAction } = await import("../actions");
    const res = await setup2FAStartAction();
    expect(res.ok && res.secret).toBe(gagnant);
    expect(h.prisma.adminUser.updateMany.mock.calls[0]?.[0]).toMatchObject({
      where: { id: ID, twoFactorSecret: null },
    });
  });

  it("le QR code est un SVG décodé par jsqr, et porte l'URI du secret", async () => {
    const { setup2FAStartAction } = await import("../actions");
    const res = await setup2FAStartAction();
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.qrSvg.startsWith("<svg")).toBe(true);
    // Le secret est tiré au hasard : jsqr rate parfois un dessin valide à une taille donnée.
    // On essaie plusieurs tailles, mais le texte lu doit toujours être exactement l'URI.
    let lu: string | undefined;
    for (const density of [300, 200, 400, 150]) {
      const { data, info } = await sharp(Buffer.from(res.qrSvg), { density })
        .flatten({ background: "#ffffff" })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      lu = jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
      if (lu !== undefined) break;
    }
    expect(lu).toBe(res.otpauthUrl);
    expect(res.otpauthUrl).toContain(`secret=${res.secret}`);
  });
});

describe("confirmation : 10 essais par 15 minutes", () => {
  it("le 11e essai est refusé sans lire le code, et la panne du compteur refuse", async () => {
    const secret = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
    h.base.secret = chiffrerSecret2FA(ID, secret);
    let n = 0;
    h.limite.mockImplementation(async () => ({ allowed: ++n <= 10, panne: false }));
    const { setup2FAConfirmAction } = await import("../actions");
    for (let i = 0; i < 10; i++) {
      const r = await setup2FAConfirmAction({ ok: false, error: "" }, formulaire("000000"));
      expect(r).toEqual({ ok: false, error: "Code 2FA incorrect." });
    }
    const onze = await setup2FAConfirmAction(
      { ok: false, error: "" },
      formulaire(current2FACode(secret)),
    );
    expect(onze).toEqual({ ok: false, error: expect.stringContaining("Trop de tentatives") });
    expect(h.prisma.adminUser.update).not.toHaveBeenCalled();
    expect(h.limite).toHaveBeenCalledWith(`auth:2fa-setup:${ID}`, {
      limit: 10,
      windowSec: 900,
      surPanne: "refuser",
    });

    h.limite.mockResolvedValue({ allowed: false, panne: true });
    const panne = await setup2FAConfirmAction({ ok: false, error: "" }, formulaire("000000"));
    expect(panne.ok).toBe(false);
    expect(!panne.ok && panne.error).toContain("momentanément indisponible");
  });
});

describe("le secret n'est jamais journalisé", () => {
  it("aucune sortie console ne contient le secret", async () => {
    const espions = (["log", "info", "warn", "error"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    const { setup2FAStartAction } = await import("../actions");
    const res = await setup2FAStartAction();
    if (!res.ok) throw new Error("attendu ok");
    for (const e of espions) expect(JSON.stringify(e.mock.calls)).not.toContain(res.secret);
    espions.forEach((e) => e.mockRestore());
  });
});

const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
const vide = { ok: false, error: "" } as const;

describe("confirmation : activation", () => {
  it("un bon code active le compte et écrit une seule ligne de journal", async () => {
    h.base.secret = chiffrerSecret2FA(ID, SECRET);
    const { setup2FAConfirmAction } = await import("../actions");
    const res = await setup2FAConfirmAction(vide, formulaire(current2FACode(SECRET)));
    expect(res).toMatchObject({ ok: true });
    expect(res.ok && res.codes).toHaveLength(10);
    expect(h.base.enabled).toBe(true);
    expect(h.prisma.activityLog.create).toHaveBeenCalledTimes(1);
    expect(h.prisma.activityLog.create.mock.calls[0]?.[0].data.action).toBe("auth.2fa.enabled");
  });

  it("deux confirmations simultanées : une seule ligne de journal", async () => {
    h.base.secret = chiffrerSecret2FA(ID, SECRET);
    const { setup2FAConfirmAction } = await import("../actions");
    const code = current2FACode(SECRET);
    const [a, b] = await Promise.all([
      setup2FAConfirmAction(vide, formulaire(code)),
      setup2FAConfirmAction(vide, formulaire(code)),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    const refus = [a, b].find((r) => !r.ok);
    expect(refus && !refus.ok && refus.error).toContain("État du compte modifié");
    expect(h.prisma.activityLog.create).toHaveBeenCalledTimes(1);
  });

  it("l'activation est conditionnée à l'état lu", async () => {
    h.base.secret = chiffrerSecret2FA(ID, SECRET);
    const { setup2FAConfirmAction } = await import("../actions");
    await setup2FAConfirmAction(vide, formulaire(current2FACode(SECRET)));
    expect(h.ecritures[0]).toMatchObject({
      where: { id: ID, twoFactorEnabled: false, twoFactorSecret: expect.any(String) },
    });
  });

  it("démarrage et confirmation sont refusés si la 2FA est déjà activée", async () => {
    h.base.secret = chiffrerSecret2FA(ID, SECRET);
    h.base.enabled = true;
    const { setup2FAStartAction, setup2FAConfirmAction } = await import("../actions");
    const d = await setup2FAStartAction();
    expect(d).toEqual({ ok: false, error: "2FA déjà activée.", dejaActive: true });
    const c = await setup2FAConfirmAction(vide, formulaire(current2FACode(SECRET)));
    expect(c).toEqual({ ok: false, error: "2FA déjà activée." });
    expect(h.prisma.activityLog.create).not.toHaveBeenCalled();
    expect(h.prisma.adminUser.updateMany).not.toHaveBeenCalled();
  });

  it("au démarrage, l'écriture du secret vérifie twoFactorEnabled:false", async () => {
    const { setup2FAStartAction } = await import("../actions");
    await setup2FAStartAction();
    expect(h.ecritures[0]).toMatchObject({ where: { id: ID, twoFactorEnabled: false } });
  });

  it("le compteur d'essais est propre à chaque compte", async () => {
    const { auth } = await import("@/auth");
    const { setup2FAConfirmAction } = await import("../actions");
    await setup2FAConfirmAction(vide, formulaire("000000"));
    vi.mocked(auth).mockResolvedValueOnce({ user: { id: "admin-2" } } as never);
    await setup2FAConfirmAction(vide, formulaire("000000"));
    const cles = h.limite.mock.calls.map((c) => c[0]);
    expect(cles).toEqual(["auth:2fa-setup:admin-1", "auth:2fa-setup:admin-2"]);
  });
});

describe("confirmation : mot de passe actuel", () => {
  it("un mot de passe refusé bloque l'activation, même avec un bon code", async () => {
    h.base.secret = chiffrerSecret2FA(ID, SECRET);
    const { verifyPasswordSafe } = await import("@/lib/auth-password");
    vi.mocked(verifyPasswordSafe).mockResolvedValueOnce(false);
    const { setup2FAConfirmAction } = await import("../actions");
    const res = await setup2FAConfirmAction(vide, formulaire(current2FACode(SECRET)));
    expect(res).toEqual({ ok: false, error: "Mot de passe incorrect." });
    expect(h.base.enabled).toBe(false);
    expect(h.prisma.adminUser.updateMany).not.toHaveBeenCalled();
  });

  it("l'écriture est conditionnée à la version de la session", async () => {
    h.base.secret = chiffrerSecret2FA(ID, SECRET);
    const { setup2FAConfirmAction } = await import("../actions");
    await setup2FAConfirmAction(vide, formulaire(current2FACode(SECRET)));
    expect(h.ecritures[0]).toMatchObject({ where: { id: ID, sessionVersion: 0 } });
  });
});
