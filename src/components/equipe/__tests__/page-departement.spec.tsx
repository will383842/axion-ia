import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

import type { MembrePublic } from "@/lib/equipe/depuis-membre";

const lecture = vi.hoisted(() => ({
  membres: [] as unknown[],
  erreur: null as Error | null,
  provisoires: [] as Array<{ slug: string; prenom: string; ville: string | null }>,
  generiques: [] as Array<{ slug: string; prenom: string }>,
  horsIndex: new Set<string>(),
}));
vi.mock("@/lib/equipe/departements-sans-contenu", () => ({
  departementsHorsIndex: async () => lecture.horsIndex,
}));

vi.mock("@/lib/equipe/collaborateurs", () => ({
  listPublishedMembers: () =>
    lecture.erreur ? Promise.reject(lecture.erreur) : Promise.resolve(lecture.membres),
}));
// D3 : la lecture réelle (interrupteurs, cache, base) est testée à part ; ici, ce qu'elle rend.
vi.mock("@/lib/equipe/carte-source", () => ({
  lireProvisoiresDuDepartement: async () => lecture.provisoires,
  lireGeneriquesDuDepartement: async () => lecture.generiques,
}));
// Ce fichier garde l'ANCIENNE page (celle que rend la clé « departement » repassée à « ancienne ») ; la version 2027,
// en ligne depuis l'allumage du lot 4, a ses propres tests dans `_v2027/__tests__`.
vi.mock("@/lib/refonte/cles-a-creer", () => ({
  pageACreerNouvelle: async () => false,
  avecApercuACreer: (_cle: string, meta: unknown) => meta,
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => <nav data-fil /> }));
vi.mock("@/components/equipe/PortraitCollaborateur", () => ({
  PortraitCollaborateur: () => <span data-portrait />,
}));
vi.mock("@/components/marketing/JsonLdGraph", () => ({
  JsonLdGraph: ({ schemas }: { schemas: unknown[] }) => (
    <script type="application/ld+json" data-ld>
      {JSON.stringify({ "@context": "https://schema.org", "@graph": schemas })}
    </script>
  ),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string | { pathname: string; params: Record<string, string> };
    children?: unknown;
  }) => {
    const h =
      typeof href === "string"
        ? href
        : Object.entries(href.params).reduce(
            (acc, [k, v]) => acc.replace(`[${k}]`, v),
            href.pathname,
          );
    return (
      <a href={h} {...(props as object)}>
        {children as never}
      </a>
    );
  },
}));
import { titreDepartement } from "@/lib/equipe/zone-departement";
import DepartementPage, {
  generateMetadata,
  generateStaticParams,
} from "../../../app/[locale]/implantations/[region]/departement/[code]/page";
import { ROBOTS_INDEXABLE } from "@/lib/seo/apercus-larges";

const LONG = "x".repeat(320);
const membre = (slug: string, dep: string, sur: Partial<MembrePublic> = {}): MembrePublic => ({
  slug,
  category: "apporteur",
  firstName: slug.charAt(0).toUpperCase() + slug.slice(1),
  organizationName: null,
  jobTitle: "Collaboratrice",
  headline: "Elle présente Axion-IA.com aux dirigeants.",
  bioMd: LONG,
  skills: ["a", "b", "c"],
  languages: [],
  categoryAnswers: null,
  questionnaireVersion: null,
  linkedinUrl: null,
  websiteUrl: "https://exemple.fr",
  citySlug: null,
  afficherVille: true,
  departmentCode: dep,
  locationLabel: null,
  latitude: null,
  longitude: null,
  showOnMap: false,
  photoKind: "reelle",
  photoUrl256: "/p/a-256.webp",
  photoUrl1024: "/p/a-1024.webp",
  photoAlt: null,
  photoConsentAt: new Date("2026-11-01"),
  linkedinConsentAt: null,
  publishedAt: new Date("2026-11-01"),
  updatedAt: new Date("2026-11-02"),
  ...sur,
});

