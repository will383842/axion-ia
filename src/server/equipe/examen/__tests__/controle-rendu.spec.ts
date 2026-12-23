import { describe, expect, it } from "vitest";
import { controlerRendu } from "../controle-rendu";

const URL_PAGE = "https://axion-ia.com/fr/equipe/camille";
const TITRE = "Camille, collaboratrice · Axion-IA.com"; // 38 → ajusté ci-dessous
const META =
  "Camille met en relation des dirigeants et Axion-IA.com pour des projets d'IA concrets, avec un suivi simple et humain."; // ~125 → ajusté ci-dessous
const META_OK = `${META} Découvrez son parcours et prenez contact.`.slice(0, 150);

const JSONLD = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [{ "@type": "Person" }, { "@type": "ProfilePage" }, { "@type": "BreadcrumbList" }],
});

function page(
  surcharge: { head?: string; body?: string; sansHead?: ReadonlyArray<string> } = {},
): string {
  const tetes: Record<string, string> = {
    title: `<title>${TITRE}</title>`,
    desc: `<meta name="description" content="${META_OK}"/>`,
    viewport: `<meta name="viewport" content="width=device-width"/>`,
    canon: `<link rel="canonical" href="${URL_PAGE}"/>`,
    ogt: `<meta property="og:title" content="t"/>`,
    ogd: `<meta property="og:description" content="d"/>`,
    ogi: `<meta property="og:image" content="https://axion-ia.com/i.png"/>`,
    ogu: `<meta property="og:url" content="${URL_PAGE}"/>`,
    ogy: `<meta property="og:type" content="profile"/>`,
    twc: `<meta name="twitter:card" content="summary_large_image"/>`,
    twi: `<meta name="twitter:image" content="https://axion-ia.com/i.png"/>`,
    ld: `<script type="application/ld+json">${JSONLD}</script>`,
  };
  for (const k of surcharge.sansHead ?? []) delete tetes[k];
  return `<!doctype html><html><head>${Object.values(tetes).join("")}${surcharge.head ?? ""}</head><body>${
    surcharge.body ??
    `<h1>Camille</h1><h2>Parcours</h2><h3>Étape</h3><h4>Détail</h4><h5>Précision</h5><p>Texte.</p><img src="/p.webp" alt="Portrait de Camille"/>`
  }</body></html>`;
}

const codes = (html: string) => controlerRendu(html, { url: URL_PAGE }).map((d) => d.code);

