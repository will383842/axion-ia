/**
 * Exemples concrets d'usage de l'IA par ville : couverture du lot pilote,
 * longueur et forme attendues, vocabulaire interdit, diversité des usages,
 * correspondance avec les secteurs locaux et propagation jusqu'au verdict de
 * la porte de qualité.
 */
import { describe, expect, it } from "vitest";

import { VILLES } from "@/content/villes";
import {
  CATALOGUE_USAGES_IA,
  FONCTIONS_USAGES,
  SECTEURS_USAGES,
} from "@/content/villes/catalogue-usages-ia";
import {
  EXEMPLES_IA_VILLES,
  SECTEURS_VILLES,
  USAGES_IA_VILLES,
} from "@/content/villes/exemples-ia";
import { similariteEntreVilles } from "@/server/content-gen/generators/anti-duplicate-check";
import { SEUIL_SIMILARITE_VILLES } from "@/server/content-gen/villes/porte-qualite-ville";
import { rapportVilles } from "@/server/content-gen/villes/verdicts-villes";

const SLUGS = [
  "paris",
  "marseille",
  "lyon",
  "toulouse",
  "nice",
  "nantes",
  "montpellier",
  "strasbourg",
  "bordeaux",
  "lille",
  "rennes",
  "toulon",
  "reims",
  "saint-etienne",
  "le-havre",
  "villeurbanne",
  "dijon",
  "angers",
  "nimes",
  "aix-en-provence",
  "saint-denis",
  "clermont-ferrand",
  "le-mans",
  "brest",
  "tours",
  "amiens",
  "annecy",
  "limoges",
  "metz",
  "perpignan",
  "boulogne-billancourt",
  "besancon",
  "rouen",
  "orleans",
  "montreuil",
  "caen",
  "argenteuil",
  "mulhouse",
  "nancy",
  "grenoble",
] as const;

/** Les dix plus grandes villes du lot : quatre usages au lieu de trois. */
const GRANDES = new Set<string>([
  "paris",
  "marseille",
  "lyon",
  "toulouse",
  "nice",
  "nantes",
  "montpellier",
  "strasbourg",
  "bordeaux",
  "lille",
]);

const MOTS_INTERDITS: ReadonlyArray<RegExp> = [
  /grenoble/i,
  /\bgains?\b/i,
  /garanti/i,
  /promesse/i,
  /€/u,
  /\beuros?\b/i,
  /\bEUR\b/iu,
  /\bROI\b/,
  /déplacements?/i,
  /\bprix\b/i,
  /\bfrais\b/i,
  /implanté/i,
  /présents?\s+à/i,
  /notre\s+cabinet/i,
  /notre\s+agence/i,
  /sur\s+place/i,
  /nos\s+équipes\s+à/i,
  /nos\s+bureaux/i,
  /\d/u,
];

const JARGON: ReadonlyArray<RegExp> = [/\bLLM\b/i, /\bRAG\b/i, /pipeline/i, /workflow/i];

const MOTS_CLES_SECTEURS: Readonly<Record<string, RegExp>> = {
  "services-aux-entreprises": /services? aux entreprises|conseil/,
  conseil: /conseil/,
  "banque-finance": /banque|financ/,
  assurance: /assurance|mutuelle/,
  "it-numerique":
    /numérique|informatique|information et communication|french tech|logiciel|digital/,
  "logiciel-edition": /logiciel|éditeur/,
  cybersecurite: /cyber/,
  juridique: /juridique|droit|avocat|tribunal/,
  "communication-medias": /média|communication|presse/,
  audiovisuel: /audiovisuel|cinéma|production/,
  "jeu-video": /jeux? vidéo|video game/,
  "mode-luxe": /mode|luxe|couture/,
  "commerce-detail": /commerce/,
  "e-commerce": /e-commerce|vente à distance|commerce en ligne|commerce/,
  logistique: /logisti|entrepôt/,
  transport: /transport/,
  "maritime-portuaire": /port|maritime|naval/,
  sante: /santé|hôpital|chu|clinique/,
  biotech: /biotech|biomédic|sciences? du vivant|biologie/,
  pharmacie: /pharma|médicament/,
  chimie: /chimi/,
  agroalimentaire: /agroalimentaire|alimentaire/,
  viticulture: /\bvins?\b|viticol|vignoble|champagne/,
  "agriculture-elevage": /agricul|élevage|céréal|lait/,
  "construction-batiment": /construction|bâtiment|btp/,
  "industrie-manufacturiere": /industri|usine|manufactur/,
  "mecanique-precision": /mécanique|précision|décolletage/,
  automobile: /automobile|\bauto\b/,
  aeronautique: /aéronautique|aéro|airbus/,
  energie: /énergie|nucléaire|électri/,
  environnement: /environnement|déchet|écolog/,
  tourisme: /touris|hébergement|patrimoine/,
  "hotellerie-restauration": /hôtel|restaura|hébergement/,
  "arts-creatif-design": /design|créati|\bart/,
  "formation-enseignement": /enseignement|universit|formation|école/,
  recherche: /recherche|cnrs|laboratoire/,
  "porcelaine-ceramique": /porcelaine|céramique/,
  horlogerie: /horlog/,
  textile: /textile/,
  bioeconomie: /bioéconom/,
  immobilier: /immobilier/,
  "administration-publique": /administration publique/,
  defense: /défense|militaire/,
};

