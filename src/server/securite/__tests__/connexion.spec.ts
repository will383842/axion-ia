// @vitest-environment node
/**
 * Connexion à la console : journal, alertes internes et appareil connu, sur les deux chemins
 * (`signInAction` et `authorize`). Les compteurs sont les vrais, sur un Redis en mémoire.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FauxRedis } from "./faux-redis";

type Ligne = {
  adminUserId: string | null;
  action: string;
  ipAddress: string | null;
  changes?: Record<string, unknown>;
};

const h = vi.hoisted(() => ({
  config: null as null | { providers: Array<{ authorize: unknown }> },
  redis: null as unknown as import("./faux-redis").FauxRedis,
  entetes: new Headers(),
  cookies: { set: vi.fn() },
  signIn: vi.fn(),
  notify: vi.fn(),
  apres: [] as Array<() => Promise<void>>,
  mdp: vi.fn(),
  prisma: {
    adminUser: { findUnique: vi.fn(), update: vi.fn() },
    activityLog: { create: vi.fn(), findMany: vi.fn() },
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/lib/redis", () => ({
  get redis() {
    return h.redis;
  },
}));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: vi.fn() }));
vi.mock("@/server/notifications", () => ({ notify: h.notify }));
vi.mock("next/server", () => ({ after: (f: () => Promise<void>) => void h.apres.push(f) }));
vi.mock("next/headers", () => ({
  headers: async () => h.entetes,
  cookies: async () => h.cookies,
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECTION ${url}`);
  },
}));
vi.mock("next-auth", () => ({
  default: (config: typeof h.config) => {
    h.config = config;
    return { handlers: {}, auth: vi.fn(), signIn: h.signIn, signOut: vi.fn() };
  },
}));
vi.mock("next-auth/providers/credentials", () => ({ default: (c: unknown) => c }));
vi.mock("@/auth.config", () => ({ authConfig: { callbacks: {} } }));
vi.mock("@/lib/auth-jeton-admin", () => ({ rafraichirJetonAdmin: vi.fn() }));
vi.mock("@/lib/auth-password", () => ({ verifyPasswordSafe: h.mdp }));

const { signInAction } = await import("@/features/admin-auth/actions");
const { nomCookieAppareil, nouvelleValeurAppareil } = await import("@/lib/appareil-connu");

const ADRESSE = "prenom@exemple.fr";
const BON = "mot de passe juste";
const FAUX = "mot de passe faux";
const COMPTE = {
  id: "11111111-1111-4111-8111-111111111111",
  email: ADRESSE,
  name: "A",
  role: "super_admin",
  status: "active",
  passwordHash: "x",
  twoFactorEnabled: false,
  twoFactorSecret: null as string | null,
};

let ip = 0;
/** Une adresse neuve par tentative, sauf demande contraire : le plafond par adresse ne joue pas. */
const ipNeuve = () => `203.0.${Math.floor(ip / 250)}.${(ip++ % 250) + 1}`;

async function soumettre(
  email: string,
  password: string,
  o: { ip?: string; cookie?: string; cookies?: string } = {},
): Promise<{ ok: boolean; error?: string } | string> {
  h.entetes = new Headers({
    "x-forwarded-for": o.ip ?? ipNeuve(),
    ...(o.cookie ? { cookie: `${nomCookieAppareil(ADRESSE)}=${o.cookie}` } : {}),
    ...(o.cookies ? { cookie: o.cookies } : {}),
  });
  const f = new FormData();
  f.set("email", email);
  f.set("password", password);
  try {
    return await signInAction({ ok: true }, f);
  } catch (e) {
    return (e as Error).message;
  }
}

/** Appel direct du fournisseur, comme le fait Auth.js. */
function autoriser(champs: Record<string, unknown>, o: { ip?: string; cookie?: string } = {}) {
  const authorize = h.config!.providers[0]!.authorize as (
    c: unknown,
    r: { headers: Headers },
  ) => Promise<unknown>;
  return authorize(champs, {
    headers: new Headers({
      "x-forwarded-for": o.ip ?? ipNeuve(),
      ...(o.cookie ? { cookie: `${nomCookieAppareil(ADRESSE)}=${o.cookie}` } : {}),
    }),
  });
}

/** Exécute ce qui était programmé après la réponse. */
async function apresReponse(): Promise<void> {
  while (h.apres.length > 0) await h.apres.shift()!();
}

