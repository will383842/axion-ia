import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { SIEGE } from "@/lib/equipe/siege";

import { CSS_CARTE_PERSONNES } from "@/components/equipe/hub-maquette/carte-personnes-css";
import { CSS_HUB } from "@/components/equipe/hub-maquette/hub-maquette-css";
import { CarteFranceUnique } from "../CarteFranceUnique";
import { CSS_SCENE } from "../scene-css";

/**
 * Toutes les longueurs `rem`, `px` et `em` des déclarations `font-size` et `font` d'une feuille, en pixels. `em` est
 * compté sur 16 px, la taille courante de la carte. Dans `font`, l'interligne (`/1.1`) est écarté.
 */
const taillesPolice = (css: string): { regle: string; px: number }[] =>
  [...css.matchAll(/(?<![\w-])font(?:-size)?\s*:\s*([^;}]+)/g)].flatMap((m) =>
    [...m[1]!.replace(/\/\s*[\d.]+\w*/g, "").matchAll(/(\d*\.?\d+)(rem|px|em)\b/g)].map((v) => ({
      regle: m[0],
      px: Number(v[1]) * (v[2] === "px" ? 1 : 16),
    })),
  );

const fiche = (slug: string, nom: string, departement: string, ville?: string) =>
  ({
    slug,
    nom,
    departement,
    ville,
    categorie: "apporteur",
    accord: "f",
    afficherSurCarte: true,
    estDirigeantPrincipal: false,
  }) as never;

const compte = (html: string, re: RegExp) => (html.match(re) ?? []).length;

