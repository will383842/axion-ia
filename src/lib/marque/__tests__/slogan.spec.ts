import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import {
  LIGNE_INFO_AXION,
  LIGNE_INFO_AXION_AMORCE,
  LIGNE_INFO_AXION_EN,
  LIGNE_INFO_AXION_EN_AMORCE,
  LIGNE_INFO_AXION_EN_LIEN,
  LIGNE_INFO_AXION_LIEN,
  SLOGAN_AXION_COURT,
  SLOGAN_AXION_COURT_EN,
  SLOGAN_AXION_LONG,
  SLOGAN_AXION_LONG_EN,
} from "../slogan";

const RACINE = process.cwd();
const SOURCE = "src/lib/marque/slogan.ts";

/**
 * EXCEPTION NOMMÉE : `src/lib/seo/page-images.ts` n'est pas lu par le balayage. Ce fichier appartient
 * à une autre session (noms et textes alternatifs des images, tenus identiques au texte rendu par les
 * pages) ; cette PR le laisse identique à `main`. Il porte encore « l'IA prépare, vous validez » dans
 * le nom de l'image `why-02` de l'accueil, et « cabinet IA opérationnel » / « operational AI consultancy »
 * dans des noms et textes alternatifs : à reprendre par la session qui tient ce fichier.
 */
const EXCEPTION_PAGE_IMAGES = "src/lib/seo/page-images.ts";

/** Apostrophes droites et minuscules : une copie à la main tapée avec « ' » est prise aussi. */
const normaliser = (texte: string): string => texte.replace(/[’‘]/g, "'").toLowerCase();

/**
 * Ce qui ne doit plus être écrit en dur dans `src/` : les anciens slogans (FR, EN) et le slogan actuel
 * (le court suffit : le long finit par lui, une copie du long est donc prise aussi).
 *
 * « cabinet IA opérationnel » et « operational AI consultancy » sont balayés aussi (22/12/2026) : le
 * descriptif d'Axion-IA.com est « entreprise française de l'IA ». Hors générateurs de contenu,
 * cinq occurrences restent, chacune nommée et justifiée dans la liste blanche.
 */
const INTERDITS: readonly string[] = [
  "prépare, vous validez",
  "AI prepares, you approve",
  "AI prepares, you validate",
  "partenaire IA de bout en bout",
  "end-to-end AI partner",
  "idée à l'impact",
  "idea to impact",
  "cabinet IA opérationnel",
  "operational AI consultancy",
  SLOGAN_AXION_COURT,
  SLOGAN_AXION_COURT_EN,
].map(normaliser);

/**
 * Liste blanche, avec le nombre EXACT d'occurrences par fichier : une de plus fait échouer le test,
 * une de moins aussi (la ligne est alors à retirer d'ici).
 */
const OCCURRENCES_GARDEES: Readonly<Record<string, number>> = {
  // ── Phrase d'ARGUMENTAIRE (dans une phrase plus longue ; ce n'est pas une signature de marque). ──
  // FAQ « l'IA décide-t-elle à ma place ? » : « elle prépare, vous validez », dans la réponse.
  "src/app/[locale]/ce-que-l-ia-fait/_v2027/contenu-2027.ts": 1,
  // ── Fichiers de messages : du JSON ne peut pas importer la constante. Le slogan court y est recopié
  //    (`footer.tagline`, `home.subtitle`) et le test « fichiers de messages » en vérifie l'égalité. ──
  "src/messages/fr.json": 2,
  "src/messages/en.json": 2,
  // ── « cabinet IA opérationnel » / « operational AI consultancy » hors générateurs. ──
  // Texte alternatif ANGLAIS (langue désactivée) de l'image de fin : un test l'exige identique à celui de
  // `page-images.ts`, interdit à cette PR. À changer avec lui, dans les deux fichiers à la fois.
  "src/app/[locale]/a-propos/page.tsx": 1,
  // Motif de DÉTECTION des anciens slogans (contrôle d'un contenu neuf), pas une signature.
  "src/lib/contenu/interdits-publication.ts": 1,
  // Exemple dans un commentaire de code ; fichier interdit à cette PR.
  "src/lib/seo.ts": 1,
  // Requêtes de recherche visées (champ `keyword`), pas une description d'Axion-IA.com. La requête est la
  // clé unique `term` de la table `keywords` : la renommer créerait une seconde ligne au prochain semis.
  "src/content/keywords/h-notoriete.ts": 1,
  "src/content/keywords/i-geo.ts": 1,
  "src/content/keywords/m-positionnements.ts": 1,
  // ── Générateurs de contenu : les consignes données au modèle ne portent plus d'ancien slogan. ──
  // Requête de recherche dans la base de connaissances (`kbRetrieve`), jamais un texte publié.
  "src/server/content-gen/generators/ville-hub-copy.ts": 1,
  // ── Outil de retrait : le texte à retirer des offres d'emploi (liste figée de 10 phrases « avant » et la
  //    constante cherchée), jamais publié par ce fichier. ──
  "src/server/careers/retrait-ancien-slogan/plan.ts": 11,
};

