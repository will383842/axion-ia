// « Ma liste » (lot 10-D4) : écran (éteint, vide, normal, erreur, deux apporteurs) et gardes des gestes.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const B = "7f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const h = vi.hoisted(() => ({
  lignes: new Map<string, unknown[]>(),
  panne: false,
  dossier: null as null | { id: string; statut: string; restreint: boolean },
  appels: [] as Array<[string, ...unknown[]]>,
}));

vi.mock("@/features/apporteurs-reseau/ma-liste", async (original) => ({
  ...(await original<typeof import("@/features/apporteurs-reseau/ma-liste")>()),
  lireMaListe: vi.fn(async (id: string) => {
    if (h.panne) throw new Error("panne");
    return h.lignes.get(id) ?? [];
  }),
  ajouterALaListe: vi.fn(async (...x: unknown[]) => (h.appels.push(["ajouter", ...x]), true)),
  modifierNote: vi.fn(async (...x: unknown[]) => (h.appels.push(["noter", ...x]), true)),
  retirerDeLaListe: vi.fn(async (...x: unknown[]) => (h.appels.push(["retirer", ...x]), true)),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async (id: string, jeton: string) =>
    jeton === `jeton-${id}` ? h.dossier : null,
  ),
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Pour: () => true,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";

import { INTERDITS_V10_TEXTES } from "../../__tests__/interdits";
import { ajouterLigneAction, noterLigneAction, retirerLigneAction } from "../actions-ma-liste";
import { MaListe, TEXTES_MA_LISTE } from "../MaListe";

const contexte = (id: string, jeton = `jeton-${id}`) => ({
  mode: "apporteur" as const,
  id,
  jeton,
  base: `/apporteur/dossier/${id}/${jeton}`,
});
const rendre = async (...args: Parameters<typeof MaListe>) => {
  const vue = await MaListe(...args);
  return vue ? renderToStaticMarkup(vue) : "";
};
const formulaire = (valeurs: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(valeurs)) fd.set(k, v);
  return fd;
};

beforeEach(() => {
  vi.stubEnv("APPORTEUR_CARNET_ENABLED", "true");
  h.panne = false;
  h.appels = [];
  h.dossier = { id: A, statut: "signe", restreint: false };
  h.lignes = new Map([
    [A, [{ id: "l-a", denomination: "Atelier de A", ville: "Lyon", note: "note de A" }]],
    [B, [{ id: "l-b", denomination: "Atelier de B", ville: null, note: "note de B" }]],
  ]);
});
afterEach(() => vi.unstubAllEnvs());

describe("écran", () => {
  it("interrupteur éteint : rien, pour chaque valeur autre que « true »", async () => {
    for (const v of ["", "1", "TRUE"]) {
      vi.stubEnv("APPORTEUR_CARNET_ENABLED", v);
      expect(await rendre({ contexte: contexte(A) })).toBe("");
    }
  });

  it("console et « voir en tant que » : rien", async () => {
    expect(await rendre({ contexte: { mode: "console", id: A, base: "/x" } })).toBe("");
    expect(await rendre({ contexte: contexte(A, JETON_EMPRUNT) })).toBe("");
  });

  it("deux apporteurs : chacun ne voit que sa liste", async () => {
    const deA = await rendre({ contexte: contexte(A) });
    expect(deA).toContain("Atelier de A");
    expect(deA).toContain("note de A");
    expect(deA).not.toContain("de B");
    const deB = await rendre({ contexte: contexte(B) });
    expect(deB).toContain("Atelier de B");
    expect(deB).not.toContain("de A");
  });

  it("vide et erreur", async () => {
    h.lignes = new Map();
    const vide = await rendre({ contexte: contexte(A) });
    expect(vide).toContain(TEXTES_MA_LISTE.vide.split(".")[0]);
    expect(vide).toContain(TEXTES_MA_LISTE.boutonAjouter);
    h.panne = true;
    const erreur = await rendre({ contexte: contexte(A) });
    expect(erreur).toContain('role="alert"');
    expect(erreur).not.toContain(TEXTES_MA_LISTE.boutonAjouter);
  });

  it("aucun compteur, aucune date ; une réponse inconnue est ignorée", async () => {
    const html = await rendre({ contexte: contexte(A), resultat: "constructor" });
    const texte = html
      .replace(/<script[\s\S]*?<\/script>/g, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&#x27;/g, "'");
    expect(texte).not.toMatch(/\d/);
  });

  it.each(INTERDITS_V10_TEXTES)("textes sans %s", (_nom, motif) => {
    expect(JSON.stringify(TEXTES_MA_LISTE)).not.toMatch(motif);
    expect(JSON.stringify(TEXTES_MA_LISTE)).not.toMatch(/\bzone\b|territoire|objectif/i);
  });
});

describe("gestes", () => {
  const gestes = [ajouterLigneAction, noterLigneAction, retirerLigneAction];
  const valeurs = { id: A, jeton: `jeton-${A}`, ligne: "l-a", nom: "N", ville: "V", note: "T" };

  it("écrivent pour l'apporteur DU LIEN et reviennent avec la réponse", async () => {
    await expect(ajouterLigneAction(formulaire(valeurs))).rejects.toThrow(
      "?liste=ajoutee#ma-liste",
    );
    await expect(noterLigneAction(formulaire(valeurs))).rejects.toThrow("?liste=notee");
    await expect(retirerLigneAction(formulaire(valeurs))).rejects.toThrow("?liste=retiree");
    expect(h.appels.map((x) => x[1])).toEqual([A, A, A]);
  });

  it("refusés : éteint, lien d'un autre, emprunt, dossier restreint ou non signé", async () => {
    const refus = async (v: Record<string, string>) => {
      for (const g of gestes) await expect(g(formulaire(v))).rejects.toThrow("NEXT_NOT_FOUND");
    };
    await refus({ ...valeurs, jeton: `jeton-${B}` });
    await refus({ ...valeurs, jeton: JETON_EMPRUNT });
    h.dossier = { id: A, statut: "signe", restreint: true };
    await refus(valeurs);
    h.dossier = { id: A, statut: "refuse", restreint: false };
    await refus(valeurs);
    h.dossier = { id: A, statut: "signe", restreint: false };
    vi.stubEnv("APPORTEUR_CARNET_ENABLED", "");
    await refus(valeurs);
    expect(h.appels).toEqual([]);
  });
});
