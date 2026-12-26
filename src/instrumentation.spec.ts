// Étiquette d'écran du suivi des erreurs (lot 7-E). Données inventées.
import { readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ErrorEvent, Event } from "@sentry/nextjs";

import { piiScrubBeforeSend } from "@/lib/observability/sentry-pii-scrub";

import { etiqueterEcran, MODELES_DECRAN, register } from "./instrumentation";

const { ajouterProcesseur } = vi.hoisted(() => ({ ajouterProcesseur: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({
  addEventProcessor: ajouterProcesseur,
  captureException: vi.fn(),
}));

const ID = "abcdefab-cdef-abcd-efab-cdefabcdefab";
const JETON = "JetonInventePourLeTest_abcdefghij012345678";
const BASE = `https://exemple.invalid/apporteur/dossier/${ID}/${JETON}`;
const M = "/apporteur/dossier/[id]/[jeton]";

const ev = (transaction?: string, url?: string): ErrorEvent => ({
  type: undefined,
  ...(transaction ? { transaction } : {}),
  ...(url ? { request: { url } } : {}),
});

afterEach(() => vi.unstubAllEnvs());

describe("étiquette d'écran", () => {
  it.each([
    ["page", `Page Server Component (${M}/commissions)`, `${BASE}/commissions`, `${M}/commissions`],
    ["route", `GET ${M}/contrat`, `${BASE}/contrat`, `${M}/contrat`],
    [
      "action serveur",
      `POST /apporteur/dossier/${ID}/${JETON}/demandes?a=1`,
      BASE,
      `${M}/demandes`,
    ],
    ["accueil, sans nom", undefined, `${BASE}?email=ok`, M],
    [
      "voir en tant que",
      undefined,
      `/apporteur/dossier/${ID}/voir-en-tant-que/stats`,
      `${M}/stats`,
    ],
    [
      "lien signé",
      undefined,
      `/apporteur/dossier/compte/${ID}/${JETON}`,
      "/apporteur/dossier/compte/[demande]/[signature]",
    ],
    ["route inconnue", undefined, `${BASE}/nouvel-ecran/${ID}`, "autre"],
  ])("%s", (_nom, transaction, url, attendu) => {
    expect(etiqueterEcran(ev(transaction, url)).tags?.["ecran"]).toBe(attendu);
  });

  it("ne pose rien hors de l'espace apporteur, ni sur une mesure de performance", () => {
    expect(etiqueterEcran(ev("GET /fr/appel", "/fr/appel")).tags).toBeUndefined();
    expect(etiqueterEcran<Event>({ type: "transaction", transaction: M }).tags).toBeUndefined();
  });

  it("dit l'espace servi : pilote, non pilote, inconnu", () => {
    const espace = (url?: string) => etiqueterEcran(ev(`GET ${M}/contrat`, url)).tags?.["espace"];
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "");
    vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", "");
    expect(espace(`${BASE}/contrat`)).toBe("actuel");
    expect(espace()).toBe("actuel");
    vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", ID);
    expect(espace(`${BASE}/contrat`)).toBe("v10");
    expect(espace()).toBe("inconnu");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    expect(espace()).toBe("v10");
  });

  it("pose le processeur au démarrage du serveur", async () => {
    vi.stubEnv("NEXT_RUNTIME", "");
    await register();
    expect(ajouterProcesseur).toHaveBeenCalledWith(etiqueterEcran);
  });

  it("ne prend jamais l'identifiant d'un lien signé pour celui de l'apporteur", () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "");
    vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", ID);
    for (const lien of ["compte", "email", "demande-contrat"]) {
      const url = `/apporteur/dossier/${lien}/${ID}/${JETON}`;
      expect(etiqueterEcran(ev(undefined, url)).tags?.["espace"]).toBe("inconnu");
    }
  });

  it("prend l'adresse, et non le gabarit, pour une erreur de gabarit", () => {
    const gabarit = `Layout Server Component (${M})`;
    const tags = etiqueterEcran(ev(gabarit, `${BASE}/commissions`)).tags;
    expect(tags?.["ecran"]).toBe(`${M}/commissions`);
    expect(etiqueterEcran(ev(gabarit)).tags?.["ecran"]).toBe(M);
  });

  it("reste rapide sur une adresse anormale, et ignore les barres de fin", () => {
    const debut = performance.now();
    etiqueterEcran(ev(undefined, `/apporteur/${"/".repeat(50_000)}x`));
    expect(performance.now() - debut).toBeLessThan(500);
    expect(etiqueterEcran(ev(undefined, `${BASE}/aide///`)).tags?.["ecran"]).toBe(`${M}/aide`);
  });

  it("les étiquettes ne portent ni jeton ni identifiant, et traversent le nettoyage", () => {
    const e = etiqueterEcran(ev(`POST /apporteur/dossier/${ID}/${JETON}/aide`, BASE));
    const tags = { ...piiScrubBeforeSend(e)?.tags };
    expect(tags).toEqual({ ecran: `${M}/aide`, espace: "actuel" });
    expect(JSON.stringify(tags)).not.toContain(ID);
    expect(JSON.stringify(tags)).not.toContain(JETON);
  });

  it("la liste fermée suit les écrans du code", () => {
    const fichiers = readdirSync("src/app/apporteur", { recursive: true, encoding: "utf8" })
      .map((f) => f.replaceAll("\\", "/"))
      .filter((f) => /(^|\/)(page\.tsx|route\.ts)$/.test(f))
      .map((f) => `/apporteur/${f.replace(/\/?(page\.tsx|route\.ts)$/, "")}`);
    expect([...MODELES_DECRAN].sort()).toEqual(fichiers.sort());
  });
});
