// Sessions de la console : version de session et double authentification obligatoire.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  compte: null as Record<string, unknown> | null,
  requete: {} as object,
  nextAuth: vi.fn(),
  tx: {
    $queryRaw: vi.fn(async () => []),
    adminUser: {
      findUnique: vi.fn(),
      updateMany: vi.fn(async () => ({ count: 1 })),
      update: vi.fn(),
      count: vi.fn(),
    },
    activityLog: { create: vi.fn(async () => ({})) },
    adminCodeSecours: { updateMany: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { adminUser: { findUnique: vi.fn(async () => h.compte) } },
}));
vi.mock("next/headers", () => ({ headers: async () => h.requete }));

import { oublierCacheAdmin, rafraichirJetonAdmin } from "../auth-jeton-admin";
import { demanderReconduite } from "../auth-reconduite";
import {
  appliquerReinitialisation2FA,
  appliquerReinitialisationMotDePasse,
  type ClientComptes,
} from "@/features/admin-users/regles-comptes";

const T0 = 1_000_000;
const compte = (plus: Record<string, unknown> = {}) => ({
  status: "active",
  role: "admin",
  sessionVersion: 0,
  twoFactorEnabled: false,
  ...plus,
});
const jeton = (plus: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: "u1",
  role: "admin",
  ...plus,
});

