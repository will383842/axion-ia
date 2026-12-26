// Étiquette d'écran du suivi des erreurs (lot 7-E). Données inventées.
import { readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ErrorEvent, Event } from "@sentry/nextjs";

import { piiScrubBeforeSend } from "@/lib/observability/sentry-pii-scrub";

import { etiqueterEcran, MODELES_DECRAN } from "./instrumentation";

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

  it("les étiquettes ne portent ni jeton ni identifiant, et traversent le nettoyage", () => {
    const e = etiqueterEcran(ev(`POST /apporteur/dossier/${ID}/${JETON}/aide`, BASE));
    const tags = { ...piiScrubBeforeSend(e)?.tags };
    expect(tags).toEqual({ ecran: `${M}/aide`, espace: "actuel" });
    expect(JSON.stringify(tags)).not.toContain(ID);
    expect(JSON.stringify(tags)).not.toContain(JETON);
  });

  it("la liste fermée suit les écrans du code", () => {
    const fichiers = readdirSync("src/app/apporteur", { recursive: true, encoding: "utf8" })
      .filter((f) => /(^|\/)(page\.tsx|route\.ts)$/.test(f))
      .map((f) => `/apporteur/${f.replace(/\/?(page\.tsx|route\.ts)$/, "")}`);
    expect([...MODELES_DECRAN].sort()).toEqual(fichiers.sort());
  });
});
