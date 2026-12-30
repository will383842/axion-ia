// Page « Avenants » (lot 6-H12) : introuvable réglage éteint, étapes comptées (dont « Refusé » et
// « Retiré »), gestes réservés à qui peut contresigner, rien n'est lancé à l'affichage.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "super_admin" as string, cible: "2.8" as string }));
const proposer = vi.hoisted(() => vi.fn());
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: h.role } }) }));

const ligne = (apporteurId: string, statut: string) => ({
  id: `l-${apporteurId}`,
  apporteurId,
  numero: 1,
  versionDepart: "2.6",
  versionCible: h.cible,
  statut,
  proposeAt: new Date("2026-12-01T10:00:00Z"),
  relanceAt: null,
  accepteAt: statut === "accepte" ? new Date("2026-12-02T10:00:00Z") : null,
  enregistreAt: null,
  pdfCle: statut === "accepte" ? "cle" : null,
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurAvenant: {
      findMany: async () => [
        ligne("Accordee", "accepte"),
        ligne("Muette", "propose"),
        ligne("Refusante", "decline"),
        ligne("Retiree", "retire"),
      ],
    },
    apporteurReseau: {
      findMany: async () =>
        ["Accordee", "Muette", "Refusante", "Retiree"].map((id) => ({
          id,
          prenom: id,
          nom: "Inventée",
        })),
    },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({ idsRetires: async () => new Set() }));
vi.mock("@/features/apporteurs-reseau/avenant/console", () => ({
  lireEligiblesAvenant: async () => [{ id: "Neuve", nom: "Neuve", versionSignee: "2.6" }],
  relancePossible: () => true,
}));
vi.mock("@/features/apporteurs-reseau/avenant/console-actions", () => ({
  apercuTousEligiblesAction: vi.fn(),
  proposerAvenantATousAction: proposer,
  enregistrerAcceptationAvenantAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("introuvable");
  },
}));

import Page from "../page";

const rendre = async () =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "x" }),
      searchParams: Promise.resolve({}),
    }),
  );
const allumer = () => {
  process.env.APPORTEUR_CONSOLE_V10_ENABLED = "true";
  process.env.APPORTEUR_CONSOLE_DESSIN_ENABLED = "true";
};

afterEach(() => {
  delete process.env.APPORTEUR_CONSOLE_V10_ENABLED;
  delete process.env.APPORTEUR_CONSOLE_DESSIN_ENABLED;
  delete process.env.APPORTEURS_CONTRAT_2_11;
  delete process.env.APPORTEURS_CONTRAT_2_13;
  delete process.env.APPORTEUR_VERSEMENT_MENSUEL_ENABLED;
  h.role = "super_admin";
  h.cible = "2.8";
});

describe("/apporteurs/avenants", () => {
  it("réglage éteint : introuvable", async () => {
    await expect(rendre()).rejects.toThrow("introuvable");
  });

  it("chaque étape est comptée, « Refusé » et « Retiré » compris", async () => {
    allumer();
    const texte = (await rendre()).replace(/<[^>]+>/g, "");
    for (const attendu of [
      "Pas proposé : 1",
      "Proposé : 1",
      "Accepté : 1",
      "Appliqué : 0",
      "Refusé : 1",
      "Retiré : 1",
      "1 accord à appliquer",
    ])
      expect(texte).toContain(attendu);
  });

  it("le numéro vient de la version cible, jamais du rang par personne", async () => {
    allumer();
    process.env.APPORTEURS_CONTRAT_2_11 = "true";
    process.env.APPORTEURS_CONTRAT_2_13 = "true";
    process.env.APPORTEUR_VERSEMENT_MENSUEL_ENABLED = "true";
    // Premier avenant de chaque personne (rang 1), mais c'est l'avenant n° 4.
    h.cible = "2.13";
    const texte = (await rendre()).replace(/<[^>]+>/g, "");
    expect(texte).toContain("Avenant n° 4");
    for (const attendu of ["Proposé : 1", "Accepté : 1", "Refusé : 1", "Retiré : 1"])
      expect(texte).toContain(attendu);
  });

  it("administrateurs : appliquer et proposer ; rien n'est lancé", async () => {
    allumer();
    const html = await rendre();
    expect(html).toContain("Appliquer l’avenant de Accordee Inventée");
    expect(html).toContain("Proposer à tous…");
    expect(html).toContain("Relancer");
    expect(proposer).not.toHaveBeenCalled();
  });

  it("secrétariat et qualité : aucun geste", async () => {
    allumer();
    for (const role of ["secretaire", "responsable_qualite"]) {
      h.role = role;
      const html = await rendre();
      expect(html, role).toContain("Accordee Inventée");
      expect(html, role).not.toContain("Appliquer l’avenant");
      expect(html, role).not.toContain("Proposer à tous");
      expect(html, role).not.toContain("Relancer");
    }
  });

  it("lecteur et rédacteur : aucun nom", async () => {
    allumer();
    for (const role of ["reader", "editor"]) {
      h.role = role;
      expect(await rendre(), role).not.toContain("Inventée");
    }
  });
});
