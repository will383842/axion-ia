/**
 * Connexion : code TOTP à usage unique, code de secours, adresse IP.
 *
 * Chaque cas doit ROUGIR si la protection correspondante saute :
 *   - le même code TOTP présenté deux fois (anti-rejeu Redis) ;
 *   - le même code de secours présenté deux fois ;
 *   - le callback `credentials` appelé directement : l'adresse du corps du
 *     formulaire est ignorée, seule celle des en-têtes compte ;
 *   - table des codes absente + code TOTP valide = connexion réussie (le site
 *     ne dépend jamais de la migration pour la connexion par TOTP).
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { current2FACode, generate2FASecret } from "@/lib/auth-2fa";
import { chiffrerSecret2FA } from "@/lib/auth-2fa-secret";
import { empreinteCodeSecours } from "@/lib/auth-codes-secours";

const ID = "admin-1";
const CODE_SECOURS = "ABCDEFGH23456723";
const SECRET = generate2FASecret("a@example.com").secret;

type Authorize = (raw: unknown, requete?: unknown) => Promise<unknown>;

const h = vi.hoisted(() => ({
  config: null as null | { providers: Array<{ authorize: unknown }> },
  vus: new Set<string>(),
  utilises: new Set<string>(),
  tableAbsente: false,
  prisma: {
    adminUser: { findUnique: vi.fn(), update: vi.fn() },
    activityLog: { create: vi.fn() },
    adminCodeSecours: { updateMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("next-auth", () => ({
  default: (config: typeof h.config) => {
    h.config = config;
    return { handlers: {}, auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn() };
  },
}));
vi.mock("next-auth/providers/credentials", () => ({ default: (c: unknown) => c }));
vi.mock("@/auth.config", () => ({ authConfig: { callbacks: {} } }));
vi.mock("@/lib/auth-jeton-admin", () => ({ rafraichirJetonAdmin: vi.fn() }));
vi.mock("@/lib/auth-password", () => ({ verifyPasswordSafe: vi.fn(async () => true) }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, panne: false })),
}));
vi.mock("@/lib/redis", () => ({
  redis: {
    set: vi.fn(async (cle: string) => (h.vus.has(cle) ? null : (h.vus.add(cle), "OK"))),
  },
}));

function requete(ip: string) {
  return { headers: new Headers({ "x-forwarded-for": ip }) };
}

async function authorize(): Promise<Authorize> {
  await import("@/auth");
  return h.config!.providers[0]!.authorize as Authorize;
}

const base = { email: "a@example.com", password: "mot de passe essai" };

beforeEach(() => {
  process.env["PII_ENCRYPTION_KEY"] = "a".repeat(64);
  process.env["AUTH_SECRET"] = "secret de test des codes de secours 0123456789";
  vi.clearAllMocks();
  h.vus.clear();
  h.utilises.clear();
  h.tableAbsente = false;
  h.prisma.adminUser.findUnique.mockResolvedValue({
    id: ID,
    email: "a@example.com",
    name: "A",
    role: "admin",
    status: "active",
    passwordHash: "x",
    twoFactorEnabled: true,
    twoFactorSecret: chiffrerSecret2FA(ID, SECRET),
  });
  h.prisma.adminUser.update.mockResolvedValue({});
  h.prisma.activityLog.create.mockResolvedValue({});
  // La table des codes : une empreinte ne peut être consommée qu'une fois.
  h.prisma.adminCodeSecours.updateMany.mockImplementation(
    async (a: { where: { codeHash?: string; usedAt: null } }) => {
      if (h.tableAbsente) throw Object.assign(new Error("absente"), { code: "P2021" });
      const e = a.where.codeHash ?? "";
      if (e !== empreinteCodeSecours(ID, CODE_SECOURS) || h.utilises.has(e)) return { count: 0 };
      h.utilises.add(e);
      return { count: 1 };
    },
  );
  h.prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(h.prisma));
});

describe("code TOTP", () => {
  it("accepté une fois, refusé la seconde (même code, même compte)", async () => {
    const a = await authorize();
    const totp = current2FACode(SECRET);
    expect(await a({ ...base, totp }, requete("203.0.113.5"))).toMatchObject({ id: ID });
    expect(await a({ ...base, totp }, requete("203.0.113.5"))).toBeNull();
  });

  it("table des codes absente + code TOTP valide : connexion réussie, table jamais lue", async () => {
    h.tableAbsente = true;
    const a = await authorize();
    expect(
      await a({ ...base, totp: current2FACode(SECRET) }, requete("203.0.113.5")),
    ).toMatchObject({ id: ID });
    expect(h.prisma.adminCodeSecours.updateMany).not.toHaveBeenCalled();
    expect(h.prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("code de secours", () => {
  it("accepté une fois, refusé la seconde, tirets et minuscules admis", async () => {
    const a = await authorize();
    const saisie = "abcd-efgh-2345-6723";
    expect(await a({ ...base, codeSecours: saisie }, requete("203.0.113.5"))).toMatchObject({
      id: ID,
    });
    expect(await a({ ...base, codeSecours: saisie }, requete("203.0.113.5"))).toBeNull();
  });

  it("un code faux est refusé", async () => {
    const a = await authorize();
    expect(
      await a({ ...base, codeSecours: "AAAAAAAAAAAAAAAA" }, requete("203.0.113.5")),
    ).toBeNull();
  });

  it("table absente : refus, sans exception", async () => {
    h.tableAbsente = true;
    const a = await authorize();
    expect(await a({ ...base, codeSecours: CODE_SECOURS }, requete("203.0.113.5"))).toBeNull();
  });

  it("le texte « undefined » du formulaire vaut « absent » ; un code et un TOTP ensemble sont refusés", async () => {
    const a = await authorize();
    expect(
      await a(
        { ...base, totp: current2FACode(SECRET), codeSecours: "undefined" },
        requete("203.0.113.5"),
      ),
    ).toMatchObject({ id: ID });
    expect(
      await a(
        { ...base, totp: current2FACode(SECRET), codeSecours: CODE_SECOURS },
        requete("203.0.113.5"),
      ),
    ).toBeNull();
  });
});

describe("adresse IP : callback appelé directement", () => {
  it("l'adresse du corps du formulaire est ignorée", async () => {
    const a = await authorize();
    await a(
      { ...base, totp: current2FACode(SECRET), ipAddress: "198.51.100.77" },
      requete("203.0.113.5"),
    );
    const ecrit = JSON.stringify([
      h.prisma.adminUser.update.mock.calls,
      h.prisma.activityLog.create.mock.calls,
    ]);
    expect(ecrit).not.toContain("198.51.100.77");
  });

  it("sans en-têtes : adresse inconnue, jamais celle du corps", async () => {
    const a = await authorize();
    await a({ ...base, totp: current2FACode(SECRET), ipAddress: "198.51.100.77" });
    expect(JSON.stringify(h.prisma.adminUser.update.mock.calls)).not.toContain("198.51.100.77");
  });
});
