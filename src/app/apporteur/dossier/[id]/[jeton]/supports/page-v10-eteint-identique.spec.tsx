// DS-11 : interrupteur V10 ÉTEINT = la page « Mes supports » est identique, au caractère près, à celle
// d'avant le lot. Les instantanés `__instantanes__/supports-*-avant-ds11.html` ont été pris sur
// `supports/page.tsx` AVANT l'ajout de la ligne d'aiguillage : ils ne se régénèrent JAMAIS pour faire
// passer ce test (le supprimer puis relancer le fabriquerait depuis le code d'aujourd'hui, donc ne
// prouverait plus rien). Allumé (ou apporteur pilote), la page montre « Pour mes clients ».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ fiches: true, kit: false }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => ({
    id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
    statut: "signe",
    restreint: false,
    prenom: "Lea",
    nom: "Marchand",
    email: "lea@exemple.test",
    telephone: "0612345678",
  })),
  etatLienDossier: vi.fn(async () => "invalide"),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => h.fiches,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => h.kit,
}));
vi.mock("../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));
vi.mock("@/features/apporteurs-reseau/carte-code", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/apporteurs-reseau/carte-code")>()),
  assurerCodeCarte: vi.fn(async () => "abcdefghjk"),
}));
vi.mock("@/features/apporteurs-reseau/carte-visite-donnees", () => ({
  lireContexteCarte: vi.fn(async () => ({ pageEnLigne: true, palette: null, accordPage: "n" })),
}));

import Page from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const rendre = async (q: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ id: ID, jeton: "jeton-valide" }),
      searchParams: Promise.resolve(q),
    }),
  );

const CAS = [
  { nom: "fiches-et-carte", fiches: true, kit: false, q: {} },
  { nom: "fiches-kit-recherche", fiches: true, kit: true, q: { q: "journée", accord: "f" } },
  { nom: "carte-seule", fiches: false, kit: false, q: {} },
] as const;
const FICHIER = (nom: string) =>
  join(__dirname, "__instantanes__", `supports-${nom}-avant-ds11.html`);

beforeEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
});

describe("DS-11 : interrupteur V10 éteint, la page est celle d'avant", () => {
  it.each(CAS)("$nom : sortie identique à l'instantané", async ({ nom, fiches, kit, q }) => {
    h.fiches = fiches;
    h.kit = kit;
    const html = await rendre(q);
    expect(html).toBe(readFileSync(FICHIER(nom), "utf8"));
    expect(html).not.toContain("Pour mes clients");
  });
});

describe("DS-11 : interrupteur V10 allumé", () => {
  it("allumé pour tous : « Pour mes clients »", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    h.fiches = true;
    h.kit = false;
    expect(await rendre()).toContain("Pour mes clients");
  });
  it("apporteur pilote, interrupteur éteint : « Pour mes clients »", async () => {
    process.env.APPORTEUR_ESPACE_V10_PILOTES = ID;
    h.fiches = true;
    expect(await rendre()).toContain("Pour mes clients");
  });
  it("guides : éteints, `?guide=` ne change rien à la page ; allumés, il ouvre le guide", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    h.fiches = true;
    h.kit = false;
    const sans = await rendre();
    expect(await rendre({ guide: "dossier-media" })).toBe(sans);
    expect(sans).not.toContain("data-guides");
    vi.stubEnv("APPORTEUR_GUIDES_ENABLED", "true");
    try {
      expect(await rendre()).toContain("data-guides");
      expect(await rendre({ guide: "dossier-media" })).toContain('data-vue-guide="dossier-media"');
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it("fiches éteintes : la page reste la carte seule, sans « Pour mes clients », même allumé", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    h.fiches = false;
    const html = await rendre();
    expect(html).toContain('data-carte="recto"');
    expect(html).not.toContain("data-fiche-vedette");
    expect(html).not.toContain("Pour mes clients");
  });
});
