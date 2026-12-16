/**
 * « Voir son espace » sur la fiche d'un apporteur : le lien est affiché pour les administrateurs
 * (`peutEmprunterEspace` : super_admin, admin — « voir en tant que », 2026-12-11), jamais pour
 * les autres. VRAIE page, VRAIE `gardePage`, lecture doublée.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ session: null as unknown }));
const ID = "8a1c2f3e-1111-4222-8333-444455556666";

vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({
  jugerPieceAction: vi.fn(),
  decisionDossierAction: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/siret-apporteur", () => ({ siretDe: async () => null }));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  retraitDe: async () => null,
  etatSuppression: async () => null,
  refusSuppression: () => null,
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", async () => ({
  LIBELLE_STATUT_APPORTEUR: { dossier_en_cours: "Dossier en cours" },
  lireFicheApporteur: () =>
    Promise.resolve({
      dossier: {
        id: ID,
        statut: "dossier_en_cours",
        prenom: "Camille",
        nom: "Durand",
        email: "camille@exemple.test",
        telephone: null,
        siren: null,
        denomination: null,
        adresse: null,
        codeNaf: null,
        statutJuridique: "ei",
        regimeTva: "franchise",
        numeroTva: null,
        ibanMasque: null,
        declarations: {},
        dernierMessage: null,
        signeParApporteurAt: null,
        signeParSocieteAt: null,
        pieces: [],
      },
      piecesPurgeesIds: [],
      aContratApporteur: false,
      aContratSigne: false,
      submissionId: null,
      creeAt: null,
      filleuls: [],
      parrainsPossibles: [],
      parrainId: null,
      noteInterne: null,
      entreprises: [],
      commissions: [],
      vigilance: { cumulCents: 0, seuilCents: 500000, piecesConformes: false, piecesEnAttente: 0 },
    }),
  lirePiecesHistorique: () => Promise.resolve([]),
  lirePhotoCourante: () => Promise.resolve(null),
}));

import Page from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/page";

async function rendre(role: string): Promise<string> {
  d.session = { user: { id: "u1", role } };
  const element = await Page({
    params: Promise.resolve({ adminPrefix: "console", id: ID }),
    searchParams: Promise.resolve({ onglet: "dossier" }),
  });
  return renderToStaticMarkup(element);
}

describe("fiche apporteur : « Voir son espace »", () => {
  it.each(["super_admin", "admin"])("%s voit le lien vers /espace", async (role) => {
    const html = await rendre(role);
    expect(html).toContain("Voir son espace");
    expect(html).toContain(`href="/fr/console/apporteurs/${ID}/espace"`);
  });
  it.each(["responsable_qualite", "secretaire", "editor", "reader"])(
    "%s ne voit pas le lien",
    async (role) => {
      const html = await rendre(role);
      expect(html).not.toContain("Voir son espace");
      expect(html).not.toContain("/espace");
    },
  );
});