const EXTENSIONS = /\.(?:ts|tsx|js|jsx|mjs|cjs|json|css|md|mdx|html|txt)$/;
const EST_UN_TEST = /(?:^|\/)(?:__tests__|__mocks__|__snapshots__)\/|\.(?:spec|test)\.[a-z]+$/;

// Dossier témoin que `tests/unit/ci/page-admin-sans-garde-de-session.spec.ts` crée puis efface dans
// `src/` : les deux tests peuvent tourner en même temps, et le lire après son effacement ferait échouer
// celui-ci (ENOENT). Rien d'autre n'est exclu ici.
const DOSSIER_TEMOIN_EPHEMERE =
  "src/app/[locale]/(admin)/[adminPrefix]/temoin-de-garde-de-session/";

function fichiersDeSrc(): string[] {
  return readdirSync(join(RACINE, "src"), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && EXTENSIONS.test(e.name))
    .map((e) => relative(RACINE, join(e.parentPath, e.name)).split(sep).join("/"))
    .filter(
      (chemin) =>
        chemin !== SOURCE &&
        chemin !== EXCEPTION_PAGE_IMAGES &&
        !chemin.startsWith(DOSSIER_TEMOIN_EPHEMERE) &&
        !EST_UN_TEST.test(chemin),
    );
}

function compter(texte: string, motif: string): number {
  let n = 0;
  for (let i = texte.indexOf(motif); i !== -1; i = texte.indexOf(motif, i + motif.length)) n += 1;
  return n;
}

