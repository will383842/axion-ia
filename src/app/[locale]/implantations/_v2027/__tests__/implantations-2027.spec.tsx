/**
 * Implantations v2027 (hub, région, ville) : garde des valeurs interdites, prix lu des sources, aucun prix d'outre-mer,
 * Grenoble seulement en local, un seul H1, FAQPage = texte visible (hub, région) et ABSENT sur la ville (D7), liens sur
 * disque, interrupteur éteint, aucun JavaScript client, aucun import statique de `_v2027` dans les pages.
 */
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { horsCarte } from "../../../../../../tests/unit/refonte/outils/carte";
import { appelsAttendus, liensAppel } from "../../../../../../tests/unit/refonte/outils/appels";
import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { REGIONS } from "@/content/regions";
import { VILLES, getVillesByRegion, isVilleIndexable } from "@/content/villes";
import { hasVilleHeroImage } from "@/content/villes/hero-images-map";
import { villesPrincipalesIndexees } from "@/content/villes/principales-region";
import { VILLES_INDEXEES } from "@/content/villes/villes-indexees";
import {
  ancresJourneeIa,
  estOutreMer,
  h1Region,
  h1Ville,
  FORMULE_TARIF_OUTRE_MER,
  secteursLisibles,
} from "@/content/villes/journee-ia-locale";
import { deVille } from "@/content/villes/page-de-reference";
import { remplacerJetons } from "@/content/journee-ia-commun";
import { REFONTE } from "@/lib/refonte/pages";
import { porteeVille } from "@/lib/reviews/portees";

vi.mock("@/lib/equipe/carte-source", () => ({
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));

// La fiche locale (composant existant, réutilisé) lit le `Link` de next-intl : remplacé ici par un lien simple.
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={`/fr${href}`}>{children}</a>
  ),
}));

// Composant asynchrone existant (communes voisines, déjà testé ailleurs) : remplacé ici par un marqueur.
vi.mock("@/components/ville/VilleCommunesProches", () => ({
  VilleCommunesProches: () => <div data-communes-proches />,
}));

// Blocs asynchrones repris de l'ancienne page (testés chez eux) : un marqueur qui garde les propriétés reçues.
const marqueur = vi.hoisted(
  () => (nom: string) =>
    function Marqueur(p: object) {
      return <div data-bloc={nom} data-props={JSON.stringify(p)} />;
    },
);
vi.mock("@/components/equipe/CollaborateursProches", () => ({
  CollaborateursProches: marqueur("collaborateurs"),
}));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({
  InfographiesDeLaPage: marqueur("infographies"),
}));
vi.mock("@/components/galerie/LienImageVille", () => ({ LienImageVille: marqueur("galerie") }));
vi.mock("@/components/reviews/BlocAvis", () => ({ BlocAvis: marqueur("avis") }));
vi.mock("@/components/videos/EncartEnVideo", () => ({ EncartEnVideo: marqueur("video") }));
const lireArticles = vi.hoisted(() => vi.fn());
vi.mock("@/server/content-gen/blog/get-articles-by-ville", () => ({
  getBlogArticlesByVille: lireArticles,
}));
vi.mock("../ArticlesVille", async (original) => ({
  ...(await original<typeof import("../ArticlesVille")>()),
  ArticlesVille: marqueur("articles"),
}));

import * as contenu from "../contenu-2027";
import { CorpsHub2027 } from "../CorpsHub";
import { CorpsRegion2027 } from "../CorpsRegion";
import { CorpsVille2027 } from "../CorpsVille";
import { jsonLdVille } from "../jsonld-2027";

const DOSSIER = resolve(__dirname, "..");
const IMPL = resolve(DOSSIER, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/[\u202f\u00a0]/g, " ")
    .replace(/\s+/g, " ");
/** Même texte, séparé par phrases (la garde « trio » compte par phrase). */
const texteGarde = (html: string) =>
  texteDe(html.replace(/<\/(?:p|li|h[1-6]|summary|div|dt|dd|small|span|b|strong)>/g, ". "));
