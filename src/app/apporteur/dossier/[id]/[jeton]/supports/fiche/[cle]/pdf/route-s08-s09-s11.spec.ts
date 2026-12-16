// S08 (fiche client) et S11 (aide-mémoire de l'apporteur seul) par la route PDF. Le catalogue est ici
// rendu « validé par Will » pour tester la route : en vrai, ces trois fiches restent en 404 tant que Will ne
// les a pas validées une à une (`valideeParWill`, voir `supports-textes.spec.ts`).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  actif: true,
  codeAppels: 0,
  contexteAppels: 0,
  sorties: [] as unknown[],
}));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => h.actif,
}));
vi.mock("@/features/apporteurs-reseau/carte-code", () => ({
  assurerCodeCarte: vi.fn(async () => {
    h.codeAppels += 1;
    return "abcdefghjk";
  }),
  urlCarte: (c: string) => `https://axion-ia.com/c/${c}`,
}));
vi.mock("@/features/apporteurs-reseau/carte-visite-donnees", () => ({
  lireContexteCarte: vi.fn(async () => {
    h.contexteAppels += 1;
    return { pageEnLigne: true, palette: null, accordPage: "n" };
  }),
}));
vi.mock("@/features/apporteurs-reseau/supports/catalogue", async () => {
  const reel = await vi.importActual<
    typeof import("@/features/apporteurs-reseau/supports/catalogue")
  >("@/features/apporteurs-reseau/supports/catalogue");
  const fiches = reel.CATALOGUE_FICHES.map((f) => ({ ...f, valideeParWill: true }));
  return {
    ...reel,
    CATALOGUE_FICHES: fiches,
    ficheServie: (cle: string) => fiches.find((f) => f.cle === cle) ?? null,
  };
});
vi.mock("@/features/apporteurs-reseau/supports/fiche-prospect-pdf", async () => {
  const reel = await vi.importActual<
    typeof import("@/features/apporteurs-reseau/supports/fiche-prospect-pdf")
  >("@/features/apporteurs-reseau/supports/fiche-prospect-pdf");
  return {
    ...reel,
    rendreFichePdf: vi.fn(async (m: unknown, sortie: unknown) => {
      h.sorties.push(sortie);
      return reel.rendreFichePdf(m as never, sortie as never);
    }),
  };
});

import { GET } from "./route";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const appel = (cle: string, q = "") =>
  GET(new Request(`https://axion-ia.com/x?${q}`), {
    params: Promise.resolve({ id: ID, jeton: "jeton-valide", cle }),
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
const mediabox = async (r: Response): Promise<[number, number]> => {
  const m = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(
    Buffer.from(await r.arrayBuffer()).toString("latin1"),
  );
  return [Number(m?.[1]), Number(m?.[2])];
};

beforeEach(() => {
  h.actif = true;
  h.dossier = { ...signe };
  h.codeAppels = 0;
  h.contexteAppels = 0;
  h.sorties.length = 0;
});

describe("S08 par la route : fiche client, deux sorties", () => {
  it.each(["dirigeants"])("%s : PDF privé, nom neutre ; imprimeur = 216 × 303 mm", async (cle) => {
    const bureau = await appel(cle);
    expect(bureau.status).toBe(200);
    expect(bureau.headers.get("content-disposition")).toBe(
      `inline; filename="fiche-${cle}-axion-ia-com-A4-bureau.pdf"`,
    );
    expect(bureau.headers.get("cache-control")).toBe("private, no-store");
    expect(bureau.headers.get("x-robots-tag")).toContain("noindex");
    const imp = await appel(cle, "sortie=imprimeur");
    expect(imp.headers.get("content-disposition")).toContain("-A4-imprimeur.pdf");
    const [w, hh] = await mediabox(imp);
    expect(w).toBeCloseTo((216 * 72) / 25.4, 1);
    expect(hh).toBeCloseTo((303 * 72) / 25.4, 1);
    expect(h.sorties).toEqual(["bureau", "imprimeur"]);
    expect(h.codeAppels).toBe(2); // le QR vient du code de carte de la personne
  });
});

describe("S09 fusionnée dans S07 : l'ancien lien suit, sans 404 brut", () => {
  it("sites-web renvoie (308) vers mise-en-place, avec la même sortie demandée", async () => {
    const r = await appel("sites-web", "sortie=imprimeur&dl=1");
    expect(r.status).toBe(308);
    expect(r.headers.get("location")).toBe(
      `/apporteur/dossier/${ID}/jeton-valide/supports/fiche/mise-en-place/pdf?sortie=imprimeur&dl=1`,
    );
    expect(r.headers.get("cache-control")).toBe("private, no-store");
  });
});

describe("S11 par la route : l'aide-mémoire reste en bureau, quoi que demande l'URL", () => {
  it("?sortie=imprimeur est ignoré : A4 exact, nom « bureau », aucun gabarit client", async () => {
    for (const q of ["", "sortie=imprimeur", "sortie=imprimeur&dl=1", "sortie=zz"]) {
      const r = await appel("aide-memoire", q);
      expect(r.status).toBe(200);
      expect(r.headers.get("content-disposition")).toContain(
        'filename="fiche-aide-memoire-axion-ia-com-A4-bureau.pdf"',
      );
      expect(r.headers.get("content-disposition")).not.toContain("imprimeur");
      const [w, hh] = await mediabox(r);
      expect(w).toBeCloseTo(595.28, 1);
      expect(hh).toBeCloseTo(841.89, 1);
    }
    expect(h.sorties).toEqual([]); // jamais passé par `rendreFichePdf` (gabarit client)
  });
  it("ne lit ni code de carte ni identité : rien de la personne n'y entre", async () => {
    await appel("aide-memoire");
    expect(h.codeAppels).toBe(0);
    expect(h.contexteAppels).toBe(0);
  });
  it.each([
    ["interrupteur éteint", () => void (h.actif = false)],
    ["non signé", () => void (h.dossier = { ...signe, statut: "dossier_en_cours" })],
    ["restreint", () => void (h.dossier = { ...signe, restreint: true })],
    ["lien invalide", () => void (h.dossier = null)],
  ])("404 neutre : %s (même garde que la carte)", async (_n, prep) => {
    prep();
    const r = await appel("aide-memoire");
    expect(r.status).toBe(404);
    expect(await r.text()).toBe("Page introuvable.");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
  });
});
