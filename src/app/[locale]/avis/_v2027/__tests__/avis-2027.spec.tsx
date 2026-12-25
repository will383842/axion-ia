/**
 * Avis v2027 : clés éteintes, seuls les avis publiés sont rendus, aucune note inventée, charte mot pour mot,
 * pages à jeton sans fuite (pas de lien sortant, pas de JSON-LD, pas de fil), valeurs interdites, aucun JavaScript client.
 */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import {
  sansCommentaires,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { REFONTE } from "@/lib/refonte/pages";
import type { PublicReview } from "@/server/reviews/queries";

vi.mock("@/components/reviews/ReviewQrCta", () => ({ ReviewQrCta: () => <div data-qr /> }));
vi.mock("@/components/reviews/ReviewFilters", () => ({
  ReviewFilters: () => <form data-filtres />,
}));

import { CorpsCharte2027 } from "../CorpsCharte";
import { CorpsEtatJeton2027 } from "../CorpsDonner";
import { CorpsFacette2027 } from "../CorpsFacette";
import { CorpsFiche2027 } from "../CorpsFiche";
import { CorpsHub2027 } from "../CorpsHub";
import { CorpsHubVide2027 } from "../CorpsHubVide";
import { CorpsJeton2027 } from "../CorpsJeton";
import { REGLES } from "../contenu-2027";
import { GrilleAvisFamille } from "../famille";
import type { EtatInvitation } from "@/server/reviews/invitation-lecture";
import { RUBRIQUES } from "@/lib/reviews/charte-rubriques";
import { couper, META_PAGE_A_JETON } from "../meta-2027";

const DOSSIER = resolve(__dirname, "..");
const PAGES = resolve(DOSSIER, "..");

const avis = (i: number, extra: Partial<PublicReview> = {}): PublicReview =>
  ({
    id: `r${i}`,
    slug: `avis-${i}`,
    rating: 4,
    title: `Titre ${i}`,
    comment: `Commentaire de l’avis numéro ${i}, assez long pour être un vrai retour d’expérience.`,
    authorFirstName: "Sami",
    authorLastInitial: "M.",
    companyName: null,
    clientSector: null,
    cityName: null,
    citySlug: null,
    departmentCode: null,
    origine: i % 2 ? "invitation" : "formulaire",
    entrepriseAffichee: false,
    dateExperience: new Date("2026-10-01T12:00:00Z"),
    publishedAt: new Date("2026-11-02T12:00:00Z"),
    photoUrl: null,
    photoAlt: null,
    replyBody: i === 1 ? "Merci pour votre retour." : null,
    repliedAt: null,
    offre: "audit",
    ...extra,
  }) as unknown as PublicReview;

const trois = [avis(1), avis(2), avis(3)];
const hub = (agg: unknown = null, liste = trois) =>
  renderToStaticMarkup(
    <CorpsHub2027
      avis={liste}
      total={liste.length}
      totalPublies={liste.length}
      page={1}
      pages={1}
      agg={agg as never}
      services={[{ key: "audit", count: 3 }]}
      secteurs={[]}
      villes={[]}
      departements={[]}
      filtres={{}}
    />,
  );

describe("interrupteurs", () => {
  it("toutes les clés avis sont allumées (autorisation de Will, lots 1 et 2)", () => {
    const cles = Object.keys(REFONTE.pages).filter((k) => k.startsWith("avis"));
    expect(cles.sort()).toEqual(
      [
        "avis",
        "avis-charte",
        "avis-collaborateur",
        "avis-deposer",
        "avis-donner",
        "avis-facette",
        "avis-fiche",
      ].sort(),
    );
    for (const k of cles) expect((REFONTE.pages as Record<string, string>)[k]).toBe("nouvelle");
  });
});

describe("hub", () => {
  it("un seul H1, un seul bouton de dépôt principal, le JSON-LD de la FAQ suit le texte", () => {
    const html = hub();
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('href="/fr/avis/deposer"');
    expect(html).toContain("FAQPage");
    expect(html).not.toContain("partout en France");
  });
  it("rend seulement les avis fournis (publiés) et aucun gabarit", () => {
    const html = hub();
    expect(html.match(/<article class="av-carte"/g)).toHaveLength(3);
    expect(html).not.toMatch(/\{(Prénom|note|date)/);
    expect(html).toContain("Expérience vérifiée");
  });
  it("aucune note moyenne tant que l'agrégat est absent (moins de 5 avis)", () => {
    expect(hub()).not.toContain("AggregateRating");
  });
  it("la note moyenne n'apparaît qu'avec un agrégat (5 avis et plus)", () => {
    const html = hub({ ratingValue: 4.2, reviewCount: 5, bestRating: 5 });
    expect(html).toContain("AggregateRating");
  });
  it("la réponse d'Axion-IA.com est repliée", () => {
    expect(hub()).toMatch(/<details class="av-rep"><summary>Réponse d’Axion-IA\.com/);
  });
});

describe("textes lisibles au téléphone (23/12)", () => {
  it("les quatre règles gardent leur phrase d'explication à toutes les largeurs", () => {
    for (const html of [
      hub(),
      renderToStaticMarkup(<CorpsHubVide2027 />),
      renderToStaticMarkup(<CorpsCharte2027 />),
    ])
      for (const r of REGLES) expect(html).toContain(`<b>${r.t}</b><span>${r.d}</span>`);
  });
  it("la règle d'ordre dit « mis en avant pour sa note », jamais « aucun avis mis en avant » tout court", () => {
    for (const html of [hub(), renderToStaticMarkup(<CorpsHubVide2027 />)]) {
      expect(html).toContain("aucun avis mis en avant pour sa note.");
      expect(html).not.toMatch(/aucun avis (?:n’est )?mis en avant(?! pour sa note)/i);
    }
  });
  it("texte long et texte court d'une facette sont séparés par une espace", () => {
    // Le hub n'a plus de version courte : la phrase sous le H1 est la même partout (norme N12).
    expect(hub()).not.toMatch(/class="[^"]*av-tel-seul/);
    const facette = renderToStaticMarkup(
      <CorpsFacette2027
        etiquette="Avis"
        titre={{ avant: "Avis à ", accent: "Lyon" }}
        intro="Phrase longue."
        nom="Lyon"
        chemin="/avis/ville/lyon"
        avis={trois}
        total={3}
      />,
    );
    expect(facette).toContain('Phrase longue.</span> <span class="avm-tel">');
  });
});

describe("facette et fiche", () => {
  it("facette : chronologique, sans note moyenne, un H1", () => {
    const html = renderToStaticMarkup(
      <CorpsFacette2027
        etiquette="Avis par ville"
        titre={{ avant: "Avis clients à ", accent: "Lyon" }}
        intro="x"
        nom="Lyon"
        chemin="/avis/ville/lyon"
        avis={trois}
        total={3}
      />,
    );
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).not.toContain("AggregateRating");
    expect(html).toContain("CollectionPage");
    // La liste est plafonnée à 48 avis : le lien n'annonce pas de nombre.
    expect(html).toMatch(/href="#av-liste">Lire les avis<\/a>/);
    // Famille « avis et presse » (22/12) : clé et feuilles propres, les trois liens de maillage, un seul bouton plein.
    expect(html).toContain('data-page="avis-facette"');
    for (const lien of ["/fr/avis", "/fr/avis/charte", "/fr/avis/deposer"])
      expect(html).toContain(`href="${lien}"`);
    expect(html.match(/class="p27-btn(?: plausible-event-[^"]*)?"/g)).toHaveLength(1);
    expect(html.match(/<article class="avm-carte/g)).toHaveLength(3);
  });
  it("facette : une scène par genre, jamais la scène de nuit du socle (une maison)", () => {
    const rendu = (genre: "ville" | "departement" | "secteur" | "service") =>
      renderToStaticMarkup(
        <CorpsFacette2027
          genre={genre}
          repere="38"
          etiquette="Avis"
          titre={{ avant: "Avis clients du ", accent: "département 38" }}
          intro="x"
          nom="Département 38"
          chemin="/avis/departement/38"
          avis={trois}
          total={3}
        />,
      );
    const scenes = (["ville", "departement", "secteur", "service"] as const).map((g) => {
      const html = rendu(g);
      expect(html).toContain(`avq-hero--${g}`);
      expect(html).not.toContain('class="p27-nuit');
      return html.slice(html.indexOf('<svg class="avq-svg"'), html.indexOf("</svg>"));
    });
    expect(new Set(scenes).size).toBe(4);
  });
  it("fiche : Review en JSON-LD, texte complet, jamais de note moyenne", () => {
    const html = renderToStaticMarkup(
      <CorpsFiche2027
        r={avis(1)}
        slug="avis-1"
        ville={null}
        contexte={null}
        facettes={[]}
        similaires={[avis(2), avis(3)]}
      />,
    );
    expect(html).toContain('"@type":"Review"');
    expect(html).toContain("Commentaire de l’avis numéro 1");
    expect(html).not.toContain("AggregateRating");
    expect(html).toContain("Merci pour votre retour.");
    expect(html).toContain('data-page="avis-fiche"');
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).not.toContain('class="p27-nuit');
    // La note affichée en grand est celle de CET avis (4), jamais une moyenne.
    expect(html).toMatch(/class="avf-note-n"><b>4<\/b>/);
  });
  it("fiche : la prestation prend son article et garde « IA » en majuscules dans la phrase d'appui", () => {
    const html = renderToStaticMarkup(
      <CorpsFiche2027
        r={avis(1, { offre: "journee_ia" })}
        slug="avis-1"
        ville={null}
        contexte={null}
        facettes={[]}
        similaires={[]}
      />,
    );
    expect(html).toContain(" pour la Journée IA");
    expect(html).not.toContain("journée ia");
  });
});

describe("charte", () => {
  it("charte : les dix rubriques, mot pour mot, dans le HTML", () => {
    expect(RUBRIQUES).toHaveLength(10);
    const html = renderToStaticMarkup(<CorpsCharte2027 />).replace(/&#x27;/g, "'");
    for (const r of RUBRIQUES) {
      expect(html).toContain(r.titre);
      for (const p of r.corps) expect(html.replace(/&amp;/g, "&")).toContain(p);
    }
  });
});

describe("pages à jeton : aucune fuite", () => {
  const pages = [
    renderToStaticMarkup(
      <CorpsJeton2027
        etiquette="Avis clients"
        titre={{ avant: "Donnez votre ", accent: "avis" }}
        intro="x"
      >
        <form data-formulaire />
      </CorpsJeton2027>,
    ),
    renderToStaticMarkup(
      <CorpsEtatJeton2027
        etiquette="Avis clients"
        etat="expiree"
        titre="Lien expiré"
        texte="Ce lien n'est plus valable."
        merci={false}
      />,
    ),
  ];
  it("aucun JSON-LD, aucun fil d'Ariane, aucun lien sortant", () => {
    for (const html of pages) {
      expect(html).not.toContain("application/ld+json");
      expect(html).not.toContain("Fil d");
      expect(html).not.toMatch(/href="https?:/);
    }
  });
  it("métadonnées : noindex, nofollow et aucun Referer", () => {
    const m = META_PAGE_A_JETON("t");
    expect(m.referrer).toBe("no-referrer");
    expect(m.robots).toMatchObject({ index: false, follow: false });
  });
  it("les pages à jeton posent ces métadonnées si la clé est ouverte", () => {
    for (const f of ["donner/[id]/[jeton]/page.tsx", "collaborateur/[id]/[jeton]/page.tsx"]) {
      const src = readFileSync(resolve(PAGES, f), "utf8");
      expect(src).toContain("META_PAGE_A_JETON");
    }
  });
});

describe("états d'une invitation", () => {
  const etat = (e: EtatInvitation, merci = false) =>
    renderToStaticMarkup(
      <CorpsEtatJeton2027 etiquette="Avis" etat={e} titre="t" texte="x" merci={merci} />,
    );
  it.each(["invalide", "expiree"] as const)("%s : lien coupé et bouton vers le contact", (e) => {
    const html = etat(e);
    expect(html).toContain('class="avj-t-maillon"');
    expect(html).toMatch(/<a class="p27-btn" href="\/fr\/contact">Nous écrire<\/a>/);
  });
  it("utilisée : coche verte, jamais le lien coupé, aucun bouton de contact", () => {
    for (const html of [etat("utilisee"), etat("utilisee", true)]) {
      expect(html).toContain('class="avj-t-coche avj-t-coche--gros"');
      expect(html).not.toContain('class="avj-t-maillon"');
      expect(html).not.toContain("/fr/contact");
    }
  });
  it.each(["revoquee", "indisponible"] as const)("%s : lien coupé, aucun bouton", (e) => {
    const html = etat(e);
    expect(html).toContain('class="avj-t-maillon"');
    expect(html).not.toContain("<a ");
  });
});

describe("grille d'avis : aucun trou à trois colonnes", () => {
  it.each([3, 4, 5, 6, 7, 8, 9, 10])("%i avis", (n) => {
    const html = renderToStaticMarkup(
      <GrilleAvisFamille avis={Array.from({ length: n }, (_, i) => avis(i))} une />,
    );
    const cases =
      n +
      (html.includes("avm-grille--une") ? 1 : 0) +
      (html.includes("avm-grille--pleine") ? 1 : 0);
    expect(cases % 3).toBe(0);
  });
});

describe("hub : lieux et règles en images", () => {
  it("une carte à pictogramme par façon de chercher, seulement si elle a des avis", () => {
    const rendu = (departements: { key: string; count: number }[]) =>
      renderToStaticMarkup(
        <CorpsHub2027
          avis={trois}
          total={3}
          totalPublies={3}
          page={1}
          pages={1}
          agg={null}
          services={[]}
          secteurs={[{ key: "artisanat_services", count: 4 }]}
          villes={[{ key: "lyon", count: 3 }]}
          departements={departements}
          filtres={{}}
        />,
      );
    expect(rendu([{ key: "69", count: 3 }]).match(/class="av-lieu"/g)).toHaveLength(3);
    const html = rendu([]);
    expect(html.match(/class="av-lieu"/g)).toHaveLength(2);
    expect(html).not.toContain("Par département");
    expect(html).toContain('href="/fr/avis/secteur/artisanat_services"');
  });
  it("quatre règles avec pictogramme, et une seule réponse à « qui relit ? »", () => {
    for (const html of [hub(), renderToStaticMarkup(<CorpsHubVide2027 />)]) {
      const bloc = html.slice(html.indexOf('class="avm-regles'));
      expect(bloc.slice(0, bloc.indexOf("</ul>")).match(/<svg /g)).toHaveLength(4);
      expect(html).not.toMatch(/fondateur/i);
    }
  });
  it("la charte montre les quatre règles comme le hub, avec la feuille qui les met en forme", () => {
    const html = renderToStaticMarkup(<CorpsCharte2027 />);
    const bloc = html.slice(html.indexOf('class="avm-regles avm-regles--4"'));
    expect(bloc.slice(0, bloc.indexOf("</ul>")).match(/<svg /g)).toHaveLength(4);
    expect(html).toContain("/refonte/pages/avis-famille.css");
    expect(html).not.toContain("av-tuiles");
  });
  it("le badge « Expérience vérifiée » a les mêmes couleurs partout", () => {
    const couleurs = (f: string, c: string) => {
      const css = readFileSync(
        resolve(DOSSIER, `../../../../../public/refonte/pages/${f}.css`),
        "utf8",
      );
      const regle = css.slice(css.indexOf(`.p27 .${c} {`));
      return [
        ...regle.slice(0, regle.indexOf("}")).matchAll(/(?:^|\s)(?:background|color): [^;]+;/g),
      ].map((m) => m[0].trim());
    };
    expect(couleurs("avis", "av-badge")).toHaveLength(2);
    expect(couleurs("avis", "av-badge")).toEqual(couleurs("avis-famille", "avm-badge"));
  });
});

describe("garde-fous", () => {
  // Le corps de « déposer » vit dans le `_v2027/` de sa propre route (il porte le formulaire client).
  const DOSSIER_DEPOSER = resolve(PAGES, "deposer/_v2027");
  const sources = [DOSSIER, DOSSIER_DEPOSER].flatMap((d) =>
    readdirSync(d)
      .filter((f) => /\.(tsx?|ts)$/.test(f))
      .map((f) => ({ f, src: readFileSync(resolve(d, f), "utf8") })),
  );

  it("aucun JavaScript client dans les composants de la version 2027", () => {
    for (const { f, src } of sources) expect(src, f).not.toMatch(/["']use client["']/);
  });
  it("aucune valeur interdite (le mot « cadeau » reste dans la charte : « ni cadeau », mot pour mot)", () => {
    for (const { f, src } of sources) {
      const texte = sansCommentaires(src);
      const trouves = trouverInterdits(texte).filter((x) => !/cadeau/i.test(String(x)));
      expect(trouves, f).toEqual([]);
      expect(texte, f).not.toMatch(/qualiopi|certifi/i);
    }
  });
  it("jamais « Axion-IA » seul dans un texte affiché", () => {
    for (const { f, src } of sources) {
      expect(sansCommentaires(src).replace(/Axion-IA\.com/g, ""), f).not.toMatch(
        /Axion-IA(?![\w-])/,
      );
    }
  });
  it("les pages actuelles gardent leurs routes : chaque page porte son interrupteur", () => {
    const attendu: Record<string, string> = {
      "page.tsx": "avis",
      "[slug]/page.tsx": "avis-fiche",
      "charte/page.tsx": "avis-charte",
      "deposer/page.tsx": "avis-deposer",
      "donner/[id]/[jeton]/page.tsx": "avis-donner",
      "collaborateur/[id]/[jeton]/page.tsx": "avis-collaborateur",
      "service/[service]/page.tsx": "avis-facette",
      "ville/[ville]/page.tsx": "avis-facette",
      "secteur/[secteur]/page.tsx": "avis-facette",
      "departement/[code]/page.tsx": "avis-facette",
    };
    for (const [f, cle] of Object.entries(attendu)) {
      expect(readFileSync(resolve(PAGES, f), "utf8"), f).toContain(`pageNouvelle("${cle}"`);
    }
  });
  it("les feuilles de style existent et ne contiennent ni hex ni rgba", () => {
    for (const f of ["avis", "avis-famille", "avis-facette", "avis-fiche", "avis-jeton"]) {
      const css = readFileSync(
        resolve(DOSSIER, `../../../../../public/refonte/pages/${f}.css`),
        "utf8",
      );
      expect(css, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css, f).not.toMatch(/rgba?\(/);
    }
  });
  it("pages à jeton : aucune image ni feuille venue d'ailleurs, la clé suit le public", () => {
    const client = renderToStaticMarkup(
      <CorpsJeton2027 etiquette="Avis clients" titre="t" intro="x">
        <form />
      </CorpsJeton2027>,
    );
    const collaborateur = renderToStaticMarkup(
      <CorpsJeton2027 genre="collaborateur" etiquette="Avis" titre="t" intro="x">
        <form />
      </CorpsJeton2027>,
    );
    expect(client).toContain('data-page="avis-donner"');
    expect(collaborateur).toContain('data-page="avis-collaborateur"');
    for (const html of [client, collaborateur]) {
      expect(html).not.toMatch(/<img|<a /);
      expect(html.match(/<h1/g)).toHaveLength(1);
    }
  });
});

describe("couper : titres et descriptions trop longs", () => {
  it.each(["l’IA", "l'IA", "BTP", "PME"])("garde un sigle final (%s)", (sigle) => {
    const debut = `Un retour utile sur ${sigle}`;
    expect(couper(`${debut} supplémentaire`, debut.length + 3)).toBe(`${debut}…`);
  });
  it.each(["de", "à", "et", "la", "une", "de la", ", et"])(
    "retire un mot-outil final (%s)",
    (fin) => {
      const debut = `Un retour utile ${fin}`;
      expect(couper(`${debut} supplémentaire`, debut.length + 3)).toBe("Un retour utile…");
    },
  );
  it("retire la ponctuation finale, même longue", () => {
    const debut = `Un avis${".".repeat(60)}`;
    expect(couper(`Un long retour utile, supplémentaire`, 24)).toBe("Un long retour utile…");
    expect(couper(`${debut}x supplémentaire`, debut.length + 4)).toBe(`${debut}x…`);
  });
});

it("hub : une ville absente des avis affichés garde ses accents", () => {
  const html = renderToStaticMarkup(
    <CorpsHub2027
      avis={trois}
      total={3}
      totalPublies={3}
      page={1}
      pages={1}
      agg={null}
      services={[]}
      secteurs={[]}
      villes={[
        { key: "saint-etienne", count: 3 },
        { key: "commune-inconnue", count: 3 },
      ]}
      departements={[]}
      filtres={{}}
    />,
  );
  expect(html).toContain("Saint-Étienne <span>3</span>");
  expect(html).toContain("Commune Inconnue <span>3</span>");
});
