// @vitest-environment node
// La route du catalogue 2027 : chaque garde (comme pour le flyer), puis un vrai PDF sur un faux fond.
import { extractText, getDocumentProxy } from "unpdf";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const etat = vi.hoisted(() => ({
  dossier: {} as Record<string, unknown> | null,
  lus: 0,
  objets: new Map<string, Buffer>(),
  cles: [] as string[],
  code: "abcdefghjk" as string | null,
  debit: true,
  limites: [] as { cle: string; limit: number; windowSec: number }[],
  qr: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.1" }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (cle: string, o: { limit: number; windowSec: number }) => {
    etat.limites.push({ cle, limit: o.limit, windowSec: o.windowSec });
    return { allowed: etat.debit };
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async (_id: string, jeton: string) => {
    etat.lus++;
    return jeton === "jeton" ? etat.dossier : null;
  },
}));
vi.mock("@/features/apporteurs-reseau/documents-prives", async (original) => ({
  ...(await original<object>()),
  lirePdfPrive: async (cle: string) => {
    etat.cles.push(cle);
    return etat.objets.get(cle) ?? null;
  },
}));
vi.mock("@/features/apporteurs-reseau/carte-code", () => ({
  assurerCodeCarte: async () => etat.code,
  urlCarte: (c: string) => {
    etat.qr.push(c);
    return `https://exemple.test/c/${c}`;
  },
}));

import { CLE_R2_CATALOGUE_2027 } from "@/features/apporteurs-reseau/documents-prives";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { fabriquerFond } from "@/features/apporteurs-reseau/supports/catalogue-2027/__tests__/fond-essai";

import { GET } from "./route";

const CLE_IMPRIMEUR = "documents-apporteurs/catalogue-2027-apporteur-imprimeur.pdf";
let fond: Buffer;
let grand: Buffer;

const appel = (requete = "", id = ID, jeton = "jeton") =>
  GET(new Request(`https://exemple.test/x${requete}`), {
    params: Promise.resolve({ id, jeton }),
  });
const textePage16 = async (r: Response) => {
  const pdf = await getDocumentProxy(new Uint8Array(await r.arrayBuffer()));
  return (await extractText(pdf, { mergePages: false })).text[15]!;
};

beforeAll(async () => {
  fond = await fabriquerFond();
  grand = await fabriquerFond({ imprimeur: true });
}, 60_000);
beforeEach(() => {
  Object.assign(etat, { lus: 0, cles: [], code: "abcdefghjk", debit: true, limites: [], qr: [] });
  etat.objets = new Map([[CLE_R2_CATALOGUE_2027, fond]]);
  etat.dossier = {
    id: ID,
    statut: "signe",
    restreint: false,
    prenom: "Camille",
    nom: "Martin",
    telephone: "+33 6 00 00 00 00",
  };
  vi.stubEnv("APPORTEUR_CATALOGUE_2027_ENABLED", "true");
  vi.stubEnv("APPORTEUR_SUPPORTS_FICHES_ENABLED", "true");
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("catalogue 2027 : la route", () => {
  it("rend le catalogue au nom de la personne, avec les en-têtes privés", async () => {
    const r = await appel();
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("application/pdf");
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(r.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(r.headers.get("Referrer-Policy")).toBe("same-origin");
    expect(r.headers.get("Content-Disposition")).toBe(
      'inline; filename="axion-ia-catalogue-2027.pdf"',
    );
    const t = await textePage16(r);
    expect(t).toContain("Camille Martin");
    expect(t).toContain("06 00 00 00 00");
    expect(etat.cles).toEqual([CLE_R2_CATALOGUE_2027]);
    expect(etat.qr).toEqual(["abcdefghjk"]);
  });

  it("« dl=1 » télécharge", async () => {
    expect((await appel("?dl=1")).headers.get("Content-Disposition")).toMatch(/^attachment/);
  });

  it("sans téléphone : le document reste disponible, sans numéro", async () => {
    etat.dossier = { ...etat.dossier, telephone: null };
    const r = await appel();
    expect(r.status).toBe(200);
    const t = await textePage16(r);
    expect(t).toContain("Camille Martin");
    expect(t).not.toMatch(/\d{2} \d{2}/);
  });

  it("sans code de carte : le document reste disponible", async () => {
    etat.code = null;
    expect((await appel()).status).toBe(200);
    expect(etat.qr).toEqual([]);
  });

  it("imprimeur : lit le second fichier ; absent : 404", async () => {
    expect((await appel("?sortie=imprimeur")).status).toBe(404);
    etat.objets.set(CLE_IMPRIMEUR, grand);
    const r = await appel("?sortie=imprimeur&dl=1");
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Disposition")).toContain("axion-ia-catalogue-2027-imprimeur.pdf");
  });

  it.each([
    ["APPORTEUR_CATALOGUE_2027_ENABLED", ""],
    ["APPORTEUR_CATALOGUE_2027_ENABLED", "TRUE"],
    ["APPORTEUR_SUPPORTS_FICHES_ENABLED", "false"],
    ["APPORTEUR_ESPACE_V10_ENABLED", "false"],
  ])("%s = « %s » : 404, sans base ni stockage", async (cle, valeur) => {
    vi.stubEnv(cle, valeur);
    expect((await appel()).status).toBe(404);
    expect(etat.lus).toBe(0);
    expect(etat.cles).toEqual([]);
    expect(etat.limites).toEqual([]);
  });

  it.each([
    ["non signé", { statut: "contrat_envoye" }],
    ["restreint", { restreint: true }],
  ])("refuse un dossier %s", async (_n, changement) => {
    etat.dossier = { ...etat.dossier, ...changement };
    expect((await appel()).status).toBe(404);
    expect(etat.cles).toEqual([]);
  });

  it("refuse un lien faux et le lien d'exemple", async () => {
    expect((await appel("", ID, "faux")).status).toBe(404);
    etat.lus = 0;
    expect((await appel("", ID_DOSSIER_EXEMPLE)).status).toBe(404);
    expect(etat.lus).toBe(0);
    expect(etat.cles).toEqual([]);
  });

  it("limite propre : 10 par quart d'heure", async () => {
    await appel();
    expect(etat.limites[0]).toMatchObject({ limit: 10, windowSec: 900 });
    expect(etat.limites[0]!.cle).toMatch(/^apporteur-dossier:catalogue:/);
    etat.debit = false;
    expect((await appel()).status).toBe(429);
  });

  it.each([15, 48])("fond de %i pages : non servi, erreur journalisée", async (pages) => {
    etat.objets.set(CLE_R2_CATALOGUE_2027, await fabriquerFond({ pages }));
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await appel()).status).toBe(404);
    expect(journal).toHaveBeenCalledWith("[catalogue-pdf] assemblage en échec", expect.anything());
    journal.mockRestore();
  });

  it("document absent ou illisible : 404 neutre", async () => {
    etat.objets.clear();
    const r = await appel();
    expect(r.status).toBe(404);
    expect(await r.text()).toBe("Page introuvable.");
    etat.objets.set(CLE_R2_CATALOGUE_2027, Buffer.from("%PDF-1.7 abîmé"));
    const muet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await appel()).status).toBe(404);
    muet.mockRestore();
  });
});
