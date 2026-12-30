// @vitest-environment node

/** Cache court de `/fr/appel` : chaque condition, une par une, contre un témoin qui passe. */
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { SITE_URL } from "@/lib/site-url";
import { peutRecevoirLeCacheCourtAppel } from "../cache-court-appel";

const ALLUME = { APPEL_CACHE_COURT: "true" };
const SUIVI = { ...ALLUME, CONTENT_CHAINE_SUIVI: "true" };
const NAVIGATEUR = { accept: "text/html,application/xhtml+xml,*/*;q=0.8" };
const ARTICLE = `${SITE_URL}/fr/blog/un-article`;

interface Demande {
  methode?: string;
  chemin?: string;
  entetes?: Record<string, string>;
}

function juger(d: Demande = {}, env: Record<string, string | undefined> = ALLUME): boolean {
  const req = new NextRequest(`https://axion-ia.com${d.chemin ?? "/fr/appel"}`, {
    method: d.methode ?? "GET",
    headers: { ...NAVIGATEUR, ...d.entetes },
  });
  return peutRecevoirLeCacheCourtAppel(req, env);
}

describe("peutRecevoirLeCacheCourtAppel", () => {
  it("témoin : visiteur anonyme, GET /fr/appel, drapeau allumé", () => {
    expect(juger()).toBe(true);
    expect(juger({ entetes: { "sec-fetch-dest": "document" } })).toBe(true);
    expect(juger({ entetes: { cookie: "NEXT_LOCALE=fr; axion_utm=x" } })).toBe(true);
  });

  it.each([undefined, "", "1", "TRUE", " true", "false"])("drapeau %j : éteint", (v) => {
    expect(juger({}, { APPEL_CACHE_COURT: v })).toBe(false);
  });

  it.each(["HEAD", "POST", "PUT", "DELETE", "OPTIONS"])("méthode %s", (methode) => {
    expect(juger({ methode })).toBe(false);
  });

  it.each(["/appel", "/en/appel", "/fr", "/fr/appel/", "/fr/appel/reserver", "/fr/appels"])(
    "chemin %s",
    (chemin) => {
      expect(juger({ chemin })).toBe(false);
    },
  );

  it.each(["?depuis=x", "?rdv=diagnostic", "?utm_source=tv", "?x"])("paramètre %s", (q) => {
    expect(juger({ chemin: `/fr/appel${q}` })).toBe(false);
  });

  it.each([
    "rsc",
    "next-router-prefetch",
    "next-router-state-tree",
    "next-router-segment-prefetch",
  ])("en-tête du routeur %s", (nom) => {
    expect(juger({ entetes: { [nom]: "1" } })).toBe(false);
  });

  it("Accept sans text/html (ce que le proxy voit d'une requête RSC)", () => {
    expect(juger({ entetes: { accept: "*/*" } })).toBe(false);
  });

  it.each(["empty", "iframe"])("Sec-Fetch-Dest %s", (dest) => {
    expect(juger({ entetes: { "sec-fetch-dest": dest } })).toBe(false);
  });

  it.each([
    "authjs.session-token",
    "__Secure-authjs.session-token",
    "__Secure-authjs.session-token.0",
    "__Secure-authjs.session-token.1",
    "__prerender_bypass",
    "__next_preview_data",
  ])("cookie %s", (nom) => {
    expect(juger({ entetes: { cookie: `${nom}=v` } })).toBe(false);
  });

  it("Referer d'un article, suivi allumé : jamais", () => {
    expect(juger({ entetes: { referer: ARTICLE } }, SUIVI)).toBe(false);
    expect(
      juger({ entetes: { referer: ARTICLE.replace("https://", "https://www.") } }, SUIVI),
    ).toBe(false);
  });

  it("Referer d'un article, suivi éteint : la page ne le lit pas", () => {
    expect(juger({ entetes: { referer: ARTICLE } })).toBe(true);
  });

  it("suivi allumé, Referer qui n'est pas un article de chez nous : accepté", () => {
    for (const referer of [`${SITE_URL}/fr/tarifs`, "https://exemple.org/fr/blog/un-article"]) {
      expect(juger({ entetes: { referer } }, SUIVI)).toBe(true);
    }
  });
});
