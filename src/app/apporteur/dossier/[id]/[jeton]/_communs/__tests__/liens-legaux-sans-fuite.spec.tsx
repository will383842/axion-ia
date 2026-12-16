// Liens légaux de l'espace privé d'un collaborateur (adresse à jeton) : présents sur tous les cadres,
// identiques pour tous les profils, et SANS FUITE du lien personnel. Trois preuves :
//  1. le rendu : chaque lien légal est une adresse publique fixe, sans identifiant ni jeton, ouverte en
//     `noreferrer noopener` + `referrerPolicy="no-referrer"` ;
//  2. l'en-tête : `next.config.ts` pose `Referrer-Policy: same-origin` sur tout l'espace, et aucune règle
//     placée après ne l'affaiblit ;
//  3. l'audit statique : dans TOUT le code de l'espace, un lien vers une page publique ou un autre site
//     porte `noreferrer`, et son adresse ne contient ni `jeton` ni `base` (l'adresse de l'espace).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ commissions: true, challenges: false, carte: false, fiches: true }));

vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => h.commissions,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.challenges,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => h.carte,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => h.fiches,
}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { Coquille } from "../../Coquille";
import { EspaceCadre } from "../../EspaceCadre";
import { CadreV10 } from "../../_v10/CadreV10";
import { LIENS_LEGAUX, LiensLegaux } from "../LiensLegaux";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "Jx7pQ2-secret-du-lien-9Zk";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const RACINE = join(__dirname, "..", "..", "..", "..", "..", "..", "..", "..");
const ESPACE = join(RACINE, "src", "app", "apporteur", "dossier", "[id]", "[jeton]");

/** Profils : féminin, masculin, neutre, hors France, prénom très long (le cadre n'affiche que le prénom). */
const PROFILS = [
  "Camille",
  "Jean-Baptiste",
  "Alex",
  "Søren Ødegård",
  "Marie-Bérénice-Éléonore de La Tour-Saint-Exupéry",
] as const;

type Rendu = (prenom: string) => string;

const CADRES: Record<string, Rendu> = {
  "EspaceCadre (dessin actuel)": (prenom) =>
    renderToStaticMarkup(
      <EspaceCadre actif="accueil" base={BASE} id={ID} jeton={JETON} prenom={prenom} titre="T">
        <p>Contenu</p>
      </EspaceCadre>,
    ),
  "CadreV10 (nouveau dessin)": (prenom) =>
    renderToStaticMarkup(
      <CadreV10 actif="accueil" base={BASE} id={ID} jeton={JETON} prenom={prenom} titre="T">
        <p>Contenu</p>
      </CadreV10>,
    ),
  "EspaceCadre aiguillé vers V10": (prenom) => {
    process.env.APPORTEUR_ESPACE_V10_PILOTES = ID;
    return CADRES["EspaceCadre (dessin actuel)"]!(prenom);
  },
  "Coquille (pages du dossier)": (prenom) =>
    renderToStaticMarkup(
      <Coquille titre={`Bonjour ${prenom}`} sansAide>
        <p>Contenu</p>
      </Coquille>,
    ),
};

interface Lien {
  href: string;
  rel: string | null;
  target: string | null;
  referrerpolicy: string | null;
  balise: string;
}

function liens(html: string): Lien[] {
  return [...html.matchAll(/<a\s[^>]*>/g)].map(([balise]) => {
    const attr = (nom: string) => new RegExp(`\\s${nom}="([^"]*)"`).exec(balise)?.[1] ?? null;
    return {
      href: (attr("href") ?? "").replaceAll("&amp;", "&"),
      rel: attr("rel"),
      target: attr("target"),
      referrerpolicy: attr("referrerPolicy") ?? attr("referrerpolicy"),
      balise,
    };
  });
}

/** Un lien qui RESTE dans l'espace (même adresse à jeton) ou qui ne navigue pas. */
function resteDansLEspace(href: string): boolean {
  return (
    href.startsWith(`${BASE}`) ||
    href.startsWith("#") ||
    href.startsWith("?") ||
    href.startsWith("mailto:") ||
    href.startsWith("tel:")
  );
}

function blocLegal(html: string): string[] {
  return html.match(/<div data-liens-legaux=""[^>]*>.*?<\/a><\/div>/gs) ?? [];
}

afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
});

