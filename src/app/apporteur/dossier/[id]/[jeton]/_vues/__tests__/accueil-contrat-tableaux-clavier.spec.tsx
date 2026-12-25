// Écran de signature : les tableaux du contrat 2.11 sont atteignables au clavier (tabindex="0"),
// ceux du contrat 2.9 gardent leur rendu d'avant (aucun tabindex). Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ gabarit: undefined as string | undefined }));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
  usePathname: () => "/",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/version-a-signer-lecture", () => ({
  lireVersionASigner: vi.fn(async () => ({
    version: h.gabarit ? "2.11" : "2.9",
    ...(h.gabarit ? { gabarit: h.gabarit } : {}),
  })),
}));
vi.mock("@/features/apporteurs-reseau/contrat-pdf", () => ({
  empreinte: () => "e".repeat(64),
  texteDuContrat: () => "Texte.\n\n| A | B |\n| - | - |\n| 1 | 2 |",
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-equipe", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  interrupteurEquipeActif: vi.fn(async () => false),
}));
// Le dossier en ligne n'est qu'un porte-voix : il rend le contrat reçu.
vi.mock("../../DossierEnLigne", () => ({
  DossierEnLigne: ({ contrat }: { contrat: React.ReactNode }) => <div>{contrat}</div>,
}));

import type { DossierVue } from "@/features/apporteurs-reseau/donnees";

import type { ContexteEspace } from "../contexte";
import { VueAccueil } from "../VueAccueil";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const CTX: ContexteEspace = {
  mode: "apporteur",
  id: ID,
  jeton: "jeton-essai",
  base: `/apporteur/dossier/${ID}/jeton-essai`,
};
const DOSSIER = {
  id: ID,
  statut: "dossier_en_cours",
  prenom: "Alex",
  nom: "Essai",
  email: "alex@example.test",
  telephone: "0600000000",
  siren: null,
  siret: null,
  denomination: null,
  adresse: null,
  statutJuridique: null,
  regimeTva: null,
  numeroTva: null,
  ibanMasque: null,
  ibanSaisi: false,
  dernierMessage: null,
  pieces: [],
  declarations: [],
  restreint: false,
} as unknown as DossierVue;

async function rendre(): Promise<string> {
  const el = await VueAccueil({ dossier: DOSSIER, contexte: CTX });
  return renderToStaticMarkup(el as React.ReactElement);
}

beforeEach(() => {
  h.gabarit = undefined;
});

describe("écran de signature : tableaux du contrat", () => {
  it("avec le gabarit 2.11 : chaque tableau est atteignable au clavier", async () => {
    h.gabarit = "gabarit";
    const page = await rendre();
    expect(page).toContain("<table");
    expect(page).toContain('tabindex="0"');
  });

  it("sans gabarit (2.9) : rendu d'avant, aucun tabindex", async () => {
    const page = await rendre();
    expect(page).toContain("<table");
    expect(page).not.toContain("tabindex");
  });
});
