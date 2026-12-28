/**
 * Fiche (la page) d'un devis signé par le client seul : la mention que la contresignature scelle est
 * affichée EN ENTIER, avant « Signer et conclure », avec le numéro de CE devis et le nom de
 * l'organisme. Client non signataire, organisme déjà signataire ou aucun document : ni bouton, ni
 * mention. `DevisContresignature` n'est pas bouchonné ici (il l'est dans les autres tests de la fiche).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mentionContresignature } from "@/server/qualiopi/documents/signature/mention-contresignature";

const NOW = new Date("2030-01-01T00:00:00Z");
const etat = vi.hoisted(() => ({
  devis: {} as Record<string, unknown>,
  role: "admin",
  peutEcrire: true,
  signatures: [] as Array<{ partie: string }>,
  canal: "inconnu" as "email" | "main_propre" | "inconnu" | "rejet",
  successeur: false,
  contresigner: vi.fn(),
}));

const base = {
  id: "d1",
  numero: "AXI-DEV-2030-001",
  clientId: "c1",
  statut: "envoye",
  montantTotalHtCents: 100000,
  montantOpcoEstimeCents: null,
  resteAChargeCents: null,
  financementSuggere: null,
  opcoEstimationOrigine: null,
  opcoEstimationAvertissement: null,
  dateValidite: NOW,
  updatedAt: NOW,
  sentAt: new Date("2029-12-15T10:00:00Z"),
  acceptedAt: null,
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

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: () =>
    Promise.resolve({ autorise: true, role: etat.role, peutEcrire: etat.peutEcrire }),
}));
vi.mock("@/server/qualiopi/crm/devis", () => ({ getDevis: () => Promise.resolve(etat.devis) }));
vi.mock("@/server/qualiopi/crm/clients", () => ({
  getClient: () =>
    Promise.resolve({ id: "c1", raisonSociale: "Client fictif", contactEmail: "c@example.test" }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    factureFormation: { findMany: () => Promise.resolve([]) },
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
            documentGenere: { annuleeAt: null },
          })),
        ),
    },
    planRecurrent: { count: () => Promise.resolve(0) },
    devis: {
      findFirst: () => Promise.resolve(etat.successeur ? { id: "d2" } : null),
      findUnique: () => Promise.resolve({ documentGenere: { annuleeAt: null, type: "devis" } }),
    },
    emailOutbox: { findFirst: () => Promise.resolve(null) },
  },
}));
vi.mock("@/server/qualiopi/devis/canal-emission", () => ({
  lireCanalEmission: async () => {
    if (etat.canal === "rejet") throw new Error("lecture KO");
    return etat.canal;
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
  etatConfirmationCommande: () => Promise.resolve("autre"),
}));
vi.mock("@/features/dossier-client/fiche/actions-relance-devis", () => ({
  preparerRelanceDevisAction: vi.fn(),
}));
vi.mock("@/server/qualiopi/documents/signature/lire-horodatages", () => ({
  lireHorodatagesDeSignatures: vi.fn(async () => []),
}));
vi.mock("@/server/actions/qualiopi/devis-remis-main-propre", () => ({
  marquerRemisEnMainPropreAction: vi.fn(),
}));
vi.mock("@/server/actions/qualiopi/devis", () => ({
  sendDevisAction: vi.fn(),
  acceptDevisAction: vi.fn(),
  declineDevisAction: vi.fn(),
  transformDevisToConventionAction: vi.fn(),
}));
vi.mock("@/server/actions/qualiopi/devis-delai-client", () => ({
  demanderDelaiClientAction: vi.fn(),
  leverDelaiClientAction: vi.fn(),
}));
vi.mock("@/server/actions/qualiopi/devis-prolonger-validite", () => ({
  prolongerValiditeDevisAction: vi.fn(),
}));
vi.mock("@/server/actions/qualiopi/facturation-emails", () => ({
  envoyerDevisEmailAction: vi.fn(),
}));
vi.mock("@/server/actions/qualiopi/devis-scan-papier", () => ({
  verserScanDevisSigneAction: vi.fn(),
}));
vi.mock("@/components/portail/SignaturePad", () => ({
  SignaturePad: ({ onBasculerAccessible }: { onBasculerAccessible?: () => void }) => (
    <button type="button" onClick={onBasculerAccessible}>
      mode-accessible
    </button>
  ),
}));
vi.mock("@/server/actions/qualiopi/piece-signature", () => ({
  contresignerPieceAction: etat.contresigner,
  relancerAcceptationDevisAction: vi.fn(),
}));
for (const c of [
  "ChoixClientSigne",
  "DevisSuiviLivraison",
  "FacturerDevisButtons",
  "ValiditeBrouillon",
  "SiretEtablissementDevis",
  "BandeauEtatFonds",
]) {
  vi.doMock(`@/components/admin/qualiopi/${c}`, () => ({ [c]: () => null }));
}

async function afficher(): Promise<HTMLElement> {
  const { default: Page } = await import("../[id]/page");
  const ui = await Page({
    params: Promise.resolve({ locale: "fr", adminPrefix: "adm", id: "d1" }),
  });
  return render(ui).container;
}

beforeEach(() => {
  vi.resetModules();
  etat.devis = { ...base };
  etat.role = "admin";
  etat.peutEcrire = true;
  etat.signatures = [{ partie: "client" }];
  etat.contresigner.mockReset().mockResolvedValue({ ok: false, message: "Rechargez." });
  etat.canal = "email";
  etat.successeur = false;
});
afterEach(() => cleanup());

const ATTENDUE = mentionContresignature(
  { type: "devis", numero: base.numero, numeroDevis: base.numero },
  "Organisme",
)!;

describe("fiche devis : mention lue avant de contresigner", () => {
  it("client signataire seul : mention entière avant le bouton, version affichée renvoyée", async () => {
    await afficher();
    expect(screen.queryByTestId("mention-avant-signature")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Contresigner ce devis" }));

    const bloc = screen.getByTestId("mention-avant-signature");
    expect([...bloc.querySelectorAll("p")].map((p) => p.textContent)).toEqual([...ATTENDUE.textes]);
    expect(bloc.textContent).toContain(base.numero);
    expect(bloc.textContent).toContain("Organisme");

    fireEvent.click(screen.getByRole("button", { name: "mode-accessible" }));
    const signer = screen.getByRole("button", { name: "Signer et conclure" });
    expect(bloc.compareDocumentPosition(signer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(signer);
    await waitFor(() =>
      expect(etat.contresigner).toHaveBeenCalledWith({
        documentGenereId: base.documentGenereId,
        methode: "confirmation_accessible",
        mentionVersionAffichee: ATTENDUE.version,
      }),
    );
  });

  it.each([
    ["le client n'a pas signé", [], base.documentGenereId],
    ["l'organisme a déjà signé", ["client", "axionia"], base.documentGenereId],
    ["aucun document émis", ["client"], null],
  ])("%s : ni bouton, ni mention", async (_cas, parties, documentGenereId) => {
    etat.signatures = parties.map((partie) => ({ partie }));
    etat.devis = { ...base, documentGenereId };
    await afficher();
    // La section est bien là : l'absence du bouton n'est pas une page vide.
    expect(screen.getByRole("heading", { name: "Signature électronique" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Contresigner ce devis" })).toBeNull();
    expect(screen.queryByTestId("mention-avant-signature")).toBeNull();
  });
});
