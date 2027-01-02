// « Trouver des entreprises » (lot 10-F3) : éteint, deux apporteurs, aucun nombre ni distance,
// aucun SIRET ni SIREN dans une adresse. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  poses: [] as Array<{ nom: string; valeur: string; options: Record<string, unknown> }>,
  rechercher: vi.fn(),
  lireFiche: vi.fn(),
  emprunt: vi.fn(async (): Promise<string | null> => null),
}));

const DOSSIERS = {
  "jeton-a": { id: "a1", statut: "signe", prenom: "Alix", adresse: "1 rue Test, 69003 Lyon" },
  "jeton-b": { id: "b2", statut: "signe", prenom: "Billie", adresse: null },
  "jeton-attente": { id: "c3", statut: "dossier_en_cours", prenom: "Cam", adresse: null },
  "jeton-restreint": { id: "d4", statut: "signe", restreint: true, prenom: "Dom", adresse: null },
  "jeton-ancien": { id: "e5", statut: "signe", prenom: "Eli", adresse: null },
} as Record<string, { id: string }>;
const lien = (id: string, jeton: string) => (DOSSIERS[jeton]?.id === id ? DOSSIERS[jeton] : null);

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
    set: (nom: string, valeur: string, options: Record<string, unknown>) => {
      h.poses.push({ nom, valeur, options });
      h.cookies.set(nom, valeur);
    },
  }),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async (id: string, jeton: string) => lien(id, jeton),
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async (id: string, jeton: string) => lien(id, jeton),
}));
// Contrat en vigueur : seul « contrat ancien » (d'avant la 2.13) n'ouvre pas l'annuaire.
vi.mock("@/features/apporteurs-reseau/contrat-en-vigueur-parmi", () => ({
  contratEnVigueurParmi: async (id: string) => id !== "e5",
}));
vi.mock("@/features/apporteurs-reseau/annuaire/lecture", () => ({
  rechercherEntreprises: h.rechercher,
  lireFicheEntreprise: h.lireFiche,
}));
vi.mock("@/features/apporteurs-reseau/emprunt/garde-acte", () => ({
  refusActeEnEmprunt: h.emprunt,
}));
vi.mock("../../../EspaceCadre", () => ({
  EspaceCadre: ({ titre, children }: { titre: string; children: React.ReactNode }) => (
    <main>
      <h1>{titre}</h1>
      {children}
    </main>
  ),
}));

import TrouverPage from "../../../entreprises/trouver/page";
import { chercherEntreprisesAction, voirFicheAction } from "../actions";
import { COOKIE_FICHE, COOKIE_RECHERCHE, ecrireRecherche, lireRecherche } from "../demande";
import { VueTrouver } from "../VueTrouver";

const entreprise = (n: number, disponibilite: string | null, denomination: string) => ({
  siren: `90000000${n}`,
  siret: `90000000${n}00012`,
  denomination,
  enseigne: null,
  secteurLibelle: "Menuiserie",
  naf: "16.23Z",
  nafLibelle: "Fabrication de charpentes",
  commune: "Bron",
  departement: "69",
  trancheEffectif: "11",
  siteWeb: "exemple.test",
  disponibilite,
});

const page = async (id: string, jeton: string, vue?: string) =>
  renderToStaticMarkup(
    await TrouverPage({
      params: Promise.resolve({ id, jeton }),
      searchParams: Promise.resolve(vue ? { vue } : {}),
    }),
  );

const formulaire = (champs: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(champs)) fd.set(k, v);
  return fd;
};

const texteVisible = (html: string) =>
  html.replace(/<option[\s\S]*?<\/option>/g, " ").replace(/<[^>]+>/g, " ");