const lignes = (): Ligne[] => h.prisma.activityLog.create.mock.calls.map((c) => c[0].data as Ligne);
const alertes = (): Array<{ kind: string; ip?: string; details: Record<string, unknown> }> =>
  h.notify.mock.calls.map((c) => c[0].payload);

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  process.env["AUTH_SECRET"] = "secret de test de la connexion 0123456789";
  delete process.env["SECURITE_ALERTES_ENABLED"];
  h.redis = new FauxRedis();
  h.apres = [];
  h.notify.mockResolvedValue({ ok: true, channels: { telegram: "sent" } });
  h.mdp.mockImplementation(async (hash: string | undefined, p: string) => !!hash && p === BON);
  // La base ignore la casse de l'adresse.
  h.prisma.adminUser.findUnique.mockImplementation(async (a: { where: { email: string } }) =>
    a.where.email.toLowerCase() === ADRESSE ? COMPTE : null,
  );
  h.prisma.adminUser.update.mockResolvedValue({});
  h.prisma.activityLog.create.mockResolvedValue({});
  h.prisma.activityLog.findMany.mockResolvedValue([]);
  h.signIn.mockImplementation(async (_p: string, c: Record<string, unknown>) => {
    const u = await (
      h.config!.providers[0]!.authorize as (c: unknown, r: unknown) => Promise<unknown>
    )(c, { headers: h.entetes });
    if (!u) throw Object.assign(new Error("refus"), { type: "CredentialsSignin" });
  });
});

