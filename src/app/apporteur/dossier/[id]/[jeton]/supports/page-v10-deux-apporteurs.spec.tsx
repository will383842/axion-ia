// Lot 2-E : « Pour mes clients » lit le kit réseaux d'UNE personne. Deux apporteurs fictifs : chacun ne voit
// que son nom et ses liens. Et chaque lien de fiche PDF montré répond 200 pour un dossier fictif.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DOSSIERS = vi.hoisted(() =>
  Object.fromEntries(
    [
      ["6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b", "Lea", "Marchand"],
      ["7a2d3b4c-5e6f-4a71-9b8c-0d1e2f3a4b5c", "Noa", "Verdier"],
    ].map(([id, prenom, nom]) => [
      id,
      {
        id: id!,
        statut: "signe",
        restreint: false,
        prenom: prenom!,
        nom: nom!,
        email: `${prenom!.toLowerCase()}@exemple.test`,
        telephone: "0612345678",
      },
    ]),
  ),
);

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async (id: string, jeton: string) =>
    jeton === `jeton-${id}` ? DOSSIERS[id] : null,
  ),
  etatLienDossier: vi.fn(async () => "invalide"),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => false,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees", () => ({
  afficheJourneeIaActive: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/supports/kit-pour-vue", async () => {
  const { kitDe } = await import("@/features/apporteurs-reseau/supports/reseaux/catalogue-reseaux");
  return {
    lireKitPourVue: vi.fn(async (id: string, prenom: string) => ({
      kit: kitDe({
        dossierId: id,
        prenom,
        nomAffiche: `${prenom} ${DOSSIERS[id]!.nom}`,
        accord: "f",
        slug: prenom.toLowerCase(),
        jetonPhoto: null,
        palette: "collaboratrice",
        sansPage: true,
        secteurs: [],
        lieu: null,
        lieuCourt: null,
        intitule: null,
        nom: prenom,
        url: "https://axion-ia.com",
        urlCourte: "axion-ia.com",
      } as never),
      kitRaison: "indisponible",
    })),
  };
});
vi.mock("../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/features/apporteurs-reseau/carte-code", () => ({
  assurerCodeCarte: async () => "abcdefghjk",
  urlCarte: (c: string) => `https://axion-ia.com/c/${c}`,
}));
vi.mock("@/features/apporteurs-reseau/carte-visite-donnees", () => ({
  lireContexteCarte: async () => ({ pageEnLigne: true, palette: null, accordPage: "n" }),
}));
vi.mock("@/features/apporteurs-reseau/pour-demarrer/etat", () => ({
  lirePageEnLigne: async () => true,
}));

import { lireKitPourVue } from "@/features/apporteurs-reseau/supports/kit-pour-vue";

import { GET } from "./fiche/[cle]/pdf/route";
import Page from "./page";

const ids = Object.keys(DOSSIERS);
const rendre = async (id: string) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ id, jeton: `jeton-${id}` }),
      searchParams: Promise.resolve({}),
    }),
  );

beforeEach(() => {
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
});

describe("« Pour mes clients » : deux apporteurs", () => {
  it.each(ids.map((id, i) => [id, ids[1 - i]!]))(
    "%s ne voit que ses visuels et ses liens",
    async (id, autre) => {
      vi.mocked(lireKitPourVue).mockClear();
      const html = await rendre(id);
      expect(vi.mocked(lireKitPourVue).mock.calls).toEqual([[id, DOSSIERS[id]!.prenom]]);
      expect(html).toContain(`/apporteur/dossier/${id}/jeton-${id}/supports/kit-reseaux/`);
      expect(html).not.toContain(autre);
      expect(html).not.toContain(DOSSIERS[autre]!.nom);
    },
  );

  it("chaque lien de fiche PDF montré répond 200", async () => {
    const id = ids[0]!;
    const liens = [
      ...(await rendre(id)).matchAll(/href="([^"]*\/supports\/fiche\/[^"]+\/pdf[^"]*)"/g),
    ].map((m) => m[1]!);
    expect(liens.length).toBeGreaterThan(5);
    for (const lien of new Set(liens)) {
      const cle = /fiche\/([^/]+)\/pdf/.exec(lien)![1]!;
      const r = await GET(new Request(`https://axion-ia.com${lien}`), {
        params: Promise.resolve({ id, jeton: `jeton-${id}`, cle }),
      });
      expect(`${lien} ${r.status}`).toBe(`${lien} 200`);
    }
  }, 60_000);
});
