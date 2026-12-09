// Les fiches de support en PDF ne sont servies QU'À un apporteur signé, par son lien personnel, interrupteur
// allumé, clé dans la liste blanche et fiche validée par Will ; jamais indexées, jamais en cache partagé ;
// tout autre cas : 404 neutre.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  actif: true,
  code: "abcdefghjk" as string | null,
  contexte: {
    pageEnLigne: true,
    palette: null as string | null,
    accordPage: "n" as "f" | "m" | "n",
  },
  modeles: [] as unknown[],
  permis: true,
  debits: [] as string[],
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async (cle: string) => {
    h.debits.push(cle);
    return { allowed: h.permis };
  }),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => h.actif,
}));
vi.mock("@/features/apporteurs-reseau/carte-code", () => ({
  assurerCodeCarte: vi.fn(async () => h.code),
  urlCarte: (c: string) => `https://axion-ia.com/c/${c}`,
}));
vi.mock("@/features/apporteurs-reseau/carte-visite-donnees", () => ({
  lireContexteCarte: vi.fn(async () => h.contexte),
}));
vi.mock("@/features/apporteurs-reseau/supports/fiche-prospect-pdf", async () => {
  const reel = await vi.importActual<
    typeof import("@/features/apporteurs-reseau/supports/fiche-prospect-pdf")
  >("@/features/apporteurs-reseau/supports/fiche-prospect-pdf");
  return {
    ...reel,
    rendreFichePdf: vi.fn(async (modele: unknown) => {
      h.modeles.push(modele);
      return reel.rendreFichePdf(modele as never);
    }),
  };
});

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import { GET } from "./route";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const appel = (cle = "journee-ia", q = "", id = ID) =>
  GET(new Request(`https://axion-ia.com/x?${q}`), {
    params: Promise.resolve({ id, jeton: "jeton-valide", cle }),
  });
const signe = {
  id: ID,
  prenom: "Lea",
  nom: "Marchand",
  email: "lea@exemple.test",
  telephone: "0612345678",
  restreint: false,
  statut: "signe",
};

beforeEach(() => {
  h.actif = true;
  h.dossier = { ...signe };
  h.code = "abcdefghjk";
  h.contexte = { pageEnLigne: true, palette: null, accordPage: "n" };
  h.modeles.length = 0;
  h.debits.length = 0;
  h.permis = true;
});

describe("les fiches de support en PDF", () => {
  it.each(["journee-ia", "services"])(
    "apporteur signé, fiche %s : PDF privé, non indexé, nom neutre",
    async (cle) => {
      const r = await appel(cle);
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type")).toBe("application/pdf");
      expect(r.headers.get("content-disposition")).toBe(
        `inline; filename="fiche-axion-ia-com-${cle}.pdf"`,
      );
      expect(r.headers.get("cache-control")).toBe("private, no-store");
      expect(r.headers.get("x-robots-tag")).toContain("noindex");
      expect(r.headers.get("referrer-policy")).toBe("same-origin");
      expect(
        Buffer.from(await r.arrayBuffer())
          .subarray(0, 5)
          .toString(),
      ).toBe("%PDF-");
    },
  );
  it("le nom du fichier ne contient jamais le nom de la personne", async () => {
    const r = await appel();
    expect(r.headers.get("content-disposition")).not.toMatch(/marchand|lea/i);
  });
  it("dl=1 : téléchargement", async () => {
    expect((await appel("journee-ia", "dl=1")).headers.get("content-disposition")).toMatch(
      /^attachment/,
    );
  });
  it("429 : trop de demandes, en-têtes privés", async () => {
    h.permis = false;
    const r = await appel();
    expect(r.status).toBe(429);
    expect(await r.text()).toBe("Trop de demandes");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(h.debits[0]).toContain("apporteur-dossier:fiche:");
  });
  it.each([
    ["interrupteur éteint", () => void (h.actif = false)],
    ["non signé", () => void (h.dossier = { ...signe, statut: "dossier_en_cours" })],
    ["restreint", () => void (h.dossier = { ...signe, restreint: true })],
    ["lien invalide", () => void (h.dossier = null)],
    ["table absente (pas de code)", () => void (h.code = null)],
  ])("404 neutre : %s", async (_n, prep) => {
    prep();
    const r = await appel();
    expect(r.status).toBe(404);
    expect(await r.text()).toBe("Page introuvable.");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
  });
  it.each(["autre", "loi-ia", "../carte", "", "S03", "__proto__"])(
    "404 neutre : clé « %s » hors liste blanche, sans même compter le débit",
    async (cle) => {
      expect((await appel(cle)).status).toBe(404);
      expect(h.debits).toEqual([]);
    },
  );
  it("404 neutre : dossier d'exemple", async () => {
    expect((await appel("journee-ia", "", ID_DOSSIER_EXEMPLE)).status).toBe(404);
  });
  it("accord : choisi dans l'onglet si la page ne dit rien ; « m » de la page verrouille", async () => {
    await appel("journee-ia", "accord=f");
    expect((h.modeles[0] as { mention: string }).mention).toBe(
      "Apporteuse d’affaires indépendante Axion-IA.com",
    );
    await appel("journee-ia", "accord=zz");
    expect((h.modeles[1] as { mention: string }).mention).toBe(
      "Apporteur d’affaires indépendant Axion-IA.com",
    );
    h.contexte.accordPage = "m";
    await appel("journee-ia", "accord=f");
    expect((h.modeles[2] as { mention: string }).mention).toBe(
      "Apporteur d’affaires indépendant Axion-IA.com",
    );
  });
  it("QR : l'adresse stable /c/<code> ; palette neutre si la page est hors ligne", async () => {
    h.contexte = { pageEnLigne: false, palette: "collaboratrice", accordPage: "n" };
    await appel();
    const mod = h.modeles[0] as { urlQr: string; cle: string };
    expect(mod.urlQr).toBe("https://axion-ia.com/c/abcdefghjk");
    expect(mod.cle).toBe("neutre");
  });
  it("palette de la personne si sa page est en ligne", async () => {
    h.contexte = { pageEnLigne: true, palette: "collaborateur", accordPage: "m" };
    await appel("services");
    expect((h.modeles[0] as { cle: string }).cle).toBe("collaborateur");
  });
});
