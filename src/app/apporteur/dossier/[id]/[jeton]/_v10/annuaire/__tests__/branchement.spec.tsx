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

describe("« Où ? »", () => {
  const champ = (html: string) => /<input [^>]*name="ou"[^>]*>/.exec(html)?.[0] ?? "";
  const titre = (html: string) => texte(/<h2[^>]*>[\s\S]*?<\/h2>/.exec(html)?.[0] ?? "").trim();

  it("un champ de texte à la place de la liste, prérempli avec sa commune", async () => {
    const html = await page();
    expect(html).not.toContain("<select");
    expect(champ(html)).toContain('value="Bron (69)"');
    expect(champ(html)).toContain("min-h-[56px]");
    expect(champ(html)).toContain("text-[18px]");
    expect(demande().filtres).toEqual({ ville: "69029" });
    expect(demande()).not.toHaveProperty("departements");
    expect(titre(html)).toBe("Près de chez vous");
    expect(preparerDemande(demande())!.communesInsee).toContain("69029");
    expect(texte(html)).not.toContain("commençant par votre département");
  });

  it("commune inconnue : son département", async () => {
    h.adresse = "1 rue Test, 69999 Ailleurs";
    const html = await page();
    expect(champ(html)).toContain('value="Rhône (département 69)"');
    expect(demande().departements).toEqual(["69"]);
    expect(demande().filtres).toBeUndefined();
    expect(titre(html)).toBe("Près de chez vous");
  });

  it("sans adresse : champ vide, rien n'est lu", async () => {
    h.adresse = null;
    const html = await page();
    expect(champ(html)).toContain('value=""');
    expect(h.rechercher).not.toHaveBeenCalled();
  });

  it("une seule commune : on cherche autour d'elle, « Autour de … »", async () => {
    const html = await chercher({ ou: "villeurbanne" });
    expect(demande().filtres).toEqual({ ville: "69266" });
    expect(demande().departementReference).toBe("69");
    expect(titre(html)).toBe("Autour de Villeurbanne");
    expect(champ(html)).toContain('value="villeurbanne"');
    expect(html).toContain('type="hidden" name="ou" value="villeurbanne"');
  });

  it("plusieurs : « Laquelle ? » avec le département ; le choix relance, le reste est gardé", async () => {
    const html = await chercher({ ou: "Vienne", metier: "garages", texte: "auto" });
    expect(h.rechercher).not.toHaveBeenCalled();
    expect(texte(html)).toContain("Laquelle ?");
    expect(texte(html)).toContain("Vienne, Isère (38)");
    expect(texte(html)).toContain("Tout le département : Vienne (86)");
    const choix = [...html.matchAll(/<form[^>]*>(?:(?!<\/form>)[\s\S])*?<\/form>/g)]
      .map((m) => m[0])
      .find((f) => f.includes('value="Vienne (38)"'))!;
    expect(choix).toContain('name="metier" value="garages"');
    expect(choix).toContain('name="texte" value="auto"');
    expect(choix).toContain("min-h-[56px]");
    const apres = await chercher({ ou: "Vienne (38)", metier: "garages", texte: "auto" });
    expect(demande().filtres).toEqual({ ville: "38544", metier: "garages" });
    expect(titre(apres)).toBe("Autour de Vienne");
  });

  it("aucune : la phrase, la saisie gardée, rien n'est lu", async () => {
    const html = await chercher({ ou: "Nullepart" });
    expect(h.rechercher).not.toHaveBeenCalled();
    expect(texte(html)).toContain("Nous ne trouvons pas cette ville.");
    expect(champ(html)).toContain('value="Nullepart"');
  });

  it.each([
    ["Isère", "38"],
    ["38", "38"],
  ])("un département (%j) : il est cherché", async (ou, code) => {
    await chercher({ ou });
    expect(demande().departements).toEqual([code]);
    expect(demande().filtres).toBeUndefined();
  });

  it("champ vidé : toute la France, en commençant par son département", async () => {
    const html = await chercher({ ou: "", texte: "atelier" });
    expect(demande()).not.toHaveProperty("departements");
    expect(demande().filtres).toBeUndefined();
    expect(texte(html)).toContain("commençant par votre département");
  });

  it("la taille avec une ville : on cherche", async () => {
    await chercher({ ou: "Bron", taille: "petite" });
    expect(demande().filtres).toEqual({ ville: "69029", taille: "petite" });
  });

  it("rien de saisi dans une adresse de page", async () => {
    for (const ou of ["Villeurbanne", "Vienne", "Nullepart"]) {
      const html = await chercher({ ou });
      for (const [, a] of html.matchAll(/(?:href|action)="([^"]*)"/g))
        expect(a).not.toMatch(/Villeurbanne|Vienne|Nullepart/i);
    }
  });

  it("« critère requis » parle de la ville, pas de la liste", async () => {
    h.rechercher.mockResolvedValue({ etat: "critere_requis" });
    const html = await chercher({ ou: "" });
    expect(texte(html)).toContain("Écrivez une ville ou un département");
  });
});
