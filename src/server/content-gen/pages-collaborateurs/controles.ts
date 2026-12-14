/**
 * Contrôles déterministes d'une section améliorée : sans réseau. Une section qui a un constat garde le texte d'origine.
 */
import { faitsAbsentsDesReponses } from "@/lib/equipe/fidelite-faits";
import { corrigerMarque } from "@/lib/equipe/corriger-marque";
import { motsInterdits } from "@/lib/equipe/garde-independance";
import { detecterTutoiement } from "../quality/vouvoiement";
import {
  estJamaisAuModele,
  questionsEnvoyeesAuModele,
  type IdQuestion,
} from "./questions-envoyees";

export type CodeConstat =
  | "vide"
  | "trop_long"
  | "trop_court"
  | "chiffre_nouveau"
  | "fait_absent"
  | "prix"
  | "coordonnee"
  | "mot_interdit"
  | "grenoble"
  | "tutoiement"
  | "mention_ia"
  | "balise"
  | "question_interdite"
  | "section_inconnue";

const NOMBRE = /\d+(?:[.,]\d+)?/g;
const PRIX =
  /(\d[\d\s.,]*\s?(€|euros?|EUR)|\b(HT|TTC)\b|\bgratuit|\btarif|\bprix\b|\bcommission|\bremise)/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const TELEPHONE = /(?:\+33|0)\s?[1-9](?:[\s.-]?\d{2}){4}/;
const URL_ = /https?:\/\/\S+|www\.\S+/i;
const RESEAU = /linkedin|instagram|facebook/i;
const MENTION_IA =
  /(?:g[ée]n[ée]r[ée]|r[ée]dig[ée]|[ée]crit|cr[ée][ée]|produit)e?s? par (?:l'|l’|une? |des )?(?:ia|intelligence artificielle)|texte g[ée]n[ée]r[ée]/i;
const BALISE = /[<>#*`]|^\s*[-•]/m;

export function controlerSection(
  id: IdQuestion,
  origine: string,
  ameliorePropre: string,
  opts: {
    max: number;
    villePropre: string | null;
    developpement?: boolean;
    reponses?: ReadonlyArray<string>;
  },
): CodeConstat[] {
  if (estJamaisAuModele(id)) return ["question_interdite"];
  if (!questionsEnvoyeesAuModele().some((q) => q.id === id)) return ["section_inconnue"];
  const amelioree = corrigerMarque(ameliorePropre);
  const c: CodeConstat[] = [];
  if (amelioree.trim() === "") return ["vide"];
  // Lot 2b (consigne v2) : une réponse courte (< 200 caractères) peut être développée jusqu'à 3 fois sa longueur.
  const facteur = opts.developpement && origine.length < 200 ? 3 : 1.3;
  if (amelioree.length > opts.max || amelioree.length > facteur * origine.length)
    c.push("trop_long");
  if (origine.length >= 60 && amelioree.length < 0.8 * origine.length) c.push("trop_court");
  const connus = new Set((origine.match(NOMBRE) ?? []).map((n) => n.replace(",", ".")));
  if ((amelioree.match(NOMBRE) ?? []).some((n) => !connus.has(n.replace(",", ".")))) {
    c.push("chiffre_nouveau");
  }
  // Lot 10 : un fait daté, chiffré ou nommé absent des réponses de la personne = majeur, la section garde l'origine.
  if (
    faitsAbsentsDesReponses(amelioree, opts.reponses ?? [origine], {
      permis: [opts.villePropre ?? ""],
    }).length > 0
  ) {
    c.push("fait_absent");
  }
  if (PRIX.test(amelioree)) c.push("prix");
  if (
    EMAIL.test(amelioree) ||
    TELEPHONE.test(amelioree) ||
    URL_.test(amelioree) ||
    RESEAU.test(amelioree)
  ) {
    c.push("coordonnee");
  }
  if (
    motsInterdits(amelioree, "public", { villePropre: opts.villePropre, marqueCorrigee: true })
      .length > 0
  ) {
    c.push("mot_interdit");
  }
  if (/grenoble/i.test(amelioree) && !/grenoble/i.test(opts.villePropre ?? "")) c.push("grenoble");
  if (detecterTutoiement(amelioree).tutoie) c.push("tutoiement");
  if (MENTION_IA.test(amelioree)) c.push("mention_ia");
  if (BALISE.test(amelioree)) c.push("balise");
  return c;
}

/**
 * Repli par section : une section avec au moins un constat garde le texte d'origine ; une clé inconnue
 * ou interdite renvoyée par le modèle est ignorée (et notée) ; une section oubliée garde l'origine.
 */
export function retenirSections(
  origine: Record<IdQuestion, string>,
  amelioree: Record<IdQuestion, string>,
  opts: { villePropre: string | null; developpement?: boolean },
): { retenues: Record<IdQuestion, string>; constats: Record<IdQuestion, CodeConstat[]> } {
  const envoyees = new Map(questionsEnvoyeesAuModele().map((q) => [q.id, q] as const));
  const retenues: Record<IdQuestion, string> = {};
  const constats: Record<IdQuestion, CodeConstat[]> = {};
  for (const id of Object.keys(amelioree)) {
    if (estJamaisAuModele(id)) constats[id] = ["question_interdite"];
    else if (!envoyees.has(id)) constats[id] = ["section_inconnue"];
  }
  for (const [id, q] of envoyees) {
    const o = origine[id];
    if (typeof o !== "string" || o.trim() === "") continue;
    const a = amelioree[id];
    const c =
      typeof a === "string"
        ? controlerSection(id, o, a, {
            max: q.max,
            villePropre: opts.villePropre,
            ...(opts.developpement ? { developpement: true } : {}),
            reponses: Object.values(origine),
          })
        : ["vide" as const];
    if (c.length > 0) {
      constats[id] = c;
      retenues[id] = corrigerMarque(o);
    } else {
      retenues[id] = corrigerMarque(a as string);
    }
  }
  return { retenues, constats };
}
