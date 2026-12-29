// Nouvel espace (réglage allumé) : la page d'avenant replie le texte complet, jamais ce qui est moins favorable.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  avenant: null as Record<string, unknown> | null,
  page: null as Record<string, unknown> | null,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => undefined }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurAvenant: { findFirst: vi.fn(async () => h.avenant) },
    apporteurReseau: { findUnique: vi.fn(async () => h.dossier) },
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-contrat-2-11", () => ({
  contrat2_11Actif: () => true,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/depot", async (original) => ({
  ...(await original<object>()),
  lireAvenantPage: vi.fn(async () => h.page),
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/eligibilite", () => ({
  avenantPageEligible: vi.fn(async () => true),
}));
vi.mock("../_v10/dernieres/CadreMenu", () => ({
  CadreMenu: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));

import { TEXTE_AVENANT_PAGE_V1 } from "@/features/apporteurs-reseau/avenant-page/texte";
import { RESUME_CE_QUI_CHANGE } from "@/features/apporteurs-reseau/avenant/resume-changements";
import {
  TEXTE_AVENANT_2_11,
  TEXTE_AVENANT_2_11_SHA256,
  TEXTE_CONTRAT_2_11_SHA256,
} from "@/features/apporteurs-reseau/avenant/texte-avenant-2-11";
import PageAvenantPage from "../avenant-page/page";
import Page from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const params = () => ({ params: Promise.resolve({ id: ID, jeton: "jeton-valide" }) });

function rendu(noeud: React.ReactElement) {
  const boite = document.createElement("div");
  boite.innerHTML = renderToStaticMarkup(noeud);
  return boite;
}
const texte = (e: Element) => (e.textContent ?? "").replace(/\s+/g, " ");

beforeEach(() => {
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
  h.dossier = {
    id: ID,
    statut: "signe",
    prenom: "Camille",
    nom: "Essai",
    siren: "552100554",
    siret: null,
    statutJuridique: "micro_entrepreneur",
    adresse: "1 rue fictive, 38000 Grenoble",
    denomination: null,
    signeParSocieteAt: new Date("2026-06-01T10:00:00Z"),
    contratSigneSha256: "c".repeat(64),
  };
  h.avenant = {
    id: "avenant-2",
    apporteurId: ID,
    statut: "propose",
    numero: 2,
    versionDepart: "2.8",
    versionCible: "2.11",
    texteAvenant: TEXTE_AVENANT_2_11,
    texteAvenantSha256: TEXTE_AVENANT_2_11_SHA256,
    texteContratSha256: TEXTE_CONTRAT_2_11_SHA256,
    proposeAt: new Date("2026-12-01T10:00:00Z"),
    accepteAt: null,
    enregistreAt: null,
  };
  h.page = {
    id: "avenant-page",
    apporteurId: ID,
    statut: "propose",
    texte: TEXTE_AVENANT_PAGE_V1,
    texteSha256: "ab".repeat(32),
    proposeAt: new Date("2026-12-01T10:00:00Z"),
    accepteAt: null,
  };
});
afterEach(() => vi.unstubAllEnvs());

describe("avenants, nouvel espace", () => {
  it("avenant n° 2 : tout le résumé se lit sans rien déplier ; le contrat entier est replié", async () => {
    const page = rendu(await Page(params()));
    const repli = page.querySelector("details.sb-repli")!;
    expect(repli.hasAttribute("open")).toBe(false);
    expect(repli.querySelector('[aria-label*="2.11"]')).not.toBeNull();
    repli.remove();
    for (const l of RESUME_CE_QUI_CHANGE["2.11"]!)
      expect(texte(page)).toContain(l.replace(/\s+/g, " "));
    expect(page.querySelectorAll('input[name="cases"]')).toHaveLength(4);
  });

  it("avenant « demandes de la page » : aucun résumé écrit, donc le texte est montré d'emblée", async () => {
    const page = rendu(await PageAvenantPage({ ...params(), searchParams: Promise.resolve({}) }));
    const repli = page.querySelector("details.sb-repli")!;
    expect(repli.hasAttribute("open")).toBe(true);
    expect(texte(repli)).toContain("n'est pas commissionnée");
  });
});
