// « Mes entreprises » : la déclaration et la liste des déclarations ont quitté l'accueil.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  declarations: [] as unknown[],
  declarationProps: null as Record<string, unknown> | null,
  listeProps: null as Record<string, unknown> | null,
  commissions: true,
  challenges: true,
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => h.commissions,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.challenges,
}));
vi.mock("../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: vi.fn(async () => h.declarations),
}));
vi.mock("../DeclarationEntreprise", () => ({
  DeclarationEntreprise: (p: Record<string, unknown>) => {
    h.declarationProps = p;
    return <div id="declaration-mock" />;
  },
}));
vi.mock("../ListeDeclarations", () => ({
  ListeDeclarations: (p: Record<string, unknown>) => {
    h.listeProps = p;
    return <div id="liste-mock" />;
  },
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import { lignesComment } from "../textes-comment";
import Page, { metadata } from "./page";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

const params = (id = ID) => ({ params: Promise.resolve({ id, jeton: "jeton-valide" }) });
const rendre = async (id = ID) => renderToStaticMarkup(await Page(params(id)));
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

beforeEach(() => {
  vi.clearAllMocks();
  h.dossier = {
    id: ID,
    statut: "signe",
    prenom: "Marie",
    restreint: false,
    regleAttribution: null,
    contratDepuis2_8: true,
  };
  h.declarations = [];
  h.declarationProps = null;
  h.listeProps = null;
  h.commissions = true;
  h.challenges = true;
});

describe("accès", () => {
  it("noindex", () =>
    expect(metadata.robots).toMatchObject({ index: false, follow: false, nocache: true }));

  it.each([
    ["lien invalide", () => (h.dossier = null)],
    ["mode restreint", () => (h.dossier = { ...(h.dossier as object), restreint: true })],
    [
      "dossier non signé",
      () => (h.dossier = { ...(h.dossier as object), statut: "dossier_en_cours" }),
    ],
  ])("%s : 404", async (_n, regler) => {
    regler();
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("lien d'exemple : écran d'exemple, jamais un 404", async () => {
    h.dossier = null;
    expect(texte(await rendre(ID_DOSSIER_EXEMPLE))).toContain("lien d'exemple");
  });

  it("aucun interrupteur : la page reste ouverte", async () => {
    h.commissions = false;
    await expect(rendre()).resolves.toContain('id="declarer"');
  });
});

describe("rendu", () => {
  it("phrase de confirmation : la sienne au nouvel espace, aucune dans l'espace actuel", async () => {
    await rendre();
    expect(h.declarationProps).not.toHaveProperty("confirmation");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    await rendre();
    vi.unstubAllEnvs();
    expect(h.declarationProps).toHaveProperty(
      "confirmation",
      "Merci. Nous vérifions, puis nous vous écrivons. Elle apparaît dans «\u00a0Mes entreprises\u00a0».",
    );
  });

  it("contient l'ancre de déclaration et les deux composants", async () => {
    const html = await rendre();
    expect(html).toContain('id="declarer"');
    expect(html).toContain('id="declaration-mock"');
    expect(html).toContain('id="liste-mock"');
  });

  it("la déclaration reçoit les lignes « Comment ça se passe » de sa règle", async () => {
    await rendre();
    expect(h.declarationProps?.lignesComment).toEqual(lignesComment(null, 6, 60));
    expect(h.declarationProps?.id).toBe(ID);
    expect(h.declarationProps?.jeton).toBe("jeton-valide");
  });

  it("« Comment ça se passe » est demandé replié au nouvel espace", async () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    await rendre();
    vi.unstubAllEnvs();
    expect(h.declarationProps?.aideRepliee).toBe(true);
  });

  it("la liste reçoit les déclarations du dossier et la version de contrat", async () => {
    h.declarations = [{ id: "d1" }];
    await rendre();
    expect(h.listeProps?.declarations).toEqual([{ id: "d1" }]);
    expect(h.listeProps?.contratDepuis2_8).toBe(true);
  });

  it("un seul h1", async () => {
    expect((await rendre()).match(/<h1/g)?.length ?? 0).toBe(1);
  });
});
