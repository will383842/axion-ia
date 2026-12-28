/**
 * Le lien de retour vers l'espace est bien RENDU sur chaque écran d'état des avenants (une condition autour du lien
 * échapperait à la lecture des sources de `retour-espace.spec.ts`).
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const h = vi.hoisted(() => ({
  avenant: null as Record<string, unknown> | null,
  avenantPage: null as Record<string, unknown> | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: vi.fn(),
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => {} }),
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async () => ({ id: ID, statut: "signe", prenom: "Camille" }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurAvenant: { findFirst: async () => h.avenant },
    apporteurReseau: { findUnique: async () => ({ id: ID }) },
  },
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/depot", () => ({
  lireAvenantPage: async () => h.avenantPage,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/eligibilite", () => ({
  avenantPageEligible: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/proposition-appel", () => ({
  avenantAppelActif: async () => true,
  nonEligibiliteAvenantAppel: async () => "non_eligible",
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-11", () => ({
  contrat2_11Actif: () => false,
}));
vi.mock("../actions", () => ({
  accepterAvenantAppelAction: async () => undefined,
  refuserAvenantAppelAction: async () => undefined,
}));
vi.mock("../../avenant-page/actions", () => ({
  accepterAvenantPageAction: async () => undefined,
  declinerAvenantPageAction: async () => undefined,
}));
vi.mock("../../avenant/actions", () => ({
  accepterAvenantAction: async () => ({ ok: true }),
  declinerAvenantAction: async () => ({ ok: true }),
}));

import { CONTRAT_VERSION_2_11 } from "@/features/apporteurs-reseau/contrat-v2-11";

import { AcceptationAvenant } from "../../avenant/AcceptationAvenant";
import AvenantPage from "../../avenant/page";
import AvenantPagePage from "../../avenant-page/page";
import AvenantAppelPage from "../page";

const RETOUR = `href="/apporteur/dossier/${ID}/jeton"`;
const params = { params: Promise.resolve({ id: ID, jeton: "jeton" }) };

beforeEach(() => {
  h.avenant = null;
  h.avenantPage = null;
});
afterEach(cleanup);

describe("retour vers l'espace, écrans rendus", () => {
  it("avenant au texte pas encore prêt", async () => {
    h.avenant = { statut: "propose", versionCible: CONTRAT_VERSION_2_11, numero: 2 };
    const html = renderToStaticMarkup(await AvenantPage(params));
    expect(html).toContain("pas encore prête");
    expect(html).toContain(RETOUR);
  });

  it("avenant d'appel terminé", async () => {
    h.avenantPage = { statut: "retire", accepteAt: new Date(), retireAt: new Date() };
    const html = renderToStaticMarkup(await AvenantAppelPage(params));
    expect(html).toContain("Fin de l&#x27;avenant");
    expect(html).toContain(RETOUR);
  });

  it("avenant d'appel indisponible", async () => {
    h.avenantPage = { statut: "propose" };
    const html = renderToStaticMarkup(await AvenantAppelPage(params));
    expect(html).toContain("plus disponible");
    expect(html).toContain(RETOUR);
  });

  it("avenant de page indisponible", async () => {
    h.avenantPage = { statut: "propose" };
    const html = renderToStaticMarkup(await AvenantPagePage(params));
    expect(html).toContain(RETOUR);
  });

  const lien = () => screen.getByRole("link", { name: /Retour à mon espace/ });

  it("réponse envoyée : accepté", async () => {
    render(<AcceptationAvenant id={ID} jeton="jeton" empreinteLue="SHA" version="2.8" />);
    for (const c of screen.getAllByRole("checkbox")) fireEvent.click(c);
    fireEvent.click(screen.getByRole("button", { name: "Accepter" }));
    await screen.findByText("Votre acceptation est bien reçue");
    expect(lien().getAttribute("href")).toBe(`/apporteur/dossier/${ID}/jeton`);
  });

  it("réponse envoyée : refusé", async () => {
    render(<AcceptationAvenant id={ID} jeton="jeton" empreinteLue="SHA" version="2.8" />);
    fireEvent.click(screen.getByRole("button", { name: "Je préfère garder ma version actuelle" }));
    fireEvent.click(screen.getByRole("button", { name: "Oui, je refuse" }));
    await screen.findByText("Vous gardez votre version actuelle");
    expect(lien().getAttribute("href")).toBe(`/apporteur/dossier/${ID}/jeton`);
  });
});
