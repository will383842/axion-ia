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
  sorties: [] as unknown[],
  permis: true,
  debits: [] as string[],
  /** Simule la validation par Will des fiches encore éteintes (S04, S17). */
  toutValide: false,
  /** Session d'emprunt valide (« voir en tant que »). */
  emprunt: false,
  versement: false,
  contrat: vi.fn(async (): Promise<boolean> => false),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-versement-mensuel", () => ({
  versementMensuelActif: () => h.versement,
}));
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  contratAuDixDe: h.contrat,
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
  lireDossierParLien: vi.fn(async (_id: string, jeton: string) =>
    // « Voir en tant que » : la session d'emprunt est vérifiée par `lireDossierParLien` (donnees.ts,
    // couvert par `emprunt/__tests__/verification.spec.ts`) ; ici, sans session, rien.
    jeton === "voir-en-tant-que" && !h.emprunt ? null : h.dossier,
  ),
}));
vi.mock("@/features/apporteurs-reseau/supports/catalogue", async () => {
  const reel = await vi.importActual<
    typeof import("@/features/apporteurs-reseau/supports/catalogue")
  >("@/features/apporteurs-reseau/supports/catalogue");
  return {
    ...reel,
    ficheServie: (cle: string) => {
      const f = reel.CATALOGUE_FICHES.find((x) => x.cle === cle);
      return f && (f.valideeParWill || h.toutValide) ? f : null;
    },
  };
});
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
    rendreFichePdf: vi.fn(async (modele: unknown, sortie: unknown) => {
      h.modeles.push(modele);
      h.sorties.push(sortie);
      return reel.rendreFichePdf(modele as never, sortie as never);
    }),
  };
});

import { ENREGISTREMENT } from "@/lib/content-disposition";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import { assurerCodeCarte } from "@/features/apporteurs-reseau/carte-code";

import { GET } from "./route";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const appel = (cle = "services", q = "", id = ID) =>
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
  h.sorties.length = 0;
  h.debits.length = 0;
  h.permis = true;
  h.toutValide = false;
  h.emprunt = false;
  h.versement = false;
  h.contrat.mockReset().mockResolvedValue(false);
  vi.mocked(assurerCodeCarte).mockClear();
});

