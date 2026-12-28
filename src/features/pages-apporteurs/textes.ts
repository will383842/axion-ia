/**
 * Tous les textes visibles d'une page (jetons déjà remplacés), rangés par zone. Sert au contrôle. Module pur.
 */
import {
  APERCU_CARTE_AFFICHE,
  LIGNE_LIEU,
  MENTION_EXEMPLE,
  PASTILLES,
  REASSURANCES,
  SOUS_BOUTON,
  motsDesApercus,
} from "./apercus/mots";
import { PARRAINAGE_AFFICHE, avantagesVisibles } from "./avantages";
import type { ChiffresPages } from "./chiffres";
import { euros, lignesTableau } from "./chiffres";
import {
  conditions,
  debutPalierTaux,
  formuleCourte,
  formuleLongue,
  ligneParrainage,
  mentionPaliers,
  mentionReperes,
  reperes,
  ETAPES_DU_FLYER,
  ETIQUETTES_FORMULE,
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
  /** Constantes de la zone que le contrôle des mots ne lit pas (elles ne viennent d'aucun contenu). */
  exemptes?: string[];
}

/**
 * La page a reçu les textes de la nouvelle trame (lot D) : ses zones portent les blocs neufs. Sans eux, les zones
 * restent celles de la trame en ligne. La branche « sans » tombe avec le lot C et la migration.
 */
export function trameEnvie(page: PageApporteur): boolean {
  return page.accroche !== undefined || page.vitrine !== undefined;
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

/** Les flyers : trame en ligne (titres et pistes affichés), ou nouvelle trame (étapes et note seules). */
function textesDesFlyers(envie: boolean): string[] {
  const commun = [...ETAPES_DU_FLYER, NOTE_DES_FLYERS];
  return envie ? commun : [...FLYERS.map((f) => f.titre), ...PISTES, ...commun];
}

/** Phrases communes retirées même au milieu d'un texte. */
function communs(c: ChiffresPages): string[] {
  return [
    ...textesReperes(c),
    formuleLongue(c),
    formuleCourte(c),
    ...conditions(c),
    ...TEMPS_DU_CHALLENGE,
  ].sort((a, b) => b.length - a.length); // les plus longs d'abord : un repère est un morceau de la formule
}

/** Textes communs comptés seulement quand ils sont un texte entier : trop courts pour être découpés dans une phrase. */
function communsEntiers(c: ChiffresPages): ReadonlySet<string> {
  return new Set([
    ...textesDesFlyers(false),
    ...PASTILLES(c),
    SOUS_BOUTON,
    LIGNE_LIEU,
    ...REASSURANCES,
    ...motsDesApercus(),
    MENTION_EXEMPLE,
    ligneParrainage(),
    ...ETIQUETTES_FORMULE,
  ]);
}

export function zones(page: PageApporteur, c: ChiffresPages): Zone[] {
  const envie = trameEnvie(page);
  const haut = [
    page.h1,
    ...(page.accroche ? [page.accroche] : []),
    page.reponse,
    ...(page.chapo ? [page.chapo] : []),
    ...(page.illustration.mots ?? []),
    ...(envie ? [...PASTILLES(c), mentionReperes(c), SOUS_BOUTON, LIGNE_LIEU] : []),
  ];
  const z: Zone[] = [{ nom: "haut", textes: haut }];
  if (!envie) z.push({ nom: "reperes", textes: textesReperes(c) });
  for (const s of page.sections) {
    const t: string[] = [s.intertitre, ...(s.chapo ? [s.chapo] : [])];
    const b = s.bloc;
    chaines(b, t);
    if (b.type === "formule") {
      if (c.affiches) t.push(...ETIQUETTES_FORMULE);
      t.push(b.forme === "longue" ? formuleLongue(c) : formuleCourte(c), ...conditions(c));
    }
    if (b.type === "paliers" && c.affiches) {
      for (const p of b.paliers)
        t.push(`${euros(p.nombre * c.commissionEur)} HT ${textePalier(p.nombre)}`);
      t.push(`${debutPalierTaux(c)} ${mentionPaliers()}`);
    }
    if (b.type === "avantages") {
      for (const a of avantagesVisibles(page.avantages, c)) t.push(a.titre, a.texte);
    }
    if (b.type === "tableau-commission") {
      for (const l of lignesTableau(c)) t.push(`${l.nombre} : ${l.calcul} = ${l.total}`);
    }
    z.push({ nom: s.id, textes: t });
  }
  if (page.vitrine) {
    const v = page.vitrine;
    const mots = [...motsDesApercus(), MENTION_EXEMPLE];
    z.push({
      nom: "vitrine",
      textes: [
        v.intertitre,
        v.espace,
        v.pageWeb,
        ...(APERCU_CARTE_AFFICHE ? [v.carte] : []),
        ...mots,
      ],
      exemptes: mots,
    });
  }
  if (page.challenges) {
    const parrainage = envie && PARRAINAGE_AFFICHE ? [ligneParrainage()] : [];
    z.push({
      nom: "challenges",
      textes: [
        page.challenges.intertitre,
        page.challenges.texte,
        ...TEMPS_DU_CHALLENGE,
        ...parrainage,
      ],
      exemptes: parrainage,
    });
  }
  if (page.premierClient) {
    const p = page.premierClient;
    z.push({
      nom: "premier-client",
      textes: [p.intertitre, p.connaissances, p.visites, ...textesDesFlyers(envie)],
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
  z.push({
    nom: "appel",
    textes: [page.appel.intertitre, page.appel.texte, ...(envie ? REASSURANCES : [])],
  });
  return z;
}

/** Le texte propre à la page : sans la formule, les conditions ni le bloc avantages. */
export function textesPropres(page: PageApporteur, c: ChiffresPages): string[] {
  const aRetirer = communs(c);
  const entiers = communsEntiers(c);
  const sansAvantages = { ...page, avantages: [] };
  return zones(sansAvantages, c)
    .flatMap((z) => z.textes)
    .filter((t) => !entiers.has(t))
    .map((t) => aRetirer.reduce((acc, x) => acc.split(x).join(". "), t));
}

/** Textes de la formule, des conditions et des avantages, tels qu'ils s'affichent. */
export function textesCommuns(page: PageApporteur, c: ChiffresPages): string[] {
  const cherches = communs(c);
  const entiers = communsEntiers(c);
  const tout = zones(page, c).flatMap((z) => z.textes);
  const sortie: string[] = [];
  for (const t of tout) {
    if (entiers.has(t)) {
      sortie.push(t);
      continue;
    }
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
