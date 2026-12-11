// Lot DS-26 « Pour démarrer » : table de vérité des étapes, ordre, liens, textes, tailles, câblage.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BlocPourDemarrer } from "./BlocPourDemarrer";

import {
  calculerEtapes,
  lirePourDemarrer,
  toutEstFait,
} from "@/features/apporteurs-reseau/pour-demarrer/etat";
import {
  ETAPES_POUR_DEMARRER,
  PHRASES_POUR_DEMARRER,
  TEXTES_POUR_DEMARRER,
} from "@/features/apporteurs-reseau/pour-demarrer/textes";

const h = vi.hoisted(() => ({
  etatPage: "aucune" as string,
  slug: null as string | null,
  code: null as string | null,
  kit: false,
  erreur: false,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: async () => {
    if (h.erreur) throw new Error("base absente");
    return { etat: h.etatPage, slug: h.slug };
  },
}));
vi.mock("@/features/apporteurs-reseau/carte-code", () => ({
  lireCodeCarte: async () => {
    if (h.erreur) throw new Error("base absente");
    return h.code;
  },
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => h.kit,
}));

// Recopie de `INTERDITS_ESPACE` (l-espace-ne-compare-jamais.spec.ts, non exporté comme module de production).
const INTERDITS_ESPACE =
  /classement|\brang\b|objectif|moyenne|record|bravo|félicitations|performance|progression|il vous reste|plus que|jours restants|dépêchez|quota|vs\b|▲|▼|compar(?:aison|er|ez|atif|é|ée)|meilleur|devance|palmar[èe]s|leader|\bscore\b|\b1er\b|\btop\b|Grenoble|Aucun gain garanti/i;

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const AUTRE = "aaaaaaaa-0000-4000-8000-000000000001";
const JETON = "jeton-secret-de-test";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const RACINE = join(__dirname, "..", "..", "..", "..", "..", "..", "..");
const lire = (c: string) => readFileSync(join(RACINE, c), "utf8");

const rendre = (page: boolean, carte: boolean, reseaux = false, kit = false) =>
  renderToStaticMarkup(
    <BlocPourDemarrer
      etapes={calculerEtapes(
        { pageEnLigne: page, carteFaite: carte, reseauxFaits: reseaux },
        BASE,
        kit,
      )}
    />,
  );

// Table de vérité de la LOGIQUE pure (`calculerEtapes`) : « 3 faites = bloc vide » n'est pas un état réel
// aujourd'hui (les étapes 2 et 3 n'ont aucun signal), il vérifie seulement le calcul.
describe("table de vérité de la logique des étapes", () => {
  const cas: [boolean, boolean, boolean, number][] = [
    [false, false, false, 0],
    [true, false, false, 1],
    [true, true, false, 2],
    [true, true, true, 3],
  ];
  for (const kit of [false, true]) {
    for (const [page, carte, reseaux, n] of cas) {
      it(`${n} étape(s) faite(s), kit ${kit ? "allumé" : "éteint"}`, () => {
        const e = calculerEtapes(
          { pageEnLigne: page, carteFaite: carte, reseauxFaits: reseaux },
          BASE,
          kit,
        );
        expect(e.map((x) => x.cle)).toEqual(["page", "reseaux", "carte"]);
        expect(e.filter((x) => x.fait)).toHaveLength(n);
        expect(toutEstFait(e)).toBe(n === 3);
        expect(e[1]!.href).toBe(kit ? `${BASE}/supports/kit-reseaux` : `${BASE}/supports`);
        const html = rendre(page, carte, reseaux, kit);
        if (n === 3) expect(html).toBe("");
        else {
          expect(html.match(/data-fait="oui"/g)?.length ?? 0).toBe(n);
          expect(html.match(/>Revoir</g)?.length ?? 0).toBe(n);
        }
      });
    }
  }
  it("une étape faite sans les autres (carte seule) reste lisible", () => {
    const html = rendre(false, true);
    expect(html).toContain('data-etape="carte" data-fait="oui"');
    expect(html).toContain('data-etape="page" data-fait="non"');
  });
});