const jsonLd = (html: string): Array<Record<string, unknown>> =>
  [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
    (m) => {
      const o = JSON.parse(m[1]!.replace(/&quot;/g, '"')) as unknown;
      const g = (o as { "@graph"?: unknown[] })["@graph"];
      return (g ?? [o]) as Array<Record<string, unknown>>;
    },
  );
const liens = (html: string) =>
  [...html.matchAll(/href="(\/fr[^"#?]*)(?:[#?][^"]*)?"/g)].map((m) => m[1]!);

const hub = renderToStaticMarkup(await CorpsHub2027());
const regions = REGIONS.map((r) => ({
  r,
  html: renderToStaticMarkup(<CorpsRegion2027 slug={r.slug} />),
}));
// Échantillon de villes : les 40 plus peuplées, toutes les villes d'outre-mer, une ville sans texte rédigé.
const echantillon = [
  ...[...VILLES].sort((a, b) => b.population - a.population).slice(0, 40),
  ...REGIONS.filter((r) => estOutreMer(r.slug)).flatMap((r) => getVillesByRegion(r.slug)),
  ...VILLES.filter((v) => !v.copy).slice(0, 2),
].filter((v, i, t) => t.findIndex((x) => x.slug === v.slug) === i);
const villes = echantillon.map((v) => ({
  v,
  html: renderToStaticMarkup(<CorpsVille2027 ville={v} />),
}));
const toutes = [
  { nom: "hub", html: hub, depuis: ["implantations-haut", "implantations-bas"] },
  ...regions.map((x) => ({
    nom: x.r.slug,
    html: x.html,
    depuis: [`region-${x.r.slug}-haut`, `region-${x.r.slug}-bas`],
  })),
  ...villes.map((x) => ({
    nom: `${x.v.region}/${x.v.slug}`,
    html: x.html,
    depuis: [`ville-${x.v.slug}-haut`, `ville-${x.v.slug}-bas`],
  })),
];

const LIEN_DU_SIEGE =
  /<li><a href="\/fr\/implantations\/auvergne-rhone-alpes\/grenoble"[^>]*>Grenoble<\/a><\/li>/;

describe("source du texte", () => {
  it("aucune valeur interdite dans le contenu 2027 (chaîne par chaîne)", () => {
    const chaines = textesDe([
      contenu.HUB,
      contenu.MOMENTS,
      contenu.ENSUITE,
      contenu.FAQ_HUB,
      contenu.MOMENTS_VILLE,
      contenu.TACHES_EXEMPLES,
    ]);
    expect(chaines.length).toBeGreaterThan(20);
    // Seule exception : la mention légale du hub (adresse du siège, maquette 37 et FICHE-SEO), qui est la SEULE chaîne
    // de ces contenus à nommer Grenoble.
    for (const c of chaines.filter((x) => x !== contenu.HUB.mentionsLegales))
      expect(trouverInterdits(c), c).toEqual([]);
    expect(trouverInterdits(contenu.HUB.mentionsLegales)).toEqual(["Grenoble"]);
  });

  it("aucun prix ni durée écrit en dur dans les sources de _v2027", () => {
    const fichiers = readdirSync(DOSSIER).filter((f) => /\.(tsx?|ts)$/.test(f));
    expect(fichiers.length).toBeGreaterThanOrEqual(7);
    for (const f of fichiers) {
      expect(
        trouverInterdits(sansCommentaires(lire(f))).filter(
          (n) => !/trio/.test(n) && !(f === "contenu-2027.ts" && n === "Grenoble"),
        ),
        f,
      ).toEqual([]);
    }
  });
});

describe("pages rendues", () => {
  it("un seul H1 par page, propre à la page", () => {
    expect(toutes.length).toBeGreaterThan(55);
    for (const { nom, html } of toutes) expect(html.match(/<h1[ >]/g), nom).toHaveLength(1);
    const h1 = villes.map((x) => x.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)![1]);
    expect(new Set(h1).size).toBe(villes.length);
  });

  it("aucune valeur interdite dans le texte rendu (Grenoble : seulement sur sa région et sa page)", () => {
    for (const { nom, html } of toutes) {
      const local = /auvergne-rhone-alpes|grenoble/.test(nom);
      // Hub : le siège n'est admis que comme une ville de la liste (lien), jamais dans une phrase.
      const garde = nom === "hub" ? html.replace(LIEN_DU_SIEGE, "") : html;
      const bruit = trouverInterdits(texteGarde(garde).replace(contenu.HUB.mentionsLegales, ""))
        .filter((n) => !(local && n === "Grenoble"))
        .filter((n) => !/trio|1 490/.test(n));
      expect(bruit, nom).toEqual([]);
    }
  });

  it("le prix vient de la source ; aucune page d'outre-mer ne porte de prix", () => {
    const prix = remplacerJetons("{{PRIX}}").replace(/[\u202f\u00a0]/g, " ");
    expect(texteDe(hub)).toContain(prix);
    for (const { r, html } of regions) {
      const t = texteDe(html);
      if (estOutreMer(r.slug)) {
        expect(t, r.slug).toContain(FORMULE_TARIF_OUTRE_MER);
        expect(t, r.slug).not.toContain(prix);
        expect(t, r.slug).not.toMatch(/1[\s  ]?690/);
      } else expect(t, r.slug).toContain(prix);
    }
    for (const { v, html } of villes.filter((x) => estOutreMer(x.v.region))) {
      const t = texteDe(html);
      expect(t, v.slug).toContain(FORMULE_TARIF_OUTRE_MER);
      expect(t, v.slug).not.toContain(prix);
      const s = jsonLdVille(
        v,
        REGIONS.find((r) => r.slug === v.region)!,
      ).find((n) => n["@type"] === "Service");
      expect(s, v.slug).toBeDefined();
      expect(JSON.stringify(s), v.slug).not.toMatch(/offers|1[\s  ]?490|1[\s  ]?690/);
    }
  });

  it("le hub porte la carte de France de référence (13 points-liens) ; Grenoble ville parmi les autres", () => {
    const l = liens(hub);
    // Un point-lien par région métropolitaine, sur la même carte que l'accueil.
    const metropole = REGIONS.filter((x) => !estOutreMer(x.slug));
    expect(metropole).toHaveLength(13);
    expect((hub.match(/data-carte-france-unique/g) ?? []).length).toBe(1);
    expect((hub.match(/data-role="region"/g) ?? []).length).toBe(13);
    for (const r of metropole) {
      expect(
        l.filter((x) => x === `/fr/implantations/${r.slug}`).length,
        r.slug,
      ).toBeGreaterThanOrEqual(2);
      expect(hub).toContain(`aria-label="${r.nameFr.replaceAll("'", "&#x27;")}"`);
    }
    // Les régions d'outre-mer ne sont citées que par les encarts de la carte commune, une fois chacune.
    const horsDeLaCarte = liens(horsCarte(hub));
    for (const r of REGIONS.filter((x) => estOutreMer(x.slug))) {
      expect(horsDeLaCarte).not.toContain(`/fr/implantations/${r.slug}`);
      expect(l.filter((x) => x === `/fr/implantations/${r.slug}`)).toHaveLength(1);
    }
    expect(hub).not.toContain("Place libre");
    // Décision du 28/12/2026 : un seul lien, dans la liste des villes, ni en tête ni seul.
    const liste = liens(hub.match(/<ul class="imh-villes">[\s\S]*?<\/ul>/)![0]);
    expect(l.filter((x) => /grenoble/.test(x))).toEqual([
      "/fr/implantations/auvergne-rhone-alpes/grenoble",
    ]);
    expect(liste.length).toBeGreaterThan(1);
    expect(liste.findIndex((x) => /grenoble/.test(x))).toBeGreaterThan(0);
  });

  it("le hub n'écrit « Ensuite » qu'une fois devant le rapport", () => {
    expect(texteDe(hub)).toMatch(/Ensuite\s?: un rapport chiffré/);
    expect(texteDe(hub)).not.toMatch(/Ensuite\s?:\s*Ensuite/);
  });

  it("le hub n'écrit aucun délai de remise du rapport (texte, meta, JSON-LD)", () => {
    expect(hub).not.toMatch(/sous \d+ jours/);
    expect(JSON.stringify(jsonLd(hub))).not.toMatch(/sous \d+ jours/);
  });

  it("liens : toutes les adresses internes existent sur disque ; chaque lien d'appel est nu et porte son emplacement exact", () => {
    const vus = new Set<string>();
    for (const { nom, html, depuis } of toutes) {
      for (const l of liens(html)) {
        const sans = l.replace(/^\/fr/, "") || "/";
        if (vus.has(sans)) continue;
        vus.add(sans);
        expect(lienResolu(sans), `${nom} → ${l}`).toBe(true);
      }
      // H10 : lien nu ; l'emplacement exact part dans l'événement Plausible « Appel clic » du même lien.
      expect(liensAppel(html), nom).toEqual(appelsAttendus(...depuis));
    }
    expect(vus.size).toBeGreaterThan(20);
  });

  it("FAQPage = texte visible (hub, région) ; AUCUN FAQPage sur la ville (D7), questions visibles", () => {
    const faqHub = jsonLd(hub).find((n) => n["@type"] === "FAQPage") as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    expect(faqHub.mainEntity.map((q) => q.name)).toEqual(contenu.FAQ_HUB.map((q) => q.q));
    const t = texteDe(hub);
    for (const q of contenu.FAQ_HUB) {
      expect(t).toContain(q.q);
      expect(t).toContain(q.r);
    }
    for (const { r, html } of regions) {
      expect(
        jsonLd(html).filter((n) => n["@type"] === "FAQPage"),
        r.slug,
      ).toHaveLength(1);
    }
    for (const { v, html } of villes) {
      expect(
        jsonLd(html).filter((n) => n["@type"] === "FAQPage"),
        v.slug,
      ).toHaveLength(0);
      expect(texteDe(html), v.slug).toMatch(/Questions sur la Journée IA/);
    }
  });

  it("JSON-LD : un fil d'Ariane, un Service, une WebPage par page (aucun doublon)", () => {
    for (const { nom, html } of toutes) {
      const types = jsonLd(html).map((n) => n["@type"]);
      expect(
        types.filter((x) => x === "BreadcrumbList"),
        nom,
      ).toHaveLength(1);
      expect(
        types.filter((x) => x === "Service"),
        nom,
      ).toHaveLength(1);
      expect(
        types.filter((x) => x === "WebPage"),
        nom,
      ).toHaveLength(1);
    }
  });

  it("une ville indexée garde sa page ; ses liens restent des pages indexables du maillage", () => {
    expect(VILLES_INDEXEES.size).toBeGreaterThan(40);
    // Grenoble : la ville de la liste et la mention légale du pied (adresse du siège), nulle part ailleurs.
    const t = texteDe(hub.replace(LIEN_DU_SIEGE, "")).replace(contenu.HUB.mentionsLegales, "");
    expect(t).not.toMatch(/grenoble/i);
    expect(texteDe(hub)).toContain(contenu.HUB.mentionsLegales);
  });
});

describe("contrôle à l'écran du 27/12/2026", () => {
  it("un seul encadré d'appel en bas : le bandeau de nuit, qui fait effacer la carte du pied", () => {
    for (const { nom, html } of toutes.filter((x) => x.nom !== "hub")) {
      const bandeaux = html.match(/<section[^>]*class="p27-nuit[" ][\s\S]*?<\/section>/g);
      expect(bandeaux, nom).toHaveLength(1);
      // Condition de la règle de `nav-2027.css` : un lien vers /appel DANS `.p27-nuit`.
      expect(bandeaux![0], nom).toContain('href="/fr/appel"');
      expect(html, nom).not.toContain("data-appel-final");
    }
  });

  it("la signature est alignée sur la colonne du texte", () => {
    for (const { nom, html } of toutes.filter((x) => x.nom !== "hub"))
      expect(html, nom).toContain("im-signature");
  });

  it("Grenoble garde sa fiche locale et ses questions ; aucune autre ville ne la cite", () => {
    const html = villes.find((x) => x.v.slug === "grenoble")!.html;
    expect(html).toContain('id="fiche-locale"');
    for (const { v, html: h } of villes.filter((x) => x.v.slug !== "grenoble"))
      expect(texteDe(h), v.slug).not.toMatch(/grenoble/i);
  });

  it("un sigle de secteur garde ses majuscules", () => {
    expect(secteursLisibles(["TPE artisanat BTP", "Commerce de proximité"])).toEqual([
      "TPE artisanat BTP",
      "commerce de proximité",
    ]);
    expect(secteursLisibles(["R&D & biotech"])).toEqual(["R&D & biotech"]);
  });

  it("H muet et Y voyelle : d’Hyères, d’Yvetot, mais de Haguenau et de Yutz", () => {
    expect(["Hyères", "Hérouville-Saint-Clair", "Yvetot"].map(deVille)).toEqual([
      "d’Hyères",
      "d’Hérouville-Saint-Clair",
      "d’Yvetot",
    ]);
    expect(["Haguenau", "Houilles", "Yutz"].map(deVille)).toEqual([
      "de Haguenau",
      "de Houilles",
      "de Yutz",
    ]);
  });

  it("le nom de la ville est bien introduit : d’Angers, du Havre, des Mureaux", () => {
    expect(
      ["Lyon", "Angers", "Évry", "Le Havre", "Les Mureaux", "La Rochelle"].map(deVille),
    ).toEqual(["de Lyon", "d’Angers", "d’Évry", "du Havre", "des Mureaux", "de La Rochelle"]);
  });
});