describe("journal", () => {
  it("un échec écrit une seule ligne, sans adresse ni mot de passe", async () => {
    await soumettre(ADRESSE, FAUX);
    expect(lignes()).toHaveLength(0); // après la réponse seulement
    await apresReponse();
    expect(lignes()).toHaveLength(1);
    expect(lignes()[0]).toMatchObject({
      adminUserId: COMPTE.id,
      action: "auth.login.failed",
      changes: { code: "invalid_password", masquee: "p***@e***" },
    });
    expect(JSON.stringify(lignes())).not.toMatch(/prenom|exemple|mot de passe/);
  });

  it("appel direct du fournisseur : même ligne, une seule", async () => {
    expect(await autoriser({ email: ADRESSE, password: FAUX })).toBeNull();
    await apresReponse();
    expect(lignes()).toHaveLength(1);
    expect(lignes()[0]!.changes).toMatchObject({ code: "invalid_password" });
    expect(JSON.stringify(lignes())).not.toMatch(/prenom|exemple/);
  });

  it("second code refusé via le formulaire : une seule ligne", async () => {
    h.prisma.adminUser.findUnique.mockResolvedValue({
      ...COMPTE,
      twoFactorEnabled: true,
      twoFactorSecret: null,
    });
    const f = new FormData();
    f.set("email", ADRESSE);
    f.set("password", BON);
    f.set("totp", "123456");
    h.entetes = new Headers({ "x-forwarded-for": ipNeuve() });
    expect(await signInAction({ ok: true }, f)).toMatchObject({ ok: false });
    await apresReponse();
    expect(lignes()).toHaveLength(1);
  });

  it("erreur technique d'Auth.js : une ligne, sans le texte de l'erreur", async () => {
    h.signIn.mockRejectedValueOnce(new Error(`panne pour ${ADRESSE}`));
    expect(await soumettre(ADRESSE, BON)).toMatchObject({ ok: false });
    await apresReponse();
    expect(lignes()).toHaveLength(1);
    expect(lignes()[0]!.changes).toMatchObject({ code: "auth_provider_throw" });
    expect(JSON.stringify(lignes())).not.toContain(ADRESSE);
  });

  it("compte existant, inconnu ou suspendu : même réponse, mêmes appels avant la réponse", async () => {
    const releve = async (email: string) => {
      h.prisma.adminUser.findUnique.mockClear();
      h.mdp.mockClear();
      const reponse = await soumettre(email, FAUX);
      const vu = [
        reponse,
        h.prisma.adminUser.findUnique.mock.calls.length,
        h.mdp.mock.calls.length,
        h.prisma.activityLog.create.mock.calls.length,
        h.notify.mock.calls.length,
        h.apres.length,
      ];
      await apresReponse();
      h.prisma.activityLog.create.mockClear();
      return vu;
    };
    const existant = await releve(ADRESSE);
    const inconnu = await releve("personne@exemple.fr");
    h.prisma.adminUser.findUnique.mockResolvedValue({ ...COMPTE, status: "suspended" });
    const suspendu = await releve(ADRESSE);
    expect(inconnu).toEqual(existant);
    expect(suspendu).toEqual(existant);
  });

  it("le nombre de lignes reste borné, le cumul est écrit", async () => {
    for (let i = 0; i < 700; i++) await soumettre(`x${i}@exemple.fr`, FAUX);
    await apresReponse();
    const cumuls = lignes().filter((l) => l.changes?.["code"] === "cumul");
    expect(lignes().length - cumuls.length).toBe(300);
    expect(cumuls.map((l) => l.changes?.["nombre"])).toEqual([301, 601]);
  });

  it("limite générale atteinte : l'échec sur un compte existant est écrit quand même", async () => {
    for (let i = 0; i < 320; i++) await soumettre(`x${i}@exemple.fr`, FAUX);
    await soumettre(ADRESSE, FAUX, { ip: "198.51.100.77" });
    await apresReponse();
    expect(lignes().filter((l) => l.adminUserId === COMPTE.id)).toEqual([
      expect.objectContaining({
        ipAddress: "198.51.100.77",
        changes: expect.objectContaining({ code: "invalid_password" }),
      }),
    ]);
  });

  it("les lignes d'un compte existant restent bornées, le cumul porte le compte", async () => {
    const { signalerEchec } = await import("../journal-connexion");
    for (let i = 0; i < 450; i++) {
      signalerEchec({
        code: "invalid_password",
        ip: "198.51.100.7",
        email: ADRESSE,
        adminUserId: COMPTE.id,
      });
    }
    await apresReponse();
    const cumuls = lignes().filter((l) => l.changes?.["code"] === "cumul");
    expect(lignes().length - cumuls.length).toBe(200);
    expect(cumuls.map((l) => [l.adminUserId, l.changes?.["nombre"]])).toEqual([
      [COMPTE.id, 201],
      [COMPTE.id, 401],
    ]);
  });

  it("sans compte existant : réseau tronqué, jamais l'adresse complète", async () => {
    await soumettre("personne@exemple.fr", FAUX, { ip: "198.51.100.77" });
    await autoriser({ email: "autre@exemple.fr", password: FAUX }, { ip: "2001:db8:1:2:a::9" });
    for (let i = 0; i < 21; i++) await soumettre(`x${i}@exemple.fr`, FAUX, { ip: "192.0.2.44" });
    await apresReponse();
    expect(lignes().at(-1)!.changes).toMatchObject({ code: "refus_ip" });
    expect(new Set(lignes().map((l) => l.ipAddress))).toEqual(
      new Set(["198.51.100.0/24", "2001:db8:1:2::/64", "192.0.2.0/24"]),
    );
  });

  it("compte existant : adresse complète, y compris refus et erreur technique", async () => {
    const adresse = { ip: "198.51.100.77" };
    for (let i = 0; i < 10; i++) await soumettre(ADRESSE, FAUX);
    await soumettre(ADRESSE, FAUX, adresse);
    await soumettre("inconnu@exemple.fr", FAUX, adresse);
    h.redis.vider();
    h.signIn.mockRejectedValueOnce(new Error("panne"));
    await soumettre(ADRESSE, BON, adresse);
    await apresReponse();
    const ipDe = (code: string) =>
      lignes()
        .filter((l) => l.changes?.["code"] === code)
        .map((l) => l.ipAddress);
    expect(ipDe("refus_compte")).toEqual(["198.51.100.77"]);
    expect(ipDe("auth_provider_throw")).toEqual(["198.51.100.77"]);
    expect(ipDe("unknown_email")).toEqual(["198.51.100.0/24"]);
  });

  it("mot de passe juste, second code demandé : une ligne, aucune alerte", async () => {
    h.prisma.adminUser.findUnique.mockResolvedValue({ ...COMPTE, twoFactorEnabled: true });
    for (let i = 0; i < 6; i++) {
      h.prisma.activityLog.create.mockClear();
      expect(await soumettre(ADRESSE, BON, { ip: "198.51.100.77" })).toEqual({
        ok: false,
        error: "Code 2FA requis.",
        requires2FA: true,
      });
      expect(lignes()).toHaveLength(0);
      await apresReponse();
      expect(lignes()).toHaveLength(1);
      expect(lignes()[0]).toMatchObject({
        adminUserId: COMPTE.id,
        action: "auth.login.second_code_requested",
        ipAddress: "198.51.100.77",
      });
      expect(JSON.stringify(lignes())).not.toMatch(/prenom|exemple/);
    }
    expect(h.notify).not.toHaveBeenCalled();
  });

  it("un refus répété laisse une trace, pas une par essai", async () => {
    for (let i = 0; i < 30; i++) await soumettre(ADRESSE, FAUX);
    await apresReponse();
    const refus = lignes().filter((l) => l.changes?.["code"] === "refus_compte");
    expect(refus).toHaveLength(1);
  });
});

