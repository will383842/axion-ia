// « Trouver des entreprises », filtres ALLUMÉS dans l'essai seulement (la constante reste fausse) :
// ce qui est saisi, ce qui part au service, ce que l'écran dit. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  dispo: true,
  adresse: "1 rue Test, 69500 Bron" as string | null,
  cookies: new Map<string, string>(),
  rechercher: vi.fn(),
}));

vi.mock("@/features/apporteurs-reseau/annuaire/filtres/disponibles", () => ({
  get FILTRES_DISPONIBLES() {
    return h.dispo;
  },
}));
const dossier = () => ({ id: "a1", statut: "signe", prenom: "Alix", adresse: h.adresse });
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("404");
  },
  redirect: (url: string) => {
    throw new Error(`> ${url}`);
  },
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (n: string) => (h.cookies.has(n) ? { value: h.cookies.get(n)! } : undefined),
    set: (nom: string, valeur: string, options: { maxAge?: number }) => {
      if (options.maxAge === 0) h.cookies.delete(nom);
      else h.cookies.set(nom, valeur);
    },
  }),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => dossier(),
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async () => dossier(),
}));
vi.mock("@/features/apporteurs-reseau/contrat-en-vigueur-parmi", () => ({
  contratEnVigueurParmi: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/annuaire/lecture", () => ({
  rechercherEntreprises: h.rechercher,
  lireFicheEntreprise: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/emprunt/garde-acte", () => ({
  refusActeEnEmprunt: async () => null,
}));
vi.mock("../../../EspaceCadre", () => ({
  EspaceCadre: ({ titre, children }: { titre: string; children: React.ReactNode }) => (
    <main>
      <h1>{titre}</h1>
      {children}
    </main>
  ),
}));

import { preparerDemande } from "@/features/apporteurs-reseau/annuaire/filtres/appliquer";

import TrouverPage from "../../../entreprises/trouver/page";
import { chercherEntreprisesAction, effacerRechercheAction } from "../actions";
import { COOKIE_RECHERCHE, lireRecherche } from "../demande";

const page = async () =>
  renderToStaticMarkup(
    await TrouverPage({
      params: Promise.resolve({ id: "a1", jeton: "jeton-a" }),
      searchParams: Promise.resolve({}),
    }),
  );
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

/** Envoie le formulaire, puis rend la page. */
async function chercher(champs: Record<string, string>): Promise<string> {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ id: "a1", jeton: "jeton-a", ...champs })) fd.set(k, v);
  await expect(chercherEntreprisesAction(fd)).rejects.toThrow(/trouver#resultats/);
  h.rechercher.mockClear();
  return page();
}
const demande = () => h.rechercher.mock.calls.at(-1)![1];
const choisis = (html: string) =>
  [...html.matchAll(/<input [^>]*checked=""[^>]*>/g)].map((m) => /value="([^"]*)"/.exec(m[0])![1]);

beforeEach(() => {
  h.dispo = true;
  h.adresse = "1 rue Test, 69500 Bron";
  h.cookies.clear();
  h.rechercher.mockReset().mockResolvedValue({
    etat: "ok",
    entreprises: [],
    suite: true,
    tropLarge: false,
  });
  vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("métier et taille", () => {
  it("partent dans `filtres`, acceptés par les calculs existants", async () => {
    await chercher({ metier: "garages", taille: "tres-petite", texte: "auto" });
    expect(demande().filtres).toEqual({ metier: "garages", taille: "tres-petite" });
    const prete = preparerDemande(demande())!;
    expect(prete.naf).toContain("45.20A");
    expect(prete.tranchesEffectif).toEqual(["NN", "00", "01", "02", "03"]);
  });

  it("le choix reste marqué après la recherche, et suit à la page suivante", async () => {
    const html = await chercher({ metier: "cabinets", taille: "grande" });
    expect(choisis(html)).toEqual(["cabinets", "grande"]);
    expect(html).toContain('type="hidden" name="metier" value="cabinets"');
    expect(html).toContain('type="hidden" name="taille" value="grande"');
  });

  it("valeur hors liste : ignorée, jamais envoyée", async () => {
    const html = await chercher({ metier: "xx", taille: "tres_petite", texte: "auto" });
    expect(demande().filtres).toBeUndefined();
    expect(choisis(html)).toEqual(["", ""]);
  });

  it("la taille seule, sans lieu : on demande un lieu, rien n'est lu", async () => {
    const html = await chercher({ taille: "petite", ou: "", departement: "" });
    expect(h.rechercher).not.toHaveBeenCalled();
    expect(texte(html)).toContain(
      "Pour choisir une taille, indiquez d'abord une ville ou un département.",
    );
    expect(choisis(html)).toEqual(["", "petite"]);
  });

  it.each([
    ["un métier", { metier: "garages" }],
    ["un nom", { texte: "atelier" }],
  ])("la taille avec %s, sans lieu : on cherche", async (_cas, autre) => {
    await chercher({ taille: "petite", ou: "", departement: "", ...autre });
    expect(h.rechercher).toHaveBeenCalledTimes(1);
  });

  it("« Tout effacer » : proposé après une recherche, il revient à la page d'ouverture", async () => {
    expect(texte(await page())).not.toContain("Tout effacer");
    expect(texte(await chercher({ metier: "garages", texte: "auto" }))).toContain("Tout effacer");
    const fd = new FormData();
    fd.set("id", "a1");
    fd.set("jeton", "jeton-a");
    await expect(effacerRechercheAction(fd)).rejects.toThrow(/entreprises\/trouver$/);
    expect(h.cookies.has(COOKIE_RECHERCHE)).toBe(false);
    const html = await page();
    expect(choisis(html)).toEqual(["", ""]);
    expect(html).not.toContain('value="auto"');
  });

  it("rien de saisi dans une adresse de page", async () => {
    const html = await chercher({ metier: "garages", texte: "secretissime" });
    for (const [, a] of html.matchAll(/(?:href|action)="([^"]*)"/g))
      expect(a).not.toMatch(/secretissime|garages/);
  });

  it("constante fausse : ni pastille, ni filtre envoyé, même si le formulaire en porte", async () => {
    h.dispo = false;
    const html = await chercher({ metier: "garages", taille: "petite", departement: "69" });
    expect(html).not.toContain("Quel métier");
    expect(demande()).not.toHaveProperty("filtres");
    expect(lireRecherche(h.cookies.get(COOKIE_RECHERCHE))).toEqual({
      departement: "69",
      texte: "",
      page: 1,
    });
  });
});
