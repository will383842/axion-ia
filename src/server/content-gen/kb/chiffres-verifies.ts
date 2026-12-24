/**
 * Liste FERMÉE des chiffres publics que les générateurs de blog ont le droit de citer
 * en plus des faits fournis dans leur prompt (audit blog/RAG 24/10/2026).
 *
 * Règle d'alimentation : une entrée n'est ajoutée qu'après vérification sur la source
 * officielle (URL https réelle, date de consultation). Sans source vérifiée, on n'ajoute
 * rien : la liste reste vide et les prompts disent alors « aucun chiffre hors faits fournis ».
 * Aucun chiffre attribué à Axion-IA, aucune promesse, aucun prix.
 */

import { CHIFFRES_PUBLICS } from "@/content/chiffres-publics";

export interface ChiffreVerifie {
  /** Valeur telle qu'on peut l'écrire dans un article (ex. « 12 % »). */
  readonly valeur: string;
  /** Ce que mesure le chiffre, en une phrase complète avec son périmètre. */
  readonly libelle: string;
  /** Année du chiffre (ex. 2025) quand la source la donne ; jamais devinée. Elle s'écrit dans la même phrase. */
  readonly annee?: number;
  /** Nom de l'organisme source (ex. « Insee »). */
  readonly source: string;
  /** Adresse https de la page officielle où le chiffre figure. */
  readonly url: string;
  /** Date de vérification, au format AAAA-MM-JJ. */
  readonly date: string;
}

/** Vide tant qu'aucun chiffre n'a été vérifié sur sa source publique. */
export const CHIFFRES_VERIFIES: readonly ChiffreVerifie[] = [];

/** Le registre relu sur source primaire (`src/content/chiffres-publics.ts`), au format des prompts. */
export function chiffresDepuisRegistre(): readonly ChiffreVerifie[] {
  return CHIFFRES_PUBLICS.map((c) => ({
    // Les dates de l'AI Act ont l'unité technique « date » : elle ne s'écrit pas.
    valeur: c.unite === "date" ? c.valeur : `${c.valeur} ${c.unite}`,
    libelle: c.citation,
    annee: c.annee,
    source: c.source,
    url: c.url,
    date: c.consulteLe,
  }));
}

/** Éteint par défaut : seul `CONTENU_CHIFFRES_REGISTRE_V1=true` donne le registre aux générateurs. */
export function chiffresPourGenerateurs(
  env: Readonly<Record<string, string | undefined>> = process.env,
): readonly ChiffreVerifie[] {
  return env.CONTENU_CHIFFRES_REGISTRE_V1 === "true" ? chiffresDepuisRegistre() : CHIFFRES_VERIFIES;
}

/** Règle commune des prompts : un chiffre n'existe que s'il est sourcé, daté et lié. */
export const REGLE_CHIFFRES_SOURCES =
  "Un chiffre = valeur + année + source nommée + lien, dans la même phrase. Un chiffre seulement s'il figure dans les faits fournis ou dans la section CHIFFRES VÉRIFIÉS (quand elle existe) ; sinon aucun chiffre, écris qualitativement. Aucun chiffre inventé, aucun chiffre attribué à Axion-IA.com.";

/** Délais : Axion-IA.com n'en promet aucun ; une source publique peut en fournir un. */
export const REGLE_DELAIS_GEO =
  "aucun délai promis par Axion-IA.com ; un délai venant d'une source publique est permis, avec sa source et son année";

/** Taille des paragraphes, pour tous les anciens générateurs (sans dépendre de CONTENU_LISIBILITE_V2). */
export const REGLE_PARAGRAPHES_GEO =
  "paragraphes de 2 à 4 phrases, 70 mots au plus, une idée par paragraphe";

/** Bornes de la FAQ des articles. */
export const FAQ_MIN = 5;
export const FAQ_MAX = 8;

/** Consigne FAQ : vraies questions de dirigeants, réponses citables. */
export const REGLE_FAQ_GEO = `"faq" : ${FAQ_MIN} à ${FAQ_MAX} questions qu'un dirigeant pose sur ce sujet, en phrase entière, sujet nommé, dont 2 variantes longues (taille ou secteur). Chaque réponse fait 40 à 60 mots et sa première phrase répond seule.`;

/** Plan imposé : la réponse d'abord, Axion-IA.com une seule fois, à la fin. */
export const REGLE_PLAN_GEO =
  "dans cet ordre : la réponse à la question du lecteur → les critères pour choisir ou juger → les étapes à suivre → les erreurs à éviter → coûts et délais sourcés (source publique nommée avec son année, sinon qualitatif) → UNE seule section « comment Axion-IA.com s'y prend » (méthode et livrables, sans promesse). Pas de section « ROI & preuves » ni « cas d'usage réels » sans faits fournis.";

/** Défauts du nombre de questions de la FAQ (liste vide = valide). */
export function defautsFaq(faq: unknown): string[] {
  const n = Array.isArray(faq) ? faq.length : 0;
  return n >= FAQ_MIN && n <= FAQ_MAX
    ? []
    : [`la FAQ compte ${n} question(s) : il en faut de ${FAQ_MIN} à ${FAQ_MAX}`];
}

/** Dernier recours : au-delà de 8 questions, on garde les 8 premières ; en dessous de 5, rien à inventer. */
export function borneFaq<T>(faq: ReadonlyArray<T>): ReadonlyArray<T> {
  return faq.length > FAQ_MAX ? faq.slice(0, FAQ_MAX) : faq;
}

/**
 * Section de prompt listant les chiffres vérifiés.
 * Renvoie une chaîne vide quand la liste est vide (le prompt reste inchangé).
 */
export function sectionChiffresVerifies(
  liste: readonly ChiffreVerifie[] = chiffresPourGenerateurs(),
): string {
  if (liste.length === 0) return "";
  const lignes = liste.map(
    (c) =>
      `- ${c.valeur} : ${c.libelle} (${c.source}${c.annee ? `, ${c.annee}` : ""}, vérifié le ${c.date}, ${c.url})`,
  );
  return `\n## CHIFFRES VÉRIFIÉS (liste fermée : aucun autre chiffre n'est permis hors faits fournis)\n${lignes.join("\n")}\n`;
}