describe("slogan unique d'Axion-IA.com, en deux longueurs", () => {
  it("les deux longueurs sont exactes, mot pour mot", () => {
    expect(SLOGAN_AXION_COURT).toBe("Nous transformons votre entreprise. L’IA est le moyen.");
    expect(SLOGAN_AXION_LONG).toBe(
      "Des résultats dans vos comptes, pas des promesses d’IA. Nous transformons votre entreprise. L’IA est le moyen.",
    );
    expect(SLOGAN_AXION_COURT_EN).toBe("We transform your business. AI is the means.");
    expect(SLOGAN_AXION_LONG_EN).toBe(
      "Results in your accounts, not AI promises. We transform your business. AI is the means.",
    );
  });

  it("le court est la fin du long", () => {
    expect(SLOGAN_AXION_LONG.endsWith(` ${SLOGAN_AXION_COURT}`)).toBe(true);
    expect(SLOGAN_AXION_LONG_EN.endsWith(` ${SLOGAN_AXION_COURT_EN}`)).toBe(true);
    expect(SLOGAN_AXION_LONG.length).toBeGreaterThan(SLOGAN_AXION_COURT.length);
  });

  it("les lignes d'information se composent de leur amorce et de leur lien", () => {
    expect(`${LIGNE_INFO_AXION_AMORCE}${LIGNE_INFO_AXION_LIEN}`).toBe(LIGNE_INFO_AXION);
    expect(`${LIGNE_INFO_AXION_EN_AMORCE}${LIGNE_INFO_AXION_EN_LIEN}`).toBe(LIGNE_INFO_AXION_EN);
    expect(LIGNE_INFO_AXION).toBe("Partout en France, dans vos locaux : toutes nos régions");
  });

  it("le fichier source reste du texte seul, sans dépendance", () => {
    const source = readFileSync(join(RACINE, SOURCE), "utf8");
    expect(source).not.toMatch(/^\s*import\s/m);
    expect(source).not.toMatch(/require\(/);
  });

  it("le pied de page, son registre et la charte reprennent la source", () => {
    const pied = readFileSync(join(RACINE, "src/components/nav/v2027/FooterV2027.tsx"), "utf8");
    for (const nom of [
      "SLOGAN_AXION_LONG",
      "SLOGAN_AXION_LONG_EN",
      "LIGNE_INFO_AXION_AMORCE",
      "LIGNE_INFO_AXION_EN_AMORCE",
    ]) {
      expect(pied, nom).toMatch(new RegExp(`\\b${nom}\\b`));
    }
    const registre = readFileSync(join(RACINE, "src/components/nav/v2027/nav-registre.ts"), "utf8");
    expect(registre).toContain("fr: LIGNE_INFO_AXION_LIEN,");
    expect(registre).toContain("en: LIGNE_INFO_AXION_EN_LIEN,");
    const charte = readFileSync(join(RACINE, "docs/charte/CHARTE-AXION-IA-COM.md"), "utf8");
    expect(charte).toContain(SLOGAN_AXION_COURT);
    expect(charte).toContain(SLOGAN_AXION_LONG);
    expect(charte).toContain(LIGNE_INFO_AXION);
  });

  it("brand.ts et le gabarit des e-mails lisent la source au lieu d'écrire un slogan", () => {
    const marque = readFileSync(join(RACINE, "src/lib/brand.ts"), "utf8");
    expect(marque).toContain("taglineFr: SLOGAN_AXION_COURT,");
    expect(marque).toContain("taglineEn: SLOGAN_AXION_COURT_EN,");
    expect(marque).toContain("sloganFr: SLOGAN_AXION_LONG,");
    expect(marque).toContain("sloganEn: SLOGAN_AXION_LONG_EN,");
    const gabarit = readFileSync(join(RACINE, "src/lib/email/templates/_layout.tsx"), "utf8");
    expect(gabarit).toContain("tagline: SLOGAN_AXION_COURT,");
    expect(gabarit).toContain("tagline: SLOGAN_AXION_COURT_EN,");
  });

  it("fichiers de messages : la signature recopiée est le slogan court, mot pour mot", () => {
    type Messages = { footer: { tagline: string }; home: { subtitle: string } };
    const lire = (nom: string) =>
      JSON.parse(readFileSync(join(RACINE, "src/messages", nom), "utf8")) as Messages;
    const fr = lire("fr.json");
    expect(fr.footer.tagline).toBe(SLOGAN_AXION_COURT);
    expect(fr.home.subtitle).toBe(SLOGAN_AXION_COURT);
    const en = lire("en.json");
    expect(en.footer.tagline).toBe(SLOGAN_AXION_COURT_EN);
    expect(en.home.subtitle).toBe(SLOGAN_AXION_COURT_EN);
  });

  it("aucun slogan écrit en dur dans src/ ailleurs que dans slogan.ts (hors exceptions nommées)", () => {
    const fichiers = fichiersDeSrc();
    // Garde contre un parcours vide, qui rendrait le test vert sans rien regarder.
    expect(fichiers.length).toBeGreaterThan(1000);
    expect(fichiers).not.toContain(EXCEPTION_PAGE_IMAGES);

    const trouves: Record<string, number> = {};
    for (const chemin of fichiers) {
      const texte = normaliser(readFileSync(join(RACINE, chemin), "utf8"));
      const n = INTERDITS.reduce((somme, motif) => somme + compter(texte, motif), 0);
      if (n > 0) trouves[chemin] = n;
    }
    expect(trouves).toEqual(OCCURRENCES_GARDEES);
  }, 120_000);

  it("générateurs : ni les variantes des anciens slogans, ni les anciens slogans dans les CSV de sujets", () => {
    const variantes =
      /l'(?:ia|outil) prépare ?[,:;.] ?(?:et )?(?:vous|la|le|l'|votre|un humain)|partenaire ia unique|un seul partenaire|cabinet de conseil (?:en )?(?:ia )?opérationnel|consulting ia opérationnel/;
    const generateur = fichiersDeSrc().filter((c) => c.startsWith("src/server/content-gen/"));
    expect(generateur.length).toBeGreaterThan(100);
    const csv = ["titres-2027-priorite.csv", "plan-editorial-365.csv"].map(
      (nom) => `docs/contenu/${nom}`,
    );
    const lire = (chemin: string) =>
      normaliser(readFileSync(join(RACINE, chemin), "utf8")).replace(/\s+/g, " ");
    expect(generateur.filter((c) => variantes.test(lire(c)))).toEqual([]);
    expect(
      csv.filter((c) => variantes.test(lire(c)) || INTERDITS.some((m) => lire(c).includes(m))),
    ).toEqual([]);
  }, 120_000);
});
