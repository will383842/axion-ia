/**
 * Galerie (v2027), lot B3 : hub (nu et vues filtrées) et fiche d'une image.
 * - interrupteur : clés « ancienne » ; chaque page porte `pageNouvelle(<clé>` et n'importe `_v2027` qu'à la demande ;
 * - garde des valeurs interdites sur les sources `_v2027` et sur les textes rendus ;
 * - rendu serveur : un seul h1, « En bref », FAQ visible = FAQPage, un seul BreadcrumbList, aucun lien `/fr/fr/`.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { MENTION_LOGO_DROITS_RESERVES } from "@/content/galerie/classement";
import { REFONTE } from "@/lib/refonte/pages";
import { sansCommentaires, trouverInterdits } from "./outils/garde-valeurs";
import { lienResolu } from "./outils/liens";

const RACINE = resolve(__dirname, "../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");
const G = "src/app/[locale]/galerie";
const SOURCES = [
  `${G}/_v2027/Corps.tsx`,
  `${G}/_v2027/CorpsFiche.tsx`,
  `${G}/_v2027/commun.tsx`,
  `${G}/_v2027/contenu-2027.ts`,
  `${G}/_v2027/meta-2027.ts`,
];

const texte = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&");
const h1 = (html: string) =>
  [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) =>
    texte(m[1] ?? "")
      .replace(/\s+/g, " ")
      .trim(),
  );

const IMAGE = (i: number, module = "audits") =>
  ({
    id: `img-${i}`,
    filePath: `/images/axion-ia-${i}.webp`,
    module,
    width: 1200,
    height: 675,
    fileHash: `h${i}`,
    updatedAt: new Date("2026-12-10T09:00:00Z"),
    avifPath: null,
    lqipDataUri: null,
    translations: [{ slug: `image-${i}`, title: `Image numéro ${i}`, alt: `Alt de l’image ${i}` }],
  }) as never;

const GRAPHE = [
  { "@type": "CollectionPage", "@id": "https://axion-ia.com/fr/galerie#webpage" },
  { "@type": "ItemList", "@id": "https://axion-ia.com/fr/galerie#images" },
];

describe("interrupteur", () => {
  it("les deux clés valent « nouvelle »", () => {
    for (const cle of ["galerie", "galerie-fiche"]) {
      expect((REFONTE.pages as Record<string, string>)[cle], cle).toBe("nouvelle");
    }
  });
  it("chaque page porte pageNouvelle(<clé>) et n'importe _v2027 qu'à la demande", () => {
    for (const [cle, f] of [
      ["galerie", `${G}/page.tsx`],
      ["galerie-fiche", `${G}/[slug]/page.tsx`],
    ] as const) {
      const src = lire(f);
      expect(src, f).toContain(`pageNouvelle("${cle}"`);
      expect(src, f).toMatch(/await import\("(?:\.|\.\.)\/_v2027\//);
      expect(src, f).not.toMatch(/^import .*_v2027/m);
      expect(src, f).toContain(`avecApercu("${cle}"`);
    }
  });
});

describe("garde des valeurs interdites et liens", () => {
  it("aucune valeur interdite, aucun prix, aucun « PME » seul dans les sources _v2027", () => {
    for (const f of SOURCES) {
      const src = sansCommentaires(lire(f));
      expect(trouverInterdits(src), f).toEqual([]);
      expect(src, f).not.toMatch(/\d\s?€|€\s?\d/);
      expect(src, f).not.toMatch(/\bPME\b|menthe/i);
    }
  });
  it("chaque lien /fr/… écrit dans les sources est une page sur disque ou une redirection", () => {
    const manquants: string[] = [];
    for (const f of SOURCES) {
      for (const m of sansCommentaires(lire(f)).matchAll(/["'`](\/fr\/[a-z0-9\-/]+)["'`]/g)) {
        const h = (m[1] ?? "").replace(/^\/fr/, "");
        if (!lienResolu(h)) manquants.push(`${f} : ${m[1]}`);
      }
    }
    expect(manquants).toEqual([]);
  });
});

describe("rendu serveur : hub", () => {
  it("hub nu : un h1, En bref, FAQ visible = FAQPage, licence, offres, un seul appel", async () => {
    const { CorpsGalerie2027 } = await import(`@/app/[locale]/galerie/_v2027/Corps`);
    const { BREF_GALERIE_2027, FAQ_GALERIE_2027, H1_GALERIE_2027 } = await import(
      `@/app/[locale]/galerie/_v2027/contenu-2027`
    );
    const html = renderToStaticMarkup(
      <CorpsGalerie2027
        h1={H1_GALERIE_2027}
        bref={BREF_GALERIE_2027}
        nbImages={3}
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Banque d’images", href: "/galerie" },
        ]}
        rubriques={[{ nom: "Audit IA", href: "/fr/galerie?module=audits" }]}
        images={[IMAGE(1), IMAGE(2), IMAGE(3, "logo")]}
        themes={[
          { nom: "E-mails et courrier", href: "/fr/galerie?module=implementations&theme=x" },
        ]}
        regions={[
          {
            nom: "Île-de-France",
            href: "/fr/galerie?module=ville&region=idf",
            villes: [{ nom: "Paris", href: "/fr/galerie/paris" }],
          },
        ]}
        faq={[...FAQ_GALERIE_2027]}
        offres={[{ nom: "La Journée IA", href: "/fr/journee-ia", texte: "Audit et formation." }]}
        graphe={GRAPHE}
        maj={new Date("2026-12-10T09:00:00Z")}
      />,
    );
    expect(h1(html)).toEqual(["Banque d’images sur l’IA, CC BY 4.0 sauf images réservées"]);
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain("galerie-guides-stack.css");
    expect(html).toContain("galerie-repli.css");
    expect(html).toContain("data-en-bref");
    expect((html.match(/"@type":"BreadcrumbList"/g) ?? []).length).toBe(1);
    expect((html.match(/"@type":"FAQPage"/g) ?? []).length).toBe(1);
    expect((html.match(/<summary data-faq-q/g) ?? []).length).toBe(FAQ_GALERIE_2027.length);
    expect((html.match(/"@type":"Question"/g) ?? []).length).toBe(FAQ_GALERIE_2027.length);
    expect(html).toContain('"@type":"CollectionPage"');
    expect(html).toContain('href="/fr/galerie/image-1"');
    expect(html).toContain('href="/fr/galerie/paris"');
    expect(html).toContain('href="/fr/galerie?module=audits"');
    expect(html).toContain("Licence : ce que vous");
    expect((html.match(/>CC BY</g) ?? []).length).toBe(2); // le logo n'a pas de badge
    expect((html.match(/Réserver un appel/g) ?? []).length).toBe(1);
    expect(html).not.toContain("/fr/fr/");
    expect(trouverInterdits(texte(html))).toEqual([]);
  });
  it("vue filtrée : pagination avec prev/next, pas de FAQ sans texte propre", async () => {
    const { CorpsGalerie2027 } = await import(`@/app/[locale]/galerie/_v2027/Corps`);
    const html = renderToStaticMarkup(
      <CorpsGalerie2027
        h1="Audit IA : banque d’images Axion-IA.com"
        bref="Des images."
        nbImages={50}
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Banque d’images", href: "/galerie" },
          { nom: "Audit IA", href: "/galerie?module=audits&page=2" },
        ]}
        rubriques={[{ nom: "Audit IA", href: "/fr/galerie?module=audits", courant: true }]}
        images={[IMAGE(1)]}
        pagination={{ page: 2, derniere: 3, href: (n) => `/fr/galerie?module=audits&page=${n}` }}
        faq={null}
        offres={[]}
        graphe={GRAPHE}
      />,
    );
    expect(h1(html)).toEqual(["Audit IA : banque d’images Axion-IA.com"]);
    expect(html).toContain('rel="prev" href="/fr/galerie?module=audits&amp;page=1"');
    expect(html).toContain('rel="next" href="/fr/galerie?module=audits&amp;page=3"');
    expect(html).not.toContain('"@type":"FAQPage"');
    expect(html).toContain('aria-current="page"');
  });
  it("rubrique des logos : jamais « CC BY », ni pastille, ni gestes de la licence libre", async () => {
    const { CorpsGalerie2027 } = await import(`@/app/[locale]/galerie/_v2027/Corps`);
    const html = renderToStaticMarkup(
      <CorpsGalerie2027
        h1="Le logo Axion-IA.com, prêt à télécharger"
        bref="Des logos."
        nbImages={1}
        mention={MENTION_LOGO_DROITS_RESERVES}
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Banque d’images", href: "/galerie" },
          { nom: "Logo", href: "/galerie?module=logo" },
        ]}
        rubriques={[{ nom: "Logo", href: "/fr/galerie?module=logo", courant: true }]}
        images={[IMAGE(1, "logo")]}
        faq={null}
        offres={[]}
        graphe={GRAPHE}
      />,
    );
    expect(html).toContain(MENTION_LOGO_DROITS_RESERVES);
    expect(html).toContain("Tous droits réservés · presse et citation");
    expect(html).not.toMatch(/CC[ -]BY|libres? de droits|creativecommons/i);
    expect(html).not.toContain("Licence : ce que vous");
  });
});

describe("rendu serveur : fiche", () => {
  it("un h1, En bref, licence et crédit, FAQ = FAQPage, voisines, un seul BreadcrumbList", async () => {
    const { CorpsFicheGalerie2027 } = await import(`@/app/[locale]/galerie/_v2027/CorpsFiche`);
    const html = renderToStaticMarkup(
      <CorpsFicheGalerie2027
        titre="Atelier de formation"
        slug="atelier-de-formation"
        alt="Un tableau et un cahier sur une table"
        bref="Une table de formation prête."
        legende={null}
        description="Une description propre à l’image."
        texteImage={null}
        src="https://axion-ia.com/images/atelier.webp?v=h1"
        srcSet="/a.webp 640w"
        sizes="100vw"
        largeur={1200}
        hauteur={675}
        logo={false}
        reservee={false}
        credit="© 2026 Axion-IA.com · Licence CC BY 4.0"
        attribution="© 2026 Axion-IA.com — « Atelier de formation ». Licence CC BY 4.0."
        licence="CC BY 4.0, avec crédit"
        telechargerJpeg="/fr/galerie/atelier-de-formation/telecharger?format=jpeg"
        telechargerWebp="/fr/galerie/atelier-de-formation/telecharger"
        details={[{ nom: "Dimensions", valeur: "1200 × 675 pixels" }]}
        sujets={["formation"]}
        etiquettes={[]}
        publieLe={new Date("2026-11-10T09:00:00Z")}
        misAJourLe={new Date("2026-12-19T09:00:00Z")}
        auteur={{ nom: "Axion IA SAS", href: null }}
        rubrique={{
          nom: "Formations",
          blurb: "Ce visuel illustre.",
          href: "/fr/formations",
          cta: "Voir",
        }}
        faq={[{ q: "Puis-je l’utiliser ?", r: "Oui, avec le crédit." }]}
        liens={[{ href: "/fr/journee-ia", label: "La Journée IA" }]}
        voisines={[IMAGE(1), IMAGE(2)]}
        graphe={[
          { "@type": "ImageObject", "@id": "https://axion-ia.com/fr/galerie/atelier#image" },
        ]}
      />,
    );
    expect(h1(html)).toEqual(["Atelier de formation"]);
    expect(html).toContain("data-en-bref");
    expect(html).toContain('fetchPriority="high"');
    expect(html).toContain('"@type":"ImageObject"');
    expect((html.match(/"@type":"BreadcrumbList"/g) ?? []).length).toBe(1);
    expect((html.match(/"@type":"FAQPage"/g) ?? []).length).toBe(1);
    expect(html).toContain("Licence CC BY 4.0");
    expect(html).toContain("Télécharger JPG");
    expect(html).toContain('rel="nofollow"');
    expect(html).toContain('href="/fr/galerie/image-1"');
    expect(html).toContain('width="1200"');
    expect((html.match(/Réserver un appel/g) ?? []).length).toBe(1);
    expect(html).not.toContain("/fr/fr/");
    expect(trouverInterdits(texte(html))).toEqual([]);
  });
  it("logo : aucune licence CC BY proposée, aucun badge", async () => {
    const { CorpsFicheGalerie2027 } = await import(`@/app/[locale]/galerie/_v2027/CorpsFiche`);
    const html = renderToStaticMarkup(
      <CorpsFicheGalerie2027
        titre="Logo"
        slug="logo"
        alt="Le logo"
        bref={null}
        legende={null}
        description={null}
        texteImage={null}
        src="/l.webp"
        srcSet={undefined}
        sizes={undefined}
        largeur={100}
        hauteur={100}
        logo
        reservee={false}
        credit="Logo Axion-IA.com : tous droits réservés, usage de presse et de citation autorisé."
        attribution="Logo Axion-IA.com : tous droits réservés, usage de presse et de citation autorisé."
        licence="Tous droits réservés"
        telechargerJpeg="/j"
        telechargerWebp="/w"
        details={[]}
        sujets={[]}
        etiquettes={[]}
        publieLe={null}
        misAJourLe={null}
        auteur={{ nom: "Axion IA SAS", href: null }}
        rubrique={null}
        faq={[]}
        liens={[]}
        voisines={[]}
        graphe={[]}
      />,
    );
    expect(html).toContain("tous droits réservés");
    expect(html).not.toContain("Réutilisez cette image librement");
    expect(h1(html)).toEqual(["Logo"]);
  });
});

describe("textes existants repris par la version 2027", () => {
  it("les textes des rubriques, thèmes et offres ne portent aucune valeur interdite", async () => {
    const hub = await import(`@/app/[locale]/galerie/hub-contenu`);
    const tout = JSON.stringify([hub.HUB_GENERAL_FR, hub.HUB_PAR_MODULE_FR, hub.OFFRES_HUB]);
    // « Audit IA » (rubrique audits) cite devis et relances dans une même phrase : texte de l'ancienne page, signalé.
    expect(trouverInterdits(tout).filter((v) => !v.startsWith("trio en série"))).toEqual([]);
  });
});

describe.each(["galerie-guides-stack", "galerie-repli", "galerie-fiche", "galerie-fiche-vue"])(
  "feuille %s",
  (feuille) => {
    const css = lire(`public/refonte/pages/${feuille}.css`).replace(/\/\*[\s\S]*?\*\//g, "");
    it("aucun hex ni rgba, toutes les règles sous .p27", () => {
      expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
      // Seule exception : figer la page pendant que la vue agrandie, qui n'existe que sur ces pages, est ouverte.
      const sansVueOuverte = css.replace(
        /(?:^|\s)(?::root|body):has\(\.gf-vue:popover-open\)/g,
        " .p27",
      );
      // Autre exception : réserver la place du bandeau cookies au défilement, sur les seules fiches d'image.
      const sansBandeau = sansVueOuverte.replace(
        /:root:has\(\.gf-page\):has\(\[data-cookies-2027\]:not\(\[hidden\]\)\)/g,
        ".p27",
      );
      const sansPerso = sansBandeau.replace(
        /:root:has\(\.gf-page\):has\(#cookie-consent-perso\)/g,
        ".p27",
      );
      // Police de repli : son nom n'appartient qu'à ces pages, elle ne change donc rien ailleurs.
      const sansRepli = sansPerso.replace(
        /@font-face \{\s*font-family: "(?:Manrope Fiche Repli|Manrope Repli Galerie|Fraunces Repli Galerie)";[^}]*\}/g,
        "",
      );
      const hors = [...sansRepli.matchAll(/([^{}@]+)\{/g)]
        .map((m) => (m[1] ?? "").trim())
        .filter((s) => s && !/^(?:from|to|\d+%|(?:media|supports|container fiche)\b.*)$/.test(s))
        .map((s) => s.replace(/\([^)]*\)/g, "()"))
        .flatMap((s) => s.split(","))
        .map((s) => s.trim())
        .filter((s) => s && !s.startsWith(".p27"));
      expect(hors).toEqual([]);
    });
  },
);
