// La carte de visite en PDF n'est servie QU'À un apporteur signé, par son lien personnel, interrupteur allumé ;
// jamais indexée, jamais en cache partagé ; tout autre cas : 404 neutre.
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
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: h.permis })),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => h.actif,
}));
vi.mock("@/features/apporteurs-reseau/carte-code", () => ({
  assurerCodeCarte: vi.fn(async () => h.code),
  urlCarte: (c: string) => `https://axion-ia.com/c/${c}`,
}));
vi.mock("@/features/apporteurs-reseau/carte-visite-donnees", () => ({
  lireContexteCarte: vi.fn(async () => h.contexte),
}));
vi.mock("@/features/apporteurs-reseau/carte-visite-pdf", async () => {
  const reel = await vi.importActual<
    typeof import("@/features/apporteurs-reseau/carte-visite-pdf")
  >("@/features/apporteurs-reseau/carte-visite-pdf");
  return {
    ...reel,
    rendreCartePdf: vi.fn(async (modele: unknown, format: "recto" | "verso" | "complet") => {
      h.modeles.push(modele);
      return reel.rendreCartePdf(modele as never, format);
    }),
  };
});

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import { GET } from "./route";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const appel = (q = "format=recto", id = ID) =>
  GET(new Request(`https://axion-ia.com/x?${q}`), {
    params: Promise.resolve({ id, jeton: "jeton-valide" }),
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
  h.permis = true;
});

describe("la carte de visite en PDF", () => {
  it.each([
    ["recto", "carte-visite-axion-ia-com-recto.pdf"],
    ["verso", "carte-visite-axion-ia-com-verso.pdf"],
    ["complet", "carte-visite-axion-ia-com-recto-verso.pdf"],
  ])("apporteur signé, format %s : PDF privé, non indexé, nom neutre", async (f, nom) => {
    const r = await appel(`format=${f}`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("content-disposition")).toBe(`inline; filename="${nom}"`);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
    expect(r.headers.get("referrer-policy")).toBe("same-origin");
    expect(
      Buffer.from(await r.arrayBuffer())
        .subarray(0, 5)
        .toString(),
    ).toBe("%PDF-");
  });
  it("429 : trop de demandes, en-têtes privés", async () => {
    h.permis = false;
    const r = await appel();
    expect(r.status).toBe(429);
    expect(await r.text()).toBe("Trop de demandes");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
  });
  it("dl=1 : téléchargement", async () => {
    expect((await appel("format=recto&dl=1")).headers.get("content-disposition")).toMatch(
      /^attachment/,
    );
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
  });
  it("404 neutre : dossier d'exemple, format inconnu ou absent", async () => {
    expect((await appel("format=recto", ID_DOSSIER_EXEMPLE)).status).toBe(404);
    expect((await appel("format=autre")).status).toBe(404);
    expect((await appel("format=planche")).status).toBe(404);
    expect((await appel("format=imprimeur")).status).toBe(404);
    expect((await appel("")).status).toBe(404);
  });
  it("accord : choisi dans l'onglet si la page ne dit rien", async () => {
    await appel("format=recto&accord=f");
    expect((h.modeles[0] as { mention: string }).mention).toBe("Collaboratrice Axion-IA.com");
    expect((h.modeles[0] as { cle: string }).cle).toBe("collaboratrice");
    await appel("format=recto&accord=zz");
    expect((h.modeles[1] as { mention: string }).mention).toBe("Collaborateur Axion-IA.com");
    expect((h.modeles[1] as { cle: string }).cle).toBe("neutre");
  });
  it("accord « m » de la page : `accord=f` est ignoré", async () => {
    h.contexte.accordPage = "m";
    await appel("format=recto&accord=f");
    expect((h.modeles[0] as { mention: string }).mention).toBe("Collaborateur Axion-IA.com");
  });
  it("QR : l'adresse stable /c/<code> ; palette neutre sans fiche ni choix", async () => {
    h.contexte = { pageEnLigne: false, palette: null, accordPage: "n" };
    await appel();
    const mod = h.modeles[0] as { urlQr: string; cle: string; libelleQr: string };
    expect(mod.urlQr).toBe("https://axion-ia.com/c/abcdefghjk");
    expect(mod.cle).toBe("neutre");
    expect(mod.libelleQr).toBe("Axion-IA.com");
  });
});