/** Toutes les valeurs texte d'un objet (les noms de champs sont ignorés). */
const textesDe = (valeur: unknown): string => {
  if (typeof valeur === "string") return valeur;
  if (Array.isArray(valeur)) return valeur.map(textesDe).join(" ");
  if (valeur && typeof valeur === "object") return Object.values(valeur).map(textesDe).join(" ");
  return "";
};

const MOTS_MIN = 20;
const MOTS_MAX = 45;
const USAGES_MAX_PAR_VILLE = 4;

const nbMots = (t: string): number => t.trim().split(/\s+/).filter(Boolean).length;

/** Phrase, ponctuation finale incluse. */
const phrases = (t: string): string[] =>
  t
    .split(/(?<=[.!?])\s+/u)
    .map((p) => p.trim())
    .filter(Boolean);

const normaliser = (t: string): string[] =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .split(/[^a-z0-9]+/u)
    .filter(Boolean);

/** Quatre premiers mots, accents et ponctuation ignorés. */
const ouverture = (t: string): string => normaliser(t).slice(0, 4).join(" ");

const usageParId = new Map(CATALOGUE_USAGES_IA.map((u) => [u.id, u] as const));

describe("exemples d'usage de l'IA par ville", () => {
  it("couvre les 40 slugs du lot", () => {
    expect(Object.keys(EXEMPLES_IA_VILLES).sort()).toEqual([...SLUGS].sort());
  });

  it("chaque slug existe dans le catalogue des villes", () => {
    const connus = new Set(VILLES.map((v) => v.slug));
    for (const slug of SLUGS) expect(connus.has(slug), slug).toBe(true);
  });

  it("la porte de qualité conserve son seuil de similarité entre villes", () => {
    expect(SEUIL_SIMILARITE_VILLES).toBe(0.3);
  });

  it("chaque ville a trois usages, ou quatre pour les dix plus grandes", () => {
    for (const slug of SLUGS) {
      const attendu = GRANDES.has(slug) ? 4 : 3;
      expect(EXEMPLES_IA_VILLES[slug]!.length, slug).toBe(attendu);
      expect(USAGES_IA_VILLES[slug]!.length, slug).toBe(attendu);
    }
  });

  it("chaque phrase fait de 20 à 45 mots", () => {
    for (const slug of SLUGS) {
      for (const [i, texte] of EXEMPLES_IA_VILLES[slug]!.entries()) {
        const n = nbMots(texte);
        expect(n, `${slug}[${i}] : ${n} mots`).toBeGreaterThanOrEqual(MOTS_MIN);
        expect(n, `${slug}[${i}] : ${n} mots`).toBeLessThanOrEqual(MOTS_MAX);
      }
    }
  });

  it("chaque phrase est une phrase unique", () => {
    for (const slug of SLUGS) {
      for (const [i, texte] of EXEMPLES_IA_VILLES[slug]!.entries()) {
        expect(phrases(texte).length, `${slug}[${i}]`).toBe(1);
      }
    }
  });

  it("aucun mot interdit ni jargon dans les exemples", () => {
    for (const slug of SLUGS) {
      for (const texte of EXEMPLES_IA_VILLES[slug]!) {
        for (const motif of [...MOTS_INTERDITS, ...JARGON]) {
          expect(motif.test(texte), `${slug} : ${String(motif)}`).toBe(false);
        }
      }
    }
  });

  it("aucun début de phrase de quatre mots n'est répété dans le fichier", () => {
    const vues = new Map<string, string>();
    for (const slug of SLUGS) {
      for (const texte of EXEMPLES_IA_VILLES[slug]!) {
        const cle = ouverture(texte);
        expect(vues.has(cle), `${slug} reprend « ${cle} » de ${vues.get(cle)}`).toBe(false);
        vues.set(cle, slug);
      }
    }
  });

  it("aucune phrase entière n'est réutilisée d'une ville à l'autre", () => {
    const vues = new Map<string, string>();
    for (const slug of SLUGS) {
      for (const phrase of EXEMPLES_IA_VILLES[slug]!) {
        const cle = phrase.toLowerCase().replace(/\s+/g, " ");
        expect(vues.has(cle), `${slug} reprend une phrase de ${vues.get(cle)}`).toBe(false);
        vues.set(cle, slug);
      }
    }
  });

  it("deux villes ne se ressemblent pas au-delà du seuil resserré (5-grammes)", () => {
    for (let i = 0; i < SLUGS.length; i++) {
      for (let j = i + 1; j < SLUGS.length; j++) {
        const s = similariteEntreVilles(
          { nom: "", texte: EXEMPLES_IA_VILLES[SLUGS[i]!]!.join(" ") },
          { nom: "", texte: EXEMPLES_IA_VILLES[SLUGS[j]!]!.join(" ") },
        );
        expect(s, `${SLUGS[i]} / ${SLUGS[j]} : ${s.toFixed(3)}`).toBeLessThanOrEqual(0.15);
      }
    }
  });

  // ─── Diversité des usages ───────────────────────────────────────────────
  it("chaque identifiant d'usage existe dans le catalogue", () => {
    for (const slug of SLUGS) {
      for (const id of USAGES_IA_VILLES[slug]!) {
        expect(usageParId.has(id), `${slug} : ${id}`).toBe(true);
      }
    }
  });

  it("chaque ville a au moins trois identifiants et trois fonctions différentes", () => {
    for (const slug of SLUGS) {
      const ids = USAGES_IA_VILLES[slug]!;
      expect(new Set(ids).size, slug).toBeGreaterThanOrEqual(3);
      const fonctions = new Set(ids.map((id) => usageParId.get(id)!.fonction));
      expect(fonctions.size, slug).toBeGreaterThanOrEqual(3);
    }
  });

  it("aucun usage ne sert plus de quatre villes du lot", () => {
    const compte = new Map<string, string[]>();
    for (const slug of SLUGS) {
      for (const id of USAGES_IA_VILLES[slug]!) {
        const villes = compte.get(id) ?? [];
        villes.push(slug);
        compte.set(id, villes);
      }
    }
    for (const [id, villes] of compte) {
      expect(villes.length, `${id} : ${villes.join(", ")}`).toBeLessThanOrEqual(
        USAGES_MAX_PAR_VILLE,
      );
    }
  });

  it("au plus une ville sur quatre propose un tableau de bord ou une équipe d'agents", () => {
    const avec = SLUGS.filter((slug) =>
      USAGES_IA_VILLES[slug]!.some(
        (id) => id.startsWith("tableau-bord-") || id.startsWith("agents-"),
      ),
    );
    expect(avec.length, avec.join(", ")).toBeLessThanOrEqual(Math.floor(SLUGS.length / 4));
  });

  it("aucune fin de phrase (trois derniers mots) n'est répétée plus de trois fois", () => {
    const fins = new Map<string, number>();
    for (const slug of SLUGS) {
      for (const texte of EXEMPLES_IA_VILLES[slug]!) {
        const cle = normaliser(texte).slice(-3).join(" ");
        fins.set(cle, (fins.get(cle) ?? 0) + 1);
      }
    }
    for (const [cle, n] of fins) expect(n, cle).toBeLessThanOrEqual(3);
  });

  it("« remplace le tableur » apparaît au plus trois fois au total", () => {
    const tous = SLUGS.flatMap((slug) => EXEMPLES_IA_VILLES[slug]!).join(" ");
    expect((tous.match(/remplace le tableur/gi) ?? []).length).toBeLessThanOrEqual(3);
  });

  it("aucune formule de gain implicite (« plus vite », « rapidement », « évite », « gagn- »…)", () => {
    for (const slug of SLUGS) {
      for (const texte of EXEMPLES_IA_VILLES[slug]!) {
        expect(texte, slug).not.toMatch(
          /plus vite|réduit|moins de|rapidement|facilement|évite|gagn|économis|simplifi/i,
        );
      }
    }
  });

  it("au plus quatre phrases commencent par « Pour une PME » ou « Chez un industriel »", () => {
    const n = SLUGS.flatMap((slug) => EXEMPLES_IA_VILLES[slug]!).filter((t) =>
      /^(Pour une PME|Chez un industriel)/.test(t),
    ).length;
    expect(n).toBeLessThanOrEqual(4);
  });

  it("les usages génériques (sécurité informatique, pannes) servent au plus deux villes", () => {
    for (const id of ["dsi-securite", "met-ind-pannes"]) {
      const villes = SLUGS.filter((slug) => USAGES_IA_VILLES[slug]!.includes(id));
      expect(villes.length, `${id} : ${villes.join(", ")}`).toBeLessThanOrEqual(2);
    }
  });

  it("chaque ville parle à des TPE et à des PME", () => {
    for (const slug of SLUGS) {
      const cibles = USAGES_IA_VILLES[slug]!.map((id) => usageParId.get(id)!.cibles);
      expect(
        cibles.some((c) => c === "TPE" || c === "TPE+PME"),
        `${slug} TPE`,
      ).toBe(true);
      expect(
        cibles.some((c) => c === "PME" || c === "TPE+PME"),
        `${slug} PME`,
      ).toBe(true);
    }
  });

  it("chaque secteur annoncé pour une ville figure dans ses données économiques", () => {
    const parSlug = new Map(VILLES.map((v) => [v.slug, v] as const));
    for (const slug of SLUGS) {
      const texte = textesDe(parSlug.get(slug)?.economicData).toLowerCase();
      expect(texte.length, `${slug} : données économiques absentes`).toBeGreaterThan(0);
      for (const secteur of SECTEURS_VILLES[slug]!) {
        expect(MOTS_CLES_SECTEURS[secteur]!.test(texte), `${slug} : ${secteur}`).toBe(true);
      }
    }
  });

  it("chaque usage choisi correspond aux secteurs réels de la ville", () => {
    for (const slug of SLUGS) {
      const secteursVille = new Set(SECTEURS_VILLES[slug]!);
      for (const id of USAGES_IA_VILLES[slug]!) {
        const usage = usageParId.get(id)!;
        const compatible =
          usage.secteurs === "tous" || usage.secteurs.some((secteur) => secteursVille.has(secteur));
        expect(compatible, `${slug} : ${id}`).toBe(true);
      }
    }
  });

  // ─── Catalogue ──────────────────────────────────────────────────────────
  it("le catalogue contient au moins cent usages, avec des identifiants uniques", () => {
    expect(CATALOGUE_USAGES_IA.length).toBeGreaterThanOrEqual(100);
    const ids = CATALOGUE_USAGES_IA.map((u) => u.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("tous les champs du catalogue sont remplis et valides", () => {
    for (const usage of CATALOGUE_USAGES_IA) {
      expect(usage.id.trim().length, usage.id).toBeGreaterThan(0);
      expect(usage.titre.trim().length, usage.id).toBeGreaterThan(0);
      expect(usage.avantApres.trim().length, usage.id).toBeGreaterThan(0);
      expect(FONCTIONS_USAGES).toContain(usage.fonction);
      expect(["TPE", "PME", "TPE+PME"]).toContain(usage.cibles);
      if (usage.secteurs !== "tous") {
        expect(usage.secteurs.length, usage.id).toBeGreaterThan(0);
        for (const secteur of usage.secteurs) expect(SECTEURS_USAGES).toContain(secteur);
      }
    }
  });

  it("le catalogue n'emploie ni chiffre, ni jargon, ni mot interdit", () => {
    for (const usage of CATALOGUE_USAGES_IA) {
      const texte = `${usage.titre} ${usage.avantApres}`;
      for (const motif of [...MOTS_INTERDITS, ...JARGON]) {
        expect(motif.test(texte), `${usage.id} : ${String(motif)}`).toBe(false);
      }
    }
  });

  it("chaque avant-après du catalogue décrit bien le présent et le futur", () => {
    for (const usage of CATALOGUE_USAGES_IA) {
      expect(usage.avantApres, usage.id).toMatch(/aujourd'hui/i);
      expect(usage.avantApres, usage.id).toMatch(/demain/i);
    }
  });

  it("propage l'exemple jusqu'au verdict de la porte de qualité", () => {
    const pilotes = new Set(["paris", "lille", "marseille", "lyon"]);
    const lignes = rapportVilles().filter((l) => pilotes.has(l.slug));
    expect(lignes).toHaveLength(pilotes.size);
    for (const ligne of lignes) {
      const raisons = ligne.raisons.join(" ");
      expect(raisons, ligne.slug).not.toMatch(/exemple concret d'usage de l'IA absent/);
      expect(raisons, ligne.slug).not.toMatch(/exemple d'usage de l'IA trop court/);
    }
  }, 120_000);
});