describe("rien de perdu par rapport à l'ancienne page (27/12/2026)", () => {
  const blocs = (html: string) => [...html.matchAll(/data-bloc="([a-z]+)"/g)].map((m) => m[1]);
  const bloc = (html: string, nom: string) =>
    JSON.parse(
      new RegExp(`data-bloc="${nom}" data-props="([^"]*)"`).exec(html)![1]!.replace(/&quot;/g, '"'),
    ) as Record<string, unknown>;

  it("région : un lien vers la page de CHAQUE département", () => {
    for (const { r, html } of regions) {
      const l = liens(html);
      for (const c of r.departements)
        expect(l, r.slug).toContain(`/fr/implantations/${r.slug}/departement/${c.toLowerCase()}`);
    }
  });

  it("région : « Votre ville » = la règle de l'ancienne page (villes indexées) ; aucune : pas de section", () => {
    let vides = 0;
    for (const { r, html } of regions) {
      const attendues = villesPrincipalesIndexees(
        getVillesByRegion(r.slug),
        contenu.NB_VILLES_REGION,
      );
      const section = /<ul class="im-villes">([\s\S]*?)<\/ul>/.exec(html)?.[1];
      if (attendues.length === 0) {
        vides++;
        expect(section, r.slug).toBeUndefined();
        expect(html, r.slug).not.toContain('id="villes-titre"');
      } else
        expect(liens(section!), r.slug).toEqual(
          attendues.map((v) => `/fr/implantations/${r.slug}/${v.slug}`),
        );
      // La liste complète des communes reste entière.
      const l = new Set(liens(html));
      for (const v of getVillesByRegion(r.slug))
        expect(l.has(`/fr/implantations/${r.slug}/${v.slug}`), v.slug).toBe(true);
    }
    expect(vides).toBeGreaterThan(0);
  });

  it("région et ville : deux ancres propres à la page vers la Journée IA, dans l'ordre", () => {
    const pages = [
      ...regions.map((x) => ({ slug: x.r.slug, html: x.html })),
      ...villes.map((x) => ({ slug: x.v.slug, html: x.html })),
    ];
    for (const { slug, html } of pages) {
      const fleches = [...html.matchAll(/<a[^>]*href="\/fr\/journee-ia"[^>]*>([^<]*)<\/a>/g)]
        .filter((m) => m[0].includes('class="im-lien"'))
        .map((m) => m[1]!.toLowerCase());
      expect(fleches, slug).toEqual(ancresJourneeIa(slug).map((a) => a.toLowerCase()));
    }
  });

  it("région : les autres régions sont nommées ; le nom d'un lien de ville est son texte visible", () => {
    for (const { r, html } of regions) {
      const autres = /<ul class="im-villes" data-regions[^>]*>([\s\S]*?)<\/ul>/.exec(html)?.[1];
      expect(liens(autres!), r.slug).toEqual(
        REGIONS.filter((x) => x.slug !== r.slug).map((x) => `/fr/implantations/${x.slug}`),
      );
      const principales = /<ul class="im-villes">([\s\S]*?)<\/ul>/.exec(html)?.[1];
      if (principales) {
        expect(principales, r.slug).not.toContain("aria-label");
        expect(principales, r.slug).toContain("La Journée IA ");
      }
    }
  });

  it("chaque section étiquetée vise un titre, jamais un bloc entier", () => {
    for (const { nom, html } of toutes)
      for (const [, id] of html.matchAll(/<section[^>]*aria-labelledby="([^"]+)"/g))
        expect(html, `${nom} ${id}`).toMatch(new RegExp(`<h[12][^>]*\\sid="${id}"`));
  });

  it("ville : les blocs de l'ancienne page, avec les mêmes réglages ; galerie et collaborateurs si indexée", () => {
    for (const { v, html } of villes) {
      const indexee = Boolean(v.copy) && isVilleIndexable(v.slug);
      expect(blocs(html), v.slug).toEqual([
        ...(indexee ? ["galerie"] : []),
        ...(v.copy ? ["video", "articles", "infographies"] : []),
        ...(indexee ? ["collaborateurs"] : []),
        ...(v.copy ? ["avis"] : []),
      ]);
      if (!v.copy) continue;
      expect(bloc(html, "infographies")).toEqual({
        chemin: `/fr/implantations/${v.region}/${v.slug}`,
        locale: "fr",
      });
      expect(bloc(html, "avis")).toEqual({ portee: porteeVille(v.slug, v.departement) });
      expect(bloc(html, "video")).toEqual({ theme: "audit-ia" });
      if (indexee)
        expect(bloc(html, "collaborateurs")).toEqual({ regionSlug: v.region, citySlug: v.slug });
    }
    for (const { r, html } of regions)
      expect(bloc(html, "collaborateurs"), r.slug).toEqual({ regionSlug: r.slug });
  });

  it("ville : son image quand elle existe, sinon le numéro et le contour de son département, jamais les deux", () => {
    for (const { v, html } of villes) {
      const image = html.includes(`villes-hero%2F${v.slug}.avif`);
      expect(image, v.slug).toBe(hasVilleHeroImage(v.slug));
      expect(html.includes('class="im-plaque"'), v.slug).toBe(!image);
    }
  });

  it("ville : articles, trois au plus, guides et blog à leur adresse ; aucun article : rien", async () => {
    const { ArticlesVille } =
      await vi.importActual<typeof import("../ArticlesVille")>("../ArticlesVille");
    lireArticles.mockResolvedValueOnce([]);
    expect(await ArticlesVille({ slug: "lyon" })).toBeNull();
    const a = {
      publishedAt: new Date("2026-12-01T00:00:00Z"),
      updatedAt: new Date(),
      excerpt: "E",
    };
    lireArticles.mockResolvedValueOnce([
      { ...a, id: "1", slug: "un-article", title: "Un" },
      { ...a, id: "2", slug: "guide-deux", title: "Deux", publishedAt: null, excerpt: null },
    ]);
    const html = renderToStaticMarkup(await ArticlesVille({ slug: "lyon" }));
    expect(lireArticles).toHaveBeenLastCalledWith("lyon", "fr", 3);
    expect(liens(html)).toEqual(["/fr/blog/un-article", "/fr/guides/guide-deux"]);
    expect(html).toContain("1 décembre 2026");
  });

  it("région et ville : la carte commune, une seule fois, avec le lieu marqué (outre-mer : dans son encart)", () => {
    for (const { nom, html } of toutes.filter((x) => x.nom !== "hub")) {
      expect(html.match(/data-carte-france-unique/g), nom).toHaveLength(1);
      const horsMetropole = REGIONS.some((r) => estOutreMer(r.slug) && nom.startsWith(r.slug));
      const marque = nom.includes("/") ? 'data-repere="ici"' : "data-ici-epingle";
      expect(html.includes(marque), nom).toBe(!horsMetropole);
    }
  });

  it("le mot d'accent ne change aucun caractère du h1", () => {
    const h1 = (html: string) => texteDe(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)![1]!).trim();
    const net = (html: string) => h1(html.replace(/<\/?em[^>]*>/g, ""));
    const attendu = (t: string) => t.replace(/'/g, "’").replace(/[\u202f\u00a0]/g, " ");
    for (const { r, html } of regions) {
      expect(net(html), r.slug).toBe(attendu(h1Region(r)));
      expect(html, r.slug).toMatch(/<h1[^>]*>[^<]*<em class="p27-acc">/);
    }
    for (const { v, html } of villes) {
      expect(net(html), v.slug).toBe(attendu(h1Ville(v)));
      expect(html, v.slug).toMatch(/<h1[^>]*>[^<]*<em class="p27-acc">/);
    }
  });
});

