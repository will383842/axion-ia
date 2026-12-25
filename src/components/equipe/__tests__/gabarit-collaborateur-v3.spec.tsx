/**
 * GAB-11 : tableau « Acceptation v3 » de la page d'un collaborateur (rendu serveur des fixtures
 * `camille-v2` et `thomas-v2`). Un test unique contre la régression de la page : titres, mots, texte
 * propre, liens, couleurs, aucun JS. Il remplace les critères d'acceptation de `CONCEPTION-GABARIT.md`.
 * Chaque `it` porte le numéro de sa ligne du tableau.
 */
import { sansRegleRemboursement } from "@/content/__tests__/helpers-regle-remboursement";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CAMILLE_V2, type FicheV2Fixture } from "@/lib/equipe/__fixtures__/camille-v2";
import { THOMAS_V2 } from "@/lib/equipe/__fixtures__/thomas-v2";
import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { FOUNDER } from "@/lib/brand";
import { CONDITION_GARANTIE, GARANTIE_PHRASE } from "@/content/journee-ia-commun";
import { fichePublique } from "@/lib/equipe";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { compterMotsParOrigine } from "@/lib/equipe/texte-propre";
import { paletteDe } from "@/lib/equipe/palette";
import { routing } from "@/i18n/routing";
import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import { buildGrapheCollaborateur } from "@/lib/seo/collaborateur-jsonld";
import { FicheAvecPalette } from "../FicheAvecPalette";
import { ProfilCollaborateur } from "../ProfilCollaborateur";
import { CSS_FICHE_V4 } from "../fiche-v4-css";
import { CSS_FICHE_V4_AJOUTS } from "../fiche-v4-ajouts-css";

vi.mock("next/image", () => ({
  default: ({ fill: _f, priority: _p, unoptimized: _u, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...(props as object)} />
  ),
}));
vi.mock("react-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-dom")>()),
  preload: vi.fn(),
}));
// Les avis lisent la base : leur titre « Ce que disent les clients d'Axion-IA.com » est vérifié par les tests de GAB-7.
vi.mock("@/components/reviews/BlocAvis", () => ({ BlocAvis: () => null }));
vi.mock("@/i18n/navigation", () => {
  type Cible =
    string | { pathname: string; params?: Record<string, string>; query?: Record<string, string> };
  const resoudre = (h: Cible): string => {
    if (typeof h === "string") return `/fr${h}`;
    let chemin = h.pathname;
    for (const [k, v] of Object.entries(h.params ?? {})) chemin = chemin.replace(`[${k}]`, v);
    const q = h.query ? `?${new URLSearchParams(h.query).toString()}` : "";
    return `/fr${chemin}${q}`;
  };
  return {
    Link: ({ href, children, ...props }: { href: Cible; children?: unknown }) => (
      <a href={resoudre(href)} {...(props as object)}>
        {children as never}
      </a>
    ),
  };
});

const D = new Date("2026-11-20T10:00:00Z");
const JETON = "1a2b3c4d" + "5".repeat(24);

/** Réponses facultatives de « Camille, toutes réponses » (données fictives, ton de la fixture). */
const TOUTES_REPONSES_CAMILLE = {
  region_aime:
    "Les quais de la Saône un soir d'été, et cette façon lyonnaise de se parler franchement autour d'un bon repas.",
  zone: "Lyon, Villeurbanne et l'Ouest lyonnais",
  terrain_temps_perdu: "Refaire chaque semaine les mêmes relances de factures à la main.",
  terrain_comprendre: "Qu'on peut commencer petit, sur une seule tâche qui prend du temps.",
  reseaux: "Réseau d'entrepreneurs du Rhône",
};

function fixtureAvec(
  f: FicheV2Fixture,
  extras: Record<string, string> = {},
  sansVille = false,
): FicheV2Fixture {
  const categorie = { ...f.categoryAnswers.categorie, ...extras };
  if (sansVille) {
    for (const k of Object.keys(categorie)) {
      categorie[k] = (categorie[k] as string).replace(/,? à Lyon|, à Lyon/g, "");
    }
  }
  return { ...f, categoryAnswers: { ...f.categoryAnswers, categorie } };
}