describe("compteurs et appareil connu", () => {
  it("la casse de l'adresse ne change pas le compteur", async () => {
    for (let i = 0; i < 10; i++) await soumettre(i % 2 ? ADRESSE : ADRESSE.toUpperCase(), FAUX);
    expect(await soumettre("Prenom@exemple.fr", BON)).toMatchObject({ ok: false });
  });

  it("compteur du compte et compteur de l'appareil : séparés", async () => {
    for (let i = 0; i < 12; i++) await soumettre(ADRESSE, FAUX);
    const connu = nouvelleValeurAppareil(ADRESSE, null, Date.now())!;
    const autreCompte = nouvelleValeurAppareil("autre@exemple.fr", null, Date.now())!;
    const expire = nouvelleValeurAppareil(ADRESSE, null, Date.now() - 400 * 86_400_000)!;
    for (const cookie of [undefined, `${connu}0`, autreCompte, expire]) {
      expect(await soumettre(ADRESSE, BON, cookie ? { cookie } : {})).toMatchObject({ ok: false });
      expect(
        await autoriser({ email: ADRESSE, password: BON }, cookie ? { cookie } : {}),
      ).toBeNull();
    }
    expect(await soumettre(ADRESSE, BON, { cookie: connu })).toMatch(/^REDIRECTION/);
  });

  it("l'appareil connu a son propre compteur", async () => {
    const cookie = nouvelleValeurAppareil(ADRESSE, null, Date.now())!;
    for (let i = 0; i < 10; i++) await soumettre(ADRESSE, FAUX, { cookie });
    expect(await soumettre(ADRESSE, BON, { cookie })).toMatchObject({ ok: false });
    // Et le compteur du compte n'a pas bougé.
    expect(await soumettre(ADRESSE, BON)).toMatch(/^REDIRECTION/);
  });

  it("le cookie est posé après une connexion réussie, jamais après un échec", async () => {
    await soumettre(ADRESSE, FAUX);
    expect(h.cookies.set).not.toHaveBeenCalled();
    await soumettre(ADRESSE, BON);
    expect(h.cookies.set).toHaveBeenCalledOnce();
    expect(h.cookies.set.mock.calls[0]![0]).toBe(nomCookieAppareil(ADRESSE));
  });

  it("deux comptes alternés sur un navigateur : un message chacun, pas un par alternance", async () => {
    const SECOND = { ...COMPTE, id: "22222222-2222-4222-8222-222222222222", email: "b@exemple.fr" };
    h.prisma.adminUser.findUnique.mockImplementation(async (a: { where: { email: string } }) =>
      a.where.email === ADRESSE ? COMPTE : SECOND,
    );
    h.prisma.activityLog.findMany.mockResolvedValue([{ ipAddress: "198.51.100.4" }]);
    const bocal = new Map<string, string>();
    h.cookies.set.mockImplementation((nom: string, valeur: string) => bocal.set(nom, valeur));
    for (let i = 0; i < 6; i++) {
      const cookies = [...bocal].map(([n, v]) => `${n}=${v}`).join("; ");
      const r = await soumettre(i % 2 ? SECOND.email : ADRESSE, BON, {
        ip: "198.51.100.4",
        cookies,
      });
      expect(r).toMatch(/^REDIRECTION/);
      await apresReponse();
    }
    expect(bocal.size).toBe(2);
    expect(h.notify).toHaveBeenCalledTimes(2);
  });

  it("cookie impossible à poser : la connexion aboutit", async () => {
    h.cookies.set.mockImplementationOnce(() => {
      throw new Error("lecture seule");
    });
    expect(await soumettre(ADRESSE, BON)).toMatch(/^REDIRECTION/);
  });
});

