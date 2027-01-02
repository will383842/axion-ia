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
    const [, , n] = a as [string, Date, number];
    return vueActivite(n);
  },
}));

import { VueStats } from "../_vues/VueStats";
import { ID, vueActivite } from "../_v10/__tests__/jeux-activite";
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
    expect(html).toContain("Que comptent ces chiffres ?");
  });
  it("allumé pour tous aussi", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", "");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    expect(await rendre()).toContain("Mon activité");
  });
  it("ne compte pas ce que « Mes entreprises » ne montre pas, dans la lecture", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    await rendre("6");
    expect(h.lire).toHaveBeenCalledTimes(1);
    for (const appel of h.lire.mock.calls) expect(appel[3]).toEqual({ sansNonMontrees: true });
  });

  it("période inconnue ou absente : six mois ; « ?mois= » est ignoré", async () => {
    await rendre("n'importe quoi");
    expect(h.lire.mock.calls[0]?.[2]).toBe(6);
    h.lire.mockClear();
    await rendre(undefined, { mois: "12" });
    expect(h.lire.mock.calls[0]?.[2]).toBe(6);
  });
  it("3, 6 et 12 mois : une seule lecture, plus de période d'avant", async () => {
    await rendre("12");
    expect(h.lire.mock.calls.map((c) => c[2])).toEqual([12]);
  });
  it("« Tout » : lit depuis l'arrivée", async () => {
    const html = await rendre("tout");
    expect(h.lire).toHaveBeenCalledTimes(1);
    expect(h.lire.mock.calls[0]?.[2]).toBe(10);
    expect(html).toContain("Déjà versé");
  });
  it("accès : lien faux = 404 ; mode restreint : « pas ouverte » ; non signé : « bientôt »", async () => {
    h.dossier = { ...h.dossier, statut: "dossier_en_cours" };
    expect(await rendre()).toContain("Cette page s&#x27;ouvre quand votre contrat est signé");
    const restreint = { ...h.dossier, statut: "signe", restreint: true };
    h.dossier = null;
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
    h.dossier = restreint;
    expect((await rendre()).replace(/<[^>]+>/g, "")).toContain(
      "Cette page n&#x27;est pas ouverte dans votre espace.",
    );
    expect(h.lire).not.toHaveBeenCalled();
  });
});