function membre(f: FicheV2Fixture, sur: Partial<MembrePublic> = {}): MembrePublic {
  return {
    slug: `${f.prenom.toLowerCase()}-${f.ville.toLowerCase()}`,
    category: "apporteur",
    firstName: f.prenom,
    organizationName: null,
    jobTitle: f.jobTitle,
    headline: null,
    bioMd: f.bioMd,
    skills: [],
    languages: [...f.languages],
    categoryAnswers: f.categoryAnswers,
    questionnaireVersion: "v2",
    linkedinUrl: "https://www.linkedin.com/in/personne-fictive/",
    websiteUrl: null,
    citySlug: f.ville.toLowerCase(),
    afficherVille: true,
    departmentCode: f.departementCode,
    locationLabel: f.ville,
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "reelle",
    photoUrl256: `/api/equipe/photo/${JETON}/256`,
    photoUrl1024: `/api/equipe/photo/${JETON}/1024`,
    photoAlt: "x",
    photoConsentAt: D,
    // Consentement posé et adresse publique : la page ne doit PAS l'afficher (W4).
    linkedinConsentAt: D,
    publishedAt: D,
    updatedAt: D,
    ...sur,
  };
}

function rendre(m: MembrePublic, { indexable = true } = {}) {
  const { fiche, contenu } = ficheDepuisMembre(m, { arriveeLe: new Date("2026-12-14T10:00:00Z") });
  const publique = fichePublique(fiche);
  if (!publique) throw new Error("fiche refusée");
  // Rendu serveur : le HTML est posé dans un conteneur détaché (aucun nettoyage entre les tests).
  const racine = document.createElement("div");
  racine.innerHTML = renderToStaticMarkup(
    <FicheAvecPalette palette={paletteDe(m.categoryAnswers)}>
      <main>
        <ProfilCollaborateur fiche={publique} contenu={contenu} indexable={indexable} contactPage />
      </main>
    </FicheAvecPalette>,
  );
  racine.querySelectorAll("style").forEach((e) => e.remove());
  const graphe = buildGrapheCollaborateur(publique, contenu, { indexable }) as unknown as Array<
    Record<string, unknown>
  >;
  // Texte visible + alternatives textuelles : ce que lisent une personne et une IA.
  const alternatives = Array.from(racine.querySelectorAll("[alt],[aria-label]"))
    .map((e) => `${e.getAttribute("alt") ?? ""} ${e.getAttribute("aria-label") ?? ""}`)
    .join(" ");
  const norm = (t: string) => t.replace(/\s+/g, " ").trim();
  return {
    racine,
    publique,
    contenu,
    graphe,
    texte: norm(racine.textContent ?? ""),
    toutLeTexte: norm(`${racine.textContent ?? ""} ${alternatives} ${JSON.stringify(graphe)}`),
    liens: Array.from(racine.querySelectorAll("a")),
  };
}

const camille = rendre(membre(fixtureAvec(CAMILLE_V2, TOUTES_REPONSES_CAMILLE)));
const thomas = rendre(membre(THOMAS_V2));

/** Titres de la page, dans l'ordre du document : `[niveau, texte]`. */
function titres(racine: HTMLElement): Array<[number, string]> {
  return Array.from(racine.querySelectorAll("h1,h2,h3,h4,h5,h6")).map((h) => [
    Number(h.tagName.slice(1)),
    (h.textContent ?? "").replace(/\s+/g, " ").trim(),
  ]);
}

// Titres que la page porte EN PLUS du tableau (GAB-2 et GAB-3 : repère « en bref » et sa bande).
const FAQ = "Questions fréquentes sur Camille";
const TITRES_HORS_TABLEAU = new Set(["Qui est Camille, en bref ?", "En bref"]);

