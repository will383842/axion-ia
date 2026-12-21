/**
 * PC-MOBILE-2 : fiche allégée sur téléphone (< 600 px). Ces tests gardent la structure (classes `sup`, `dbl`, `bsc`) :
 * la mise en page elle-même est mesurée en navigateur (voir la PR). Rien n'est retiré du HTML.
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CAMILLE_V2, type FicheV2Fixture } from "@/lib/equipe/__fixtures__/camille-v2";
import { fichePublique } from "@/lib/equipe";
import { ficheDepuisMembre, type MembrePublic } from "@/lib/equipe/depuis-membre";
import { paletteDe } from "@/lib/equipe/palette";
import { FicheAvecPalette } from "../FicheAvecPalette";
import { ProfilCollaborateur } from "../ProfilCollaborateur";
import { CSS_FICHE_V4 } from "../fiche-v4-css";
import { CSS_FICHE_V4_AJOUTS } from "../fiche-v4-ajouts-css";
import { CSS_FICHE_V4_MOBILE } from "../fiche-v4-mobile-css";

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

import { SECTEURS_CHOIX_V2 } from "@/lib/equipe/donnees/questionnaires";

function rendreFiche() {
  const f = fixtureAvec(CAMILLE_V2, {
    ...TOUTES_REPONSES_CAMILLE,
    secteur_3_nom: "Restauration",
    secteur_3_phrase: "Je connais les coups de feu du midi.",
    secteur_4_nom: "Santé",
    secteurs_choix: SECTEURS_CHOIX_V2.filter((s) => s !== "Autre").join(" ; "),
    terrain_phrase: "L'IA, c'est pour les grandes entreprises, pas pour nous.",
  });
  const m = membre(f);
  const { fiche, contenu } = ficheDepuisMembre(m, { arriveeLe: new Date("2026-03-01T10:00:00Z") });
  const publique = fichePublique(fiche);
  if (!publique) throw new Error("fiche refusée");
  const brut = renderToStaticMarkup(
    <FicheAvecPalette palette={paletteDe(m.categoryAnswers)}>
      <main>
        <ProfilCollaborateur fiche={publique} contenu={contenu} indexable />
      </main>
    </FicheAvecPalette>,
  );
  const racine = document.createElement("div");
  racine.innerHTML = brut;
  racine.querySelectorAll("style").forEach((e) => e.remove());
  return { brut, racine, contenu };
}

const { brut, racine, contenu } = rendreFiche();
const norm = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();

describe("PC-MOBILE-2 · fiche allégée sur téléphone", () => {
  it("FAQ : seule la première question est ouverte (comme sur main)", () => {
    expect(racine.querySelectorAll("#faq details").length).toBeGreaterThan(1);
    const ouverts = racine.querySelectorAll("details[open]");
    expect(ouverts.length).toBe(1);
    expect(ouverts[0]?.closest("#faq")).not.toBeNull();
    expect(racine.querySelector("#faq li:first-child details")?.hasAttribute("open")).toBe(true);
  });

  it("des boutons de repli `details` natifs, sans contenu, dans chaque section repliée", () => {
    for (const id of ["presentation", "services", "parcours", "secteurs", "terrain"]) {
      const s = racine.querySelector(`#${id}`);
      expect(s?.classList.contains("rpl"), id).toBe(true);
      const b = s?.querySelector("details.bsc > summary");
      expect(b, id).not.toBeNull();
      expect(b?.querySelectorAll("*").length).toBeGreaterThan(0);
      expect(s?.querySelectorAll(".sup").length, id).toBeGreaterThan(0);
    }
    expect(racine.querySelectorAll("details.bsc > :not(summary)").length).toBe(0);
  });

  it("« Qui est » : premier paragraphe visible, la suite repliée mais dans le HTML", () => {
    const ps = Array.from(racine.querySelectorAll("#presentation .hist > p"));
    expect(ps.length).toBeGreaterThan(1);
    expect(ps[0]?.classList.contains("sup")).toBe(false);
    for (const p of ps.slice(1)) expect(p.classList.contains("sup")).toBe(true);
    const texteComplet = [contenu.v2?.presentation, contenu.v2?.cheminIa, contenu.v2?.regionAime]
      .filter(Boolean)
      .join(" ");
    expect(norm(ps.map((p) => p.textContent).join(" "))).toBe(norm(texteComplet));
  });

  it("la liste des secteurs n'est visible qu'une fois : ruban et fiche « en bref » masqués, pastilles repliées", () => {
    expect(racine.querySelector(".rub .b-sol")?.classList.contains("dbl")).toBe(true);
    const ligne = Array.from(racine.querySelectorAll("#presentation .fk .k")).find(
      (k) => norm(k.querySelector("dt")?.textContent ?? "") === "Secteurs connus",
    );
    expect(ligne?.classList.contains("dbl")).toBe(true);
    const pastilles = racine.querySelector("#secteurs .mt-6");
    expect(pastilles?.classList.contains("sup")).toBe(true);
    expect(pastilles?.querySelectorAll("li").length).toBeGreaterThan(20);
    expect(norm(racine.querySelector("#secteurs details.bsc .bo")?.textContent ?? "")).toBe(
      "Voir les autres exemples",
    );
    // Les secteurs sont des exemples : la phrase qui dit « tous les secteurs » est visible partout.
    const tous = Array.from(racine.querySelectorAll("#secteurs > div > p, #secteurs p")).find((p) =>
      norm(p.textContent ?? "").includes("accompagne tous les secteurs"),
    );
    expect(tous).toBeTruthy();
    expect(tous?.classList.contains("sup")).toBe(false);
    // Cartes détaillées : trois visibles, les suivantes repliées.
    const cartes = Array.from(racine.querySelectorAll("#secteurs .sg > li"));
    expect(cartes.length).toBe(4);
    expect(cartes.slice(0, 3).some((c) => c.classList.contains("sup"))).toBe(false);
    expect(cartes[3]?.classList.contains("sup")).toBe(true);
  });

  it("zone : aucune liste masquée en entier, six villes visibles au plus par liste", () => {
    const listes = Array.from(racine.querySelectorAll("#zone ul.zp"));
    const visibles = listes.filter((u) => !u.classList.contains("dbl"));
    expect(visibles.length).toBe(listes.length);
    for (const u of visibles)
      expect(
        Array.from(u.querySelectorAll(":scope > li")).filter((l) => !l.classList.contains("dbl"))
          .length,
      ).toBeLessThanOrEqual(6);
  });

  it("citations et « pourquoi » : une seule visible, les autres repliées", () => {
    const q = Array.from(racine.querySelectorAll("#terrain blockquote"));
    expect(q.length).toBeGreaterThan(1);
    expect(q[0]?.classList.contains("sup")).toBe(false);
    for (const b of q.slice(1)) expect(b.classList.contains("sup")).toBe(true);
  });

  it("carte de France : chiffres et légende restent visibles sur téléphone, étiquette gardée à 8 px des bords", () => {
    expect(racine.querySelector("#partout-en-france dl")?.classList.contains("dbl")).toBe(false);
    for (const l of racine.querySelectorAll(
      '#partout-en-france ul[aria-label="Légende de la carte"]',
    ))
      expect(l.classList.contains("dbl")).toBe(false);
    const css = CSS_FICHE_V4_MOBILE;
    expect(css).toContain("--xn");
    expect(css).toContain("max-width:599px");
  });

  it("tout le texte reste dans le HTML (rien n'est supprimé) et aucun JavaScript n'est ajouté", () => {
    expect(brut).not.toContain("<script");
    for (const mot of ["Artisans du bâtiment", "Négoce de matériaux", "Restauration"])
      expect(norm(racine.textContent)).toContain(mot);
    expect(norm(racine.textContent)).toContain("Questions fréquentes sur Camille");
    for (const s of SECTEURS_CHOIX_V2.filter((x) => x !== "Autre").slice(0, 5))
      expect(norm(racine.querySelector("#secteurs")?.textContent ?? "")).toContain(s);
  });

  it("le CSS téléphone est un bloc à part : repli sous `:has`, 44 px au bouton, rien pour l'arche", () => {
    expect(CSS_FICHE_V4_MOBILE).toContain("@supports selector(:has(*))");
    expect(CSS_FICHE_V4_MOBILE).toContain("@media(max-width:599px)");
    expect(CSS_FICHE_V4_MOBILE).toContain("min-height:44px");
    expect(CSS_FICHE_V4_MOBILE).not.toContain(".arche");
    expect(CSS_FICHE_V4 + CSS_FICHE_V4_AJOUTS).not.toContain(".bsc");
  });
});

describe("PC-MOBILE-2 · secteurs connus sans carte détaillée", () => {
  it("le ruban des secteurs reste visible sur téléphone quand il n'y a pas de section « secteurs »", async () => {
    const { RubanFiche } = await import("../PreuvesFiche");
    const sans = document.createElement("div");
    sans.innerHTML = renderToStaticMarkup(<RubanFiche secteurs={[]} lieux={["Lyon", "Annecy"]} />);
    expect(sans.querySelector(".b-sol")?.classList.contains("dbl")).toBe(false);
    const avec = document.createElement("div");
    avec.innerHTML = renderToStaticMarkup(
      <RubanFiche secteurs={["BTP"]} lieux={["Lyon", "Annecy"]} />,
    );
    expect(avec.querySelector(".b-sol")?.classList.contains("dbl")).toBe(true);
  });
});