beforeEach(() => {
  h.cookies.clear();
  h.poses.length = 0;
  h.emprunt.mockReset().mockResolvedValue(null);
  h.rechercher.mockReset().mockResolvedValue({
    etat: "ok",
    entreprises: [
      entreprise(1, "disponible", "Atelier Exemple"),
      entreprise(2, "non_disponible", "Garage Exemple"),
      entreprise(3, "deja_a_vous", "Imprimerie Exemple"),
    ],
    suite: true,
    tropLarge: false,
  });
  h.lireFiche.mockReset().mockResolvedValue({
    etat: "ok",
    fiche: { ...entreprise(1, "disponible", "Atelier Exemple"), dateCreation: "2015-03-09" },
  });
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
    [null, "e5", "jeton-ancien", "pas ouverte"],
  ])(
    "refus (%s éteint, %s, %s → %s) : ni écran, ni cookie, ni lecture",
    async (r, id, jeton, issue) => {
      if (r) vi.stubEnv(r, "");
      h.cookies.set(COOKIE_RECHERCHE, ecrireRecherche({ departement: "69", texte: "", page: 1 }));
      // Lien bon, page fermée : la page le dit (G3). Les actions, elles, répondent toujours 404.
      if (issue === "404") await expect(page(id, jeton)).rejects.toThrow("404");
      else
        expect((await page(id, jeton)).replace(/<[^>]+>/g, "")).toContain(
          "Cette page n&#x27;est pas ouverte dans votre espace.",
        );
      await expect(chercherEntreprisesAction(formulaire({ id, jeton }))).rejects.toThrow("404");
      await expect(voirFicheAction(formulaire({ id, jeton }))).rejects.toThrow("404");
      expect(h.poses).toEqual([]);
      expect(h.rechercher).not.toHaveBeenCalled();
      expect(h.lireFiche).not.toHaveBeenCalled();
    },
  );

  it("deux apporteurs : la lecture porte l'identifiant du lien vérifié, jamais celui de l'autre", async () => {
    h.cookies.set(COOKIE_RECHERCHE, ecrireRecherche({ departement: "", texte: "menui", page: 1 }));
    await page("a1", "jeton-a");
    await page("b2", "jeton-b");
    expect(h.rechercher.mock.calls.map((c) => c[0])).toEqual(["a1", "b2"]);
    expect(h.rechercher.mock.calls[0]![1].departementReference).toBe("69");
    expect(h.rechercher.mock.calls[1]![1].departementReference).toBeNull();
    await expect(page("b2", "jeton-a")).rejects.toThrow("404");
    expect(h.rechercher).toHaveBeenCalledTimes(2);
  });
});

