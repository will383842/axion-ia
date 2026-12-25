/** [E9a] La page d'espace de l'avenant : facultative, sans pression, sans JavaScript. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const m = vi.hoisted(() => ({
  dossierParLien: vi.fn(),
  lireAvenantPage: vi.fn(),
  eligible: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound: m.notFound, redirect: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: vi.fn().mockResolvedValue({ id: "d", statut: "signe", signatureApporteur: {} }),
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: m.dossierParLien,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/depot", () => ({
  lireAvenantPage: m.lireAvenantPage,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/eligibilite", () => ({
  avenantPageEligible: m.eligible,
}));
vi.mock("../actions", () => ({
  accepterAvenantPageAction: async () => undefined,
  declinerAvenantPageAction: async () => undefined,
}));
vi.mock("../../Coquille", () => ({
  Coquille: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
  EcranEtat: ({ titre, ligne }: { titre: string; ligne: string }) => (
    <section>
      <h1>{titre}</h1>
      <p>{ligne}</p>
    </section>
  ),
}));

import Page from "../page";
import {
  remplirTexteAvenantPage,
  sha256Texte,
} from "@/features/apporteurs-reseau/avenant-page/texte";

const TEXTE = remplirTexteAvenantPage({
  societeIdentite: "société par actions simplifiée",
  apporteurPartie: "Camille Test",
  apporteurStatut: "Entrepreneur individuel",
  apporteurSiren: "123456782",
  versionSignee: "2.8",
  dateContresignature: "1 décembre 2026",
  contratSigneSha256: "a".repeat(64),
});
const LIGNE = {
  id: "l1",
  apporteurId: "d",
  version: "demandes-page-v1",
  texte: TEXTE,
  texteSha256: sha256Texte(TEXTE),
  statut: "propose",
  proposeAt: new Date("2026-12-10T10:00:00Z"),
  accepteAt: null,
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
  m.dossierParLien.mockResolvedValue({ id: "d", statut: "signe", prenom: "Camille" });
  m.lireAvenantPage.mockResolvedValue(LIGNE);
  m.eligible.mockResolvedValue(true);
});

describe("page de l'avenant (espace)", () => {
  it("avenant accepté : la date et l'heure de Paris si elles existent en base, sinon rien d'inventé", async () => {
    m.lireAvenantPage.mockResolvedValue({
      ...LIGNE,
      statut: "accepte",
      accepteAt: new Date("2026-12-11T10:00:00Z"),
    });
    expect(await rendre()).toContain("Accepté le 11 décembre 2026 à 11 h 00");
    m.lireAvenantPage.mockResolvedValue({ ...LIGNE, statut: "accepte", accepteAt: null });
    const html = await rendre();
    expect(html).not.toContain("Accepté le");
    expect(html).not.toContain("—");
    expect(html).toContain("Votre acceptation est enregistrée.");
  });

  it("lien inconnu ou dossier non signé : 404 neutre", async () => {
    m.dossierParLien.mockResolvedValue(null);
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
    m.dossierParLien.mockResolvedValue({ id: "d", statut: "a_verifier", prenom: "C" });
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("proposition : phrase facultative, texte intégral, case, deux boutons, empreinte lue", async () => {
    const html = await rendre();
    expect(html).toContain(
      "Cet avenant est facultatif. Ne pas l&#x27;accepter n&#x27;a aucune conséquence : votre page reste en ligne et votre contrat ne change pas.",
    );
    expect(html).toContain("Pendant dix jours");
    expect(html).toContain("J&#x27;ai lu cet avenant et je l&#x27;accepte.");
    expect(html).toContain("Accepter l&#x27;avenant");
    expect(html).toContain("Ne pas l&#x27;accepter");
    expect(html).toContain(`name="empreinteLue" value="${LIGNE.texteSha256}"`);
    expect(html).not.toContain("{{");
  });

  it("aucune pression : jamais « vous devez », « obligatoire », compte à rebours", async () => {
    const html = (await rendre()).replace(/<[^>]+>/g, " ");
    // L'avenant lui-même n'emploie pas ces mots ; l'écran non plus.
    expect(html).not.toMatch(/vous devez|obligatoire|il vous reste|plus que \d|dernier délai/i);
  });

  it("le motif de refus vient d'un code fermé : un texte libre dans l'adresse n'est jamais affiché", async () => {
    const html = await rendre({ refus: "<script>alert(1)</script>" });
    expect(html).not.toContain("alert(1)");
    const case_ = await rendre({ refus: "case" });
    expect(case_).toContain("Cochez la case avant d&#x27;accepter.");
  });

  it("n'est plus éligible : lecture seule, aucun formulaire", async () => {
    m.eligible.mockResolvedValue(false);
    const html = await rendre();
    expect(html).not.toContain("<form");
  });

  it("déjà refusé : aucune conséquence, aucun formulaire", async () => {
    m.lireAvenantPage.mockResolvedValue({ ...LIGNE, statut: "decline" });
    const html = await rendre();
    expect(html).toContain("n&#x27;a aucune conséquence");
    expect(html).not.toContain("<form");
  });

  it("aucun « use client » dans la page ni dans ses actions", () => {
    const dossier = join(process.cwd(), "src/app/apporteur/dossier/[id]/[jeton]/avenant-page");
    for (const f of ["page.tsx", "actions.ts"]) {
      expect(readFileSync(join(dossier, f), "utf8")).not.toMatch(/["']use client["']/);
    }
  });
});