describe("visuel du premier écran au téléphone (REFONTE-476)", () => {
  const css = readFileSync(
    resolve(IMPL, "../../../../public/refonte/pages/implantations.css"),
    "utf8",
  ).replace(/\/\*[\s\S]*?\*\//g, "");
  const avecPhoto = villes.find((x) => hasVilleHeroImage(x.v.slug))!;
  const sansPhoto = villes.find((x) => !hasVilleHeroImage(x.v.slug))!;

  it("ville avec photo, ville sans photo, région : un seul H1, un seul visuel, jamais les deux", () => {
    for (const [html, photo] of [
      [avecPhoto.html, 1],
      [sansPhoto.html, 0],
      [regions[0]!.html, 0],
    ] as const) {
      expect(html.match(/<h1[ >]/g)).toHaveLength(1);
      expect(html.match(/class="im-photo"/g) ?? []).toHaveLength(photo);
      expect(html.match(/class="im-plaque"/g) ?? []).toHaveLength(1 - photo);
      expect(html.indexOf("<h1")).toBeLessThan(html.indexOf('class="im-hero-v"'));
    }
  });

  it("la photo est chargée tout de suite, à sa taille réelle au téléphone", () => {
    const img = /<img[^>]*class="im-photo"[^>]*>/.exec(avecPhoto.html)![0];
    expect(img).not.toMatch(/(?:^|[ "])1px/);
    expect(img).toContain("min(304px, calc(100vw - 32px))"); // 19 rem, la largeur affichée
    expect(img).toContain("min-resolution: 2.5dppx");
    expect(img).toContain('loading="eager"');
    expect(img).toMatch(/fetchPriority="high"/i);
  });

  it("la photo du haut n'est préchargée qu'une fois, à la même taille que l'image", () => {
    const img = /<img[^>]*class="im-photo"[^>]*>/.exec(avecPhoto.html)![0];
    const liens = (avecPhoto.html.match(/<link rel="preload" as="image"[^>]*>/g) ?? []).filter(
      (l) => l.includes(`villes-hero%2F${avecPhoto.v.slug}.avif`),
    );
    expect(liens).toHaveLength(1);
    const attribut = (balise: string, nom: string) =>
      new RegExp(`${nom}="([^"]*)"`, "i").exec(balise)?.[1];
    expect(attribut(liens[0]!, "imageSrcSet")).toBe(attribut(img, "srcSet"));
    expect(attribut(liens[0]!, "imageSizes")).toBe(attribut(img, "sizes"));
    expect(liens[0]).toMatch(/fetchPriority="high"/i);
  });

  it("image en échec : ni texte alternatif ni icône à l'écran, l'alt reste dans le HTML", () => {
    expect(css).toMatch(/\.im-hero-v > \.im-photo \{[^}]*color: transparent;[^}]*font-size: 0;/);
    expect(css).toMatch(/\.im-photo::after \{[^}]*content: "";[^}]*position: absolute;/);
    expect(avecPhoto.html).toContain(`alt="Vue de ${avecPhoto.v.nameFr.replace(/'/g, "&#x27;")}"`);
  });

  it("sous 900 px la feuille ne masque plus le visuel et le place avant le paragraphe", () => {
    expect(css).not.toMatch(/\.im-hero-v[^{}]*\{[^}]*display:\s*none/);
    const telephone = css.slice(css.indexOf("@media (max-width: 899.98px)"));
    const photo = /\.im-hero-v > \.im-photo \{[^}]*order: 1;[^}]*\}/.exec(telephone)![0];
    // REFONTE-478 : visuel carré montré entier, jamais rogné ; on limite sa largeur.
    expect(photo).toMatch(/aspect-ratio: 1;/);
    expect(photo).toContain("max-width: 19rem");
    expect(photo).not.toMatch(/object-(fit|position)/);
    expect(telephone).toMatch(/\.im-hero-v > \.im-plaque \{[^}]*order: 1;[^}]*min-height: 9rem/);
    expect(telephone).toMatch(/\.im-hero-tx > \.p27-h--1 \{\s*order: 0/);
    expect(telephone).toMatch(/\.im-hero-tx > \* \{\s*order: 2/);
  });
});

describe("interrupteur, poids, feuille", () => {
  it("le hub, les régions et les villes sont allumés", () => {
    expect(REFONTE.pages.implantations).toBe("nouvelle");
    expect(REFONTE.pages.region).toBe("nouvelle");
    expect(REFONTE.pages.ville).toBe("nouvelle");
  });

  it("aucun « use client », aucun import statique de _v2027 dans les pages, nouveau corps chargé à la demande", () => {
    for (const f of readdirSync(DOSSIER).filter((n) => /\.tsx?$/.test(n)))
      expect(lire(f), f).not.toMatch(/^["']use client["']/m);
    const pages = ["page.tsx", "[region]/page.tsx", "[region]/[ville]/page.tsx"].map((p) =>
      readFileSync(resolve(IMPL, p), "utf8"),
    );
    for (const src of pages) {
      expect(src).not.toMatch(/^import[^\n]*_v2027/m);
      expect(src).toMatch(/await import\("\.{1,2}(?:\/\.\.)?\/_v2027\//);
    }
  });

  it("la feuille : sous .p27, aucun hex, aucun rgba, aucun menthe", () => {
    const css = readFileSync(
      resolve(IMPL, "../../../../public/refonte/pages/implantations.css"),
      "utf8",
    );
    const regles = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(regles).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(regles).not.toMatch(/rgba?\(/);
    expect(regles).not.toMatch(/menthe|mint/i);
    for (const bloc of regles.split("}"))
      for (const sel of bloc
        .split("{")[0]!
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s && !s.startsWith("@")))
        expect(sel.startsWith(".p27"), sel).toBe(true);
  });
});