describe("LiensLegaux : le composant", () => {
  const rendu = liens(renderToStaticMarkup(<LiensLegaux />));

  it("rend exactement les trois pages légales publiques : mentions légales, CGV, confidentialité", () => {
    expect(rendu.map((l) => l.href)).toEqual([
      "/fr/mentions-legales",
      "/fr/conditions-generales",
      "/fr/politique-confidentialite",
    ]);
    expect(LIENS_LEGAUX.map((l) => l.libelle)).toEqual([
      "Mentions légales",
      "CGV",
      "Confidentialité",
    ]);
  });

  it("chaque lien s'ouvre SANS Referer : rel noreferrer noopener, referrerPolicy no-referrer, nouvel onglet", () => {
    for (const l of rendu) {
      expect(l.rel?.split(/\s+/)).toEqual(expect.arrayContaining(["noreferrer", "noopener"]));
      expect(l.referrerpolicy).toBe("no-referrer");
      expect(l.target).toBe("_blank");
    }
  });

  it("les adresses sont fixes : aucune ne vise l'espace ni ne porte de paramètre", () => {
    for (const l of LIENS_LEGAUX) {
      expect(l.href).toMatch(/^\/fr\/[a-z-]+$/);
      expect(l.href).not.toContain("apporteur");
    }
  });

  it("les pages visées existent dans le site public", () => {
    for (const l of LIENS_LEGAUX) {
      const dossier = join(RACINE, "src", "app", "[locale]", l.href.replace(/^\/fr\//, ""));
      expect(statSync(join(dossier, "page.tsx")).isFile()).toBe(true);
    }
  });
});

describe.each(Object.keys(CADRES))("%s : liens légaux sans fuite du jeton", (nom) => {
  const rendre = CADRES[nom]!;

  it.each(PROFILS)(
    "profil « %s » : un bloc légal, et AUCUN lien sortant ne porte le jeton",
    (p) => {
      const html = rendre(p);
      expect(blocLegal(html)).toHaveLength(1);
      const tous = liens(html);
      const sortants = tous.filter((l) => !resteDansLEspace(l.href));
      // Le cadre a bien des liens internes (sinon le test ne prouverait rien sur le filtre).
      if (!nom.startsWith("Coquille")) expect(tous.length).toBeGreaterThan(sortants.length);
      expect(sortants.map((l) => l.href)).toEqual(
        expect.arrayContaining(LIENS_LEGAUX.map((l) => l.href)),
      );
      for (const l of sortants) {
        expect(l.href, l.balise).not.toContain(JETON);
        expect(l.href, l.balise).not.toContain(ID);
        expect(l.rel?.split(/\s+/) ?? [], l.balise).toContain("noreferrer");
      }
    },
  );

  it("le bloc légal est le même gabarit pour tous les profils (aucune donnée du dossier)", () => {
    const blocs = PROFILS.map((p) => blocLegal(rendre(p))[0]);
    expect(new Set(blocs).size).toBe(1);
    for (const p of PROFILS) expect(blocs[0]).not.toContain(p);
  });
});

describe("Là où le bloc légal n'apparaît PAS", () => {
  const consoleCtx = {
    contexte: { mode: "console" as const, id: ID, base: "/fr/console/apporteurs/x/espace" },
  };

  it("console d'administration (« voir l'espace ») : aucun bloc, ses liens restent dans la console", () => {
    for (const html of [
      renderToStaticMarkup(
        <EspaceCadre actif="accueil" base={BASE} id={ID} prenom="Alex" titre="T" {...consoleCtx}>
          <p>Contenu</p>
        </EspaceCadre>,
      ),
      renderToStaticMarkup(
        <CadreV10 actif="accueil" base={BASE} id={ID} prenom="Alex" titre="T" {...consoleCtx}>
          <p>Contenu</p>
        </CadreV10>,
      ),
    ]) {
      expect(blocLegal(html)).toHaveLength(0);
    }
  });

  it("écran neutre de la coquille (sans titre) : aucun bloc", () => {
    const html = renderToStaticMarkup(
      <Coquille>
        <p>Ce lien ne fonctionne plus</p>
      </Coquille>,
    );
    expect(blocLegal(html)).toHaveLength(0);
  });
});

describe("En-tête : Referrer-Policy same-origin sur tout l'espace", () => {
  const conf = readFileSync(join(RACINE, "next.config.ts"), "utf8");

  it("la règle `/apporteur/dossier/:path*` pose same-origin", () => {
    const i = conf.indexOf('source: "/apporteur/dossier/:path*"');
    expect(i).toBeGreaterThan(0);
    const regle = conf.slice(i, conf.indexOf("source:", i + 10));
    expect(regle).toContain('{ key: "Referrer-Policy", value: "same-origin" }');
  });

  it("aucune règle posée APRÈS sur l'espace ne change la Referrer-Policy (la dernière gagne)", () => {
    const i = conf.indexOf('source: "/apporteur/dossier/:path*"');
    const suite = conf.slice(i + 10);
    for (const m of suite.matchAll(/source: "([^"]+)"/g)) {
      if (!m[1]!.startsWith("/apporteur/")) continue;
      const debut = m.index!;
      const fin = suite.indexOf("source:", debut + 10);
      const regle = suite.slice(debut, fin === -1 ? undefined : fin);
      expect(regle, m[1]).not.toContain("Referrer-Policy");
    }
  });

  it("le layout de l'espace pose aussi la balise meta referrer same-origin", () => {
    const layout = readFileSync(join(RACINE, "src", "app", "apporteur", "layout.tsx"), "utf8");
    expect(layout).toContain('referrer: "same-origin"');
  });
});

// ── Audit statique : tout le code de l'espace ──────────────────────────────────────────────────────

function fichiers(dossier: string): string[] {
  const sortie: string[] = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) {
      if (nom === "__tests__" || nom === "__instantanes__") continue;
      sortie.push(...fichiers(chemin));
    } else if (nom.endsWith(".tsx") && !nom.includes(".spec.")) sortie.push(chemin);
  }
  return sortie;
}

