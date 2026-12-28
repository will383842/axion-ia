/**
 * Fiche d'un devis, « Facturer ce devis » : ce que compte un acompte rectifié par un avoir partiel.
 * Non encaissé, il compte net de l'avoir ; encaissé, il compte en entier (un remboursement ne redevient
 * jamais facturable). Lecture seule.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const NOW = new Date("2030-01-01T00:00:00Z");
const etat = vi.hoisted(() => ({
  devis: {} as Record<string, unknown>,
  signatures: [] as Array<{ partie: string }>,
  annulee: null as Date | null,
  confirmation: "aucune" as "aucune" | "a_valider" | "autre",
  enAttente: false,
  lectures: 0,
  metadata: null as unknown,
  factures: [] as unknown[],
}));

const base = {
  id: "d1",
  numero: "AXI-DEV-2030-001",
  clientId: "c1",
  statut: "brouillon",
  montantTotalHtCents: 100000,
  montantOpcoEstimeCents: null,
  resteAChargeCents: null,
  financementSuggere: null,
  opcoEstimationOrigine: null,
  opcoEstimationAvertissement: null,
  dateValidite: NOW,
  updatedAt: NOW,
  sentAt: null,
  acceptedAt: NOW,
  declinedAt: null,
  lignes: [],
  offre: null,
  offreSha256: null,
  formuleRetenue: null,
  documentGenereId: "11111111-1111-4111-8111-111111111111",
  mentionTva: null,
  livraisonDebutAt: null,
  livreAt: null,
};

// L'action de versement du scan papier tire next-auth : la fiche ne fait que la transmettre.
vi.mock("@/server/actions/qualiopi/devis-scan-papier", () => ({
  verserScanDevisSigneAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), notFound: vi.fn() }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: () => Promise.resolve({ autorise: true, role: "admin", peutEcrire: true }),
}));
vi.mock("@/server/actions/qualiopi/facturation-hub", () => ({
  genererFactureDepuisDevisAction: vi.fn(),
}));
vi.mock("@/server/qualiopi/crm/devis", () => ({
  getDevis: () => Promise.resolve(etat.devis),
}));
vi.mock("@/server/qualiopi/crm/clients", () => ({
  getClient: () => Promise.resolve({ id: "c1", raisonSociale: "Client fictif" }),
}));
vi.mock("@/server/actions/qualiopi/devis-delai-client", () => ({
  demanderDelaiClientAction: vi.fn(),
  leverDelaiClientAction: vi.fn(),
}));
vi.mock("@/server/actions/qualiopi/devis-prolonger-validite", () => ({
  prolongerValiditeDevisAction: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    factureFormation: { findMany: () => Promise.resolve(etat.factures) },
    devis: {
      findFirst: () => Promise.resolve(null),
      findUnique: () =>
        Promise.resolve({ documentGenere: { annuleeAt: null, metadata: etat.metadata } }),
    },
    documentSignature: {
      findMany: () =>
        Promise.resolve(
          etat.signatures.map((s, i) => ({
            id: `s${i}`,
            partie: s.partie,
            signataireNom: "Signataire",
            signataireQualite: null,
            signeAt: NOW,
            selfHash: "h",
            methode: "trace",
            hashVersion: 1,
            choixOffre: null,
            choixOffreSha256: null,
            documentGenere: { annuleeAt: etat.annulee },
          })),
        ),
    },
    planRecurrent: { count: () => Promise.resolve(0) },
    emailOutbox: {
      findFirst: () => {
        etat.lectures += 1;
        return Promise.resolve(etat.enAttente ? { id: "ob1" } : null);
      },
    },
  },
}));
vi.mock("@/server/qualiopi/financements/etat-fonds-opco-lecture", () => ({
  etatFondsDuClient: () => Promise.resolve({}),
}));
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: () => Promise.resolve({ raisonSociale: "Organisme" }),
}));
vi.mock("@/server/qualiopi/devis/interrupteur-formules", () => ({
  formulesActives: () => Promise.resolve(false),
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({
  getQualiopiConfig: () => Promise.resolve(null),
}));
vi.mock("@/features/apporteurs-reseau/etablissement-presentation", () => ({
  lireSiretsDevis: () => Promise.resolve(new Map()),
}));
vi.mock("@/server/qualiopi/devis/confirmation-commande", () => ({
  etatConfirmationCommande: () => Promise.resolve(etat.confirmation),
}));
// Chaîne du devis : la relance (action serveur) et la lecture d'horodatage ne sont pas l'objet de ce test.
vi.mock("@/features/dossier-client/fiche/actions-relance-devis", () => ({
  preparerRelanceDevisAction: vi.fn(),
}));
vi.mock("@/server/qualiopi/documents/signature/lire-horodatages", () => ({
  lireHorodatagesDeSignatures: vi.fn(async () => []),
}));
vi.mock("@/server/actions/qualiopi/piece-signature", () => ({
  contresignerPieceAction: vi.fn(),
  relancerAcceptationDevisAction: vi.fn(),
}));
vi.doMock("@/components/admin/qualiopi/RelancerAcceptationDevis", () => ({
  RelancerAcceptationDevis: ({ cas }: { cas: string }) => <p data-testid="relance">{cas}</p>,
}));
for (const c of [
  "DevisLifecycleButtons",
  "ChoixClientSigne",
  "DevisContresignature",
  "DevisSuiviLivraison",
  "ValiditeBrouillon",
  "SiretEtablissementDevis",
  "BandeauEtatFonds",
]) {
  vi.doMock(`@/components/admin/qualiopi/${c}`, () => ({ [c]: () => null }));
}

const ACOMPTE = {
  id: "f1",
  numero: "F-1",
  montantHtCents: 30_000,
  montantTvaCents: 6_000,
  statut: "emise",
  avoirs: [{ statut: "emise", montantHtCents: -10_000, gesteCommercial: false }],
  payments: [] as Array<{ status: string }>,
};

/** Le texte de la section, espaces insécables ramenées à des espaces simples. */
async function facturation(acompte: typeof ACOMPTE): Promise<string> {
  etat.factures = [acompte];
  const { default: Page } = await import("../[id]/page");
  render(await Page({ params: Promise.resolve({ locale: "fr", adminPrefix: "adm", id: "d1" }) }));
  const section = screen.getByRole("heading", { name: "Facturer ce devis" }).closest("section");
  return (section?.textContent ?? "").replace(/\s/g, " ");
}

describe("fiche devis : acompte de 300 € avec un avoir de 100 €", () => {
  beforeEach(() => {
    cleanup();
    etat.devis = { ...base, statut: "accepte" };
  });

  it("non encaissé : 200 € comptés, et la liste le dit", async () => {
    const texte = await facturation(ACOMPTE);
    expect(texte).toContain("Déjà facturé : 200,00 € HT · Restant : 800,00 € HT");
    expect(texte).toMatch(/F-1 — 300(,00)? € HT — compte pour 200(,00)? € HT après avoir/);
  });

  it("encaissé : 300 € comptés, sans mention", async () => {
    const texte = await facturation({ ...ACOMPTE, payments: [{ status: "succeeded" }] });
    expect(texte).toContain("Déjà facturé : 300,00 € HT · Restant : 700,00 € HT");
    expect(texte).not.toContain("compte pour");
  });
});
