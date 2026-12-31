// L'écran « Ma page web » (lot 39, PR 4) : absent hors éligibilité, case d'accord non cochée par défaut,
// texte complet de la clause affiché, photo obligatoire annoncée, aucun nom de famille, jamais de LinkedIn.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  vue: {} as Record<string, unknown>,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => "/",
  redirect: (adresse: string) => {
    throw Object.assign(new Error("redirection"), { adresse });
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  etatLienDossier: vi.fn(async () => "invalide"),
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: vi.fn(async () => h.vue),
}));
vi.mock("./actions", () => ({ demanderMaPageAction: vi.fn() }));

import MaPageApporteur from "./page";
import { CLAUSE_PAGE_EQUIPE } from "@/features/apporteurs-reseau/page-equipe-regles";

const dossier = (over: Record<string, unknown> = {}) => ({
  id: ID,
  prenom: "Marie",
  nom: "Dupont",
  statut: "signe",
  restreint: undefined,
  ibanMasque: "FR76 •••• 1234",
  pieces: [],
  ...over,
});
const vue = (over: Record<string, unknown> = {}) => ({
  eligible: true,
  etat: "aucune",
  slug: null,
  aUnePhoto: false,
  motifPhoto: null,
  prenom: null,
  ...over,
});

async function rendre(): Promise<string> {
  const el = await MaPageApporteur({ params: Promise.resolve({ id: ID, jeton: "jeton" }) });
  return renderToStaticMarkup(el);
}

beforeEach(() => {
  h.dossier = dossier();
  h.vue = vue();
});

describe("Ma page web", () => {
  it("affiche le formulaire : photo obligatoire, clause complète, case non cochée", async () => {
    const html = await rendre();
    expect(html).toContain("Votre photo (nécessaire pour publier la page)");
    expect(html).toContain(CLAUSE_PAGE_EQUIPE.texte.slice(0, 40).replace(/'/g, "&#x27;"));
    expect(html).toContain("Je confirme la clause");
    // La case d'accord n'est jamais cochée par défaut ; la ville non plus.
    expect(html).not.toMatch(/<input[^>]*type="checkbox"[^>]*checked/);
    expect(html).toContain("FR76 •••• 1234");
  });
  it("photo choisie depuis l'appareil ou un fichier (jamais forcée sur la caméra), formats lisibles par le serveur", async () => {
    const html = await rendre();
    expect(html).toContain('accept="image/jpeg,image/png,image/webp"');
    expect(html).not.toContain("capture=");
  });
  it("le prénom est pré-rempli et aucun nom de famille n'apparaît", async () => {
    const html = await rendre();
    expect(html).toContain('value="Marie"');
    expect(html).not.toContain("Dupont");
    expect(html).not.toMatch(/linkedin/i);
  });
  it("le texte reste simple : jamais « généré par IA », Grenoble ni prix", async () => {
    const html = await rendre();
    expect(html).not.toMatch(/g[ée]n[ée]r[ée]e? par (l')?IA|Grenoble|€/i);
  });
  it("hors éligibilité (clause éteinte, résilié…) : message neutre, aucun formulaire", async () => {
    h.vue = vue({ eligible: false });
    const html = await rendre();
    expect(html).toContain("pas disponible");
    expect(html).not.toContain("Envoyer ma page web pour relecture");
  });
  it("dossier non signé : retour à l'accueil, pas « Lien invalide »", async () => {
    h.dossier = dossier({ statut: "dossier_en_cours" });
    await expect(rendre()).rejects.toMatchObject({ adresse: `/apporteur/dossier/${ID}/jeton` });
  });
  it.each([["mode restreint", { restreint: true }]])("%s : écran neutre", async (_n, over) => {
    h.dossier = dossier(over);
    const html = await rendre();
    expect(html).not.toContain("Ma page web");
    expect(html).not.toContain("Envoyer ma page web pour relecture");
  });
  it("lien faux : écran neutre", async () => {
    h.dossier = null;
    expect(await rendre()).not.toContain("Envoyer ma page web pour relecture");
  });
  it("en relecture : l'état est dit, pas de nouveau formulaire, retrait proposé", async () => {
    h.vue = vue({ etat: "en_relecture", aUnePhoto: true });
    const html = await rendre();
    expect(html).toContain("en relecture");
    expect(html).not.toContain("Envoyer ma page web pour relecture");
    expect(html).toContain("Retirer ma page web");
  });
  it("en ligne : lien vers la page", async () => {
    h.vue = vue({ etat: "en_ligne", slug: "marie" });
    expect(await rendre()).toContain('href="/fr/equipe/marie"');
  });
  it("photo à refaire : le motif est donné et le formulaire revient", async () => {
    h.vue = vue({ etat: "photo_a_refaire", motifPhoto: "floue" });
    const html = await rendre();
    expect(html).toContain("floue");
    expect(html).toContain("Envoyer ma page web pour relecture");
  });
  it("photo à refaire sans motif (fiche à valider sans photo) : texte générique et formulaire", async () => {
    h.vue = vue({ etat: "photo_a_refaire", motifPhoto: null });
    const html = await rendre();
    expect(html).toContain("Merci d&#x27;envoyer une autre photo.");
    expect(html).toContain("Envoyer ma page web pour relecture");
    expect(html).not.toContain("en relecture. Nous");
  });
});

// « Changer de compte bancaire » ramenait à l'accueil, où le nouvel espace n'a pas le bloc du compte.
describe("Ma page web : changer de compte bancaire", () => {
  const BASE = `/apporteur/dossier/${ID}/jeton`;
  const lien = async () =>
    /<a href="([^"]*)"[^>]*>Changer de compte bancaire<\/a>/.exec(await rendre())?.[1];

  it.each([
    [
      "nouvel espace, changement allumé : le bloc de « Mes documents »",
      "true",
      "true",
      "/documents#compte",
    ],
    ["nouvel espace, changement éteint : « Nous écrire »", "true", "false", "/aide?sujet=autre"],
    ["espace actuel : inchangé", "false", "true", ""],
  ])("%s", async (_n, v10, iban, suite) => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", v10);
    vi.stubEnv("APPORTEUR_CHANGEMENT_IBAN_ENABLED", iban);
    expect(await lien()).toBe(`${BASE}${suite}`);
    vi.unstubAllEnvs();
  });
});

describe("recette N3 : nouvel espace au téléphone", () => {
  it("le formulaire est sous la règle des 18 px (`data-page-b`) ; éteint, rien n'est ajouté", async () => {
    expect(await rendre()).not.toContain("data-page-b");
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    try {
      expect(await rendre()).toContain('data-page-b=""');
    } finally {
      delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    }
  });
});
