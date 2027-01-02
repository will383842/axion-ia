// « Mes échanges » (lot 10-F4) : éteint, ses seules lignes, aucun nombre ni décompte. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  declarations: vi.fn(),
  complements: vi.fn(),
  presentations: vi.fn(),
}));

const DOSSIERS = {
  "jeton-a": { id: "a1", statut: "signe", prenom: "Alix" },
  "jeton-b": { id: "b2", statut: "signe", prenom: "Billie" },
  "jeton-attente": { id: "c3", statut: "dossier_en_cours", prenom: "Cam" },
  "jeton-restreint": { id: "d4", statut: "signe", restreint: true, prenom: "Dom" },
} as Record<string, { id: string }>;

vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async (id: string, jeton: string) =>
    DOSSIERS[jeton]?.id === id ? DOSSIERS[jeton] : null,
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async (id: string, jeton: string) =>
    DOSSIERS[jeton]?.id === id ? DOSSIERS[jeton] : null,
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: h.declarations,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationComplement: { findMany: h.complements },
    presentationEntreprise: { findMany: h.presentations },
  },
}));
vi.mock("@/features/apporteurs-reseau/contrat-en-vigueur-parmi", () => ({
  contratEnVigueurParmi: async () => true,
}));
vi.mock("../../../EspaceCadre", () => ({
  EspaceCadre: ({ titre, children }: { titre: string; children: React.ReactNode }) => (
    <main>
      <h1>{titre}</h1>
      {children}
    </main>
  ),
}));

import { MOTS_INTERDITS } from "../../../../../../../../../tests/unit/ci/_annuaire-mots-interdits";
import EchangesPage from "../../../entreprises/echanges/page";

const page = async (id: string, jeton: string, afficher?: string) =>
  renderToStaticMarkup(
    await EchangesPage({
      params: Promise.resolve({ id, jeton }),
      searchParams: Promise.resolve(afficher ? { afficher } : {}),
    }),
  );
const texte = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'");

