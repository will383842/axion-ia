// @vitest-environment node
/**
 * Espace client (ADR 0086, lot L4) : ce que le proxy fait des chemins de l'espace, et de rien d'autre.
 * Le proxy réel est exécuté ; seuls Auth.js et next-intl sont doublés.
 */
import { NextRequest, NextResponse, type NextFetchEvent } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ default: () => ({ auth: (h: unknown) => h }) }));
vi.mock("next-intl/middleware", () => ({ default: () => () => NextResponse.next() }));

import proxy from "@/proxy";
import { COOKIE_PRE_ENTREE, COOKIE_SESSION } from "@/server/espace-client/routes";

const appeler = async (chemin: string, init: { method?: string; cookie?: string } = {}) =>
  (await proxy(
    new NextRequest(`https://axion-ia.com${chemin}`, {
      method: init.method ?? "GET",
      ...(init.cookie ? { headers: { cookie: init.cookie } } : {}),
    }),
    {} as NextFetchEvent,
  )) as Response;
const reecrit = (r: Response) => r.headers.get("x-middleware-rewrite");
const DEMANDE = "https://axion-ia.com/fr/espace-client/demander-acces";

describe("sans cookie de session", () => {
  it.each(["/fr/espace-client", "/fr/espace-client/documents/12", "/fr/espace-client?x=1"])(
    "%s rend « demander un lien », sans redirection qui trahirait un espace fermé",
    async (chemin) => {
      const r = await appeler(chemin);
      expect(reecrit(r)).toBe(DEMANDE);
      expect(r.headers.get("location")).toBeNull();
      expect(r.headers.get("content-security-policy")).toBeTruthy();
    },
  );

  it("un cookie vide ou de pré-entrée ne suffit pas", async () => {
    for (const cookie of [`${COOKIE_SESSION}=`, `${COOKIE_PRE_ENTREE}=abc`]) {
      expect(reecrit(await appeler("/fr/espace-client", { cookie }))).toBe(DEMANDE);
    }
  });

  it("les pages d'accès, un POST, une session présente : rien n'est réécrit", async () => {
    for (const chemin of ["acces/unJeton", "acces/entrer", "acces-invalide", "demander-acces"]) {
      expect(reecrit(await appeler(`/fr/espace-client/${chemin}`)), chemin).toBeNull();
    }
    expect(reecrit(await appeler("/fr/espace-client", { method: "POST" }))).toBeNull();
    const cookie = `${COOKIE_SESSION}=abc`;
    expect(reecrit(await appeler("/fr/espace-client", { cookie }))).toBeNull();
  });
});

describe("en-têtes", () => {
  it.each([
    "/fr/espace-client",
    "/fr/espace-client/acces/unJeton",
    "/fr/espace-client/demander-acces",
  ])("%s : no-store, noindex, no-referrer", async (chemin) => {
    const h = (await appeler(chemin)).headers;
    expect(h.get("cache-control")).toBe("private, no-store");
    expect(h.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(h.get("referrer-policy")).toBe("no-referrer");
  });

  it.each(["/fr/a-propos", "/fr/espace-client-presentation", "/fr/portail/demander-acces"])(
    "%s : inchangé",
    async (chemin) => {
      const r = await appeler(chemin);
      expect(reecrit(r)).toBeNull();
      expect(r.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
      expect(r.headers.get("cache-control")).toBeNull();
      expect(r.headers.get("x-robots-tag")).toBeNull();
    },
  );
});