describe("CarteFranceUnique : usages « vitrine »", () => {
  const regions = renderToStaticMarkup(<CarteFranceUnique usage="regions" />);

  it("régions : 13 repères, 13 pastilles-liens, 5 territoires d'outre-mer, rien d'affirmé sur une présence", () => {
    expect(compte(regions, /data-repere="/g)).toBe(13);
    expect(compte(regions, /data-etat="lien"/g)).toBe(13);
    // Chaque région est un point cliquable, nommé, avec sa petite fiche ; les identifiants sont uniques.
    expect(compte(regions, /class="dot souris" href="\/fr\/implantations\/[a-z-]+"/g)).toBe(13);
    const ids = Array.from(regions.matchAll(/ id="([^"]+)"/g)).map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(regions).toContain('aria-label="Outre-mer"');
    expect(regions).not.toContain("Place libre");
    expect(regions).not.toContain("Déjà présent");
  });

  it("dessin de la carte unique : fond sombre, trame de points, contour, aucun JavaScript", () => {
    expect(regions).toContain("var(--color-mocha)");
    expect(regions).toContain("<pattern");
    // Une trame par palier de zoom (×1, ×2, ×4, ×8) ; seule la trame ×1 se voit sans zoom.
    expect(compte(regions, /<pattern /g)).toBe(4);
    expect(compte(regions, /data-trame="[248]"[^>]*opacity="0"/g)).toBe(3);
    // Contour à épaisseur constante à l'écran, et un seul calque transformable par carte.
    expect(regions).toMatch(/<path[^>]*data-contour=""[^>]*class="cfu-contour"/);
    // Dans la scène, l'épaisseur vient de la feuille seule : jamais `vector-effect` en plus (2/k px selon le moteur).
    expect(regions).not.toContain("vector-effect");
    expect(compte(regions, /data-calque=""/g)).toBe(1);
    expect(regions).not.toContain("<script");
    expect(regions).not.toContain("pep-creme-abricot");
  });

  it("CARTE-8 : la section des listes porte une ancre unique, celle d'une pastille de plusieurs villes", () => {
    expect(compte(regions, /class="cfu-pied" id="listes-[a-zA-Z0-9_-]+"/g)).toBe(1);
  });

  it("un nom long, même invisible, n'élargit jamais la page : la scène coupe en largeur", () => {
    expect(CSS_SCENE).toMatch(/\.cfu-scene\{[^}]*overflow-x:clip/);
  });

  it("aucun texte de la carte sous 12 px, dans la scène, les points et la feuille du hub (`.vl`)", () => {
    for (const css of [CSS_SCENE, CSS_CARTE_PERSONNES]) {
      expect(taillesPolice(css).length).toBeGreaterThan(3);
      expect(taillesPolice(css).filter((t) => t.px < 12)).toEqual([]);
    }
    const noms = [...CSS_HUB.matchAll(/\.vl(?:\.[a-z-]+)? \{[^}]*\}/g)].flatMap((m) =>
      taillesPolice(m[0]),
    );
    expect(noms.length).toBeGreaterThan(1);
    expect(noms.filter((t) => t.px < 12)).toEqual([]);
  });

  it("la garde des tailles lit rem, px et em, dans `font-size` et dans `font`", () => {
    const px = (css: string) => taillesPolice(css).map((t) => t.px);
    expect(px(".a{font-size:.7rem}.b{font-size:11px}.c{font-size: .7em}")).toEqual([
      expect.closeTo(11.2),
      11,
      expect.closeTo(11.2),
    ]);
    expect(px(".a{font:800 11px/1.1 var(--font-sans)}.b{font:italic 700 .6em serif}")).toEqual([
      11,
      expect.closeTo(9.6),
    ]);
    expect(px(".a{font-size:clamp(10px,2vw,1rem)}.b{font-family:inherit}")).toEqual([10, 16]);
  });

  it("`sansOutreMer` : le panneau outre-mer disparaît de tous les usages, le reste de la carte est inchangé", () => {
    const OM = /outre-mer|Guadeloupe|Martinique|Guyane|La Réunion|Mayotte|Nouvelle-Calédonie/i;
    const fiches = [
      fiche("ana", "Ana", "69", "Lyon"),
      fiche("rea", "Réa", "974", "Saint-Denis"),
      fiche("noa", "Noa", "988", "Nouméa"),
    ];
    // `data-sans-colonne` : posé par le composant quand plus aucun bloc ne reste à côté du dessin (usage « regions »).
    const sansPanneau = (html: string) =>
      html
        .replace(/<div class="cfu-om">[\s\S]*?<\/ul><\/div>/, "")
        .replace(' data-sans-colonne=""', "");
    for (const props of [
      { usage: "regions", sansListes: true },
      { usage: "reference", sansListes: true },
      { usage: "presence", presence: [], sansListes: true },
      { usage: "collaborateurs", fiches, sansListes: true },
    ] as const) {
      const avec = renderToStaticMarkup(<CarteFranceUnique {...props} />);
      const sans = renderToStaticMarkup(<CarteFranceUnique {...props} sansOutreMer />);
      expect(avec, props.usage).toContain('aria-label="Outre-mer"');
      expect(sans.replace(/<style[\s\S]*?<\/style>/g, ""), props.usage).not.toMatch(OM);
      if (props.usage !== "collaborateurs")
        expect(sansPanneau(sans), props.usage).toBe(sansPanneau(avec));
    }
  });

  it("avant le zoom, les noms des régions sont masqués comme ceux des personnes ; le lien garde le nom lu", () => {
    expect(CSS_SCENE).toContain(
      ".cfu-scene:not([data-zoom-pret]) .cfu-calque .pt:is(.ly,[data-role=region]) .vl{display:none}",
    );
    expect(compte(regions, /data-role="region"/g)).toBe(13);
    expect(compte(regions, /class="dot souris" href="[^"]+" aria-label="[^"]+"/g)).toBe(13);
  });

  it("zone des gestes : la scène seule, jamais le panneau entier (ni pied ni listes)", () => {
    expect(regions).toMatch(/<div class="cfu-scene"[^>]*data-zone-zoom=""/);
    expect(compte(regions, /data-zone-zoom=""/g)).toBe(1);
  });

  it("`sansListes` : ni listes, ni pied, ni `data-pied` ; sans la propriété, rien ne change", () => {
    // Sept personnes d'une même ville : au-delà de la couronne, un « +7 » qui mène à la liste.
    const sept = Array.from({ length: 7 }, (_, i) => fiche(`p${i}`, `P${i}`, "38", "Voiron"));
    const rendre = (sansListes?: boolean) => {
      const o = sansListes ? { sansListes } : {};
      return [
        renderToStaticMarkup(<CarteFranceUnique usage="regions" {...o} />),
        renderToStaticMarkup(<CarteFranceUnique usage="reference" {...o} />),
        renderToStaticMarkup(
          <CarteFranceUnique usage="collaborateurs" fiches={sept} hrefListe="/fr/equipe" {...o} />,
        ),
      ];
    };
    // Carte de référence : la ville du siège n'est écrite qu'une fois, dans la légende « Siège ».
    const reference = rendre()[1]!;
    expect(reference).toMatch(/intervient dans toute la France, dont \d+ villes présentées ici/);
    expect(reference).not.toContain("siège à");
    expect(reference.split(SIEGE.ville)).toHaveLength(2);
    expect(reference).toContain(`${SIEGE.libelle} · ${SIEGE.ville}`);
    for (const html of rendre()) {
      expect(compte(html, /class="cfu-pied"/g)).toBe(1);
      expect(html).toMatch(/<figure[^>]*data-pied=""/);
      expect(html).toContain('aria-label="Régions"');
    }
    for (const html of rendre(true)) {
      expect(html).not.toContain('class="cfu-pied"');
      expect(html).not.toMatch(/<figure[^>]*data-pied/);
      expect(html).not.toContain('aria-label="Régions"');
      expect(html).not.toContain("Repères de la carte");
    }
    // Aucun lien « +N » mort : ancre locale avec les listes, page de l'équipe sans elles.
    expect(rendre()[2]).toContain('href="#equipe-ville-38-voiron"');
    expect(rendre(true)[2]).toContain('href="/fr/equipe#equipe-ville-38-voiron"');
    expect(rendre(true)[2]).not.toContain('href="#');
  });

  it("collaborateurs : un point par personne (à sa ville), plus aucun rond régional, pastilles et liens conservés", () => {
    const html = renderToStaticMarkup(
      <CarteFranceUnique
        usage="collaborateurs"
        fiches={[fiche("ana", "Ana", "38", "Voiron"), fiche("li", "Li", "974")]}
      />,
    );
    expect(compte(html, /data-repere="/g)).toBe(0); // aucun rond au centre d'une région
    expect(compte(html, /data-etat="present"/g)).toBe(1); // la région de la personne en métropole
    expect(compte(html, /data-region="[^"]+" data-etat="lien"/g)).toBe(14); // 12 régions + les deux personnes (outre-mer compris)
    expect(html).not.toContain("Déjà présent");
    expect(html).not.toContain("Place libre");
    expect(html).toContain('href="/fr/equipe/ana"');
    expect(html).toContain('href="/fr/equipe/li"'); // la personne d'outre-mer a elle aussi son point et son lien
    expect(html).toContain('href="/fr/equipe/li"'); // la personne d'outre-mer a elle aussi son point et son lien
    expect(compte(html, /data-point="/g)).toBe(2); // Ana et Li : un point chacune
  });
});

describe("CarteFranceUnique : propriétés génériques", () => {
  const base = {
    titre: "Carte de test",
    reperes: [
      { id: "a", x: 500, y: 400, libelle: "Lyon", href: "/fr/lyon" },
      { id: "b", x: 300, y: 300, libelle: "Nantes", forme: "carre" as const, couleur: "red" },
      { id: "c", x: 200, y: 500, libelle: "Brest", etat: "libre" as const },
    ],
  };

  it("repères : lien, forme, couleur, état ; équivalent texte accessible", () => {
    const html = renderToStaticMarkup(<CarteFranceUnique {...base} />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Carte de test"');
    expect(html).toContain('href="/fr/lyon"');
    expect(html).toContain("<rect");
    expect(html).toContain('fill="red"');
    expect(html).toContain('stroke-dasharray="6 5"');
    expect(html).toMatch(/<ul class="sr-only" aria-label="Repères de la carte">/);
    for (const v of ["Lyon", "Nantes", "Brest"]) expect(html).toContain(`>${v}</`);
  });

  it("« vous êtes ici », compteurs, légende et outre-mer sont optionnels et rendus tels quels", () => {
    const nu = renderToStaticMarkup(<CarteFranceUnique {...base} />);
    expect(nu).not.toContain("data-ici-epingle");
    expect(nu).not.toContain("<dl");
    expect(nu).not.toContain("Légende");
    expect(nu).not.toContain("Outre-mer");
    const html = renderToStaticMarkup(
      <CarteFranceUnique
        {...base}
        ici={{ x: 500, y: 400, etiquette: "Camille · vous êtes ici" }}
        compteurs={[{ libelle: "villes", valeur: 3 }]}
        legende={[{ libelle: "Vous êtes ici", ici: true }]}
        outreMer={[{ code: "974", nom: "La Réunion", silhouette: "M0 0L10 10", present: true }]}
        taille="petite"
        fond="transparent"
      />,
    );
    expect(html).toContain("data-ici-epingle");
    expect(html).toContain("Camille · vous êtes ici");
    expect(html).toContain("<dl");
    expect(html).toContain("<dt");
    expect(html).toContain('aria-label="Légende de la carte"');
    expect(html).toContain('aria-label="Outre-mer"');
    // Format de référence : la taille ne se choisit plus, le panneau suit la largeur disponible.
    expect(html).not.toContain("max-w-[22rem]");
    expect(html).toContain('data-fond="transparent"');
  });

  it("décoratif : aria-hidden, aucun équivalent texte ajouté", () => {
    const html = renderToStaticMarkup(<CarteFranceUnique {...base} decoratif />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("sr-only");
    expect(html).not.toContain('role="img"');
  });

  it("deux cartes sur une même page : identifiants de motif distincts", () => {
    const html = renderToStaticMarkup(
      <>
        <CarteFranceUnique {...base} />
        <CarteFranceUnique {...base} />
      </>,
    );
    const ids = Array.from(html.matchAll(/<pattern id="([^"]+)"/g)).map((m) => m[1]);
    expect(ids).toHaveLength(8);
    expect(new Set(ids).size).toBe(8);
    for (const id of ids) expect(html).toContain(`url(#${id})`);
  });
});
