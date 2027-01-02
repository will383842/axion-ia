// Les quatre tiroirs ÉTEINTS (`APPORTEUR_SUPPORTS_TIROIRS_ENABLED` absent) : la page des supports du nouvel
// espace est identique à celle d'avant. Les instantanés `__instantanes__/supports-v10-*-avant-tiroirs.html`
// ont été pris sur le code AVANT le lot : ils ne se régénèrent jamais pour faire passer ce test. Les images
// en `data:` et les carrés des QR codes sont raccourcis dans les deux sens (ce ne sont pas eux qu'on compare).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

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
  supportsFichesActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/kit-pour-vue", () => ({
  lireKitPourVue: vi.fn(async () => ({ kit: null, kitRaison: "indisponible" })),
}));
vi.mock("@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees", () => ({
  afficheJourneeIaActive: async () => false,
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
vi.mock("@/features/apporteurs-reseau/pour-demarrer/etat", () => ({
  lirePageEnLigne: async () => true,
}));

import Page from "./page";

const court = (html: string) =>
  html
    .replace(/data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+/g, "data:image")
    .replace(/(?:<rect [^>]*><\/rect>)+/g, "<rect/>");

const rendre = async (q: Record<string, string>) =>
  court(
    renderToStaticMarkup(
      await Page({
        params: Promise.resolve({ id: ID, jeton: "jeton-valide" }),
        searchParams: Promise.resolve(q),
      }),
    ),
  );

const FICHIER = (nom: string) =>
  join(__dirname, "__instantanes__", `supports-v10-${nom}-avant-tiroirs.html`);

// Les paramètres des tiroirs (`tiroir`, `support`, `public`, `voir`) ne changent rien, réglage absent.
const CAS = [
  { nom: "liste", q: {} },
  { nom: "recherche", q: { q: "virement" } },
  { nom: "kit", q: {}, kit: true },
] as const;

beforeEach(() => {
  delete process.env.APPORTEUR_SUPPORTS_TIROIRS_ENABLED;
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
  process.env.APPORTEUR_GUIDES_ENABLED = "true";
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_GUIDES_ENABLED;
  delete process.env.APPORTEUR_KIT_IMPRIMER_ENABLED;
  delete process.env.APPORTEUR_FLYERS_PRIX_ENABLED;
});

describe("tiroirs éteints : la page est celle d'avant", () => {
  it.each(CAS)("$nom : sortie identique à l'instantané", async (cas) => {
    if ("kit" in cas) {
      process.env.APPORTEUR_KIT_IMPRIMER_ENABLED = "true";
      process.env.APPORTEUR_FLYERS_PRIX_ENABLED = "true";
    }
    const attendu = readFileSync(FICHIER(cas.nom), "utf8");
    expect(await rendre(cas.q)).toBe(attendu);
    const avecParametres = { ...cas.q, tiroir: "offre", support: "audit", public: "association" };
    expect(await rendre(avecParametres)).toBe(attendu);
  });
});