async function rendre(region: string, code: string) {
  const ui = await DepartementPage({ params: Promise.resolve({ locale: "fr", region, code }) });
  const v = render(ui);
  const ld = JSON.parse(v.container.querySelector("[data-ld]")?.textContent ?? "{}") as {
    "@graph": Array<Record<string, unknown>>;
  };
  return { c: v.container, texte: v.container.textContent ?? "", ld: ld["@graph"] ?? [] };
}

afterEach(() => {
  lecture.membres = [];
  lecture.erreur = null;
  lecture.provisoires = [];
  lecture.generiques = [];
  lecture.horsIndex = new Set();
});

describe("page département", () => {
  it("0 apporteur : la page existe, phrase de la zone voisine, proches, liens", async () => {
    lecture.membres = [membre("anna", "56")];
    const r = await rendre("bretagne", "35");
    expect(r.c.querySelector("h1")?.textContent).toBe(
      "Collaborateurs Axion-IA.com dans l'Ille-et-Vilaine",
    );
    expect(r.texte).toContain(
      "Un collaborateur ou une collaboratrice Axion-IA.com de la zone voisine vous répond",
    );
    expect(r.c.querySelectorAll("li [data-portrait]")).toHaveLength(1);
    expect(r.c.querySelector('a[href="/equipe/anna"]')).not.toBeNull();
    expect(r.c.querySelector('a[href="/implantations/bretagne"]')).not.toBeNull();
    expect(r.c.querySelector('a[href="/implantations/bretagne/departement/56"]')).not.toBeNull();
    expect(r.texte).not.toMatch(/membre|Grenoble/i);
  });

  it("38 : Grenoble absent hors ville propre, présent si c'est la ville d'un collaborateur", async () => {
    lecture.membres = [];
    const sans = await rendre("auvergne-rhone-alpes", "38");
    expect(sans.texte).not.toMatch(/Grenoble/i);
    lecture.membres = [membre("gaia", "38", { citySlug: "grenoble" })];
    const avec = await rendre("auvergne-rhone-alpes", "38");
    expect(avec.texte).toMatch(/Grenoble/);
  });

  it("aucun apporteur nulle part : la page se rend quand même", async () => {
    const r = await rendre("bretagne", "35");
    expect(r.c.querySelector("h1")).not.toBeNull();
    expect(r.c.querySelector('a[href="/equipe"]')).not.toBeNull();
  });

  it("1 apporteur : listé, et un voisin complète", async () => {
    lecture.membres = [membre("alice", "35"), membre("bob", "22")];
    const r = await rendre("bretagne", "35");
    expect(r.c.querySelector('a[href="/equipe/alice"]')).not.toBeNull();
    expect(r.c.querySelector('a[href="/equipe/bob"]')).not.toBeNull();
  });

  it("3 apporteurs : tous listés, aucun voisin, ItemList et fil d'Ariane valides", async () => {
    lecture.membres = [
      membre("alice", "35"),
      membre("bea", "35"),
      membre("cecile", "35"),
      membre("bob", "22"),
    ];
    const r = await rendre("bretagne", "35");
    expect(r.c.querySelector('a[href="/equipe/bob"]')).toBeNull();
    const liste = r.ld.find((n) => n["@type"] === "ItemList") as {
      numberOfItems: number;
      itemListElement: Array<{ position: number; url: string }>;
    };
    expect(liste.numberOfItems).toBe(3);
    expect(liste.itemListElement.map((e) => e.position)).toEqual([1, 2, 3]);
    expect(liste.itemListElement[0]?.url).toMatch(/\/fr\/equipe\/alice$/);
    const fil = r.ld.find((n) => n["@type"] === "BreadcrumbList") as {
      itemListElement: Array<{ name: string; item: string }>;
    };
    expect(fil.itemListElement.map((e) => e.name)).toEqual([
      "Accueil",
      "Implantations",
      "Bretagne",
      "Ille-et-Vilaine",
    ]);
    expect(fil.itemListElement[3]?.item).toMatch(/\/fr\/implantations\/bretagne\/departement\/35$/);
  });

  it("D3 : une page provisoire visible du département y figure (lien) et dans l'ItemList (LOCAL-4)", async () => {
    lecture.membres = [membre("alice", "35")];
    lecture.generiques = [
      { slug: "carla-ille-et-vilaine", prenom: "Carla" },
      { slug: "alice", prenom: "Alice" },
    ];
    lecture.provisoires = [
      { slug: "carla-ille-et-vilaine", prenom: "Carla", ville: null },
      { slug: "dora-rennes", prenom: "Dora", ville: "Rennes" },
    ];
    const r = await rendre("bretagne", "35");
    const bloc = r.c.querySelector("[data-provisoires]");
    expect(bloc).not.toBeNull();
    expect(bloc?.querySelector('a[href="/equipe/carla-ille-et-vilaine"]')?.textContent).toBe(
      "Carla",
    );
    expect(bloc?.querySelector('a[href="/equipe/dora-rennes"]')?.textContent).toBe("Dora, Rennes");
    expect(r.texte).not.toMatch(/provisoire/i);
    // Pages génériques visibles = indexables : dans la liste structurée, une adresse une seule fois.
    const liste = r.ld.find((n) => n["@type"] === "ItemList") as {
      numberOfItems: number;
      itemListElement: Array<{ url: string }>;
    };
    expect(liste.numberOfItems).toBe(2);
    expect(liste.itemListElement.map((e) => e.url.split("/equipe/")[1])).toEqual([
      "alice",
      "carla-ille-et-vilaine",
    ]);
  });

  it("D3 : interrupteurs éteints (lecture vide) : aucune section, aucune trace", async () => {
    lecture.membres = [membre("alice", "35")];
    const r = await rendre("bretagne", "35");
    expect(r.c.querySelector("[data-provisoires]")).toBeNull();
    expect(r.texte).not.toMatch(/rejoint l(’|')équipe récemment/);
  });

  it("département inconnu ou mauvaise région : 404", async () => {
    await expect(rendre("bretagne", "69")).rejects.toThrow("NOT_FOUND");
    await expect(rendre("bretagne", "99")).rejects.toThrow("NOT_FOUND");
  });

  it("métadonnées : indexable, canonique, openGraph", async () => {
    const m = await generateMetadata({
      params: Promise.resolve({ locale: "fr", region: "bretagne", code: "35" }),
    });
    expect(m.robots).toEqual(ROBOTS_INDEXABLE);
    expect(String(m.alternates?.canonical)).toMatch(
      /\/fr\/implantations\/bretagne\/departement\/35$/,
    );
    expect(m.openGraph?.title).toBeTruthy();
    // Le titre contient la marque : buildProductMetadata rend { absolute } (porteLaMarque).
    const titre = (m.title as { absolute: string }).absolute;
    expect(typeof titre).toBe("string");
    expect(titre).toBe(titreDepartement("35"));
    expect(titre.length).toBeLessThanOrEqual(60);
  });

  it("erreur de lecture : la page rejette, jamais une page « aucun collaborateur »", async () => {
    const bruit = vi.spyOn(console, "error").mockImplementation(() => undefined);
    lecture.erreur = new Error("base indisponible");
    try {
      await expect(rendre("bretagne", "35")).rejects.toThrow("base indisponible");
    } finally {
      bruit.mockRestore();
    }
  });

  it("generateStaticParams : 101 départements, tous dans leur région", () => {
    const p = generateStaticParams();
    expect(p).toHaveLength(101);
    expect(p).toContainEqual({ region: "corse", code: "2a" });
  });
});

describe("L10 : département sans collaborateur ni contenu propre", () => {
  const params = { params: Promise.resolve({ locale: "fr", region: "bretagne", code: "35" }) };

  it("reste servie, en noindex,follow, canonique inchangée", async () => {
    const avant = await generateMetadata(params);
    expect(avant.robots).toEqual(ROBOTS_INDEXABLE);
    lecture.horsIndex = new Set(["35"]);
    const apres = await generateMetadata(params);
    expect(apres.robots).toEqual({ index: false, follow: true });
    expect({ ...apres, robots: null }).toEqual({ ...avant, robots: null });
    expect((await rendre("bretagne", "35")).c.querySelector("h1")).not.toBeNull();
  });

  it("un autre département vide ne change rien à cette page", async () => {
    lecture.horsIndex = new Set(["23"]);
    expect((await generateMetadata(params)).robots).toEqual(ROBOTS_INDEXABLE);
  });
});
