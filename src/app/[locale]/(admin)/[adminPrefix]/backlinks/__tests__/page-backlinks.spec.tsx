/**
 * La page Backlinks : la copie n'est lue qu'après la garde, état vide, avertissement
 * de copie ancienne, liens externes sûrs. VRAIE page, VRAIE `gardePage` ; session et
 * lecture doublées. Données inventées.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SiteBacklinks, VueBacklinks } from "@/server/backlinks/schema";

const d = vi.hoisted(() => ({
  session: null as unknown,
  vue: null as unknown,
  lire: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
vi.mock("@/server/backlinks/vue", () => ({ lireVueBacklinks: d.lire }));

import BacklinksLayout from "../layout";
import Page, { metadata } from "../page";

async function rendre(searchParams: Record<string, string> = {}): Promise<string> {
  const el = await Page({
    params: Promise.resolve({ adminPrefix: "adm" }),
    searchParams: Promise.resolve(searchParams),
  });
  return renderToStaticMarkup(el);
}

function site(cle: string, extra: Partial<SiteBacklinks> = {}): SiteBacklinks {
  return {
    cle,
    nom: `Site ${cle}`,
    url: "https://exemple.fr/site",
    compte: "https://exemple.fr/compte",
    famille: "annuaire",
    statut: "fait",
    rang: 1,
    suivi: null,
    axes: ["marque"],
    typeLien: "dofollow",
    limites: "1 par mois",
    dernier: "2026-12-01",
    prochain: null,
    nb: { publies: 3, programmes: 2, brouillons: 0, attente: 1, aFaire: 0, aProuver: 0 },
    alertes: [],
    contenus: [
      {
        titre: "Article inventé",
        type: "article",
        etat: "publié",
        date: "2026-12-01",
        datePrevue: null,
        url: "https://exemple.fr/article",
        image: "https://exemple.fr/image-distante.png",
        axe: null,
        cite: false,
      },
    ],
    ...extra,
  };
}

function vue(sites: SiteBacklinks[], genereLe = "2026-12-24T23:30:00Z"): VueBacklinks {
  return { version: 1, genereLe, sites, articles: [] };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-25T06:00:00Z"));
  d.session = { user: { role: "admin" } };
  d.vue = vue([site("a")]);
  d.lire.mockReset();
  d.lire.mockImplementation(async () => d.vue);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("page Backlinks", () => {
  it("reste hors des moteurs", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("ne lit rien sans session", async () => {
    d.session = null;
    await expect(rendre()).rejects.toThrow("NEXT_REDIRECT /fr/adm/login");
    expect(d.lire).not.toHaveBeenCalled();
  });

  it("ne lit rien sans rôle reconnu", async () => {
    d.session = { user: { role: null } };
    const html = await rendre();
    expect(html).not.toContain("Site a");
    expect(d.lire).not.toHaveBeenCalled();
  });

  it("dit qu'aucune donnée n'est reçue", async () => {
    d.vue = null;
    const html = await rendre();
    expect(html).toContain("Aucune donnée reçue pour l’instant.");
    expect(html).toContain("La copie est envoyée par la console backlinks du PC 1.");
    expect(html).toContain('href="http://localhost:4747"');
  });

  it("affiche le site, ses nombres et la date à l'heure de Paris, sans image distante", async () => {
    const html = await rendre();
    expect(html).toContain("Mis à jour le 25 décembre 2026 à 00:30");
    expect(html).toContain("Site a");
    expect(html).toContain("3 publiés · 2 programmés · 1 en attente");
    expect(html).toContain("Article inventé");
    expect(html).toContain("<details");
    expect(html).not.toContain("image-distante");
    expect(html).not.toContain("plus de 3 jours");
  });

  it("avertit quand la copie date de plus de 3 jours", async () => {
    d.vue = vue([site("a")], "2026-12-21T06:00:00Z");
    expect(await rendre()).toContain("La copie date de plus de 3 jours.");
  });

  it("ne rend jamais un lien qui n'est pas http ou https", async () => {
    d.vue = vue([
      site("a", {
        url: "javascript:alert(1)",
        compte: "data:text/html,x",
        contenus: [{ ...site("a").contenus[0]!, url: "JavaScript:alert(2)" }],
      }),
    ]);
    const html = await rendre();
    expect(html).not.toMatch(/javascript:|data:text/i);
    expect(html).not.toContain("Ouvrir le site");
    expect(html).not.toContain("Mon compte");
  });

  it("protège tous les liens externes", async () => {
    d.vue = vue([site("a"), site("i", { statut: "pas fait" })]);
    const liens = (await rendre()).match(/<a [^>]*href="https?:[^>]*>/g) ?? [];
    expect(liens.length).toBeGreaterThan(4);
    for (const lien of liens) {
      expect(lien).toContain('target="_blank"');
      expect(lien).toContain('rel="noopener noreferrer"');
    }
  });

  it("pagine par 30 en conservant les filtres", async () => {
    d.vue = vue(Array.from({ length: 31 }, (_, i) => site(`n${String(i).padStart(2, "0")}`)));
    const html = await rendre({ case: "fait", public: "marque", q: "site" });
    expect(html.match(/<li class="carte/g)).toHaveLength(30);
    expect(html).toContain("case=fait&amp;public=marque&amp;q=site&amp;page=2");
  });

  it("échappe la recherche", async () => {
    const html = await rendre({ q: '"><script>x</script>' });
    expect(html).not.toContain("<script>");
    expect(html).toContain("Aucun site ne correspond.");
  });

  it("affiche une ancienne copie, sans le champ pilotage", async () => {
    const html = await rendre();
    expect(html).toContain("Pas encore contrôlé");
    expect(html).toContain("Aucune réponse reçue");
    // L'attente de la copie ancienne alimente déjà « On attend le site ».
    expect(html).toContain("Attendre la mise en ligne");
  });

  it("affiche une copie complète et les deux blocs « À faire »", async () => {
    d.vue = vue([
      site("a", {
        pilotage: {
          controle: { le: "2026-12-24", enLigne: 1, absentes: 0, nonVerifiables: 0 },
          reponse: { le: "2026-12-18", code: "compte-cree" },
          suite: { geste: "verifier-fiche", qui: "williams", echeance: "2027-01-06" },
        },
      }),
    ]);
    const html = await rendre();
    expect(html).toContain("C&#x27;est à vous");
    expect(html).toContain("On attend le site");
    expect(html).toMatch(/>En ligne</);
    expect(html).not.toContain("Pas encore contrôlé");
    expect(html).toContain("Vu le 24 décembre 2026");
    expect(html).toContain("Compte créé");
    expect(html).toContain("Vérifier que la fiche est en ligne");
    expect(html).toContain("Avant le 6 janvier");
    expect(html).toContain("1 site fait sur 1 commencé");
  });

  it("range idées et mis de côté dans deux replis fermés, hors de la liste", async () => {
    d.vue = vue([
      site("a"),
      site("i", { statut: "pas fait" }),
      site("m", { statut: "pas fait", rang: "ecarte" }),
    ]);
    const html = await rendre();
    expect(html.match(/<li class="carte/g)).toHaveLength(1);
    expect(html.match(/<details class="carte group">/g)).toHaveLength(2);
    expect(html).toContain("Voir l&#x27;idée");
    expect(html).toContain("Voir le site mis de côté");
    expect(html).not.toContain("<details open");
  });

  it("la vue filtrée n'a ni « À faire », ni anneau, ni replis", async () => {
    d.vue = vue([site("a"), site("i", { statut: "pas fait" })]);
    const html = await rendre({ case: "fait" });
    expect(html).not.toContain("À faire");
    expect(html).not.toContain("Où en est-on");
    expect(html).not.toContain('<details class="carte group">');
    expect(html).toContain("Revenir à la vue d&#x27;ensemble");
    expect(html).toMatch(/<a(?=[^>]*aria-current="page")(?=[^>]*class="carte touche)[^>]*>/);
  });

  it("n'écrit jamais un code inconnu", async () => {
    d.vue = vue([
      site("a", {
        pilotage: {
          controle: null,
          reponse: { le: "2026-12-18", code: "code-jamais-vu" },
          suite: { geste: "geste-jamais-vu", qui: "site", echeance: null },
        },
      }),
    ]);
    const html = await rendre();
    expect(html).not.toContain("jamais-vu");
    expect(html).toContain("À regarder");
    expect(html).toContain("Message reçu");
  });

  it("ne met aucun lien ni bouton dans un summary", async () => {
    d.vue = vue([
      ...Array.from({ length: 7 }, (_, i) => site(`n${i}`)),
      site("i", { statut: "pas fait" }),
    ]);
    const resumes = (await rendre()).match(/<summary[\s\S]*?<\/summary>/g) ?? [];
    expect(resumes.length).toBeGreaterThan(2);
    for (const resume of resumes) expect(resume).not.toMatch(/<(a|button)\b/);
  });

  it("pose la peau du nouveau dessin sans aucun réglage", () => {
    vi.stubEnv("APPORTEUR_CONSOLE_DESSIN_ENABLED", "");
    const html = renderToStaticMarkup(<BacklinksLayout>x</BacklinksLayout>);
    expect(html).toBe('<div class="admin-ton-dossier console-dessin">x</div>');
    vi.unstubAllEnvs();
  });

  it("dit si on peut mettre des articles et des produits, et donne le lien direct", async () => {
    d.vue = vue([site("a", { accepte: { articles: "oui", produits: "payant" } })]);
    const html = await rendre();
    const articles = html.match(
      /<section aria-label="Articles sur Site a"[\s\S]*?<\/section>/,
    )?.[0];
    const produits = html.match(
      /<section aria-label="Produits sur Site a"[\s\S]*?<\/section>/,
    )?.[0];
    expect(articles).toContain("Possible");
    expect(articles).toContain("1 en ligne");
    expect(articles).toContain('href="https://exemple.fr/article"');
    expect(produits).toContain("Payant");
    expect(produits).toContain("Aucun pour l&#x27;instant");
  });

  it("replie les liens au-delà de trois et dit quand un lien manque", async () => {
    const base = site("a").contenus[0]!;
    d.vue = vue([
      site("a", {
        contenus: [
          { ...base, titre: "Sans adresse", url: null },
          ...Array.from({ length: 4 }, (_, i) => ({ ...base, titre: `Article ${i}` })),
        ],
      }),
    ]);
    const html = await rendre();
    const articles = html.match(
      /<section aria-label="Articles sur Site a"[\s\S]*?<\/section>/,
    )?.[0];
    expect(articles).toContain("pas de lien direct");
    expect(articles).toContain("Voir les 2 autres");
    expect(articles).toContain("5 en ligne");
  });

  it("filtre par contenu et garde le filtre dans la recherche", async () => {
    d.vue = vue([
      site("a", { accepte: { articles: "non", produits: "non" }, contenus: [] }),
      site("b", { accepte: { articles: "oui", produits: "non" }, contenus: [] }),
    ]);
    const html = await rendre({ contenu: "a-mettre" });
    expect(html).toContain("Site b");
    expect(html).not.toContain("Site a");
    expect(html).toContain('<input type="hidden" name="contenu" value="a-mettre"/>');
  });

  it("dit « programmé » même quand l'adresse est déjà connue", async () => {
    const base = site("a").contenus[0]!;
    d.vue = vue([site("a", { contenus: [{ ...base, etat: "programmé" }] })]);
    const html = await rendre();
    const articles = html.match(
      /<section aria-label="Articles sur Site a"[\s\S]*?<\/section>/,
    )?.[0];
    expect(articles).toContain('href="https://exemple.fr/article"');
    expect(articles).toContain(" · programmé</span>");
  });

  it("liste vide avec un filtre : renvoie vers les idées, ou dit que rien n'a été envoyé", async () => {
    const accepte = { articles: "oui", produits: "non" } as const;
    d.vue = vue([site("a"), site("i", { statut: "pas fait", contenus: [], accepte })]);
    const avec = await rendre({ contenu: "a-mettre" });
    expect(avec).toContain("Voyez aussi les idées, plus bas.");
    expect(avec).not.toContain("Aucun site commencé.");
    d.vue = vue([site("a")]);
    expect(await rendre({ contenu: "a-mettre" })).toContain("pas encore été envoyées");
  });
});
