// @vitest-environment node
// La route des flyers à remplir : chaque garde, puis de vrais PDF sur des fonds fabriqués.
import { extractText, getDocumentProxy } from "unpdf";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ID_2 = "7a2d3b4c-5e6f-4071-9b8c-0d1e2f3a4b5c";
const etat = vi.hoisted(() => ({
  dossiers: new Map<string, Record<string, unknown>>(),
  lus: 0,
  objets: new Map<string, Buffer>(),
  cles: [] as string[],
  codes: new Map<string, string>(),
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
  lireDossierParLien: async (id: string, jeton: string) => {
    etat.lus++;
    return jeton === "jeton" ? (etat.dossiers.get(id) ?? null) : null;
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
  assurerCodeCarte: async (id: string) => etat.codes.get(id) ?? null,
  urlCarte: (c: string) => {
    const url = `https://exemple.test/c/${c}`;
    etat.qr.push(url);
    return url;
  },
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { fabriquerFondA5 } from "@/features/apporteurs-reseau/supports/flyers-a5/__tests__/fond-essai";
import { flyerA5 } from "@/features/apporteurs-reseau/supports/flyers-a5/modele";

import { GET } from "./route";

const CLE_FOND = "documents-apporteurs/tresorerie-fond.pdf";
let fond: Buffer;
let fondUnePage: Buffer;

const appel = (o: { requete?: string; id?: string; jeton?: string; cle?: string } = {}) =>
  GET(new Request(`https://exemple.test/x${o.requete ?? ""}`), {
    params: Promise.resolve({
      id: o.id ?? ID,
      jeton: o.jeton ?? "jeton",
      cle: o.cle ?? "tresorerie",
    }),
  });
const textes = async (r: Response) => {
  const pdf = await getDocumentProxy(new Uint8Array(await r.arrayBuffer()));
  return (await extractText(pdf, { mergePages: false })).text;
};
const dossier = (id: string, prenom: string, nom: string, telephone: string) => ({
  id,
  statut: "signe",
  restreint: false,
  prenom,
  nom,
  telephone,
});

beforeAll(async () => {
  fond = await fabriquerFondA5(flyerA5("tresorerie")!);
  fondUnePage = await fabriquerFondA5(flyerA5("tresorerie")!, { pages: 1 });
});
beforeEach(() => {
  Object.assign(etat, { lus: 0, cles: [], debit: true, limites: [], qr: [] });
  etat.objets = new Map([[CLE_FOND, fond]]);
  etat.codes = new Map([
    [ID, "abcdefghjk"],
    [ID_2, "mnpqrstuvw"],
  ]);
  etat.dossiers = new Map([
    [ID, dossier(ID, "Camille", "Martin", "+33 6 00 00 00 00")],
    [ID_2, dossier(ID_2, "Sacha", "Durand", "+33 6 11 11 11 11")],
  ]);
  vi.stubEnv("APPORTEUR_FLYERS_A5_ENABLED", "true");
  vi.stubEnv("APPORTEUR_SUPPORTS_FICHES_ENABLED", "true");
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("flyers à remplir : la route", () => {
  it("rend le flyer au nom de la personne, sur les deux faces, en-têtes privés", async () => {
    const r = await appel();
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("application/pdf");
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(r.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(r.headers.get("Content-Disposition")).toBe(
      'inline; filename="axion-ia-flyer-tresorerie.pdf"',
    );
    const t = await textes(r);
    for (const face of t) {
      expect(face).toContain("Camille Martin");
      expect(face).toContain("06 00 00 00 00");
      expect(face).not.toContain("axion-ia.com");
    }
    expect(etat.cles).toEqual([CLE_FOND]);
    expect(etat.qr).toEqual(["https://exemple.test/c/abcdefghjk"]);
  });

  it("deux apporteurs : chacun son nom et son QR", async () => {
    const a = await textes(await appel());
    const b = await textes(await appel({ id: ID_2 }));
    expect(a[0]).not.toContain("Sacha");
    expect(b[0]).toContain("Sacha Durand");
    expect(b[0]).not.toContain("Camille");
    expect(etat.qr).toEqual([
      "https://exemple.test/c/abcdefghjk",
      "https://exemple.test/c/mnpqrstuvw",
    ]);
  });

  it("« imprimeur » et « dl=1 » : nom de fichier neutre", async () => {
    const r = await appel({ requete: "?sortie=imprimeur&dl=1" });
    expect(r.headers.get("Content-Disposition")).toMatch(
      /^attachment; filename="axion-ia-flyer-tresorerie-imprimeur\.pdf"$/,
    );
  });

  it.each([
    ["APPORTEUR_FLYERS_A5_ENABLED", ""],
    ["APPORTEUR_FLYERS_A5_ENABLED", "TRUE"],
    ["APPORTEUR_SUPPORTS_FICHES_ENABLED", "false"],
    ["APPORTEUR_ESPACE_V10_ENABLED", "false"],
  ])("%s = « %s » : page absente, sans base ni stockage", async (cle, valeur) => {
    vi.stubEnv(cle, valeur);
    const r = await appel();
    expect(r.status).toBe(404);
    expect(await r.text()).toBe("Page introuvable.");
    expect([etat.lus, etat.cles.length, etat.limites.length]).toEqual([0, 0, 0]);
  });

  it("clé inconnue : rien n'est lu", async () => {
    expect((await appel({ cle: "../secret" })).status).toBe(404);
    expect([etat.lus, etat.cles.length, etat.limites.length]).toEqual([0, 0, 0]);
  });

  it.each([
    ["non signé", { statut: "contrat_envoye" }],
    ["restreint", { restreint: true }],
  ])("refuse un dossier %s", async (_n, changement) => {
    etat.dossiers.set(ID, { ...etat.dossiers.get(ID), ...changement });
    expect((await appel()).status).toBe(404);
    expect(etat.cles).toEqual([]);
  });

  it("sans téléphone : le flyer est rendu, le nom une seule fois par face", async () => {
    etat.dossiers.set(ID, { ...etat.dossiers.get(ID), telephone: null });
    const r = await appel();
    expect(r.status).toBe(200);
    for (const face of await textes(r)) {
      expect(face.split("Camille Martin")).toHaveLength(2);
      expect(face).not.toContain("06 00");
    }
  });

  it("ni téléphone ni nom écrivable : pas disponible, journal sans donnée personnelle", async () => {
    etat.dossiers.set(ID, dossier(ID, "王", "小明", ""));
    const journal = [
      vi.spyOn(console, "error").mockImplementation(() => {}),
      vi.spyOn(console, "warn").mockImplementation(() => {}),
    ];
    const r = await appel();
    expect(r.status).toBe(404);
    expect(await r.text()).toBe("Ce document n'est pas disponible.");
    expect(JSON.stringify(journal.flatMap((j) => j.mock.calls))).not.toMatch(/王|小明|jeton/);
    journal.forEach((j) => j.mockRestore());
  });

  it("refuse un lien faux, le lien d'exemple, et sans code de carte", async () => {
    expect((await appel({ jeton: "faux" })).status).toBe(404);
    etat.lus = 0;
    expect((await appel({ id: ID_DOSSIER_EXEMPLE })).status).toBe(404);
    expect(etat.lus).toBe(0);
    etat.codes.clear();
    expect((await appel()).status).toBe(404);
    expect(etat.cles).toEqual([]);
  });

  it("limite propre : 20 par quart d'heure", async () => {
    await appel();
    expect(etat.limites[0]).toMatchObject({ limit: 20, windowSec: 900 });
    expect(etat.limites[0]!.cle).toMatch(/^apporteur-dossier:flyer-a5:/);
    etat.debit = false;
    expect((await appel()).status).toBe(429);
  });

  it.each([
    ["absent", () => null],
    ["illisible", () => Buffer.from("%PDF-1.7 abîmé")],
    ["à une page", () => fondUnePage],
  ])("fond %s : pas disponible, journal sans donnée personnelle", async (_n, contenu) => {
    const octets = contenu();
    etat.objets = new Map(octets ? [[CLE_FOND, octets]] : []);
    const journal = [
      vi.spyOn(console, "error").mockImplementation(() => {}),
      vi.spyOn(console, "warn").mockImplementation(() => {}),
    ];
    const r = await appel();
    expect(r.status).toBe(404);
    expect(await r.text()).toBe("Ce document n'est pas disponible.");
    const ecrit = JSON.stringify(journal.flatMap((j) => j.mock.calls));
    expect(ecrit).not.toMatch(/Camille|Martin|06 00|abcdefghjk|jeton|6f1c2a3b/);
    journal.forEach((j) => j.mockRestore());
  });
});
