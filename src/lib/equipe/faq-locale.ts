/**
 * Deux questions d'intention LOCALISÉE de la FAQ d'une fiche (module PUR) : « Qui peut m'aider à
 * mettre l'IA dans mon entreprise à {Ville} ? » et « Que peut faire l'IA pour une entreprise
 * {en Région} ? ». Réponses courtes (40 à 60 mots), factuelles : la Journée IA d'abord, puis des
 * solutions concrètes en bénéfices. Ville et région seulement, jamais la rue.
 */
import { tirerExemples } from "./exemples-concrets";
import type { QuestionFiche } from "./contenu";

export interface LieuFaq {
  ville?: string;
  region?: { slug: string; nameFr: string };
}

export const MOTS_MIN = 40;
export const MOTS_MAX = 60;

const PREPOSITIONS_REGION: Readonly<Record<string, string>> = {
  "hauts-de-france": "dans les",
  "pays-de-la-loire": "dans les",
  "grand-est": "dans le",
  "la-reunion": "à",
  mayotte: "à",
};

export function nbMots(t: string): number {
  return t.split(/\s+/).filter((m) => m !== "").length;
}

/** « à Brest », « au Havre », « aux Mureaux ». */
function aVille(nom: string): string {
  if (nom.startsWith("Le ")) return `au ${nom.slice(3)}`;
  if (nom.startsWith("Les ")) return `aux ${nom.slice(4)}`;
  return `à ${nom}`;
}

function enRegion(r: { slug: string; nameFr: string }): string {
  return `${PREPOSITIONS_REGION[r.slug] ?? "en"} ${r.nameFr}`;
}

function liste(noms: ReadonlyArray<string>): string {
  if (noms.length <= 1) return noms.join("");
  return `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
}

/** Libellés d'exemples du tirage du slug, à partir de `debut`, jusqu'à ce que la réponse tienne en `MOTS_MAX`. */
function assembler(slug: string, debut: number, fabrique: (solutions: string) => string): string {
  const tirage = tirerExemples(slug).map((x) => x.libelle);
  const pioche = [...tirage.slice(debut), ...tirage.slice(0, debut)];
  for (let n = 3; n >= 1; n--) {
    const texte = fabrique(liste(pioche.slice(0, n)));
    if (nbMots(texte) <= MOTS_MAX) return texte;
  }
  return fabrique(pioche[0] ?? "");
}

/** Villes que la FAQ locale n'affiche jamais (règle éditoriale du dépôt). */
function lieuAutorise(texte: string): boolean {
  return !/grenobl/i.test(texte);
}

export function faqLocalisee(prenom: string, slug: string, lieu: LieuFaq): QuestionFiche[] {
  const ville = lieu.ville && lieuAutorise(lieu.ville) ? lieu.ville.trim() : "";
  const region = lieu.region && lieuAutorise(lieu.region.nameFr) ? lieu.region : undefined;
  const faq: QuestionFiche[] = [];
  const secteurGeo = region ? `, ${enRegion(region)}` : "";
  if (ville) {
    faq.push({
      id: "faq-local-ville",
      question: `Qui peut m'aider à mettre l'IA dans mon entreprise ${aVille(ville)} ?`,
      answer: assembler(
        slug,
        0,
        (s) =>
          `${prenom} accompagne les dirigeants de TPE, de PME, d'ETI, d'associations et de fédérations ${aVille(ville)}${secteurGeo}. Tout commence par la Journée IA d'Axion-IA.com, qui analyse votre entreprise. Elle débouche sur des solutions concrètes : ${s}. La Journée IA se prolonge par la formation de votre équipe.`,
      ),
      origine: "locale",
    });
  }
  if (region) {
    faq.push({
      id: "faq-local-region",
      question: `Que peut faire l'IA pour une entreprise ${enRegion(region)} ?`,
      answer: assembler(
        slug,
        2,
        (s) =>
          `Pour une entreprise ou une organisation ${enRegion(region)}${ville ? `, comme ${aVille(ville)}` : ""}, Axion-IA.com commence par la Journée IA, qui analyse l'entreprise. Elle débouche sur des solutions concrètes : ${s}. ${prenom} vous met en relation avec Axion-IA.com, qui vous accompagne puis forme votre équipe.`,
      ),
      origine: "locale",
    });
  }
  return faq;
}
