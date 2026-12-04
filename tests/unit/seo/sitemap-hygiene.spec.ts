/**
 * Verrou GEO-130 / GEO-131 / GEO-145 / GEO-147 — hygiène des sitemaps
 * (audit GEO/AEO end-to-end du 2026-08-14, lot 20).
 *
 * ## Les quatre défauts que ce fichier existe pour empêcher
 *
 * 1. **GEO-130** — une URL `noindex` déclarée dans `pages.xml`
 *    (`/demande-devis/confirmation`). Search Console la remonte en
 *    « noindexed URL in sitemap » : on demande l'indexation de ce qu'on
 *    interdit d'indexer.
 * 2. **GEO-131** — l'inverse : `/ressources` répond 200, est indexable, et
 *    n'était déclarée dans AUCUN sitemap.
 * 3. **GEO-145** — `/fr/equipe/manon`, page CIBLE du `@id` du nœud `Person` de
 *    tout le JSON-LD éditorial, absente des sitemaps alors que
 *    `/fr/equipe/williams` y est.
 * 4. **GEO-147** — un sub-sitemap `guides` redondant, à une seule URL déjà
 *    émise par `pages.xml`.
 *
 * ## Ce que la garde vérifie, et pourquoi ainsi
 *
 * `generateSitemaps()` et les builders lisent la base et l'environnement : les
 * exécuter ici demanderait un harnais entier. On s'ancre donc sur les deux
 * SOURCES DE VÉRITÉ qui décident du contenu de `pages.xml` — la table
 * `routing.pathnames` et la liste d'exclusion de `sitemap.ts` — plus la
 * déclaration explicite des deux fiches d'équipe.
 *
 * ⚠️ RÈGLE DE RÉDACTION : les commentaires de `sitemap.ts` citent en toutes
 * lettres les clés concernées (c'est leur rôle : expliquer pourquoi elles sont
 * là ou pas). Ils sont retirés avant toute recherche, sinon la garde se trouve
 * elle-même.
 */

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { routing } from "@/i18n/routing";
import { galleryIndexUrlFor } from "@/server/image-bank/utils/paths";

function source(relatif: string): string {
  return readFileSync(path.join(process.cwd(), relatif), "utf8");
}

