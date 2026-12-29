// @vitest-environment node
// La route des flyers 2027 : la garde, le réglage des flyers à prix (éteint), et un vrai PDF au nom de la personne.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { extractText, getDocumentProxy } from "unpdf";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const etat = vi.hoisted(() => ({ dossier: {} as Record<string, unknown> | null, lus: 0 }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.1" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => {
    etat.lus++;
    return etat.dossier;
  },
}));
vi.mock("@/features/apporteurs-reseau/carte-code", () => ({
  assurerCodeCarte: async () => "abcdefghjk",
  urlCarte: (c: string) => `https://exemple.test/c/${c}`,
}));

import {
  CHAMPS,
  FLYERS_2027,
  flyersVisibles,
  telephoneFlyer,
} from "@/features/apporteurs-reseau/supports/flyers-2027/modele";

import { GET } from "./route";

const appel = (cle: string, requete = "") =>
  GET(new Request(`https://exemple.test/x${requete}`), {
    params: Promise.resolve({ id: ID, jeton: "jeton", cle }),
  });

beforeEach(() => {
  etat.lus = 0;
  etat.dossier = {
    id: ID,
    statut: "signe",
    restreint: false,
    prenom: "Camille",
    nom: "Exemple <b>",
    telephone: "+33 6 00 00 00 00",
  };
  vi.stubEnv("APPORTEUR_SUPPORTS_FICHES_ENABLED", "true");
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("flyers 2027", () => {
  it("rend le recto et le verso au nom de la personne, sans rien interpréter du nom", async () => {
    const r = await appel("formations");
    expect(r.status).toBe(200);
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    const pdf = await getDocumentProxy(new Uint8Array(await r.arrayBuffer()));
    expect(pdf.numPages).toBe(2);
    const { text } = await extractText(pdf, { mergePages: true });
    expect(text).toContain("Camille Exemple <b>");
    expect(text).toContain("06 00 00 00 00");
  });

  it("garde cachés les flyers à prix tant que le réglage est éteint", async () => {
    expect(flyersVisibles(false).map((f) => f.cle)).toEqual([
      "automatisations",
      "formations",
      "ce-que-l-ia-apporte",
    ]);
    for (const cle of ["journee-ia", "global", "inconnu"]) {
      expect((await appel(cle)).status).toBe(404);
    }
    expect(etat.lus).toBe(0);
    vi.stubEnv("APPORTEUR_FLYERS_PRIX_ENABLED", "true");
    expect((await appel("journee-ia", "?sortie=imprimeur")).status).toBe(200);
  });

  it("n'existe pas dans l'espace actuel", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "false");
    expect((await appel("formations")).status).toBe(404);
    expect(etat.lus).toBe(0);
  });

  it.each([
    ["non signé", { statut: "contrat_envoye" }],
    ["restreint", { restreint: true }],
    ["sans téléphone", { telephone: null }],
  ])("refuse un dossier %s", async (_nom, changement) => {
    etat.dossier = { ...etat.dossier, ...changement };
    expect((await appel("formations")).status).toBe(404);
  });

  it("a tous ses fichiers, et aucun flyer à prix sous public/", () => {
    for (const f of FLYERS_2027) {
      const publicDe = (face: string) =>
        join("public/images/apporteurs/flyers-2027", `${f.cle}-${face}.webp`);
      for (const face of ["recto", "verso"]) {
        expect(existsSync(`private/apporteurs/flyers-2027/${f.cle}-${face}.jpg`)).toBe(true);
        expect(existsSync(publicDe(face))).toBe(!f.montrePrix);
        if (f.montrePrix) {
          expect(existsSync(`private/apporteurs/flyers-2027/${f.cle}-${face}.webp`)).toBe(true);
        }
      }
    }
    expect(CHAMPS.qr.cote).toBeGreaterThanOrEqual(20);
    expect(telephoneFlyer("0600000000")).toBe("06 00 00 00 00");
  });
});
