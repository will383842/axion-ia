/**
 * Tous les textes visibles d'une page (jetons déjà remplacés), rangés par zone. Sert au contrôle. Module pur.
 */
import { avantagesVisibles } from "./avantages";
import type { ChiffresPages } from "./chiffres";
import { lignesTableau } from "./chiffres";
import { conditions, formuleCourte, formuleLongue } from "./formules";
import type { PageApporteur } from "./types";

export interface Zone {
  nom: string;
  textes: string[];
}

/** Champs qui ne s'affichent pas. */
const MUETS = new Set([
  "type",
  "sources",
  "lien",
  "origine",
  "etat",
  "forme",
  "taille",
  "artisan",
  "slugs",
  "adresse",
  "id",
  "fond",
  "accent",
  "dessin",
]);

function chaines(v: unknown, sortie: string[]): void {
  if (typeof v === "string") sortie.push(v);
  else if (Array.isArray(v)) v.forEach((x) => chaines(x, sortie));
  else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) if (!MUETS.has(k)) chaines(x, sortie);
  }
}

export function zones(page: PageApporteur, c: ChiffresPages): Zone[] {
  const haut = [page.h1, page.reponse, ...(page.chapo ? [page.chapo] : [])];
  const z: Zone[] = [{ nom: "haut", textes: [...haut, ...(page.illustration.mots ?? [])] }];
  for (const s of page.sections) {
    const t: string[] = [s.intertitre, ...(s.chapo ? [s.chapo] : [])];
    const b = s.bloc;
    chaines(b, t);
    if (b.type === "formule") {
      t.push(b.forme === "longue" ? formuleLongue(c) : formuleCourte(c), ...conditions(c));
    }
    if (b.type === "avantages") {
      for (const a of avantagesVisibles(page.avantages, c)) t.push(a.titre, a.texte);
    }
    if (b.type === "tableau-commission") {
      for (const l of lignesTableau(c)) t.push(`${l.nombre} : ${l.calcul} = ${l.total}`);
    }
    z.push({ nom: s.id, textes: t });
  }
  if (page.faitMetier) z.push({ nom: "fait-metier", textes: [page.faitMetier.texte] });
  if (page.questions.length > 0) {
    z.push({
      nom: "questions",
      textes: [
        ...(page.questionsIntertitre ? [page.questionsIntertitre] : []),
        ...page.questions.flatMap((q) => [q.question, q.reponse]),
      ],
    });
  }
  z.push({ nom: "appel", textes: [page.appel.intertitre, page.appel.texte] });
  return z;
}

/** Le texte propre à la page : sans la formule, les conditions ni le bloc avantages. */
export function textesPropres(page: PageApporteur, c: ChiffresPages): string[] {
  const communs = [formuleLongue(c), formuleCourte(c), ...conditions(c)];
  const sansAvantages = { ...page, avantages: [] };
  return zones(sansAvantages, c)
    .flatMap((z) => z.textes)
    .map((t) => communs.reduce((acc, x) => acc.split(x).join(". "), t));
}

/** Textes de la formule, des conditions et des avantages, tels qu'ils s'affichent. */
export function textesCommuns(page: PageApporteur, c: ChiffresPages): string[] {
  const communs = [formuleLongue(c), formuleCourte(c), ...conditions(c)];
  const tout = zones(page, c).flatMap((z) => z.textes);
  const sortie: string[] = [];
  for (const t of tout) {
    for (const x of communs) if (t.includes(x)) sortie.push(x);
  }
  if (page.sections.some((s) => s.bloc.type === "avantages")) {
    for (const a of avantagesVisibles(page.avantages, c)) sortie.push(a.titre, a.texte);
  }
  return sortie;
}