beforeEach(() => {
  h.declarations.mockReset().mockResolvedValue([
    {
      id: "p1",
      denomination: "Atelier Exemple",
      recueAt: new Date("2026-12-09T10:00:00Z"),
      etat: "reservee",
      jusquAu: new Date("2027-02-07T10:00:00Z"),
      joursRestants: 41,
    },
  ]);
  h.complements.mockReset().mockResolvedValue([
    {
      id: "c1",
      presentationId: "p1",
      type: "ville",
      statut: "refuse",
      proposeLe: new Date("2026-12-10T10:00:00Z"),
      decideLe: new Date("2026-12-12T10:00:00Z"),
    },
    { id: "c2", presentationId: "autre", statut: "propose", proposeLe: new Date(), decideLe: null },
  ]);
  h.presentations.mockReset().mockResolvedValue([{ id: "p1", denomination: "Atelier Exemple" }]);
  vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("accès", () => {
  it.each([
    ["APPORTEUR_ANNUAIRE_ENABLED", "a1", "jeton-a", "pas ouverte"],
    ["APPORTEUR_ESPACE_V10_ENABLED", "a1", "jeton-a", "404"],
    [null, "a1", "jeton-b", "404"],
    [null, "c3", "jeton-attente", "pas ouverte"],
    [null, "d4", "jeton-restreint", "pas ouverte"],
  ])("refus (%s éteint, %s, %s → %s) : rien n'est lu", async (r, id, jeton, issue) => {
    if (r) vi.stubEnv(r, "");
    // Lien bon, page fermée : la page le dit (G3). Les actions, elles, répondent toujours 404.
    if (issue === "404") await expect(page(id, jeton)).rejects.toThrow("404");
    else
      expect((await page(id, jeton)).replace(/<[^>]+>/g, "")).toContain(
        "Cette page n&#x27;est pas ouverte dans votre espace.",
      );
    expect(h.declarations).not.toHaveBeenCalled();
    expect(h.complements).not.toHaveBeenCalled();
  });

  it("deux apporteurs : chaque lecture est bornée à l'identifiant du lien vérifié", async () => {
    await page("a1", "jeton-a");
    await page("b2", "jeton-b");
    expect(h.declarations.mock.calls).toEqual([["a1"], ["b2"]]);
    expect(h.complements.mock.calls.map((c) => c[0].where)).toEqual([
      { apporteurId: "a1" },
      { apporteurId: "b2" },
    ]);
    expect(h.presentations.mock.calls.map((c) => c[0].where.apporteurId)).toEqual(["a1", "b2"]);
  });

  it("ni la valeur proposée ni le résultat du CRM ne sont lus", async () => {
    await page("a1", "jeton-a");
    expect(Object.keys(h.complements.mock.calls[0]![0].select).sort()).toEqual(
      ["decideLe", "id", "presentationId", "proposeLe", "statut", "type"].sort(),
    );
  });
});

describe("écran", () => {
  it("du plus récent, sans décompte ; une information sans entreprise à lui est ignorée", async () => {
    const t = texte(await page("a1", "jeton-a"));
    expect(t.indexOf("Information non retenue")).toBeLessThan(t.indexOf("Déclaration envoyée"));
    expect(t).toContain("7 février 2027");
    // Laquelle : le type, jamais la valeur.
    expect(t).toContain("Ville : merci de l'avoir signalée.");
    // La date de la décision, pas celle de la proposition.
    expect(t).toContain("12 décembre 2026");
    expect(t).not.toContain("10 décembre 2026");
    expect(t).not.toContain("Information reçue");
    expect(t).not.toMatch(/\b41\b|jours?\b/);
    // Les dates ôtées, plus aucun chiffre : ni total, ni compte dans un filtre ou un onglet.
    // Les dates écrites en entier, les dates de calendrier (jour et mois abrégé), les titres de mois.
    const sansDates = t
      .replace(/\d{1,2} \p{L}+ \d{4}/gu, "")
      .replace(
        /\d{1,2}\s+(janv\.|févr\.|mars|avr\.|mai|juin|juil\.|août|sept\.|oct\.|nov\.|déc\.)/gu,
        "",
      )
      .replace(
        /(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre) 20\d\d/gu,
        "",
      );
    expect(sansDates).not.toMatch(/\d/);
    expect(t).not.toMatch(MOTS_INTERDITS);
  });

  it.each([
    ["declarations", "Déclaration envoyée", "Information non retenue"],
    ["informations", "Information non retenue", "Déclaration envoyée"],
  ])("filtre %s côté serveur", async (afficher, vu, absent) => {
    const t = texte(await page("a1", "jeton-a", afficher));
    expect(t).toContain(vu);
    expect(t).not.toContain(absent);
  });

  it("vide : une phrase ; panne : une phrase neutre ; table absente : les déclarations seules", async () => {
    h.declarations.mockResolvedValueOnce([]);
    h.complements.mockResolvedValueOnce([]);
    expect(texte(await page("a1", "jeton-a"))).toContain("s'afficheront ici");
    h.declarations.mockRejectedValueOnce(new Error("panne"));
    expect(texte(await page("a1", "jeton-a"))).toContain("momentanément indisponibles");
    h.complements.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "P2021" }));
    expect(texte(await page("a1", "jeton-a"))).toContain("Déclaration envoyée");
  });

  it("aucun SIRET ni SIREN dans une adresse ; les onglets, « Trouver » sorti au menu", async () => {
    const html = await page("a1", "jeton-a");
    for (const [, adresse] of html.matchAll(/href="([^"]*)"/g))
      expect(adresse).not.toMatch(/\d{9}/);
    for (const o of ["Mes déclarations", "Mes échanges"]) expect(texte(html)).toContain(o);
    expect(html).not.toContain("/entreprises/trouver");
  });
});