/** Les balises ouvrantes `<a …>` du source JSX (les `>` dans les `{…}` et les chaînes sont ignorés). */
function balisesA(source: string): string[] {
  const sortie: string[] = [];
  const re = /<a(?=[\s>])/g;
  for (const m of source.matchAll(re)) {
    let i = m.index! + 2;
    let profondeur = 0;
    let guillemet: string | null = null;
    for (; i < source.length; i++) {
      const c = source[i]!;
      if (guillemet) {
        if (c === guillemet && source[i - 1] !== "\\") guillemet = null;
      } else if (c === '"' || c === "'" || c === "`") guillemet = c;
      else if (c === "{") profondeur++;
      else if (c === "}") profondeur--;
      else if (c === ">" && profondeur === 0) break;
    }
    sortie.push(source.slice(m.index!, i + 1));
  }
  return sortie;
}

/** L'expression de `href` dans une balise JSX : `"…"` ou `{…}` (équilibré). */
function exprHref(balise: string): string | null {
  const i = balise.search(/\shref=/);
  if (i === -1) return null;
  const debut = balise.indexOf("=", i) + 1;
  if (balise[debut] === '"') return balise.slice(debut, balise.indexOf('"', debut + 1) + 1);
  let profondeur = 0;
  for (let j = debut; j < balise.length; j++) {
    if (balise[j] === "{") profondeur++;
    else if (balise[j] === "}" && --profondeur === 0) return balise.slice(debut, j + 1);
  }
  return null;
}

/** Un lien qui SORT de l'espace : un autre site, ou une page publique du site (`/fr/…`, adresse publique). */
const SORTANT = /https?:\/\/|["`]\/fr\/|\.adresse\b|SITE_URL|sansSirenUrl|lienExemple/;

describe("Audit statique : aucun lien sortant de l'espace ne porte le jeton", () => {
  const sortants: { fichier: string; balise: string; href: string }[] = [];
  for (const f of fichiers(ESPACE)) {
    const source = readFileSync(f, "utf8");
    for (const balise of balisesA(source)) {
      const href = exprHref(balise);
      if (href === null) continue;
      const lienLegal = /LiensLegaux\.tsx$/.test(f) && href === "{l.href}";
      if (SORTANT.test(href) || lienLegal)
        sortants.push({ fichier: relative(ESPACE, f), balise, href });
    }
  }

  it("le scan trouve les liens sortants connus (sinon il ne prouverait rien)", () => {
    const vus = sortants.map((s) => `${s.fichier} ${s.href}`).join("\n");
    expect(vus).toContain("_communs/LiensLegaux.tsx {l.href}");
    expect(vus).toContain("ma-page/MaPageV2.tsx {enLigne.adresse}");
    expect(vus).toContain("ma-page/page.tsx {`/fr/equipe/${vue.slug}`}");
    expect(vus).toContain("DossierEnLigne.tsx {TEXTES.sansSirenUrl}");
    expect(vus).toContain("ma-page/FormulaireMaPageV2.tsx {lienExemple}");
  });

  it("chaque lien sortant porte rel noreferrer, et son adresse n'utilise ni le jeton ni l'adresse de l'espace", () => {
    for (const s of sortants) {
      const ou = `${s.fichier} : ${s.balise}`;
      expect(s.balise, ou).toMatch(/\srel="[^"]*\bnoreferrer\b[^"]*"/);
      expect(s.href, ou).not.toMatch(/jeton|\bbase\b|\bid\b|lienOnglet|lienDocument/);
    }
  });
});