describe("alertes internes", () => {
  const echecs = async (n: number, email = ADRESSE) => {
    for (let i = 0; i < n; i++) await soumettre(email, FAUX);
    await apresReponse();
  };

  const GENERALE = "Connexion console : échecs répétés";
  const DU_COMPTE = "Connexion console : échecs répétés sur un compte";
  const de = (kind: string) => alertes().filter((a) => a.kind === kind);

  it("rien sous le seuil, un message au seuil, toujours un seul ensuite", async () => {
    await echecs(4);
    expect(h.notify).not.toHaveBeenCalled();
    await echecs(1);
    expect(h.notify).toHaveBeenCalledOnce();
    await echecs(495);
    expect(de(DU_COMPTE)).toHaveLength(1);
    expect(de(GENERALE)).toHaveLength(1);
    expect(h.notify).toHaveBeenCalledTimes(2);
    expect(h.notify.mock.calls[0]![0]).toMatchObject({
      category: "SECURITY_ALERT",
      sync: true,
      force: true,
    });
    expect(JSON.stringify(alertes())).not.toMatch(/prenom|exemple|mot de passe/);
    expect(alertes()[0]).toMatchObject({ details: { nombre: 5, compte: "p***@e***" } });
  });

  it("adresses inconnues mêlées à un compte visé : l'alerte du compte part, avec son nombre", async () => {
    for (let i = 0; i < 40; i++) await soumettre(`x${i}@exemple.fr`, FAUX);
    await echecs(5);
    expect(de(GENERALE)).toHaveLength(1);
    expect(de(DU_COMPTE)).toEqual([
      expect.objectContaining({
        details: expect.objectContaining({ nombre: 5, compte: "p***@e***" }),
      }),
    ]);
  });

  it("plafond général du jour atteint : l'alerte du compte part quand même", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const debut = Date.UTC(2026, 11, 28, 0, 1);
    for (let heure = 0; heure < 8; heure++) {
      vi.setSystemTime(debut + heure * 3_660_000);
      for (let i = 0; i < 31; i++) await soumettre(`x${i}@exemple.fr`, FAUX);
      await apresReponse();
    }
    expect(de(GENERALE)).toHaveLength(6);
    await echecs(5);
    expect(de(DU_COMPTE)).toHaveLength(1);
  });

  it("deux comptes visés : un message chacun, chacun son nombre", async () => {
    h.prisma.adminUser.findUnique.mockImplementation(async (a: { where: { email: string } }) => ({
      ...COMPTE,
      id: `id-${a.where.email}`,
    }));
    await echecs(5, "a@exemple.fr");
    await echecs(7, "b@exemple.fr");
    expect(de(DU_COMPTE).map((a) => a.details["nombre"])).toEqual([5, 5]);
  });

  it("aucun compteur négatif ni sans expiration, même si le cumul expire pendant l'envoi", async () => {
    h.notify.mockImplementationOnce(async () => {
      for (const cle of h.redis.textes.keys()) {
        if (cle.includes("cumul")) h.redis.textes.delete(cle);
      }
      return { ok: true, channels: { telegram: "sent" } };
    });
    await echecs(5);
    await soumettre(ADRESSE, BON);
    await apresReponse();
    expect(h.notify).toHaveBeenCalledTimes(2);
    expect(h.redis.anomalies()).toEqual([]);
  });

  it("gravité : avertissement pour un appareil ou un réseau nouveau, inchangée pour les échecs", async () => {
    await soumettre(ADRESSE, BON);
    await apresReponse();
    const cookie = nouvelleValeurAppareil(ADRESSE, null, Date.now())!;
    await soumettre(ADRESSE, BON, { cookie });
    await apresReponse();
    await echecs(5);
    expect(h.notify.mock.calls.map((c) => [c[0].payload.kind, c[0].severity])).toEqual([
      ["Connexion console : nouvel appareil", "warn"],
      ["Connexion console : nouveau réseau", "warn"],
      [DU_COMPTE, undefined],
    ]);
  });

  it("nouveaux appareils : le nombre est celui du compte", async () => {
    h.prisma.adminUser.findUnique.mockImplementation(async (a: { where: { email: string } }) => ({
      ...COMPTE,
      id: `id-${a.where.email}`,
    }));
    for (const email of ["a@exemple.fr", "a@exemple.fr", "b@exemple.fr"]) {
      await soumettre(email, BON);
      await apresReponse();
    }
    expect(alertes().map((a) => a.details["nombre"])).toEqual([1, 2, 1]);
  });

  it("adresses inconnues : seul le seuil commun joue", async () => {
    for (let i = 0; i < 29; i++) await soumettre(`x${i}@exemple.fr`, FAUX);
    await apresReponse();
    expect(h.notify).not.toHaveBeenCalled();
    await echecs(1, "y@exemple.fr");
    expect(h.notify).toHaveBeenCalledOnce();
  });

  it("le message suivant donne le nombre depuis le précédent ; le total du jour est borné", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const debut = Date.UTC(2026, 11, 28, 0, 1);
    for (let heure = 0; heure < 20; heure++) {
      vi.setSystemTime(debut + heure * 3_660_000);
      await echecs(6);
    }
    expect(h.notify).toHaveBeenCalledTimes(6);
    // 5 au premier message, puis le 6e de la salve et les 5 suivants.
    expect(alertes().map((a) => a.details["nombre"])).toEqual([5, 6, 6, 6, 6, 6]);
  });

  it("message non remis : nouvel essai plus tard, le cumul est gardé", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.UTC(2026, 11, 28, 9));
    h.notify.mockResolvedValueOnce({ ok: false, channels: { telegram: "failed" } });
    await echecs(5);
    vi.setSystemTime(Date.UTC(2026, 11, 28, 9, 6));
    await echecs(1);
    expect(h.notify).toHaveBeenCalledTimes(2);
    expect(alertes()[1]!.details["nombre"]).toBe(6);
  });

  it("second code refusé : alerte distincte, même pendant le silence des autres", async () => {
    await echecs(5);
    expect(h.notify).toHaveBeenCalledOnce();
    h.prisma.adminUser.findUnique.mockResolvedValue({
      ...COMPTE,
      twoFactorEnabled: true,
      twoFactorSecret: "illisible",
    });
    for (let i = 0; i < 3; i++) {
      await autoriser(
        { email: ADRESSE, password: BON, codeSecours: undefined, totp: "000000" },
        { cookie: nouvelleValeurAppareil(ADRESSE, null, Date.now())! },
      );
    }
    await apresReponse();
    expect(h.notify).toHaveBeenCalledTimes(2);
  });

  it("connexion d'un appareil inconnu : un message, réseau tronqué", async () => {
    expect(await soumettre(ADRESSE, BON, { ip: "198.51.100.77" })).toMatch(/^REDIRECTION/);
    expect(h.notify).not.toHaveBeenCalled();
    await apresReponse();
    expect(h.notify).toHaveBeenCalledOnce();
    expect(h.notify.mock.calls[0]![0]).toMatchObject({ force: true, sync: true });
    expect(alertes()[0]!.ip).toBe("198.51.100.0/24");
    expect(JSON.stringify(alertes())).not.toContain("198.51.100.77");
    expect(lignes()[0]).toMatchObject({
      action: "auth.login.success",
      changes: { appareilConnu: false },
    });
  });

  it("messages nombreux : regroupés", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.UTC(2026, 11, 28, 9));
    for (let i = 0; i < 25; i++) {
      h.redis.ensembles.clear();
      await soumettre(ADRESSE, BON);
      await apresReponse();
    }
    expect(alertes().map((a) => a.details["nombre"])).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 21,
    ]);
  });

  it("appareil connu : message seulement si le réseau est nouveau, une fois", async () => {
    const cookie = nouvelleValeurAppareil(ADRESSE, null, Date.now())!;
    h.prisma.activityLog.findMany.mockResolvedValue([
      { ipAddress: "198.51.100.4" },
      { ipAddress: "2001:db8:1:2:aaaa::1" },
      { ipAddress: null },
    ]);
    await soumettre(ADRESSE, BON, { cookie, ip: "198.51.100.200" });
    await soumettre(ADRESSE, BON, { cookie, ip: "2001:db8:1:2::9" });
    await apresReponse();
    expect(h.notify).not.toHaveBeenCalled();
    await soumettre(ADRESSE, BON, { cookie, ip: "2001:db8:1:3::9" });
    await soumettre(ADRESSE, BON, { cookie, ip: "2001:db8:1:3::8" });
    await apresReponse();
    expect(h.notify).toHaveBeenCalledOnce();
    expect(alertes()[0]!.ip).toBe("2001:db8:1:3::/64");
  });

  it("interrupteur éteint : aucun message, le journal continue", async () => {
    process.env["SECURITE_ALERTES_ENABLED"] = "false";
    await echecs(8);
    await soumettre(ADRESSE, BON);
    await apresReponse();
    expect(h.notify).not.toHaveBeenCalled();
    expect(lignes()).toHaveLength(9);
  });
});

