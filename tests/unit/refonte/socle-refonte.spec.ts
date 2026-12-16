import { describe, it, expect, vi, beforeEach } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const { authMock, enableMock, disableMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  enableMock: vi.fn(),
  disableMock: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: authMock }));
vi.mock("next/headers", () => ({
  draftMode: async () => ({ isEnabled: false, enable: enableMock, disable: disableMock }),
}));

import { GET } from "@/app/api/refonte/apercu/route";
import { REFONTE } from "@/lib/refonte/pages";
import { ROUTES } from "@/lib/routes";
import { tousLesLiens } from "@/components/nav/v2027/nav-registre";
import type { NextRequest } from "next/server";

function requete(query: string): NextRequest {
  const url = new URL(`https://axion-ia.com/api/refonte/apercu${query}`);
  return { nextUrl: url } as unknown as NextRequest;
}

beforeEach(() => {
  authMock.mockReset();
  enableMock.mockReset();
  disableMock.mockReset();
});

describe("route d'aperçu de la refonte", () => {
  it("401 sans session, aucun cookie", async () => {
    authMock.mockResolvedValue(null);
    const r = await GET(requete("?on=1"));
    expect(r.status).toBe(401);
    expect(enableMock).not.toHaveBeenCalled();
  });

  it("403 pour un rôle non admin, aucun cookie", async () => {
    authMock.mockResolvedValue({ user: { role: "editor" } });
    const r = await GET(requete("?on=1"));
    expect(r.status).toBe(403);
    expect(enableMock).not.toHaveBeenCalled();
    expect(disableMock).not.toHaveBeenCalled();
  });

  it("admin : on=1 active le brouillon, redirige vers /fr, noindex", async () => {
    authMock.mockResolvedValue({ user: { role: "admin" } });
    const r = await GET(requete("?on=1"));
    expect(enableMock).toHaveBeenCalledOnce();
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe("/fr");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
    expect(r.headers.get("cache-control")).toBe("no-store");
  });

  it("super_admin : on=0 désactive", async () => {
    authMock.mockResolvedValue({ user: { role: "super_admin" } });
    const r = await GET(requete("?on=0"));
    expect(disableMock).toHaveBeenCalledOnce();
    expect(r.status).toBe(307);
  });

  it("paramètre absent ou inconnu : 400, rien n'est posé", async () => {
    authMock.mockResolvedValue({ user: { role: "admin" } });
    expect((await GET(requete(""))).status).toBe(400);
    expect((await GET(requete("?on=oui"))).status).toBe(400);
    expect(enableMock).not.toHaveBeenCalled();
  });
});

describe("interrupteur", () => {
  it("REFONTE vaut 'ancienne' partout", () => {
    expect(REFONTE).toEqual({ header: "ancienne", footer: "ancienne" });
  });
});

describe("registre de navigation v2027", () => {
  const racine = resolve(__dirname, "../../..");
  const config = readFileSync(resolve(racine, "next.config.ts"), "utf8");
  const routing = readFileSync(resolve(racine, "src/i18n/routing.ts"), "utf8");
  const routes = new Set<string>(Object.values(ROUTES) as string[]);
  /** Une page existe sur disque sous `src/app/[locale]` (segment dynamique `[slug]` accepté). */
  const pageSurDisque = (h: string): boolean => {
    let dir = resolve(racine, "src/app/[locale]");
    for (const seg of h.split("/").filter(Boolean)) {
      const direct = resolve(dir, seg);
      if (existsSync(direct)) {
        dir = direct;
        continue;
      }
      const dyn = readdirSync(dir).find((n) => /^\[[^.\]]+\]$/.test(n));
      if (!dyn) return false;
      dir = resolve(dir, dyn);
    }
    return existsSync(resolve(dir, "page.tsx"));
  };
  const existe = (h: string) =>
    pageSurDisque(h) ||
    routes.has(h) ||
    routing.includes(`"${h}"`) ||
    config.includes(`"${h}"`) ||
    config.includes(`"/fr${h}"`);

  it("chaque href existe dans ROUTES ou dans les redirections de next.config", () => {
    const manquants = tousLesLiens()
      .filter((l) => !l.horsRoutage)
      // Une page « à créer » (champ `repli`) peut manquer tant que son repli existe.
      .map((l) => (l.repli ? l.repli : l.href).split(/[?#]/)[0])
      .filter((h) => !existe(h) && !h.endsWith(".xml"));
    expect(manquants).toEqual([]);
  });

  it("aucun hex ni rgba en dur dans la feuille de style", () => {
    const css = readFileSync(resolve(racine, "src/components/nav/v2027/nav-2027.css"), "utf8");
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|%23|rgba?\(/);
    expect(css).toMatch(/:root:has\(\.nv-hd\)/);
  });
});