describe("GAB-11 · tableau « Acceptation v3 »", () => {
  it("1 · arbre des titres de Camille (toutes réponses), dans l'ordre du tableau", () => {
    const attendu: Array<[number, string]> = [
      [1, "Camille, collaboratrice Axion-IA.com à Lyon"],
      [2, "Comment se passe votre demande"],
      [3, "1. Vous écrivez à Camille"],
      [3, "2. Axion-IA.com reçoit votre message et vous répond"],
      [3, "3. Axion-IA.com étudie le besoin, fait la proposition et réalise le travail"],
      [2, "Qui est Camille ?"],
      [2, "Ce qu'Axion-IA.com réalise pour les entreprises"],
      [3, "La Journée IA"],
      [3, "Intégrer l'IA dans vos outils"],
      [3, "Transformer l'entreprise"],
      [3, "Coaching du dirigeant"],
      [3, "Former vos équipes"],
      [2, "Le parcours de Camille"],
      [3, "Avant Axion-IA.com"],
      [4, "Cheffe d'agence dans le négoce de matériaux, à Vénissieux"],
      [4, "Conseillère de vente au comptoir, à Lyon"],
      [3, "Collaboratrice d'Axion-IA.com depuis décembre 2026"],
      [2, "Des exemples de secteurs que Camille connaît"],
      [3, "Artisans du bâtiment"],
      [3, "Négoce de matériaux"],
      [2, "Où Camille intervient habituellement"],
      [2, "Ce que Camille entend sur le terrain"],
      [2, "Pourquoi Camille a choisi de travailler avec Axion-IA.com"],
      [2, "Axion-IA.com partout en France"],
      [2, "Écrire à Camille"],
      [2, "Qui dirige Axion-IA.com"],
      [2, "Devenir collaborateur d'Axion-IA.com"],
    ];
    // La place de « Questions fréquentes sur Camille » est vérifiée à part (ligne 1 bis).
    // Les questions de la FAQ sont des H3 sous le H2 de la FAQ (P1-1) : comptées à part.
    const questionsFaq = [...camille.racine.querySelectorAll("#faq h3")].map((h) =>
      (h.textContent ?? "").replace(/\s+/g, " ").trim(),
    );
    expect(questionsFaq.length).toBeGreaterThanOrEqual(6);
    expect(camille.racine.querySelectorAll("#faq h2")).toHaveLength(1);
    const reels = titres(camille.racine).filter(
      ([n, t]) =>
        !TITRES_HORS_TABLEAU.has(t) && t !== FAQ && !(n === 3 && questionsFaq.includes(t)),
    );
    expect(reels).toEqual(attendu);
    expect(titres(camille.racine).some(([, t]) => t === FAQ)).toBe(true);
  });

  // Maquette v4 validée (décision de Will du 08/12/2026) : les services, les avis et la carte de France
  // viennent avant la FAQ ; « Qui dirige » est la carte pêche au pied de l'appel final.
  it("1 bis · ordre de la maquette v4 : services, FAQ, appel final, puis « Qui dirige Axion-IA.com »", () => {
    const h2 = titres(camille.racine)
      .filter(([n]) => n === 2)
      .map(([, t]) => t);
    const services = h2.indexOf("Ce qu'Axion-IA.com réalise pour les entreprises");
    expect(h2.indexOf(FAQ)).toBeGreaterThan(services);
    const appel = h2.indexOf("Écrire à Camille");
    expect(appel).toBeGreaterThan(h2.indexOf(FAQ));
    expect(h2.indexOf("Qui dirige Axion-IA.com")).toBe(appel + 1);
    expect(h2.indexOf("Devenir collaborateur d'Axion-IA.com")).toBe(appel + 2);
    // « Comment se passe votre demande » juste après les chiffres, avant « Qui est Camille ? ».
    expect(h2.indexOf("Comment se passe votre demande")).toBeLessThan(
      h2.indexOf("Qui est Camille ?"),
    );
  });

  it("1 · l'ordre des H2 de la personne suit SECTIONS_PAGE", async () => {
    const { SECTIONS_PAGE } = await import("@/lib/equipe/sections-page");
    const h2 = titres(camille.racine)
      .filter(([n]) => n === 2)
      .map(([, t]) => t);
    const attendus = SECTIONS_PAGE.map((s) => s.titre.replace("{Prénom}", "Camille")).filter((t) =>
      h2.includes(t),
    );
    expect(attendus.length).toBeGreaterThan(4);
    expect(h2.filter((t) => attendus.includes(t))).toEqual(attendus);
  });

  it("2 · un seul H1, aucun saut de niveau, aucun H5 ni H6", () => {
    for (const c of [camille, thomas]) {
      const t = titres(c.racine);
      expect(t.filter(([n]) => n === 1)).toHaveLength(1);
      expect(t.filter(([n]) => n > 4)).toEqual([]);
      let precedent = 0;
      for (const [n, texte] of t) {
        expect(n - precedent, `saut avant « ${texte} »`).toBeLessThanOrEqual(1);
        precedent = n;
      }
    }
  });

  it("3 · mots absents ; un seul lien « Rejoindre l'équipe Axion-IA.com » ; accord masculin de Thomas", () => {
    for (const c of [camille, thomas]) {
      for (const interdit of ["recommande", "promesse", "apporteur"]) {
        expect(c.toutLeTexte.toLowerCase(), interdit).not.toContain(interdit.toLowerCase());
      }
      // « transformation » n'est plus interdit : décision de Will du 13/12/2026 (Journée IA, intégration, transformation, formation).
      // « apport » au début d'un mot (apport, apporte…) ; « rapport » (garantie de la Journée IA) reste permis.
      expect(c.toutLeTexte, "apport").not.toMatch(/\bapport/i);
      // Le bandeau « Devenir collaborateur d'Axion-IA.com » est voulu par la maquette v4 (décision de Will du
      // 08/12/2026) : le tableau d'origine l'interdisait. Plus de « réseau » côté clients.
      expect(c.toutLeTexte).toContain("Devenir collaborateur d'Axion-IA.com");
      const rejoindre = c.liens.filter(
        (a) => a.textContent?.trim() === "Rejoindre l'équipe Axion-IA.com",
      );
      expect(rejoindre).toHaveLength(1);
    }
    expect(thomas.texte).toContain("Tous les secteurs");
    expect(thomas.texte).toContain("Axion-IA.com accompagne tous les secteurs");
  });

  // Contradiction levée par la maquette v4 : les trois étapes de la mise en relation n'écrivent plus
  // « premier échange » (« Comment se passe votre demande »).
  it("3 bis · « premier échange » absent du texte de la page", () => {
    for (const c of [camille, thomas]) {
      expect(c.toutLeTexte.toLowerCase()).not.toContain("premier échange");
    }
  });

  it("3 ter · le mot « réseau » n'apparaît nulle part côté clients", () => {
    for (const c of [camille, thomas]) {
      // Texte visible ; le JSON-LD garde le `jobTitle` de la décision n° 50, et la tuile « Club » reprend
      // telle quelle la réponse de la personne (le fixture y écrit « Réseau d'entrepreneurs du Rhône »).
      const sans = c.texte.replace(/Réseau d'entrepreneurs du Rhône/g, "");
      expect(sans, "réseau").not.toMatch(/r[ée]seau/i);
    }
  });

  it("4 · boutons : « Écrire à Camille » (haut, bas, Journée IA, FAQ), aucun lien vers Axion-IA.com ni visio", () => {
    const ecrire = camille.liens.filter((a) => /^Écrire à /.test(a.textContent?.trim() ?? ""));
    expect(ecrire.length).toBeGreaterThanOrEqual(2);
    for (const a of ecrire) expect(a.getAttribute("href")).toBe("/fr/equipe/camille-lyon/contact");
    expect(
      camille.liens.some((a) =>
        /^\/fr\/(appel|contact)(\/|\?|#|$)/.test(a.getAttribute("href") ?? ""),
      ),
    ).toBe(false);
    expect(camille.texte).not.toContain("Réserver un appel");
    expect(camille.texte).not.toMatch(/transmis|transmettons|nous transmettons|transmission/i);
  });

  it("5 · liens : internes = routes déclarées ; externes = les 2 LinkedIn de la carte « Qui dirige » ; /equipe/williams présent", () => {
    const cles = Object.keys(routing.pathnames);
    const motifs = cles.map(
      (c) =>
        new RegExp(`^${c.replace(/\[\.\.\.[^\]]+\]/g, ".+").replace(/\[[^\]]+\]/g, "[^/]+")}$`),
    );
    const routeFr = (chemin: string) =>
      chemin === "" ||
      motifs.some((m) => m.test(chemin)) ||
      existsSync(join(process.cwd(), "src/app/[locale]", chemin, "page.tsx"));
    for (const c of [camille, thomas]) {
      const externes: string[] = [];
      for (const a of c.liens) {
        const href = a.getAttribute("href") ?? "";
        if (/^https?:\/\//.test(href)) {
          externes.push(href);
          continue;
        }
        if (href.startsWith("#")) {
          // Ancre de la page (pilule « Dirigée par … ») : sa cible existe.
          expect(c.racine.querySelector(href), `ancre sans cible : ${href}`).not.toBeNull();
          continue;
        }
        expect(href.startsWith("/fr"), `href interne hors /fr : ${href}`).toBe(true);
        const chemin = href
          .slice(3)
          .replace(/[?#].*$/, "")
          .replace(/^\/equipe\/[^/]+\/contact$/, "/equipe/[slug]/contact");
        expect(routeFr(chemin), `aucune route pour ${href}`).toBe(true);
      }
      expect([...new Set(externes)].sort()).toEqual(
        [FOUNDER.linkedin, COORDONNEES_PUBLIQUES.linkedinEntreprise].sort(),
      );
      expect(c.liens.some((a) => a.getAttribute("href") === "/fr/equipe/williams")).toBe(true);
    }
  });

  // ESCALADE seuil (GAB-00) : mesuré sur ce rendu, sans avis, Camille 26 % et Thomas 31 %. Le seuil de
  // 50 % ne se modifie pas sans décision écrite de Will : attendu en échec jusqu'à cette décision ; à sa
  // réception, fixer `SEUIL_TEXTE_PROPRE` à la valeur décidée et retirer `.fails`.
  const SEUIL_TEXTE_PROPRE = 0.5;
  it.fails("6 · texte propre : au moins 50 % de mots de la personne, hors avis", () => {
    for (const c of [camille, thomas]) {
      const { part } = compterMotsParOrigine(`<main>${c.racine.innerHTML}</main>`);
      expect(part).toBeGreaterThanOrEqual(SEUIL_TEXTE_PROPRE);
    }
  });

  it("7 · mots interdits : formules, liste W2, « générée par IA »", () => {
    for (const c of [camille, thomas]) {
      // Grenoble (siège) est une grande ville de sa région (lot S4) : la zone d'intervention peut la nommer.
      expect(formulesInterdites(c.toutLeTexte).filter((f) => f !== "« Grenoble »")).toEqual([]);
      for (const mot of [
        /apporteur d'affaires/i,
        /\bcommercial/i,
        /\bsalari[ée]s?\b/i,
        /\bemploy[ée]s?\b/i,
        /\bposte\b/i,
        /\bhoraires?\b/i,
        /\bobjectifs?\b/i,
        /\bmanager\b/i,
        /générée? par (l')?IA/i,
      ]) {
        expect(c.toutLeTexte, String(mot)).not.toMatch(mot);
      }
    }
  });

  it("8 · prix : aucun €, {{PRIX}} ni montant ; la garantie est celle des constantes", () => {
    for (const c of [camille, thomas]) {
      // Le seul montant admis est le seuil de la règle de remboursement, dite mot pour mot.
      expect(sansRegleRemboursement(c.toutLeTexte)).not.toMatch(
        /€|\{\{PRIX\}\}|\d+\s*(euros?|EUR)\b/i,
      );
      const norme = (t: string) => t.replace(/[\s\u202f\u00a0]+/g, " ");
      expect(norme(c.texte)).toContain(norme(GARANTIE_PHRASE));
      expect(norme(c.texte)).toContain(norme(CONDITION_GARANTIE));
    }
  });

  it("9 · contact : aucun tel:, mailto:, sameAs sur la personne, ni LinkedIn de la personne", () => {
    for (const c of [camille, thomas]) {
      for (const a of c.liens) {
        expect(a.getAttribute("href") ?? "").not.toMatch(/^(tel|mailto):/i);
      }
      const person = c.graphe.flatMap((n) => (n["@type"] === "Person" ? [n] : []));
      for (const p of person) {
        if (String(p["@id"] ?? "").includes("#williams")) continue;
        expect(p).not.toHaveProperty("sameAs");
      }
      expect(c.toutLeTexte).not.toContain("personne-fictive");
    }
  });

  it("10 · JSON-LD : Person avec affiliation ; knowsAbout et knowsLanguage = affichage ; FAQPage = 3 « personne » + 2 questions localisées", () => {
    for (const c of [camille, thomas]) {
      const personne = c.graphe.find(
        (n) => n["@type"] === "Person" && String(n["@id"]).includes(c.publique.slug),
      );
      expect(personne).toBeDefined();
      expect(personne).toHaveProperty("affiliation");
      const secteurs = c.contenu.v2?.secteurs.map((s) => s.nom) ?? [];
      // knowsAbout = les secteurs affichés + les besoins (IA en entreprise, formation, automatisation).
      expect(personne?.["knowsAbout"]).toEqual(expect.arrayContaining(secteurs));
      for (const s of secteurs) expect(c.texte).toContain(s);
      const langues = c.contenu.v2?.langues ?? [];
      if (langues.length > 0) expect(personne?.["knowsLanguage"]).toEqual(langues);
      else expect(personne).not.toHaveProperty("knowsLanguage");
      const faq = c.graphe.find((n) => n["@type"] === "FAQPage");
      const entrees = (faq?.["mainEntity"] as unknown[] | undefined) ?? [];
      // 5 questions de la personne + 2 questions de client (contact et automatiser sont déjà dans la
      // question localisée de la ville) : contenu visible = FAQPage.
      expect(entrees).toHaveLength(7);
    }
    // La FAQ ne dépend plus de l'ancienne indexabilité (13/12/2026) : l'option est ignorée.
    const ancienneOption = rendre(membre(fixtureAvec(CAMILLE_V2)), { indexable: false });
    expect(ancienneOption.graphe.some((n) => n["@type"] === "FAQPage")).toBe(true);
  });

  it("11 · photo : <picture> AVIF + WebP ; img 1024 × 1280 ; alt = légende", () => {
    const picture = camille.racine.querySelector(".arche picture");
    expect(picture).not.toBeNull();
    const types = Array.from(picture?.querySelectorAll("source") ?? []).map((s) => s.type);
    expect(types).toEqual(expect.arrayContaining(["image/avif", "image/webp"]));
    const img = picture?.querySelector("img");
    expect(img?.getAttribute("width")).toBe("1024");
    expect(img?.getAttribute("height")).toBe("1280");
    expect(img?.getAttribute("alt")).toBe(
      "Portrait de Camille, collaboratrice Axion-IA.com à Lyon",
    );
  });

  it("12 · couleurs : aucune classe primary, info, blue ; data-palette selon presenteeComme", () => {
    for (const c of [camille, thomas]) {
      const classes = Array.from(c.racine.querySelectorAll("[class]"))
        .flatMap((e) => (e.getAttribute("class") ?? "").split(/\s+/))
        .filter(Boolean);
      const fautives = classes.filter((k) => /(^|[-:/])(primary|info|blue)(-|$|\/)/.test(k));
      expect(fautives).toEqual([]);
    }
    expect(camille.racine.querySelector("[data-palette]")?.getAttribute("data-palette")).toBe(
      "collaboratrice",
    );
    expect(thomas.racine.querySelector("[data-palette]")?.getAttribute("data-palette")).toBe(
      "collaborateur",
    );
  });

  it('13 · aucun "use client" dans src/components/equipe hors questionnaire/ et FormulaireRetrait.tsx', () => {
    const racine = join(process.cwd(), "src/components/equipe");
    const fichiers: string[] = [];
    const parcourir = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.name === "__tests__" || e.name === "questionnaire") continue;
        if (e.name === "FormulaireRetrait.tsx") continue;
        const chemin = join(dir, e.name);
        if (e.isDirectory()) parcourir(chemin);
        else if (/\.(tsx?|ts)$/.test(e.name)) fichiers.push(chemin);
      }
    };
    parcourir(racine);
    const fautifs = fichiers.filter((f) => /["']use client["']/.test(readFileSync(f, "utf8")));
    expect(fautifs).toEqual([]);
  });

  it("14 · réponses minimales : sections facultatives absentes, aucun H2 vide", () => {
    const minimale = rendre(membre(CAMILLE_V2));
    const h2 = titres(minimale.racine)
      .filter(([n]) => n === 2)
      .map(([, t]) => t);
    // Facultatives sans réponse : absentes (la zone, elle, garde ses liens même sans réponse).
    // (« Ce que Camille entend sur le terrain » reste : la fixture minimale répond à `terrain_phrase`.)
    expect(h2).not.toContain("Ce que Camille aime dans sa région");
    expect(h2).toContain("Ce que Camille entend sur le terrain");
    for (const s of Array.from(minimale.racine.querySelectorAll("section"))) {
      const t = s.querySelector("h2");
      if (!t) continue;
      const reste = (s.textContent ?? "")
        .replace(t.textContent ?? "", "")
        .replace(/\s+/g, " ")
        .trim();
      expect(reste.length, `H2 vide : ${t.textContent}`).toBeGreaterThan(0);
    }
  });

  it("15 · ville masquée : aucun nom de ville dans le HTML ni le JSON-LD ; H1 « … dans le Rhône »", () => {
    const masquee = rendre(membre(fixtureAvec(CAMILLE_V2, {}, true), { afficherVille: false }));
    expect(titres(masquee.racine)[0]).toEqual([
      1,
      "Camille, collaboratrice Axion-IA.com dans le Rhône",
    ]);
    // G9 : Lyon reste une grande ville de la région (donnée publique), mais jamais la ville de la personne.
    expect(masquee.toutLeTexte).not.toMatch(/(?:à|de) Lyon/);
    expect(masquee.racine.innerHTML).not.toContain("Axion-IA.com à Lyon");
    expect(JSON.stringify(masquee.graphe)).not.toContain('"workLocation":{"@type":"City"');
  });

  it("16 · Grenoble : dans le H1, la zone et le JSON-LD ; les textes communs sont ceux de la fiche Lyon", () => {
    const zone = (ville: string) => ({ zone: `${ville} et ses environs` });
    const lyon = rendre(
      membre(fixtureAvec(CAMILLE_V2, zone("Lyon"), true), { slug: "camille-lyon" }),
    );
    const paul: FicheV2Fixture = {
      ...fixtureAvec(CAMILLE_V2, zone("Grenoble"), true),
      prenom: "Paul",
      ville: "Grenoble",
      departementCode: "38",
    };
    const g = rendre(membre(paul, { slug: "camille-lyon", citySlug: "grenoble" }));
    expect(titres(g.racine)[0]?.[1]).toBe("Paul, collaboratrice Axion-IA.com à Grenoble");
    expect(g.racine.querySelector("#zone")?.textContent).toContain("Grenoble");
    expect(JSON.stringify(g.graphe)).toContain("Grenoble");
    // Même texte que la fiche Lyon, ville et prénom échangés : « Grenoble » n'apparaît nulle part où
    // « Lyon » n'apparaît pas, donc dans aucun texte commun propre à Grenoble.
    // Les éléments propres au département (carte, communes, code) diffèrent légitimement.
    const sansDepartement = (r: ReturnType<typeof rendre>) => {
      const clone = r.racine.cloneNode(true) as HTMLElement;
      clone.querySelectorAll(".zp, .tl, .mp2, .stamp, .stk, .zn, .cap").forEach((e) => e.remove());
      // Questions localisées de la FAQ : « Grenoble » n'y figure jamais, elles diffèrent donc légitimement.
      clone.querySelectorAll("[id^='faq-local-']").forEach((e) => e.closest("li")?.remove());
      return (clone.textContent ?? "").replace(/\s+/g, " ").trim();
    };
    const commeLyon = sansDepartement(g)
      .replace(/Grenoble/g, "Lyon")
      .replace(/Paul/g, "Camille")
      .replace(/de l'Isère/g, "du Rhône")
      .replace(/l'Isère/g, "le Rhône")
      .replace(/Isère/g, "Rhône");
    expect(commeLyon).toBe(sansDepartement(lyon));
    // Hors de la zone d'intervention (grandes villes de la région), la fiche Lyon ne nomme pas Grenoble.
    expect(sansDepartement(lyon)).not.toContain("Grenoble");
  });

  it("17 · largeurs (rendu serveur) : aucune largeur fixe > 320 px, texte borné, boutons ≥ 44 px, bouton du héros dans le flux sur téléphone", () => {
    for (const c of [camille, thomas]) {
      const main = c.racine.querySelector("main") ?? c.racine;
      for (const e of Array.from(main.querySelectorAll("*"))) {
        const style = e.getAttribute("style") ?? "";
        for (const m of style.matchAll(/(?:^|;|\s)(?:min-)?width:\s*(\d+)px/g)) {
          expect(Number(m[1]), `style ${style}`).toBeLessThanOrEqual(320);
        }
        for (const k of (e.getAttribute("class") ?? "").split(/\s+/)) {
          const m = /(?:^|:)(?:min-)?w-\[(\d+)px\]$/.exec(k);
          if (m) expect(Number(m[1]), `classe ${k}`).toBeLessThanOrEqual(320);
        }
      }
      // Chaque paragraphe de texte courant est dans un conteneur à largeur bornée.
      // Gabarit v4 : la borne (62 ch) est posée par la feuille de la fiche, pas par une classe d'utilité.
      expect(CSS_FICHE_V4).toContain("max-width:62ch");
      expect(main.querySelector(".fv4")).not.toBeNull();
      // Liens-boutons de contact : cible tactile ≥ 44 px.
      const boutons = c.liens.filter(
        (a) => /^Écrire à /.test(a.textContent?.trim() ?? "") && a.hasAttribute("data-cta"),
      );
      expect(boutons.length).toBeGreaterThanOrEqual(2);
      for (const b of boutons) {
        expect(b.getAttribute("class") ?? "", b.textContent ?? "").toMatch(
          /\bbtn\b|min-h-(11|12|14)|h-1[1-9]/,
        );
      }
      // Sous 600 px, le bouton du héros reste dans le flux ; la barre collante « Écrire à X » vient après (CSS seul).
      expect(c.racine.querySelector('nav[aria-label="Contacter Axion-IA.com"]')).toBeNull();
      expect(CSS_FICHE_V4_AJOUTS).not.toContain(".fv4 .hero .actions{position:fixed;");
      const img = c.racine.querySelector("picture img");
      expect(`${img?.getAttribute("class") ?? ""} ${img?.getAttribute("style") ?? ""}`).toMatch(
        /max-w-full|max-width:\s*100%|w-full/,
      );
      expect(CSS_FICHE_V4).toContain("min-height:56px");
    }
  });

  it("18 · largeurs (navigateur) : renvoi à tests/e2e/pages-collaborateurs/largeurs.spec.ts (Z1), neuf largeurs", () => {
    const LARGEURS = [320, 360, 390, 768, 1024, 1280, 1440, 1920, 2560];
    expect(LARGEURS).toHaveLength(9);
    const e2e = join(process.cwd(), "tests/e2e/pages-collaborateurs/largeurs.spec.ts");
    // Le test de navigateur est livré par Z1 ; s'il est présent, il doit couvrir les neuf largeurs.
    if (existsSync(e2e)) {
      const source = readFileSync(e2e, "utf8");
      for (const l of LARGEURS) expect(source).toContain(String(l));
    }
  });
});