describe("pannes : la connexion ne change pas", () => {
  it("compte sans double authentification : connexion inchangée", async () => {
    expect(await autoriser({ email: ADRESSE, password: BON })).toEqual({
      id: COMPTE.id,
      email: ADRESSE,
      name: "A",
      role: "super_admin",
    });
  });

  it("journal en panne", async () => {
    h.prisma.activityLog.create.mockRejectedValue(new Error("journal"));
    h.prisma.activityLog.findMany.mockRejectedValue(new Error("journal"));
    expect(await soumettre(ADRESSE, FAUX)).toMatchObject({ ok: false });
    expect(await soumettre(ADRESSE, BON)).toMatch(/^REDIRECTION/);
    await expect(apresReponse()).resolves.toBeUndefined();
    expect(h.notify).toHaveBeenCalledOnce(); // le nouvel appareil est annoncé quand même
  });

  it("alerte en panne ou sans réponse", async () => {
    h.notify.mockRejectedValue(new Error("canal"));
    expect(await soumettre(ADRESSE, BON)).toMatch(/^REDIRECTION/);
    await expect(apresReponse()).resolves.toBeUndefined();
    h.notify.mockReturnValue(new Promise(() => {}));
    expect(await soumettre(ADRESSE, BON)).toMatch(/^REDIRECTION/);
  });

  it("Redis muet : même refus qu'avant, aucune ligne ni alerte", async () => {
    h.redis.enPanne = true;
    expect(await soumettre(ADRESSE, BON)).toMatchObject({
      ok: false,
      error: expect.stringContaining("momentanément indisponible"),
    });
    expect(await autoriser({ email: ADRESSE, password: BON })).toBeNull();
    await apresReponse();
    expect(lignes()).toHaveLength(0);
    expect(h.notify).not.toHaveBeenCalled();
  });

  it("Redis muet après la réponse : la connexion est journalisée et annoncée", async () => {
    expect(await soumettre(ADRESSE, BON)).toMatch(/^REDIRECTION/);
    h.redis.enPanne = true;
    await expect(apresReponse()).resolves.toBeUndefined();
    expect(lignes()).toHaveLength(1);
    expect(h.notify).toHaveBeenCalledOnce();
  });

  it("Redis ne répond jamais après la réponse : ligne écrite, nouvel appareil et réseau annoncés", async () => {
    expect(await soumettre(ADRESSE, BON)).toMatch(/^REDIRECTION/);
    const cookie = nouvelleValeurAppareil(ADRESSE, null, Date.now())!;
    expect(await soumettre(ADRESSE, BON, { cookie })).toMatch(/^REDIRECTION/);
    h.redis.sansReponse = true;
    await apresReponse();
    expect(lignes()).toHaveLength(2);
    expect(alertes().map((a) => a.kind)).toEqual([
      "Connexion console : nouvel appareil",
      "Connexion console : nouveau réseau",
    ]);
  });

  it("Redis ne répond jamais après la réponse : l'échec est journalisé", async () => {
    await soumettre(ADRESSE, FAUX);
    await soumettre("personne@exemple.fr", FAUX);
    h.redis.sansReponse = true;
    await apresReponse();
    expect(lignes()).toHaveLength(2);
  }, 10_000);

  it("secret absent : la connexion aboutit, sans cookie", async () => {
    delete process.env["AUTH_SECRET"];
    expect(await soumettre(ADRESSE, BON)).toMatch(/^REDIRECTION/);
    expect(h.cookies.set).not.toHaveBeenCalled();
    await expect(apresReponse()).resolves.toBeUndefined();
  });
});