describe("ordre, liens et textes", () => {
  it("trois étapes numérotées dans l'ordre", () => {
    const html = rendre(false, false);
    const ordre = ['data-etape="page"', 'data-etape="reseaux"', 'data-etape="carte"'].map((m) =>
      html.indexOf(m),
    );
    expect(ordre.every((i) => i > 0)).toBe(true);
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
    expect(html).toContain("<ol");
    expect(html).toMatch(/>1<[\s\S]*>2<[\s\S]*>3</);
    expect(html).toContain(">Pour démarrer<");
  });
  it("liens au bon id et jeton, jamais ceux d'un autre dossier", () => {
    const html = rendre(false, false);
    expect(html).toContain(`href="${BASE}/ma-page"`);
    expect(rendre(true, false)).toContain(`href="${BASE}/supports"`);
    expect(html).not.toContain(AUTRE);
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
    expect(hrefs.every((x) => x.startsWith(BASE))).toBe(true);
  });
  it("les trois boutons : Faire ma page web, Récupérer mes visuels, Mes cartes et fiches", () => {
    expect(ETAPES_POUR_DEMARRER.map((e) => e.bouton)).toEqual([
      "Faire ma page web",
      "Récupérer mes visuels",
      "Mes cartes et fiches",
    ]);
  });
  it("page pas faite : étapes 2 et 3 grisées, sans lien, avec « Après la page »", () => {
    const html = rendre(false, false);
    expect(html.match(/data-grisee="oui"/g)?.length).toBe(2);
    expect(html.match(/Faites d&#x27;abord votre page web/g)?.length).toBe(2);
    expect(html.match(/Après la page/g)?.length).toBe(2);
    expect(html.match(/href="/g)?.length).toBe(1);
  });
  it("page faite : plus rien de grisé, trois liens", () => {
    const html = rendre(true, false);
    expect(html).not.toContain('data-grisee="oui"');
    expect(html).not.toContain("Après la page");
    expect(html.match(/href="/g)?.length).toBe(3);
  });
  it("phrases : 6 mots au plus, aucun interdit, aucun « ! », aucun nombre", () => {
    const tout = [
      ...PHRASES_POUR_DEMARRER,
      ...ETAPES_POUR_DEMARRER.map((e) => e.bouton),
      ...Object.values(TEXTES_POUR_DEMARRER),
    ];
    for (const e of ETAPES_POUR_DEMARRER) {
      expect(e.phrase.split(/\s+/).length).toBeLessThanOrEqual(6);
    }
    for (const t of tout) {
      expect(t).not.toMatch(INTERDITS_ESPACE);
      expect(t).not.toMatch(
        /!|il (vous|me) reste|depuis 2023|Grenoble|indépendant|bravo|\d|Axion-IA(?!\.com)/i,
      );
    }
    expect(PHRASES_POUR_DEMARRER[0]).toBe("Pour démarrer");
    expect(PHRASES_POUR_DEMARRER.slice(1)).toEqual(ETAPES_POUR_DEMARRER.map((e) => e.phrase));
  });
  it("tailles : boutons 56 px, texte ≥ 18 px, aucun « text-xs/sm/base » ni px < 18", () => {
    const html = rendre(false, false);
    expect(html.match(/min-h-\[56px\]/g)?.length).toBe(3);
    const tailles = [...html.matchAll(/text-\[(\d+)px\]/g)].map((m) => Number(m[1]));
    expect(tailles.length).toBeGreaterThan(0);
    expect(Math.min(...tailles)).toBeGreaterThanOrEqual(18);
    expect(html).not.toMatch(/text-(xs|sm|base)\b/);
    const src = lire("src/app/apporteur/dossier/[id]/[jeton]/_communs/BlocPourDemarrer.tsx");
    expect(src).not.toContain("use client");
    expect(src).not.toMatch(/--color-primary|#[0-9a-f]{6}/i);
  });
});

describe("lecture des signaux", () => {
  const dossier = { id: ID } as never;
  beforeEach(() => {
    h.etatPage = "aucune";
    h.slug = null;
    h.code = null;
    h.kit = false;
    h.erreur = false;
  });
  it("rien de fait : trois étapes à faire", async () => {
    const e = await lirePourDemarrer(dossier, BASE);
    expect(e.map((x) => x.fait)).toEqual([false, false, false]);
  });
  it("page publiée : étape 1 faite, la carte et les réseaux restent à faire", async () => {
    h.etatPage = "en_ligne";
    h.slug = "ma-page";
    h.code = "abcdefghjk";
    const e = await lirePourDemarrer(dossier, BASE);
    expect(e.map((x) => x.fait)).toEqual([true, false, false]);
  });
  it("photo à refaire mais fiche publiée (slug) : étape 1 faite", async () => {
    h.etatPage = "photo_a_refaire";
    h.slug = "ma-page";
    expect((await lirePourDemarrer(dossier, BASE))[0]!.fait).toBe(true);
  });
  it("page retirée ou aucune page : étape 1 pas faite", async () => {
    h.etatPage = "retiree";
    expect((await lirePourDemarrer(dossier, BASE))[0]!.fait).toBe(false);
    h.etatPage = "aucune";
    expect((await lirePourDemarrer(dossier, BASE))[0]!.fait).toBe(false);
  });
  it("code de carte créé sans page : rien n'est fait (le code existe pour tout le monde)", async () => {
    h.code = "abcdefghjk";
    const e = await lirePourDemarrer(dossier, BASE);
    expect(e.map((x) => x.fait)).toEqual([false, false, false]);
  });
  it("page seulement en relecture : pas faite", async () => {
    h.etatPage = "en_relecture";
    expect((await lirePourDemarrer(dossier, BASE))[0]!.fait).toBe(false);
  });
  it("erreur de lecture : tout reste à faire, rien ne casse", async () => {
    h.erreur = true;
    const e = await lirePourDemarrer(dossier, BASE);
    expect(e.map((x) => x.fait)).toEqual([false, false, false]);
  });
  it("kit allumé : lien du kit ; éteint : Mes supports", async () => {
    h.kit = true;
    expect((await lirePourDemarrer(dossier, BASE))[1]!.href).toBe(`${BASE}/supports/kit-reseaux`);
    h.kit = false;
    expect((await lirePourDemarrer(dossier, BASE))[1]!.href).toBe(`${BASE}/supports`);
  });
});

describe("câblage dans l'Accueil", () => {
  const src = lire("src/app/apporteur/dossier/[id]/[jeton]/_vues/VueAccueil.tsx");
  it("bloc en tête de l'accueil simple, au-dessus de « À faire maintenant »", () => {
    const corps = src.slice(src.indexOf("function AccueilSimple"));
    expect(corps.indexOf("<BlocPourDemarrer")).toBeGreaterThan(0);
    expect(corps.indexOf("<BlocPourDemarrer")).toBeLessThan(
      corps.indexOf('aria-labelledby="a-faire"'),
    );
  });
  it("lu seulement derrière supportsFichesActifs et chez la personne (jamais en console)", () => {
    const apres = src.slice(src.indexOf("if (supportsFichesActifs())"));
    expect(apres).toContain("lirePourDemarrer(dossier, base)");
    expect(apres).toMatch(/contexte\.mode === "apporteur"\s*\? await lirePourDemarrer/);
  });
});