beforeEach(() => {
  oublierCacheAdmin();
  h.requete = {};
  h.compte = compte();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("version de session", () => {
  it("un jeton ancien, sans version, vaut 0 et reste accepté", async () => {
    expect(await rafraichirJetonAdmin({ token: jeton() }, T0)).not.toBeNull();
  });

  it("à la connexion, la version du compte entre dans le jeton", async () => {
    h.compte = compte({ sessionVersion: 4 });
    const t = await rafraichirJetonAdmin(
      {
        token: {} as Record<string, unknown>,
        user: { id: "u1", role: "admin", sessionVersion: 4 },
      },
      T0,
    );
    expect(t?.["versionSession"]).toBe(4);
  });

  it("après un changement de mot de passe, le jeton est invalidé", async () => {
    h.compte = compte({ sessionVersion: 1 });
    expect(await rafraichirJetonAdmin({ token: jeton() }, T0)).toBeNull();
    expect(await rafraichirJetonAdmin({ token: jeton({ versionSession: 0 }) }, T0)).toBeNull();
  });

  it("un jeton plus récent que le cache est relu en base, pas refusé", async () => {
    await rafraichirJetonAdmin({ token: jeton() }, T0);
    h.compte = compte({ sessionVersion: 1 });
    const t = await rafraichirJetonAdmin({ token: jeton({ versionSession: 1 }) }, T0 + 1000);
    expect(t).not.toBeNull();
  });

  it("la session qui fait le changement est gardée, les autres tombent", async () => {
    h.compte = compte({ sessionVersion: 1 });
    await demanderReconduite("u1");
    const courante = await rafraichirJetonAdmin({ token: jeton({ versionSession: 0 }) }, T0);
    expect(courante?.["versionSession"]).toBe(1);
    h.requete = {}; // une autre requête
    expect(await rafraichirJetonAdmin({ token: jeton({ versionSession: 0 }) }, T0)).toBeNull();
  });

  it("une reconduite ne vaut que pour son compte", async () => {
    h.compte = compte({ sessionVersion: 1 });
    await demanderReconduite("autre");
    expect(await rafraichirJetonAdmin({ token: jeton() }, T0)).toBeNull();
  });

  it("la reconduite ne vaut que pour la version suivante", async () => {
    h.compte = compte({ sessionVersion: 2 });
    await demanderReconduite("u1");
    expect(await rafraichirJetonAdmin({ token: jeton({ versionSession: 0 }) }, T0)).toBeNull();
  });
});

describe("ce qui augmente la version", () => {
  const db = {
    $transaction: async (f: (tx: unknown) => unknown) => f(h.tx),
  } as unknown as ClientComptes;
  beforeEach(() => {
    h.tx.adminUser.updateMany.mockClear();
    h.tx.adminUser.findUnique.mockResolvedValue({ role: "super_admin", status: "active" });
  });
  const donnees = () =>
    (h.tx.adminUser.updateMany.mock.calls[0] as unknown as [{ data: object }])[0].data;

  it("remise à zéro du mot de passe", async () => {
    await appliquerReinitialisationMotDePasse(db, {
      appelantId: "a",
      cibleId: "b",
      passwordHash: "x",
    });
    expect(donnees()).toMatchObject({ sessionVersion: { increment: 1 } });
  });

  it("remise à zéro de la double authentification", async () => {
    await appliquerReinitialisation2FA(db, { appelantId: "a", cibleId: "b" });
    expect(donnees()).toMatchObject({ sessionVersion: { increment: 1 } });
  });
});

describe("double authentification obligatoire", () => {
  const lire = async () =>
    (await rafraichirJetonAdmin({ token: jeton() }, T0))?.["activation2FARequise"];

  it("drapeau éteint : aucune restriction", async () => {
    expect(await lire()).toBeFalsy();
  });

  it.each(["admin", "super_admin"])("drapeau allumé : %s sans 2FA est restreint", async (role) => {
    vi.stubEnv("ADMIN_2FA_OBLIGATOIRE", "true");
    h.compte = compte({ role });
    expect(await lire()).toBe(true);
  });

  it("drapeau allumé : rien pour un rédacteur ou un compte protégé", async () => {
    vi.stubEnv("ADMIN_2FA_OBLIGATOIRE", "true");
    h.compte = compte({ role: "editor" });
    expect(await lire()).toBeFalsy();
    oublierCacheAdmin();
    h.compte = compte({ twoFactorEnabled: true });
    expect(await lire()).toBeFalsy();
  });

  async function autoriser(chemin: string, restreint: boolean) {
    vi.stubEnv("ADMIN_URL_PREFIX", "console-essai");
    vi.resetModules();
    const { authConfig } = await import("@/auth.config");
    const reponse = authConfig.callbacks.authorized({
      auth: { user: { id: "u1", activation2FARequise: restreint } },
      request: {
        nextUrl: new URL(`https://exemple.invalid${chemin}`),
        headers: new Headers(),
      },
    } as never);
    if (reponse === true) return true;
    return (reponse as Response).headers.get("location");
  }
  const base = "/fr/console-essai";

  it("drapeau allumé : hors connexion, seul l'écran d'activation répond", async () => {
    vi.stubEnv("ADMIN_2FA_OBLIGATOIRE", "true");
    const cible = `https://exemple.invalid${base}/2fa/setup`;
    expect(await autoriser(`${base}/2fa/setup`, true)).toBe(true);
    for (const chemin of [base, `${base}/users`, `${base}/2fa/setup/x`]) {
      expect(await autoriser(chemin, true)).toBe(cible);
    }
  });

  it("drapeau allumé : une session restreinte et périmée atteint la page de connexion", async () => {
    vi.stubEnv("ADMIN_2FA_OBLIGATOIRE", "true");
    // Le proxy ne relit pas le compte : le cookie dit encore « restreinte ».
    expect(await autoriser(`${base}/login`, true)).toBe(true);
  });

  it("drapeau éteint : aucune redirection, même avec un ancien jeton restreint", async () => {
    expect(await autoriser(`${base}/users`, true)).toBe(true);
  });

  it("`auth()` ne rend rien pour une session restreinte, `authActivation()` si", async () => {
    const session = { user: { id: "u1", activation2FARequise: true } };
    vi.doMock("next-auth", () => ({
      default: () => ({ handlers: {}, auth: async () => session, signIn: 0, signOut: 0 }),
    }));
    vi.doMock("next-auth/providers/credentials", () => ({ default: (c: unknown) => c }));
    vi.resetModules();
    const { auth, authActivation } = await import("@/auth");
    expect(await auth()).toBeNull();
    expect(await authActivation()).toBe(session);
    vi.doUnmock("next-auth");
    vi.doUnmock("next-auth/providers/credentials");
  });
});

describe("page de console sans session utilisable", () => {
  it("renvoie vers la connexion, ou vers l'activation si la session est restreinte", async () => {
    const { destinationSansSession } = await import("../garde-console-sans-session");
    const b = "/fr/c";
    expect(destinationSansSession(`${b}/users`, b, false)).toBe(`${b}/login`);
    expect(destinationSansSession(`${b}/login`, b, false)).toBeNull();
    expect(destinationSansSession(null, b, false)).toBeNull();
    expect(destinationSansSession(`${b}/users`, b, true)).toBe(`${b}/2fa/setup`);
    expect(destinationSansSession(`${b}/2fa/setup`, b, true)).toBeNull();
  });
});

describe("durée de session", () => {
  async function duree() {
    vi.resetModules();
    return (await import("@/auth.config")).authConfig.session.maxAge;
  }
  it("30 jours sans variable ou avec une valeur illisible", async () => {
    expect(await duree()).toBe(30 * 24 * 3600);
    vi.stubEnv("ADMIN_SESSION_MAX_HEURES", "abc");
    expect(await duree()).toBe(30 * 24 * 3600);
  });
  it("la variable la borne", async () => {
    vi.stubEnv("ADMIN_SESSION_MAX_HEURES", "12");
    expect(await duree()).toBe(12 * 3600);
  });
});

describe("durée maximale depuis la connexion", () => {
  const H = 3600 * 1000;
  const connecter = () =>
    rafraichirJetonAdmin(
      { token: {} as Record<string, unknown>, user: { id: "u1", role: "admin" } },
      T0,
    );

  it("la date de connexion entre dans le jeton et ne bouge plus", async () => {
    const t = await connecter();
    expect(t?.["connecteLe"]).toBe(T0);
    const relu = await rafraichirJetonAdmin({ token: t! }, T0 + 5 * H);
    expect(relu?.["connecteLe"]).toBe(T0);
  });

  it("au-delà de la durée, le jeton est refusé même s'il a servi entre-temps", async () => {
    vi.stubEnv("ADMIN_SESSION_MAX_HEURES", "12");
    const t = await connecter();
    expect(await rafraichirJetonAdmin({ token: t! }, T0 + 11 * H)).not.toBeNull();
    expect(await rafraichirJetonAdmin({ token: t! }, T0 + 12 * H + 1)).toBeNull();
  });

  it("un ancien jeton sans date est accepté, la date posée à la première relecture", async () => {
    vi.stubEnv("ADMIN_SESSION_MAX_HEURES", "12");
    const t = await rafraichirJetonAdmin({ token: jeton() }, T0);
    expect(t?.["connecteLe"]).toBe(T0);
  });

  it("le proxy pose aussi la date, pour qu'elle reste dans le cookie", async () => {
    vi.resetModules();
    const { authConfig } = await import("@/auth.config");
    const t = await authConfig.callbacks.jwt({ token: { id: "u1" } } as never);
    expect(typeof (t as Record<string, unknown>)["connecteLe"]).toBe("number");
  });

  it("sans la variable, aucune durée maximale", async () => {
    const t = await connecter();
    expect(await rafraichirJetonAdmin({ token: t! }, T0 + 10_000 * H)).not.toBeNull();
  });

  it("au-delà de 720 heures, la valeur est ignorée", async () => {
    vi.stubEnv("ADMIN_SESSION_MAX_HEURES", "721");
    vi.resetModules();
    const { authConfig } = await import("@/auth.config");
    expect(authConfig.session.maxAge).toBe(30 * 24 * 3600);
    const t = await connecter();
    expect(await rafraichirJetonAdmin({ token: t! }, T0 + 10_000 * H)).not.toBeNull();
  });
});
