/**
 * Tous les textes visibles d'une page (jetons déjà remplacés), rangés par zone. Sert au contrôle. Module pur.
 */
import { avantagesVisibles } from "./avantages";
import type { ChiffresPages } from "./chiffres";
import { euros, lignesTableau } from "./chiffres";
import {
  conditions,
  formuleCourte,
  formuleLongue,
  mentionPaliers,
  mentionReperes,
  reperes,
  ETAPES_DU_FLYER,
  FLYERS,
  NOTE_DES_FLYERS,
  PISTES,
  TEMPS_DU_CHALLENGE,
  textePalier,
} from "./formules";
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

function textesReperes(c: ChiffresPages): string[] {
  return [...reperes(c).map((r) => `${r.fort} ${r.texte}`), mentionReperes(c)];
}

/** Ce que toutes les pages montrent avec les mêmes mots. */
function textesDesFlyers(): string[] {
  return [...FLYERS.map((f) => f.titre), ...PISTES, ...ETAPES_DU_FLYER, NOTE_DES_FLYERS];
}

function communs(c: ChiffresPages): string[] {
  return [
    ...textesReperes(c),
    formuleLongue(c),
    formuleCourte(c),
    ...conditions(c),
    ...TEMPS_DU_CHALLENGE,
    ...textesDesFlyers(),
  ].sort((a, b) => b.length - a.length); // les plus longs d'abord : un repère est un morceau de la formule
}

export function zones(page: PageApporteur, c: ChiffresPages): Zone[] {
  const haut = [page.h1, page.reponse, ...(page.chapo ? [page.chapo] : [])];
  const z: Zone[] = [{ nom: "haut", textes: [...haut, ...(page.illustration.mots ?? [])] }];
  z.push({ nom: "reperes", textes: textesReperes(c) });
  for (const s of page.sections) {
    const t: string[] = [s.intertitre, ...(s.chapo ? [s.chapo] : [])];
    const b = s.bloc;
    chaines(b, t);
    if (b.type === "formule") {
      t.push(b.forme === "longue" ? formuleLongue(c) : formuleCourte(c), ...conditions(c));
    }
    if (b.type === "paliers" && c.affiches) {
      for (const p of b.paliers)
        t.push(`${euros(p.nombre * c.commissionEur)} HT ${textePalier(p.nombre)}`);
      t.push(`+ ${c.taux} ${mentionPaliers()}`);
    }
    if (b.type === "avantages") {
      for (const a of avantagesVisibles(page.avantages, c)) t.push(a.titre, a.texte);
    }
    if (b.type === "tableau-commission") {
      for (const l of lignesTableau(c)) t.push(`${l.nombre} : ${l.calcul} = ${l.total}`);
    }
    z.push({ nom: s.id, textes: t });
  }
  if (page.challenges) {
    z.push({
      nom: "challenges",
      textes: [page.challenges.intertitre, page.challenges.texte, ...TEMPS_DU_CHALLENGE],
    });
  }
  if (page.premierClient) {
    const p = page.premierClient;
    z.push({
      nom: "premier-client",
      textes: [p.intertitre, p.connaissances, p.visites, ...textesDesFlyers()],
    });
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
  const aRetirer = communs(c);
  const sansAvantages = { ...page, avantages: [] };
  return zones(sansAvantages, c)
    .flatMap((z) => z.textes)
    .map((t) => aRetirer.reduce((acc, x) => acc.split(x).join(". "), t));
}

/** Textes de la formule, des conditions et des avantages, tels qu'ils s'affichent. */
export function textesCommuns(page: PageApporteur, c: ChiffresPages): string[] {
  const cherches = communs(c);
  const tout = zones(page, c).flatMap((z) => z.textes);
  const sortie: string[] = [];
  for (const t of tout) {
    let reste = t;
    for (const x of cherches) {
      if (!reste.includes(x)) continue;
      sortie.push(x);
      reste = reste.split(x).join(". ");
    }
  }
  if (page.sections.some((s) => s.bloc.type === "avantages")) {
    for (const a of avantagesVisibles(page.avantages, c)) sortie.push(a.titre, a.texte);
  }
  return sortie;
}