describe("controlerRendu", () => {
  it("une page conforme n'a aucun défaut (H4 et H5 emboîtés autorisés)", () => {
    expect(codes(page())).toEqual([]);
  });

  it("titre trop court, trop long, tronqué", () => {
    expect(codes(page({ sansHead: ["title"], head: "<title>Court</title>" }))).toContain(
      "titre_longueur",
    );
    expect(
      codes(page({ sansHead: ["title"], head: `<title>${"a".repeat(61)}</title>` })),
    ).toContain("titre_longueur");
    const t = "Camille, collaboratrice d'Axion-IA.com et partenaire d…";
    expect(codes(page({ sansHead: ["title"], head: `<title>${t}</title>` }))).toContain(
      "titre_ellipse",
    );
  });

  it("description hors 140-158, ou absente", () => {
    expect(
      codes(page({ sansHead: ["desc"], head: `<meta name="description" content="Courte"/>` })),
    ).toContain("meta_longueur");
    expect(codes(page({ sansHead: ["desc"] }))).toContain("meta_longueur");
    expect(
      codes(
        page({
          sansHead: ["desc"],
          head: `<meta name="description" content="${"a".repeat(159)}"/>`,
        }),
      ),
    ).toContain("meta_longueur");
  });

  it("deux H1, aucun H1", () => {
    expect(codes(page({ body: "<h1>a</h1><h1>b</h1>" }))).toContain("h1_nombre");
    expect(codes(page({ body: "<h2>a</h2>" }))).toContain("h1_nombre");
  });

  it("saut de niveau et H6", () => {
    expect(codes(page({ body: "<h1>a</h1><h3>b</h3>" }))).toContain("hn_saut");
    const c = codes(page({ body: "<h1>a</h1><h2>b</h2><h3>c</h3><h4>d</h4><h5>e</h5><h6>f</h6>" }));
    expect(c).toContain("hn_h6");
    expect(c).not.toContain("hn_saut");
  });

  it("image de contenu sans alt ; image décorative tolérée", () => {
    expect(codes(page({ body: `<h1>a</h1><img src="/x.webp" alt=""/>` }))).toContain(
      "img_alt_vide",
    );
    expect(codes(page({ body: `<h1>a</h1><img src="/x.webp"/>` }))).toContain("img_alt_vide");
    expect(
      codes(page({ body: `<h1>a</h1><img src="/x.webp" alt="" aria-hidden="true"/>` })),
    ).not.toContain("img_alt_vide");
  });

  it("JSON-LD illisible ou sans les trois types", () => {
    expect(codes(page({ head: `<script type="application/ld+json">{oups</script>` }))).toContain(
      "jsonld_illisible",
    );
    const sans = page({
      sansHead: ["ld"],
      head: `<script type="application/ld+json">{"@type":"Person"}</script>`,
    });
    const d = controlerRendu(sans, { url: URL_PAGE }).find(
      (x) => x.code === "jsonld_type_manquant",
    );
    expect(d?.message).toContain("ProfilePage");
    expect(d?.message).toContain("BreadcrumbList");
  });

  it("balises de partage manquantes", () => {
    expect(codes(page({ sansHead: ["ogt", "ogi"] }))).toContain("og_manquant");
    expect(codes(page({ sansHead: ["twc", "twi"] }))).toContain("twitter_manquant");
  });

  it("canonique différente ou absente ; viewport absent", () => {
    expect(
      codes(
        page({
          sansHead: ["canon"],
          head: `<link rel="canonical" href="https://axion-ia.com/fr/equipe/autre"/>`,
        }),
      ),
    ).toContain("canonique_differente");
    expect(codes(page({ sansHead: ["canon"] }))).toContain("canonique_differente");
    expect(codes(page({ sansHead: ["viewport"] }))).toContain("viewport_absent");
  });

  it("mots interdits visibles : membre, depuis 2023, indépendant (Axion-IA sans .com ne bloque plus)", () => {
    const d = controlerRendu(
      page({ body: "<h1>Camille</h1><p>Membre d'Axion-IA, depuis 2023, indépendante.</p>" }),
      { url: URL_PAGE },
    ).find((x) => x.code === "mot_interdit_visible");
    expect(d?.message).toContain("« membre »");
    expect(d?.message).not.toContain("sans « .com »");
    expect(d?.message).toContain("« depuis 2023 »");
    expect(d?.message).toContain("« indépendant »");
  });

  it.each([
    ["apporteur", "« apporteur »"],
    ["réseau", "« réseau »"],
    ["commerciale", "« commercial »"],
    ["freelance", "« freelance »"],
    ["salariée", "« salarié »"],
    ["employé", "« employé »"],
  ])("mot interdit visible : %s", (mot, libelle) => {
    const d = controlerRendu(
      page({ body: `<main><h1>Camille</h1><p>Elle est ${mot} ici.</p></main>` }),
      { url: URL_PAGE },
    ).find((x) => x.code === "mot_interdit_visible");
    expect(d?.message).toContain(libelle);
  });

  it("« réseaux sociaux » ne bloque pas", () => {
    expect(
      codes(page({ body: "<main><h1>Camille</h1><p>Active sur les réseaux sociaux.</p></main>" })),
    ).toEqual([]);
  });

  it("le pied de page global, hors <main>, n'est pas contrôlé", () => {
    const body =
      "<header>Réseau</header><main><h1>Camille</h1><p>Texte.</p></main><footer>Vous êtes apporteur d'affaires ?</footer>";
    expect(codes(page({ body }))).toEqual([]);
  });

  it("« Axion-IA.com » et le JSON-LD ne déclenchent pas le contrôle des mots interdits", () => {
    expect(codes(page({ body: "<h1>Camille</h1><p>Chez Axion-IA.com.</p>" }))).toEqual([]);
  });
});