describe("écran", () => {
  it("sans recherche et sans département connu : le formulaire seul, rien n'est lu", async () => {
    const html = await page("b2", "jeton-b");
    expect(html).toContain("Toute la France");
    expect(h.rechercher).not.toHaveBeenCalled();
  });

  it("cartes : nom, métier · ville, personnes si connu, un seul bouton, jamais « Déclarer »", async () => {
    h.rechercher.mockResolvedValue({
      etat: "ok",
      entreprises: [
        entreprise(1, "disponible", "Atelier Exemple"),
        { ...entreprise(2, "non_disponible", "Garage Exemple"), trancheEffectif: null },
      ],
      suite: false,
      tropLarge: false,
    });
    const html = await page("a1", "jeton-a");
    const cartes = [...html.matchAll(/<li[^>]*>[\s\S]*?<\/li>/g)].map((m) => texteVisible(m[0]));
    expect(cartes).toHaveLength(2);
    expect(cartes[0]).toContain("Menuiserie · Bron");
    expect(cartes[0]).not.toContain("Rhône");
    expect(cartes[0]).toContain("10 à 19 salariés");
    expect(cartes[1]).not.toContain("salarié");
    for (const c of cartes) {
      expect(c).toContain("Voir la fiche");
      expect(c).not.toMatch(/Déclarer|exemple\.test/);
    }
    expect(html).toContain("min-[1200px]:grid-cols-3");
    expect(html).toContain("M6 11h12");
    expect(html).toContain("text-[var(--color-pep-vert)]");
  });

  it("l'ordinateur pose les deux champs et le bouton sur une ligne", async () => {
    const html = await page("a1", "jeton-a");
    expect(html).toContain("min-[700px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]");
    for (const t of ["Où ?", "Un nom ? (facultatif)", "Près de chez vous, ou partout en France."])
      expect(texteVisible(html)).toContain(t);
    expect(html).not.toContain("Quel métier");
  });

  it("résultats : les trois états, la ville, aucun nombre de résultats ni distance, pas de carnet", async () => {
    h.cookies.set(COOKIE_RECHERCHE, ecrireRecherche({ departement: "", texte: "menui", page: 1 }));
    const html = await page("a1", "jeton-a");
    const texte = texteVisible(html);
    for (const t of ["Disponible", "Non disponible", "Déjà à vous", "Bron", "Voir les suivantes"])
      expect(texte).toContain(t);
    expect(texte).not.toMatch(/\d+\s*(résultats?|entreprises?|km)\b/i);
    expect(texte).not.toContain("Ajouter à mon carnet");
  });

  it("le département et la page choisis partent dans la demande ; suivante et précédente aussi", async () => {
    h.cookies.set(
      COOKIE_RECHERCHE,
      ecrireRecherche({ departement: "38", texte: "menui", page: 2 }),
    );
    const html = await page("a1", "jeton-a");
    expect(h.rechercher).toHaveBeenCalledWith("a1", {
      departementReference: "69",
      departements: ["38"],
      texte: "menui",
      page: 2,
    });
    expect([...html.matchAll(/name="page" value="(\d+)"/g)].map((m) => m[1])).toEqual(["3", "1"]);
  });

  it("disponibilité inconnue : rien n'est affirmé ; connue : la fiche la dit", async () => {
    h.rechercher.mockResolvedValue({
      etat: "ok",
      entreprises: [entreprise(1, null, "Atelier Exemple")],
      suite: false,
      tropLarge: false,
    });
    h.cookies.set(COOKIE_RECHERCHE, ecrireRecherche({ departement: "69", texte: "", page: 1 }));
    h.cookies.set(COOKIE_FICHE, "90000000100012");
    expect(texteVisible(await page("a1", "jeton-a"))).not.toMatch(/disponible|à vous/i);
    expect(texteVisible(await page("a1", "jeton-a", "fiche"))).toContain("Disponible");
  });

  it("le champ dit ce que l'annuaire cherche : un nom, jamais une activité", async () => {
    const html = await page("a1", "jeton-a");
    expect(html).toContain("Un nom ? (facultatif)");
    expect(html).not.toMatch(/activité/i);
  });

  it("aucun SIRET ni SIREN dans une adresse de page", async () => {
    h.cookies.set(COOKIE_RECHERCHE, ecrireRecherche({ departement: "69", texte: "", page: 2 }));
    h.cookies.set(COOKIE_FICHE, "90000000100012");
    for (const html of [await page("a1", "jeton-a"), await page("a1", "jeton-a", "fiche")]) {
      const adresses = [...html.matchAll(/(?:href|action)="([^"]*)"/g)].map((m) => m[1]!);
      expect(adresses.length).toBeGreaterThan(0);
      for (const a of adresses) expect(a).not.toMatch(/\d{9}/);
    }
  });

  it("la fiche : lue pour l'apporteur du lien, depuis le cookie seulement", async () => {
    h.cookies.set(COOKIE_FICHE, "90000000100012");
    const texte = texteVisible(await page("a1", "jeton-a", "fiche"));
    expect(h.lireFiche).toHaveBeenCalledWith("a1", "90000000100012");
    for (const t of ["900 000 001 00012", "10 à 19 salariés", "9 mars 2015", "Revenir aux"])
      expect(texte).toContain(t);
  });

  it("fiche « Disponible » : ce que l'ouverture donne, sans promettre plus que le contrat", async () => {
    h.cookies.set(COOKIE_FICHE, "90000000100012");
    const texte = texteVisible(await page("a1", "jeton-a", "fiche"));
    for (const t of [
      "30 jours",
      "comme le prévoit votre contrat",
      "Rien n&#x27;est réservé",
      "nous lui répondons",
    ])
      expect(texte).toContain(t);
    expect(texte).not.toMatch(/garanti|exclusi|protég/i);
    expect(texte).not.toContain("article");
  });

  it.each(["non_disponible", "deja_a_vous", null])(
    "fiche %j : aucune réserve annoncée",
    async (d) => {
      h.lireFiche.mockResolvedValue({ etat: "ok", fiche: entreprise(1, d, "Atelier Exemple") });
      h.cookies.set(COOKIE_FICHE, "90000000100012");
      expect(texteVisible(await page("a1", "jeton-a", "fiche"))).not.toMatch(/30 jours|3\.5/);
    },
  );

  it("la liste n'annonce aucune réserve", async () => {
    h.cookies.set(COOKIE_RECHERCHE, ecrireRecherche({ departement: "69", texte: "", page: 1 }));
    expect(texteVisible(await page("a1", "jeton-a"))).not.toMatch(/30 jours|3\.5/);
  });

  it("l'emplacement du carnet rend ce qu'on lui donne, sur la carte et sur la fiche", async () => {
    const commun = {
      dossier: DOSSIERS["jeton-a"] as never,
      jeton: "jeton-a",
      contexte: { mode: "apporteur" as const, id: "a1", jeton: "jeton-a", base: "/x" },
      recherche: { departement: "69", texte: "", page: 1 },
      carnet: () => <button type="button">Ajouter à mon carnet</button>,
    };
    for (const fiche of [null, "90000000100012"]) {
      const html = renderToStaticMarkup(await VueTrouver({ ...commun, fiche }));
      expect(html).toContain("Ajouter à mon carnet");
    }
  });

  it.each([
    ["critere_requis", "Choisissez un département"],
    ["indisponible", "ne répond pas"],
    ["plafond", "Réessayez demain."],
    ["trop_vite", "dans une minute"],
  ])("%s : une phrase neutre, sans chiffre de plafond", async (etat, phrase) => {
    h.rechercher.mockResolvedValue({ etat });
    h.cookies.set(COOKIE_RECHERCHE, ecrireRecherche({ departement: "", texte: "", page: 1 }));
    const texte = texteVisible(await page("a1", "jeton-a"));
    expect(texte).toContain(phrase);
    expect(texte).not.toMatch(/300|400/);
  });
});

