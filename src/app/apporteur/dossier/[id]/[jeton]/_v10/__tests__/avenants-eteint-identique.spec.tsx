// LOT 0-D : les trois avenants (`avenant`, `avenant-appel`, `avenant-page`), interrupteur V10 éteint.
// Les textes de contrat sont REMPLACÉS par des textes inventés : on fige la page, pas le contrat.
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  avenant: null as Record<string, unknown> | null,
  ligne: null as Record<string, unknown> | null,
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurAvenant: { findFirst: async () => h.avenant },
    apporteurReseau: { findUnique: async () => ({ id: "x", statut: "signe" }) },
  },
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async () => DOSSIER_SIGNE,
}));
vi.mock("@/features/apporteurs-reseau/contrat-pdf", () => ({
  empreinte: () => "0".repeat(64),
  texteDuContrat: () => "Texte de contrat inventé.",
}));
vi.mock("@/features/apporteurs-reseau/avenant/resume-changements", () => ({
  resumeCeQuiChange: () => ["Changement inventé."],
  VERSIONS_TEXTE_COMPLET_AFFICHABLE: ["9.9"],
}));
vi.mock("@/features/apporteurs-reseau/avenant/acceptation", () => ({
  lireAvenantUnEnVigueur: async () => null,
  lireAvenantDeuxEnVigueur: async () => null,
  remplirAvenantAccepte: () => ({ texte: "Texte d'avenant inventé." }),
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/depot", () => ({
  lireAvenantPage: async () => h.ligne,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/eligibilite", () => ({
  avenantPageEligible: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/proposition-appel", () => ({
  avenantAppelActif: async () => true,
  nonEligibiliteAvenantAppel: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/notification-appel", () => ({
  constaterNotificationAppel: async () => null,
  lireNotifieAt: () => null,
}));
vi.mock("../../avenant/AcceptationAvenant", () => ({
  // Les propriétés reçues sont écrites : les cases et la version sont figées avec la page.
  AcceptationAvenant: (props: Record<string, unknown>) => (
    <div id="acceptation">{JSON.stringify(props)}</div>
  ),
}));
vi.mock("../../avenant-appel/actions", () => ({
  accepterAvenantAppelAction: vi.fn(),
  refuserAvenantAppelAction: vi.fn(),
}));
vi.mock("../../avenant-page/actions", () => ({
  accepterAvenantPageAction: vi.fn(),
  declinerAvenantPageAction: vi.fn(),
}));

import AppelPage from "../../avenant-appel/page";
import PageWeb from "../../avenant-page/page";
import AvenantPage from "../../avenant/page";
import { DOSSIER_SIGNE, exigerCompares, figer, PARAMS, poserDecor } from "./figer";

const PAGES = {
  avenant: async () => AvenantPage({ params: PARAMS() }),
  "avenant-appel": async () => AppelPage({ params: PARAMS() }),
  "avenant-page": async () => PageWeb({ params: PARAMS() }),
} as const;

const PROPOSE = {
  id: "a1",
  numero: 1,
  statut: "propose",
  versionDepart: "9.8",
  versionCible: "9.9",
  proposeAt: new Date("2027-01-05T10:00:00Z"),
  accepteAt: null,
  enregistreAt: null,
  retireAt: null,
  texte: "Texte proposé inventé.",
  texteSha256: "1".repeat(64),
  texteAvenant: "Texte d'avenant inventé.",
  texteAvenantSha256: "2".repeat(64),
  preuve: null,
};

exigerCompares(afterAll, [
  "avenant-propose",
  "avenant-accepte",
  "avenant-decline",
  "avenant-appel-propose",
  "avenant-appel-accepte",
  "avenant-appel-decline",
  "avenant-page-propose",
  "avenant-page-accepte",
  "avenant-page-decline",
  "avenant-propose-2-11",
]);

beforeEach(() => {
  poserDecor();
  h.avenant = null;
  h.ligne = null;
});

describe.each(Object.entries(PAGES))("%s, V10 éteint", (nom, page) => {
  it.each(["propose", "accepte", "decline"])("%s", async (statut) => {
    const l = {
      ...PROPOSE,
      statut,
      accepteAt: statut === "accepte" ? new Date("2027-01-08T10:00:00Z") : null,
    };
    h.avenant = l;
    h.ligne = l;
    figer(`${nom}-${statut}`, renderToStaticMarkup(await page()));
  });
});

describe("avenant 2.11 (celui de la production), V10 éteint", () => {
  it("proposé", async () => {
    vi.stubEnv("APPORTEURS_CONTRAT_2_11", "true");
    h.avenant = { ...PROPOSE, numero: 2, versionDepart: "2.8", versionCible: "2.11" };
    const html = renderToStaticMarkup(await PAGES.avenant());
    expect(html).toContain("Code qui identifie ce texte");
    figer("avenant-propose-2-11", html);
  });
});
