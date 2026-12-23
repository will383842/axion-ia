// Carte des personnes sur les pages vitrines (CARTE-1) : un point par personne, à sa ville, avec sa petite fiche.
// Fiches FICTIVES : aucun nom réel, aucune photo réelle.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import type { FichePublique } from "@/lib/equipe";
import { HAUTEUR_CARTE, LARGEUR_CARTE } from "@/lib/equipe";
import { projeter } from "@/lib/equipe/geo";
import { REGIONS } from "@/content/regions";
import { SIEGE } from "@/lib/equipe/siege";
import { preparerCarte } from "@/components/equipe/carte-donnees";
import { CarteHub } from "@/components/equipe/hub-maquette/CarteHub";
import { CarteFranceUnique } from "../CarteFranceUnique";

const fiche = (
  slug: string,
  nom: string,
  departement: string,
  extra: Partial<FichePublique> = {},
) =>
  ({
    slug,
    nom,
    initiales: nom.slice(0, 1),
    categorie: "apporteur",
    accord: "f",
    fonction: "",
    reponseQui: "",
    estDirigeantPrincipal: false,
    afficherSurCarte: true,
    departement,
    ...extra,
  }) as FichePublique;

const photo = {
  src: "/equipe/photo/zoe.jpg",
  largeur: 800,
  hauteur: 1000,
  alt: "",
  consentementLe: "2026-01-01",
  variantes: {
    webp: "/equipe/photo/zoe-640.webp 640w",
    avif: "/equipe/photo/zoe-640.avif 640w",
    carre256: "/equipe/photo/zoe-256.webp",
    carre256Avif: "/equipe/photo/zoe-256.avif",
  },
};

const rendre = (fiches: FichePublique[], miniFiches = true) =>
  renderToStaticMarkup(
    <CarteFranceUnique usage="collaborateurs" fiches={fiches} miniFiches={miniFiches} />,
  );
const compte = (h: string, re: RegExp) => (h.match(re) ?? []).length;