/** Retire commentaires de bloc et de ligne. Voir la règle de rédaction ci-dessus. */
function sansCommentaires(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

const SITEMAP = sansCommentaires(source("src/app/sitemap.ts"));

describe("pages.xml — ce qui est noindex n'y entre pas (GEO-130)", () => {
  it("garde anti-test-vide : la liste d'exclusion est bien lue", () => {
    // Sans cette borne, une liste vide ferait passer les tests suivants au vert
    // en n'ayant rien vérifié du tout.
    expect(SITEMAP.length, "src/app/sitemap.ts lu vide").toBeGreaterThan(5000);
    expect(SITEMAP).toContain("EXCLUDED_FROM_INDEX");
  });

  it("`/demande-devis/confirmation` est exclue — la page porte `index: false`", () => {
    const page = sansCommentaires(source("src/app/[locale]/demande-devis/confirmation/page.tsx"));
    // La garde n'a de sens que si la page est bien noindex : on le vérifie
    // AVANT d'exiger son exclusion, sinon on verrouillerait une exclusion
    // devenue injustifiée.
    expect(
      /index:\s*false/.test(page),
      "la page de confirmation n'est plus `noindex` : cette exclusion du sitemap " +
        "n'a plus lieu d'être, il faut la revoir plutôt que de la conserver.",
    ).toBe(true);
    expect(
      SITEMAP.includes('"/demande-devis/confirmation"'),
      "URL `noindex` de nouveau déclarable dans pages.xml — c'est l'incohérence " +
        "« noindexed URL in sitemap » que Search Console remonte.",
    ).toBe(true);
  });
});

describe("pages.xml — ce qui est indexable y entre (GEO-131)", () => {
  it("`/ressources` a une clé dans routing.pathnames", () => {
    // `pages.xml` se construit en parcourant `routing.pathnames` : sans clé,
    // aucune déclaration possible, quelle que soit la qualité de la page.
    expect(
      Object.keys(routing.pathnames),
      "sans cette clé, `/fr/ressources` redevient invisible pour les sitemaps.",
    ).toContain("/ressources");
  });

  it("`/ressources` n'est pas exclue de l'index", () => {
    const exclusions = SITEMAP.slice(
      SITEMAP.indexOf("EXCLUDED_FROM_INDEX"),
      SITEMAP.indexOf("]", SITEMAP.indexOf("EXCLUDED_FROM_INDEX")),
    );
    expect(exclusions).not.toContain('"/ressources"');
  });
});

describe("fiches d'équipe — le graphe d'entité ne reste pas ouvert (GEO-145)", () => {
  for (const slug of ["williams", "manon"]) {
    it(`/fr/equipe/${slug} est déclarée explicitement`, () => {
      expect(
        SITEMAP.includes(`/fr/equipe/${slug}`),
        `la fiche ${slug} n'est plus déclarée. Le template /equipe/[slug] étant ` +
          `exclu (slug template), ces URLs ne sont découvrables QUE par cette ` +
          `déclaration explicite — et celle de Manon est la cible du @id Person ` +
          `de tout le JSON-LD éditorial.`,
      ).toBe(true);
    });
  }

  it("le profil `manon` reste ACTIF dans le seed — sinon la page 404", () => {
    // `/equipe/manon` est DB-dépendante (contrairement à `williams`, codé en
    // dur) : `page.tsx` fait `notFound()` si le profil est absent ou inactif.
    // Déclarer dans un sitemap une URL qui peut 404 est pire que ne pas la
    // déclarer. Cette assertion lie la déclaration à sa précondition.
    const seed = source("prisma/seeds/content-gen/author-profile.ts");
    expect(seed).toContain('slug: "manon"');
    expect(
      /isActive:\s*true/.test(seed),
      "le seed ne déclare plus le profil comme actif : `/fr/equipe/manon` " +
        "répondrait 404 alors que le sitemap la déclare.",
    ).toBe(true);
  });
});

describe("sub-sitemaps — pas de doublon à une URL (GEO-147)", () => {
  it("`guides` n'est plus un sub-sitemap", () => {
    const debut = SITEMAP.indexOf("generateSitemaps");
    const bloc = SITEMAP.slice(debut, debut + 3000);
    expect(
      bloc.includes('"guides"'),
      "le sub-sitemap `guides` est revenu. Il ne contenait QU'UNE URL — le hub " +
        "`/fr/guides` — déjà émise par pages.xml, avec un `lastmod` figé.",
    ).toBe(false);
  });

  it("le hub `/guides` reste déclarable par pages.xml", () => {
    // C'est la condition qui rend le retrait ci-dessus sans perte. Si la clé
    // disparaissait de `routing.pathnames`, ou entrait dans les exclusions, le
    // hub ne serait plus déclaré NULLE PART.
    expect(Object.keys(routing.pathnames)).toContain("/guides");
    const exclusions = SITEMAP.slice(
      SITEMAP.indexOf("EXCLUDED_FROM_INDEX"),
      SITEMAP.indexOf("]", SITEMAP.indexOf("EXCLUDED_FROM_INDEX")),
    );
    expect(exclusions).not.toContain('"/guides"');
  });
});

/**
 * S2-4 — verrou général « noindex ⇒ hors plan du site ».
 *
 * Pour chaque famille qui a un prédicat d'indexabilité, le constructeur du plan
 * du site ET `generateMetadata` de la page doivent appeler la MÊME fonction :
 * sinon l'un dérive et le plan du site annonce des pages noindex
 * (« URL noindex dans le plan du site » en Search Console).
 *
 * Les familles galerie et presse reçoivent leur prédicat partagé avec les PR
 * S2-1 et S2-2 : tant que le module n'existe pas dans l'arbre, la ligne est
 * ignorée ; dès qu'il existe, la ligne devient exigeante (aucun retour arrière).
 */

/**
 * Retire les commentaires en traitant d'abord les `//` : un `/*` qui apparaît DANS un
 * commentaire de ligne (ex. `// … /en/gallery/étoile …`) ne doit pas ouvrir un faux bloc qui
 * avalerait le code jusqu'à la prochaine fin de bloc.
 */
export function sansCommentairesStrict(src: string): string {
  return src.replace(/(^|[^:])\/\/[^\n]*/g, "$1").replace(/\/\*[\s\S]*?\*\//g, "");
}

describe("S2-4 · sansCommentairesStrict", () => {
  it("un /* dans un commentaire de ligne n'avale pas le code", () => {
    expect(sansCommentairesStrict("// a /en/x/* b\nconst a = 1; /* c */ const b = 2;")).toContain(
      "const a = 1;",
    );
  });
});

interface Famille {
  nom: string;
  /** Fonction (ou jeton) que la page ET le plan du site doivent tous deux appeler. */
  jeton: string;
  /** Jeton propre à la page / au plan du site si l'appel diffère (défaut : `jeton`). */
  jetonPage?: string;
  jetonPlan?: string;
  page: string;
  plans: string[];
  /** Si renseigné, la ligne n'est exigée que si ce fichier existe (PR S2-1 / S2-2). */
  exigeSiExiste?: string;
}

const FAMILLES: Famille[] = [
  {
    nom: "villes",
    jeton: "isVilleIndexable(",
    page: "src/app/[locale]/implantations/[region]/[ville]/page.tsx",
    plans: ["src/app/sitemap.ts"],
  },
  {
    nom: "glossaire",
    jeton: "isGlossaryTermIndexable(",
    page: "src/app/[locale]/glossaire/[slug]/page.tsx",
    plans: ["src/app/sitemap.ts"],
  },
  {
    nom: "FAQ",
    jeton: "isFaqItemIndexable",
    jetonPage: "isFaqItemIndexable(",
    jetonPlan: "filter(isFaqItemIndexable)",
    page: "src/app/[locale]/faq/[slug]/page.tsx",
    plans: ["src/app/sitemap.ts"],
  },
  {
    nom: "livres",
    jeton: "estPublie",
    jetonPage: "estPublie(",
    jetonPlan: "livresPublies(",
    page: "src/app/[locale]/livres/[slug]/page.tsx",
    plans: ["src/app/sitemap.ts"],
  },
  {
    nom: "galerie",
    jeton: "isGalleryPageIndexable(",
    page: "src/app/[locale]/galerie/[slug]/page.tsx",
    plans: ["src/app/sitemaps/images-fr.xml/route.ts", "src/app/sitemaps/images-en.xml/route.ts"],
    exigeSiExiste: "src/server/image-bank/indexabilite.ts",
  },
  {
    nom: "presse",
    jeton: "communiqueIndexable(",
    page: "src/app/[locale]/presse/[slug]/page.tsx",
    plans: ["src/app/sitemap.ts"],
    exigeSiExiste: "src/server/press/indexabilite.ts",
  },
];

/**
 * G0 — aucune `<loc>` ne se termine par `/`. Une barre finale n'est pas une
 * URL : `/fr/galerie/` répond 308 vers `/fr/galerie`. Déclarer la redirection
 * dans un sitemap demande à Google d'indexer une URL qui ne sert jamais 200.
 *
 * On vérifie la SOURCE du Route Handler (il lit la base, l'exécuter ici
 * demanderait un harnais) : l'index galerie et son alternate EN étaient les
 * deux seules constructions suffixées d'un `/` dans ce fichier.
 */
describe("G0 · l'index galerie est déclaré sans barre finale (plus de 308)", () => {
  const ROUTES = {
    "images-fr.xml": sansCommentaires(source("src/app/sitemaps/images-fr.xml/route.ts")),
    "images-en.xml": sansCommentaires(source("src/app/sitemaps/images-en.xml/route.ts")),
  };

  it("garde anti-test-vide : l'index est bien construit dans les DEUX routes", () => {
    for (const [nom, src] of Object.entries(ROUTES)) {
      expect(src.length, `${nom} lu vide`).toBeGreaterThan(500);
      expect(src, `${nom} ne construit plus indexUrl`).toContain("const indexUrl");
      expect(src, `${nom} n'émet plus l'index`).toContain("<loc>${indexUrl}</loc>");
    }
  });

  it("`indexUrl` et `indexUrlOther` n'ont plus de barre finale (FR et EN)", () => {
    for (const [nom, src] of Object.entries(ROUTES)) {
      expect(
        src,
        `${nom} : l'index /fr/galerie/ est de nouveau déclaré — la loc 308 au lieu de la page 200.`,
      ).not.toContain("GALLERY_SEGMENT[LANG]}/");
      expect(
        src,
        `${nom} : l'index /en/gallery/ est de nouveau déclaré avec une barre finale.`,
      ).not.toContain("GALLERY_SEGMENT[OTHER_LANG]}/");
    }
  });

  it("`galleryIndexUrlFor` renvoie l'URL 200, jamais la redirection 308", () => {
    expect(galleryIndexUrlFor("https://exemple.test", "fr")).toBe(
      "https://exemple.test/fr/galerie",
    );
    expect(galleryIndexUrlFor("https://exemple.test", "en")).toBe(
      "https://exemple.test/en/gallery",
    );
  });
});

describe("S2-4 · la page et le plan du site appellent le même prédicat d'indexabilité", () => {
  for (const f of FAMILLES) {
    const actif = !f.exigeSiExiste || existsSync(path.join(process.cwd(), f.exigeSiExiste));
    (actif ? it : it.skip)(`${f.nom} : ${f.jeton}`, () => {
      const page = sansCommentairesStrict(source(f.page));
      expect(page.length, `${f.page} lu vide`).toBeGreaterThan(200);
      expect(
        page.includes(f.jetonPage ?? f.jeton),
        `${f.page} n'appelle plus ${f.jetonPage ?? f.jeton}`,
      ).toBe(true);
      for (const plan of f.plans) {
        const src = sansCommentairesStrict(source(plan));
        expect(src.length, `${plan} lu vide`).toBeGreaterThan(200);
        expect(
          src.includes(f.jetonPlan ?? f.jeton),
          `${plan} n'appelle plus ${f.jetonPlan ?? f.jeton} : le plan du site peut annoncer des pages noindex ` +
            `(famille ${f.nom}).`,
        ).toBe(true);
      }
    });
  }

  it("blog : le plan du site ne retient que tier-1 + note ≥ 70, la page déduit son robots du tier", () => {
    const sitemap = sansCommentairesStrict(source("src/app/sitemap.ts"));
    const page = sansCommentairesStrict(source("src/app/[locale]/blog/[slug]/page.tsx"));
    expect(sitemap).toContain('indexationTier: "tier_1_indexable"');
    expect(sitemap).toContain("BLOG_SITEMAP_MIN_QUALITY_SCORE");
    expect(page).toContain('view.tier === "tier-2-noindex-follow"');
    expect(page).toContain('view.tier === "tier-3-noindex-nofollow"');
  });

  it("livres : `livresPublies()` filtre bien sur `estPublie` (même règle que la page)", () => {
    expect(sansCommentairesStrict(source("src/content/livres.ts"))).toContain(
      "LIVRES.filter(estPublie)",
    );
  });

  it("commentaires périmés corrigés (S2-4)", () => {
    const brut = (p: string) => source(p);
    expect(brut("src/app/sitemap.ts")).not.toContain("(définition ≥ 80 mots");
    expect(brut("src/app/sitemap.ts")).not.toContain("Les pages restent LIVE + indexables");
    expect(brut("src/app/sitemap-news-evergreen.xml/route.ts")).not.toContain(
      "l'actu reste LIVE + indexable",
    );
    expect(brut("src/app/sitemap-news-evergreen.xml/route.ts")).not.toContain(
      "l'actu reste indexable",
    );
    expect(brut("src/app/[locale]/presse/[slug]/page.tsx")).not.toContain("body < 250 mots");
  });
});

describe("S2-4 — noindex ⇒ hors plan du site : même prédicat que la page", () => {
  const FAMILLES: ReadonlyArray<{
    nom: string;
    plan: string;
    page: string;
    predicat: string;
  }> = [
    {
      nom: "galerie (FR)",
      plan: "src/app/sitemaps/images-fr.xml/route.ts",
      page: "src/app/[locale]/galerie/[slug]/page.tsx",
      predicat: "isGalleryPageIndexable",
    },
    {
      nom: "galerie (EN)",
      plan: "src/app/sitemaps/images-en.xml/route.ts",
      page: "src/app/[locale]/galerie/[slug]/page.tsx",
      predicat: "isGalleryPageIndexable",
    },
    {
      nom: "presse",
      plan: "src/app/sitemap.ts",
      page: "src/app/[locale]/presse/[slug]/page.tsx",
      predicat: "communiqueIndexable",
    },
    {
      nom: "glossaire",
      plan: "src/app/sitemap.ts",
      page: "src/app/[locale]/glossaire/[slug]/page.tsx",
      predicat: "isGlossaryTermIndexable",
    },
    {
      nom: "FAQ",
      plan: "src/app/sitemap.ts",
      page: "src/app/[locale]/faq/[slug]/page.tsx",
      predicat: "isFaqItemIndexable",
    },
  ];

  it.each(FAMILLES)("$nom : le plan du site et la page utilisent $predicat", (f) => {
    expect(sansCommentaires(source(f.plan)), f.plan).toContain(f.predicat);
    expect(sansCommentaires(source(f.page)), f.page).toContain(f.predicat);
  });

  it("sitemap-knowledge n'émet aucun type dont la page peut être noindex", () => {
    const src = sansCommentaires(source("src/server/exporters/knowledge-sitemap.ts"));
    for (const t of ["article", "faq", "glossary_term"]) expect(src).toContain(`"${t}"`);
    expect(src).toContain("notIn");
  });
});
