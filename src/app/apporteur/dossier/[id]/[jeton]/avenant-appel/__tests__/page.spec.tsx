/** La page d'espace de l'avenant « option d'appel » : résumé d'abord, texte entier, deux cases non cochées. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const m = vi.hoisted(() => ({
  actif: vi.fn(),
  dossierParLien: vi.fn(),
  lireAvenantPage: vi.fn(),
  nonEligible: vi.fn(),
  constater: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound: m.notFound, redirect: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurReseau: { findUnique: vi.fn().mockResolvedValue({ id: "d" }) } },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: m.dossierParLien,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/depot", () => ({
  lireAvenantPage: m.lireAvenantPage,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/proposition-appel", () => ({
  avenantAppelActif: m.actif,
  nonEligibiliteAvenantAppel: m.nonEligible,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/notification-appel", async (orig) => ({
  ...(await orig<object>()),
  constaterNotificationAppel: m.constater,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/acceptation-appel", () => ({
  LIBELLE_REFUS_AVENANT_APPEL: {
    non_eligible: "Cet avenant n'est plus disponible pour votre contrat.",
    cases: "Cochez les deux cases avant d'accepter.",
  },
}));
vi.mock("../actions", () => ({
  accepterAvenantAppelAction: async () => undefined,
  refuserAvenantAppelAction: async () => undefined,
}));
vi.mock("../../Coquille", () => ({
  Coquille: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  EcranEtat: ({ titre, ligne }: { titre: string; ligne: string }) => (
    <section>
      <h1>{titre}</h1>
      <p>{ligne}</p>
    </section>
  ),
}));

import Page from "../page";
import {
  CASES_AVENANT_APPEL,
  remplirPropositionAppel,
  sha256TexteAppel,
} from "@/features/apporteurs-reseau/avenant-page/texte-option-appel";

const TEXTE = remplirPropositionAppel({
  societeIdentite: "société par actions simplifiée",
  apporteurPartie: "Camille ESSAI",
  apporteurStatut: "Entrepreneur individuel (hors micro)",
  apporteurSiren: "123 456 782",
  apporteurEtablissement: "dont le siège est 1 rue de l'Essai",
  apporteurRepresentant: ", agissant en son nom propre",
  versionSignee: "2.11",
  dateContresignature: "1 décembre 2026",
  contratSigneSha256: "a".repeat(64),
});
const LIGNE = {
  id: "l1",
  apporteurId: "d",
  version: "option-appel-v1",
  texte: TEXTE,
  texteSha256: sha256TexteAppel(TEXTE),
  statut: "propose",
  proposeAt: new Date("2026-12-10T10:00:00Z"),
  accepteAt: null,
  retireAt: null,
  preuve: null,
};

const rendre = async (recherche: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ id: "d", jeton: "j" }),
      searchParams: Promise.resolve(recherche),
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  m.actif.mockResolvedValue(true);
  m.dossierParLien.mockResolvedValue({ id: "d", statut: "signe", prenom: "Camille" });
  m.lireAvenantPage.mockResolvedValue(LIGNE);
  m.nonEligible.mockResolvedValue(null);
  m.constater.mockResolvedValue(null);
});

describe("page de l'avenant d'appel (espace)", () => {
  it("interrupteur éteint : 404, aucune lecture du dossier", async () => {
    m.actif.mockResolvedValue(false);
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(m.dossierParLien).not.toHaveBeenCalled();
  });

  it("lit SA version, jamais demandes-page-v1", async () => {
    await rendre();
    expect(m.lireAvenantPage).toHaveBeenCalledWith("d", "option-appel-v1");
  });

  it("résumé des changements AVANT le texte entier, puis deux cases NON cochées aux libellés exacts", async () => {
    const html = await rendre();
    const iResume = html.indexOf("Ce qui change pour vous");
    const iTexte = html.indexOf("Le texte entier de l&#x27;avenant");
    expect(iResume).toBeGreaterThan(0);
    expect(iTexte).toBeGreaterThan(iResume);
    expect(html.indexOf("Ce qui vous est moins favorable")).toBeLessThan(iTexte);
    const cases = html.match(/<input type="checkbox"[^>]*>/g) ?? [];
    expect(cases).toHaveLength(2);
    for (const c of cases) {
      expect(c).not.toContain("checked");
      expect(c).toContain("required");
    }
    for (const c of CASES_AVENANT_APPEL) {
      const libelle = c.texte.replace(/'/g, "&#x27;").replace(/«/g, "«").replace(/»/g, "»");
      expect(html).toContain(libelle);
    }
    expect(html).toContain(`value="${LIGNE.texteSha256}"`);
    expect(html).toContain("J&#x27;accepte");
    expect(html).toContain("Je refuse");
    expect(html).not.toContain("{{");
    expect(html).not.toContain("- [ ]");
  });

  it("le refus ne demande aucune case (formNoValidate)", async () => {
    const html = await rendre();
    const refus = html.match(/<button[^>]*>Je refuse<\/button>/)?.[0] ?? "";
    expect(refus).toContain("formNoValidate");
  });

  it("acceptée sans e-mail parti : « prendra effet » ; e-mail parti : « en vigueur depuis »", async () => {
    m.lireAvenantPage.mockResolvedValue({
      ...LIGNE,
      statut: "accepte",
      accepteAt: new Date("2026-12-11T10:00:00Z"),
      preuve: {},
    });
    expect(await rendre()).toContain("Il prendra effet quand nous vous aurons envoyé");
    m.lireAvenantPage.mockResolvedValue({
      ...LIGNE,
      statut: "accepte",
      accepteAt: new Date("2026-12-11T10:00:00Z"),
      preuve: { notifieAt: "2026-12-11T10:01:00.000Z" },
    });
    expect(await rendre()).toContain("En vigueur depuis le 11 décembre 2026");
  });

  it("acceptée sans date en base : aucune date inventée, ni tiret", async () => {
    m.lireAvenantPage.mockResolvedValue({
      ...LIGNE,
      statut: "accepte",
      accepteAt: null,
      preuve: {},
    });
    const html = await rendre();
    expect(html).not.toContain("Accepté le");
    expect(html).not.toContain("—");
    expect(html).toContain("Il prendra effet quand nous vous aurons envoyé");
  });

  it("acceptée avec date : date et heure de Paris", async () => {
    m.lireAvenantPage.mockResolvedValue({
      ...LIGNE,
      statut: "accepte",
      accepteAt: new Date("2026-12-11T10:00:00Z"),
      preuve: {},
    });
    expect(await rendre()).toContain("Accepté le 11 décembre 2026 à 11 h 00");
  });

  it("non éligible : texte non signable", async () => {
    m.nonEligible.mockResolvedValue("version");
    const html = await rendre();
    expect(html).toContain("n&#x27;est plus disponible");
    expect(html).not.toContain('type="checkbox"');
  });

  it("aucun <main> dans le fichier de la page", () => {
    const src = readFileSync(join(__dirname, "..", "page.tsx"), "utf8");
    expect(src).not.toMatch(/<main[\s>]/);
  });
});
