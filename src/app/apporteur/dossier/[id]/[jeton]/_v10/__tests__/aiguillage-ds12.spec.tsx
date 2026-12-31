// DS-12 : l'aiguillage des pages documents/ et aide/. Interrupteur éteint : l'ANCIENNE vue,
// identique ; allumé (ou pilote) : la vue V10 ; mode restreint : toujours l'ancienne.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ dossier: null as Record<string, unknown> | null }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
  redirect: (adresse: string) => {
    throw new Error(`REDIRECT ${adresse}`);
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  avenantActif: async () => null,
  avenantsAcceptes: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireSectionCompte: async () => ({
    fin4: "1234",
    demandeId: null,
    etat: { etat: "normal" },
    demandeeAt: null,
    confirmeeAt: null,
  }),
}));
vi.mock("@/features/apporteurs-reseau/demande-aide", () => ({ envoyerDemandeAide: vi.fn() }));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => false, getSignedUrlR2: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/documents-prives", () => ({ lireLivret: async () => null }));
vi.mock("../../actions-compte", () => ({
  demanderChangementCompteAction: vi.fn(),
  annulerChangementCompteAction: vi.fn(),
}));
vi.mock("../../changement-email-lecture", () => ({ lireVueEmail: async () => null }));
vi.mock("../../actions-email", () => ({
  demanderChangementEmailAction: vi.fn(),
  annulerChangementEmailAction: vi.fn(),
}));
vi.mock("../../actions", () => ({ deposerPieceAction: vi.fn() }));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: vi.fn() }));
vi.mock("../../EspaceCadre", () => ({
  EspaceCadre: ({ children }: { children: React.ReactNode }) => children,
}));

// Le cadre est simulé ci-dessus : ses sous-onglets, posés par la vue, le sont aussi.
vi.mock("../CadreV10", () => ({ SousOngletsRubrique: () => null }));

import DocumentsPage from "../../documents/page";
import AidePage from "../../aide/page";
import { VueAide } from "../../_vues/VueAide";
import { VueDocuments } from "../../_vues/VueDocuments";
import { FormulaireAide } from "../../aide/FormulaireAide";
import { envoyerDemandeAide } from "@/features/apporteurs-reseau/demande-aide";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-valide";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const params = Promise.resolve({ id: ID, jeton: JETON });
const signe = {
  id: ID,
  prenom: "Marie",
  restreint: false,
  statut: "signe",
  aContratSigne: true,
  pieces: [],
};

beforeEach(() => {
  h.dossier = { ...signe };
});
afterEach(() => vi.unstubAllEnvs());

describe("documents/page.tsx", () => {
  const attendu = async () =>
    renderToStaticMarkup(
      await VueDocuments({
        ctx: { mode: "apporteur", id: ID, jeton: JETON, base: BASE },
        dossierId: ID,
        sousContrat: true,
        aContratSigne: true,
      }),
    );
  it("interrupteur éteint : l'ancienne vue, identique", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "");
    vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", "");
    const html = renderToStaticMarkup(await DocumentsPage({ params }));
    expect(html).toBe(await attendu());
    expect(html).not.toContain("data-v10");
  });
  it("interrupteur allumé : la vue V10, avec le compte bancaire", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    const html = renderToStaticMarkup(await DocumentsPage({ params }));
    expect(html).toContain('data-v10="mon-compte"');
    expect(html).toContain("1234");
  });
  it("apporteur pilote : la vue V10 même interrupteur éteint", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", `autre, ${ID}`);
    expect(renderToStaticMarkup(await DocumentsPage({ params }))).toContain(
      'data-v10="mon-compte"',
    );
  });
  it("mode restreint, interrupteur allumé : ses documents sont sur l'accueil", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    h.dossier = { ...signe, restreint: true };
    await expect(DocumentsPage({ params })).rejects.toThrow(`REDIRECT ${BASE}#documents`);
  });
});

describe("aide/page.tsx", () => {
  const attendu = () =>
    renderToStaticMarkup(
      <VueAide
        ctx={{ mode: "apporteur", id: ID, jeton: JETON, base: BASE }}
        formulaire={
          <FormulaireAide
            envoyerAction={envoyerDemandeAide.bind(null, ID, JETON)}
            sujetInitial={undefined}
          />
        }
      />,
    );
  const page = async () =>
    renderToStaticMarkup(await AidePage({ params, searchParams: Promise.resolve({}) }));
  it("interrupteur éteint : l'ancienne vue, identique", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "");
    vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", "");
    const html = await page();
    expect(html).toBe(attendu());
    expect(html).not.toContain("data-v10");
  });
  it("interrupteur allumé : la vue V10", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    expect(await page()).toContain('data-v10="aide"');
  });
  it("mode restreint, interrupteur allumé : l'ancienne vue", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    h.dossier = { ...signe, restreint: true };
    expect(await page()).not.toContain("data-v10");
  });
});