describe("actions", () => {
  it("la recherche part en cookie court et `httpOnly`, jamais dans l'adresse", async () => {
    await expect(
      chercherEntreprisesAction(
        formulaire({ id: "a1", jeton: "jeton-a", departement: "38", texte: "900000001" }),
      ),
    ).rejects.toThrow(/^> \/apporteur\/dossier\/a1\/jeton-a\/entreprises\/trouver#resultats$/);
    expect(h.poses).toHaveLength(1);
    expect(h.poses[0]!.options).toMatchObject({
      httpOnly: true,
      sameSite: "strict",
      path: "/apporteur/dossier/a1/jeton-a/entreprises/trouver",
      maxAge: 600,
    });
    expect(lireRecherche(h.poses[0]!.valeur)).toEqual({
      departement: "38",
      texte: "900000001",
      page: 1,
    });
  });

  it("chaque page de résultats a son ancre : l'écran remonte au premier résultat", async () => {
    const fd = formulaire({ id: "a1", jeton: "jeton-a", texte: "menui", page: "2" });
    await expect(chercherEntreprisesAction(fd)).rejects.toThrow(/trouver#resultats-2$/);
    expect(await page("a1", "jeton-a")).toContain('id="resultats-2"');
  });

  it("la fiche : le SIRET en cookie, l'adresse ne le porte pas", async () => {
    await expect(
      voirFicheAction(formulaire({ id: "a1", jeton: "jeton-a", siret: "90000000100012" })),
    ).rejects.toThrow(/^> \/apporteur\/dossier\/a1\/jeton-a\/entreprises\/trouver\?vue=fiche$/);
    expect(h.poses[0]).toMatchObject({ nom: COOKIE_FICHE, valeur: "90000000100012" });
  });

  it("en emprunt par l'équipe : aucun cookie, donc aucune lecture au compte de l'apporteur", async () => {
    h.emprunt.mockResolvedValue("refus");
    const fd = formulaire({ id: "a1", jeton: "jeton-a", texte: "menui", siret: "90000000100012" });
    for (const action of [chercherEntreprisesAction, voirFicheAction])
      await expect(action(fd)).rejects.toThrow(/entreprises\/trouver\?refus=emprunt$/);
    expect(h.poses).toEqual([]);
  });

  it("un cookie abîmé ne lit rien", () => {
    for (const brut of [undefined, "", "x", "{}", '["69",1,1]', '["69","",0]'])
      expect(lireRecherche(brut)).toBeNull();
  });
});

describe("filtres éteints : la page est celle d'avant le branchement", () => {
  it.each([
    ["ouverture", "a1", "jeton-a", null],
    ["ouverture-sans-departement", "b2", "jeton-b", null],
    ["recherche", "a1", "jeton-a", { departement: "38", texte: "menui", page: 2 }],
  ] as const)("%s : instantané pris avant le code", async (nom, id, jeton, recherche) => {
    if (recherche) h.cookies.set(COOKIE_RECHERCHE, ecrireRecherche(recherche));
    await expect((await page(id, jeton)).replace(/></g, ">\n<") + "\n").toMatchFileSnapshot(
      `__instantanes__/trouver-filtres-eteints-${nom}.html`,
    );
  });
});