describe("carte des personnes (usage « collaborateurs »)", () => {
  const ana = fiche("ana", "Ana", "29", { ville: "Brest" });
  const zoe = fiche("zoe", "Zoé", "59", { photo, ville: "Lille", ligneCarte: "Aide les équipes" });
  const html = rendre([ana, zoe]);

  it("la personne est à sa ville (même calcul que le hub), jamais au centre de sa région", () => {
    const d = preparerCarte([ana], [], { avecDirigeant: false });
    const a = d.amas[0]!;
    const attendu = `left:${((a.centre.x / LARGEUR_CARTE) * 100).toFixed(2)}%;top:${((a.centre.y / HAUTEUR_CARTE) * 100).toFixed(2)}%`;
    expect(html).toContain(attendu);
    const bretagne = REGIONS.find((r) => r.departements.includes("29"))!;
    const centre = projeter(bretagne.geo.lat, bretagne.geo.lon)!;
    const centreRegion = `left:${((centre.x / LARGEUR_CARTE) * 100).toFixed(2)}%;top:${((centre.y / HAUTEUR_CARTE) * 100).toFixed(2)}%`;
    expect(html).not.toContain(centreRegion);
    expect(html).not.toContain("data-repere=");
  });

  it("lien vers sa page, au clic et dans la petite fiche", () => {
    expect(html).toContain('<a class="dot souris c-rel"');
    expect(html).toContain('href="/fr/equipe/ana"');
    expect(html).toContain('<a class="voir" href="/fr/equipe/zoe">Voir la page de Zoé');
  });

  it("petite fiche : photo ronde (ou avatar), nom, rôle « Collaboratrice », ville", () => {
    expect(html).toMatch(/id="[^"]*-mf-zoe"/);
    expect(html).toContain('<img src="/equipe/photo/zoe-256.webp" width="256" height="256"');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain("<span>Collaboratrice</span>");
    expect(html).toContain('<span class="fi-v">Lille</span>');
    expect(html).toContain("Aide les équipes");
    // Ana n'a pas de photo : avatar (silhouette) dessiné dans la fiche, sans sprite.
    expect(html).toContain('class="sil"');
    expect(html).not.toContain("<use");
  });

  it("jamais le mot « apporteur », ni dans le titre, ni dans un aria-label, ni dans la légende", () => {
    expect(html.toLowerCase()).not.toContain("apporteur");
    expect(html).toContain(
      'aria-label="Carte de France : l&#x27;équipe d&#x27;Axion-IA.com intervient dans toute la France"',
    );
  });

  it("le siège a son point, sa petite fiche (responsable, « Siège · Grenoble », lien) et un symbole plein en légende", () => {
    expect(html).toContain("data-siege");
    expect(html).toContain(`<span class="fi-v">${SIEGE.libelle} · ${SIEGE.ville}</span>`);
    expect(html).toContain(`Voir la page de ${SIEGE.responsable.nom}`);
    expect(html).toContain(`href="/fr/equipe/${SIEGE.responsable.slug}"`);
    expect(html).toMatch(/aria-label="Légende de la carte"[\s\S]*Siège · Grenoble/);
  });

  it("interrupteur éteint : les points restent des liens, aucune petite fiche", () => {
    const sans = rendre([ana, zoe], false);
    expect(sans).not.toContain('class="fiche');
    expect(sans).toContain('href="/fr/equipe/ana"');
  });

  it("deux personnes au même endroit : une couronne, deux points, deux fiches", () => {
    const l1 = fiche("lou", "Lou", "38");
    const l2 = fiche("max", "Max", "38", { accord: "m" });
    const h = rendre([l1, l2]);
    expect(compte(h, /data-point="/g)).toBe(2);
    expect(compte(h, /class="couronne"/g)).toBe(1);
    expect(compte(h, /class="fiche /g)).toBe(2 + 1); // + celle du siège
    expect(h).toContain("<span>Collaborateur</span>");
  });

  it("outre-mer : le point est dans l'encart de son territoire", () => {
    const h = rendre([fiche("lia", "Lia", "974")]);
    expect(h).toMatch(/data-code="974"|La Réunion/);
    expect(compte(h, /data-point="lia"/g)).toBe(1);
  });

  it("aucune fiche : pas d'erreur, et le siège reste dessiné", () => {
    expect(() => rendre([])).not.toThrow();
    expect(rendre([])).toContain("data-siege");
  });

  it("deux cartes sur une page : identifiants de fiche distincts, feuille rendue une seule fois (même href)", () => {
    const deux = renderToStaticMarkup(
      <>
        <CarteFranceUnique usage="collaborateurs" fiches={[zoe]} miniFiches />
        <CarteFranceUnique usage="collaborateurs" fiches={[zoe]} miniFiches />
      </>,
    );
    const ids = Array.from(deux.matchAll(/id="([^"]*-mf-zoe)"/g)).map((m) => m[1]);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    expect(compte(deux, /href="carte-personnes-v2"/g)).toBeGreaterThanOrEqual(1);
  });

  it("aucun JavaScript client, aucune couleur écrite en hexadécimal dans la feuille", () => {
    expect(html).not.toContain("<script");
    const css = /<style[^>]*>([\s\S]*?)<\/style>/.exec(html)?.[1] ?? "";
    expect(css.length).toBeGreaterThan(500);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b(?![-\w])/);
  });
});

describe("jamais le nombre de personnes ni de rôles de l'équipe", () => {
  const formatrice = fiche("noa", "Noa", "33", { ville: "Bordeaux", categorie: "developpeur" });
  const ouverte = fiche("sam", "Sam", "31", {
    ville: "Toulouse",
    roleOuvert: {
      slug: "role-fictif",
      libelle: "Rôle fictif",
      libellePluriel: "Fonctions fictives",
      jeton: "ochre",
      forme: "rond",
    },
  });
  const EQUIPES: ReadonlyArray<[string, FichePublique[]]> = [
    ["aucune personne", []],
    ["une personne", [fiche("ana", "Ana", "29", { ville: "Brest" })]],
    [
      "plusieurs personnes, plusieurs rôles",
      [
        fiche("ana", "Ana", "29", { ville: "Brest" }),
        fiche("zoe", "Zoé", "59", { ville: "Lille" }),
        formatrice,
        ouverte,
      ],
    ],
  ];

  it.each(EQUIPES)("%s : ni dans le texte, ni dans les aria-label", (_nom, equipe) => {
    const boite = document.createElement("div");
    boite.innerHTML = rendre(equipe);
    boite.querySelectorAll("style").forEach((s) => s.remove());
    const lus = [...boite.querySelectorAll("[aria-label], [title]")].flatMap((e) => [
      e.getAttribute("aria-label") ?? "",
      e.getAttribute("title") ?? "",
    ]);
    for (const texte of [boite.textContent ?? "", ...lus])
      expect(texte).not.toMatch(/\d+\s*(?:personne|rôle|collaborat)/i);
    // Le nombre et son libellé étaient dans deux balises (`dt`, `dd`) : aucun compteur, aucune boîte vide.
    expect(boite.querySelector("dl, dt, dd, .cfu-tete")).toBeNull();
    // La légende nomme les rôles, sans effectif entre parenthèses.
    const legende = boite.querySelector('[aria-label="Légende de la carte"]')?.textContent ?? "";
    expect(legende).toContain(SIEGE.libelle);
    expect(legende).not.toMatch(/\d/);
    if (equipe.includes(ouverte)) expect(legende).toContain("Fonctions fictives");
  });
});

describe("classes et ancres", () => {
  it("`cpers` et `cpers-om` sont des mots entiers de classe, fond par défaut ou transparent", () => {
    const f = [fiche("ana", "Ana", "29", { ville: "Brest" })];
    for (const fond of ["panneau", "transparent"] as const) {
      const h = renderToStaticMarkup(
        <CarteFranceUnique usage="collaborateurs" fiches={f} fond={fond} miniFiches />,
      );
      expect(h).toMatch(/<figure class="(?:[^"]* )?cpers(?: [^"]*)?"/);
      expect(h).toMatch(/<ul class="(?:[^"]* )?cpers-om(?: [^"]*)?"/);
    }
  });

  it("le lien « +N » d'un amas trop grand vise une ancre présente dans la page", () => {
    const beaucoup = Array.from({ length: 12 }, (_, i) =>
      fiche(`p${i}`, `P${i}`, "38", { ville: "Grenoble" }),
    );
    const h = rendre(beaucoup);
    const cibles = Array.from(h.matchAll(/href="#(equipe-[^"]+)"/g)).map((m) => m[1]!);
    expect(cibles.length).toBeGreaterThan(0);
    for (const c of cibles) expect(h).toContain(`id="${c}"`);
  });
});

describe("ItemList du hub : jamais une page provisoire", () => {
  it("la carte n'émet qu'un ItemList, sans la page provisoire", () => {
    const f = [
      fiche("ana", "Ana", "29", { ville: "Brest" }),
      fiche("pro", "Pia", "38", { provisoire: true }),
    ];
    const h = renderToStaticMarkup(<CarteHub fiches={f} miniFiches />);
    expect(compte(h, /"@type":"ItemList"/g)).toBe(1);
    const liste = /"@type":"ItemList"[\s\S]*?<\/script>/.exec(h)![0];
    expect(liste).toContain("/fr/equipe/ana");
    expect(liste).not.toContain("/fr/equipe/pro");
    // …mais la page provisoire a son point, sa fiche et son lien.
    expect(h).toContain('data-point="pro"');
    expect(h).toContain('href="/fr/equipe/pro"');
  });

  it("une fiche de page provisoire a un avatar et un lien vers sa page, sur les cartes des pages vitrines", () => {
    const h = rendre([fiche("pro", "Pia", "38", { provisoire: true, accord: "n" })]);
    expect(h).toMatch(/id="[^"]*-mf-pro"/);
    expect(h).toContain('class="sil"');
    expect(h).toContain("Voir la page de Pia");
  });
});

describe("CarteHub : le siège ouvre une petite fiche", () => {
  it("point du siège : fiche au survol, lien vers son responsable, légende au symbole plein", () => {
    const h = renderToStaticMarkup(
      <CarteHub
        fiches={[fiche("ana", "Ana", "29", { ville: "Brest" })]}
        miniFiches
        jsonLd={false}
      />,
    );
    expect(h).toMatch(/data-siege[\s\S]*?class="fiche/);
    expect(h).toContain(`Voir la page de ${SIEGE.responsable.nom}`);
    expect(h).toMatch(/class="siege-m"[^>]*><svg class="mk"/);
    expect(h).not.toMatch(/class="siege-m"[^>]*\/>/);
  });
});
