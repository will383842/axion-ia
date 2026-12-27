// DS-10 : l'aiguillage de « Mes statistiques » vers « Mon activité » (V10).
// Interrupteur éteint = EXACTEMENT le rendu de l'ancienne vue (comparé en direct, pas figé).
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  lire: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("@/features/apporteurs-reseau/stats-espace-lecture", () => ({
  lireStatsEspace: async (...a: unknown[]) => {
    h.lire(...a);
    const [, maintenant, n] = a as [string, Date, number];
    return maintenant.getUTCFullYear() < 2026 || maintenant.getTime() < Date.now() - 86_400_000 * 20
      ? vueAvant(n)
      : vueActivite(n);
  },
}));

import { moisDeLaPeriode } from "@/features/apporteurs-reseau/stats-espace";

import { VueStats } from "../_vues/VueStats";
import { ID, vueActivite, vueAvant } from "../_v10/__tests__/jeux-activite";
import Page from "./page";

const params = (periode?: string, extra: Record<string, string> = {}) => ({
  params: Promise.resolve({ id: ID, jeton: "jeton-valide" }),
  searchParams: Promise.resolve({ ...(periode ? { periode } : {}), ...extra }),
});
const rendre = async (periode?: string, extra: Record<string, string> = {}) =>
  renderToStaticMarkup(await Page(params(periode, extra)));

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-10T10:00:00Z"));
  h.dossier = {
    id: ID,
    statut: "signe",
    prenom: "Marie",
    restreint: false,
    signeParSocieteAt: new Date("2026-03-14T10:00:00Z"),
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("interrupteur éteint : l'ancien rendu, strictement", () => {
  it("rend la même chose que l'ancienne vue sur le même jeu (?mois= compris)", async () => {
    const attendu = renderToStaticMarkup(
      <VueStats
        dossier={h.dossier as { id: string; prenom: string }}
        contexte={{
          mode: "apporteur",
          id: ID,
          jeton: "jeton-valide",
          base: `/apporteur/dossier/${ID}/jeton-valide`,
        }}
        vue={vueActivite(12)}
        periode={12}
      />,
    );
    const obtenu = await renderToStaticMarkup(
      await Page({
        params: Promise.resolve({ id: ID, jeton: "jeton-valide" }),
        searchParams: Promise.resolve({ mois: "12" }),
      }),
    );
    expect(obtenu).toBe(attendu);
    expect(obtenu).not.toContain("Mon activité");
  });
  it("ne lit rien de plus que l'ancienne page : une seule lecture", async () => {
    await rendre();
    expect(h.lire).toHaveBeenCalledTimes(1);
  });
});

describe("interrupteur allumé (ou apporteur pilote)", () => {
  beforeEach(() => vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", ID));

  it("rend « Mon activité » dans le nouveau cadre", async () => {
    const html = await rendre();
    expect(html).toContain("Mon activité");
    expect(html).toContain("Le chemin de vos entreprises");
  });
  it("allumé pour tous aussi", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", "");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    expect(await rendre()).toContain("Mon activité");
  });
  it("ne compte pas ce que « Mes entreprises » ne montre pas, sur les deux périodes", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    await rendre("6");
    expect(h.lire).toHaveBeenCalledTimes(2);
    for (const appel of h.lire.mock.calls) expect(appel[3]).toEqual({ sansNonMontrees: true });
  });

  it("période inconnue ou absente : six mois ; « ?mois= » est ignoré", async () => {
    await rendre("n'importe quoi");
    expect(h.lire.mock.calls[0]?.[2]).toBe(6);
    h.lire.mockClear();
    await rendre(undefined, { mois: "12" });
    expect(h.lire.mock.calls[0]?.[2]).toBe(6);
  });
  it("3, 6 et 12 mois : lit la période, puis la période d'AVANT seulement si elle sert", async () => {
    await rendre("12");
    expect(h.lire.mock.calls.map((c) => c[2])).toEqual([12, 12]);
    const [maintenant, avant] = h.lire.mock.calls.map((c) => c[1] as Date);
    expect(moisDeLaPeriode(avant!, 12).at(-1)).toBe("2025-12");
    expect(moisDeLaPeriode(maintenant!, 12).at(-1)).toBe("2026-12");
  });
  it("« depuis le début » : lit depuis l'arrivée, sans fenêtre d'avant", async () => {
    const html = await rendre("tout");
    expect(h.lire).toHaveBeenCalledTimes(1);
    expect(h.lire.mock.calls[0]?.[2]).toBe(10);
    expect(html).toContain("depuis votre arrivée en mars");
  });
  it("les mois d'avant : ?avant=1 allume le pointillé", async () => {
    expect(await rendre("6", { avant: "1" })).toContain('stroke-dasharray="1 7"');
    expect(await rendre("6")).not.toContain('stroke-dasharray="1 7"');
  });
  it("garde les accès de l'ancienne page : lien faux, dossier non signé, mode restreint = 404", async () => {
    for (const d of [
      null,
      { ...h.dossier, statut: "dossier_en_cours" },
      { ...h.dossier, restreint: true },
    ]) {
      h.dossier = d as Record<string, unknown> | null;
      await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
    }
    expect(h.lire).not.toHaveBeenCalled();
  });
});