describe("les fiches de support en PDF", () => {
  it.each(["services"])(
    "apporteur signé, fiche %s : PDF privé, non indexé, nom neutre",
    async (cle) => {
      const r = await appel(cle);
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type")).toBe("application/pdf");
      expect(r.headers.get("content-disposition")).toBe(
        `inline; filename="fiche-${cle}-axion-ia-com-A4-bureau.pdf"`,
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
  it("?sortie=imprimeur : A4 + fond perdu (213 × 300 mm), nom avec le format ; sinon A4 exact", async () => {
    const mediabox = async (r: Response) => {
      const m = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(
        Buffer.from(await r.arrayBuffer()).toString("latin1"),
      );
      return [Number(m?.[1]), Number(m?.[2])];
    };
    const imp = await appel("services", "sortie=imprimeur&dl=1");
    expect(imp.headers.get("content-disposition")).toBe(
      `${ENREGISTREMENT}; filename="fiche-services-axion-ia-com-A4-imprimeur.pdf"`,
    );
    const [wi, hi] = await mediabox(imp);
    expect(wi).toBeCloseTo((213 * 72) / 25.4, 1);
    expect(hi).toBeCloseTo((300 * 72) / 25.4, 1);
    for (const q of ["sortie=bureau", "sortie=zz", ""]) {
      const [w, hh] = await mediabox(await appel("services", q));
      expect(w).toBeCloseTo(595.28, 1);
      expect(hh).toBeCloseTo(841.89, 1);
    }
    expect(h.sorties).toEqual(["imprimeur", "bureau", "bureau", "bureau"]);
  });
  it("dl=1 : téléchargement", async () => {
    expect((await appel("services", "dl=1")).headers.get("content-disposition")).toMatch(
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
  it.each(["autre", "../carte", "", "S03", "__proto__"])(
    "404 neutre : clé « %s » hors liste blanche, sans même compter le débit",
    async (cle) => {
      expect((await appel(cle)).status).toBe(404);
      expect(h.debits).toEqual([]);
    },
  );
  it("404 neutre : dossier d'exemple", async () => {
    expect((await appel("services", "", ID_DOSSIER_EXEMPLE)).status).toBe(404);
  });
  it("accord : choisi dans l'onglet si la page ne dit rien ; « m » de la page verrouille", async () => {
    await appel("services", "accord=f");
    expect((h.modeles[0] as { mention: string }).mention).toBe("Collaboratrice Axion-IA.com");
    await appel("services", "accord=zz");
    expect((h.modeles[1] as { mention: string }).mention).toBe("Collaborateur Axion-IA.com");
    h.contexte.accordPage = "m";
    await appel("services", "accord=f");
    expect((h.modeles[2] as { mention: string }).mention).toBe("Collaborateur Axion-IA.com");
  });
  it("QR : l'adresse stable /c/<code> ; palette neutre sans fiche ni choix", async () => {
    h.contexte = { pageEnLigne: false, palette: null, accordPage: "n" };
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

describe("S04 « loi-ia » et S17 « paiement » : enregistrées, servies seulement une fois validées", () => {
  const mediabox = async (r: Response) => {
    const m = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(
      Buffer.from(await r.arrayBuffer()).toString("latin1"),
    );
    return [Number(m?.[1]), Number(m?.[2])];
  };
  it("S04 validée : PDF client, A4 bureau ou 213 × 300 mm imprimeur, QR /c/<code>", async () => {
    h.toutValide = true;
    const b = await appel("loi-ia");
    expect(b.status).toBe(200);
    expect(b.headers.get("content-disposition")).toBe(
      'inline; filename="fiche-loi-ia-axion-ia-com-A4-bureau.pdf"',
    );
    const [bw, bh] = await mediabox(b);
    expect(bw).toBeCloseTo(595.28, 1);
    expect(bh).toBeCloseTo(841.89, 1);
    const i = await appel("loi-ia", "sortie=imprimeur");
    expect(i.status).toBe(200);
    const [w, hh] = await mediabox(i);
    expect(w).toBeCloseTo((213 * 72) / 25.4, 1);
    expect(hh).toBeCloseTo((300 * 72) / 25.4, 1);
    expect(h.modeles.length).toBe(2);
    expect((h.modeles[0] as { urlQr: string }).urlQr).toBe("https://axion-ia.com/c/abcdefghjk");
  });
  it("S17 validée : PDF A4 bureau, nom neutre, ni code de carte créé, ni QR", async () => {
    h.toutValide = true;
    const r = await appel("paiement", "dl=1");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-disposition")).toBe(
      `${ENREGISTREMENT}; filename="fiche-paiement-axion-ia-com-A4-bureau.pdf"`,
    );
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
    const [rw, rh] = await mediabox(r);
    expect(rw).toBeCloseTo(595.28, 1);
    expect(rh).toBeCloseTo(841.89, 1);
    expect(assurerCodeCarte).not.toHaveBeenCalled();
    expect((h.modeles[0] as { urlQr: string }).urlQr).toBe("");
    expect(h.sorties).toEqual(["bureau"]);
  });
  it("S17 : jamais chez l'imprimeur (?sortie=imprimeur : 404, rien n'est rendu)", async () => {
    h.toutValide = true;
    const r = await appel("paiement", "sortie=imprimeur");
    expect(r.status).toBe(404);
    expect(h.modeles).toEqual([]);
  });
  it("S17 : même garde que les autres fiches (dossier non signé, restreint, exemple, interrupteur éteint)", async () => {
    h.toutValide = true;
    h.dossier = { ...signe, statut: "en_attente" };
    expect((await appel("paiement")).status).toBe(404);
    h.dossier = { ...signe, restreint: true };
    expect((await appel("paiement")).status).toBe(404);
    h.dossier = { ...signe };
    expect((await appel("paiement", "", ID_DOSSIER_EXEMPLE)).status).toBe(404);
    h.actif = false;
    expect((await appel("paiement")).status).toBe(404);
  });
});

describe("S17 : la date de SON contrat", () => {
  const titre = () => (h.modeles.at(-1) as { textes: { hero: { arche: string } } }).textes.hero;
  it("réglage éteint : 30 jours, le contrat n'est même pas lu", async () => {
    h.toutValide = true;
    h.contrat.mockResolvedValue(true);
    expect((await appel("paiement")).status).toBe(200);
    expect(titre().arche).toBe("30 j");
    expect(h.contrat).not.toHaveBeenCalled();
  });
  it("deux apporteurs, deux contrats : chacun lit sa date", async () => {
    h.toutValide = true;
    h.versement = true;
    h.contrat.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await appel("paiement");
    expect(titre().arche).toBe("le 10");
    await appel("paiement");
    expect(titre().arche).toBe("30 j");
    expect(h.contrat).toHaveBeenCalledWith(ID);
  });
  it("contrat illisible : 404, aucune date au hasard", async () => {
    h.toutValide = true;
    h.versement = true;
    h.contrat.mockRejectedValue(new Error("base"));
    expect((await appel("paiement")).status).toBe(404);
    expect(h.modeles).toEqual([]);
  });
});

describe("« voir en tant que » : le téléchargement est ACTIF pour l'administrateur", () => {
  const emprunte = (dl = "") =>
    GET(new Request(`https://axion-ia.com/x?${dl}`), {
      params: Promise.resolve({ id: ID, jeton: "voir-en-tant-que", cle: "services" }),
    });
  it("session d'emprunt valide : le vrai PDF, même en-têtes privés", async () => {
    h.emprunt = true;
    const r = await emprunte("dl=1");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(
      Buffer.from(await r.arrayBuffer())
        .subarray(0, 5)
        .toString(),
    ).toBe("%PDF-");
  });
  it("sans session d'emprunt : 404 neutre", async () => {
    expect((await emprunte()).status).toBe(404);
  });
});
