/**
 * Le contrôle bloquant (plan 13, B.8 et F). Un seul moteur, lancé par `__tests__/controle-bloquant.spec.ts` et par
 * `node scripts/pages-apporteurs/controle.mjs`. Il lit tous les contenus présents, ouverts ou non.
 * `erreurs` : la PR est rouge. `blocages` : la page est écrite mais ne peut pas encore s'ouvrir.
 * Lit des fichiers du dépôt : jamais importé par une page.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";

import { faqPrincipale } from "@/components/recrutement/landings/faq";
import { chiffresApporteurs } from "@/components/recrutement/landings/chiffres";
import {
  APPORTEURS_QUESTIONS_LLMS,
  EN_BREF_APPORTEURS_CORPS,
} from "@/content/recrutement/en-bref-apporteurs";
import { FAQ } from "@/app/[locale]/devenir-commercial-ia/_v2027/contenu-2027";

import { AVANTAGES } from "./avantages";
import { ILLUSTRATIONS_DU_SOCLE } from "./blocs/Illustration";
import { chiffresPages, type ChiffresPages } from "./chiffres";
import { DESSINS_QUESTION } from "./illustrations/HeroQuestion";
import { CATALOGUE } from "./illustrations/types";
import { developper } from "./jetons";
import { DROIT_VERIFIE, type RelectureDroit } from "./interrupteurs";
import { LIENS_SITE, estOfficiel } from "./liens";
import { ETIQUETTE_SITUATION, tournuresInterditesApporteurs } from "./mots-interdits";
import { blocagesOuverture, type CasPublie } from "./publication";
import { NOM_GABARIT, entreeParSlug } from "./registre";
import {
  communes,
  mots,
  phrases,
  ressemblance,
  suites,
  TAILLE_TEXTE_PROPRE,
  textePropre,
} from "./ressemblance";
import { textesCommuns, textesPropres, zones } from "./textes";
import {
  BLOCS_SANS_FAIT,
  pageSchema,
  type EntreeRegistre,
  type Famille,
  type PageApporteur,
  type Source,
  type TypeBloc,
} from "./types";

export const SEUILS: Readonly<Record<Famille, { ressemblance: number; propre: number }>> = {
  argent: { ressemblance: 0.2, propre: 0.85 },
  guide: { ressemblance: 0.2, propre: 0.85 },
  comparatif: { ressemblance: 0.2, propre: 0.85 },
  situation: { ressemblance: 0.2, propre: 0.85 },
  profil: { ressemblance: 0.25, propre: 0.8 },
  metier: { ressemblance: 0.25, propre: 0.8 },
  question: { ressemblance: 0.25, propre: 0.8 },
  sommaire: { ressemblance: 0.25, propre: 0.8 },
};
export const PHRASES_COMMUNES_MAX = 3;
export const PART_COMMUNE_MAX = 0.25;
export const MOTS_PAR_PARAGRAPHE_MAX = 40;
/** Accroche et vitrine exigées sur les pages datées. */
export const ENVIE_EXIGEE: boolean = true;
/** La consigne de rédaction (lot D) demandait 14 à 24 mots. */
export const ACCROCHE_MOTS = [8, 24] as const;
export const LEGENDE_MOTS = [16, 30] as const;
/** Les légendes de la vitrine et le mot que chacune doit dire. */
const LEGENDES = [
  ["espace", /espace/i],
  ["pageWeb", /page/i],
  ["carte", /carte/i],
] as const;
/** Questions par page : visibilité dans la recherche et les réponses des IA (Will, 27/12/2026). */
export const QUESTIONS_MIN = 6;
export const QUESTIONS_MAX = 9;
/** Deux questions de deux pages qui partagent plus de cette part de leurs mots disent la même chose. */
export const QUESTIONS_PROCHES_MAX = 0.75;

/** Suite des blocs imposée par famille (B.4) : présents, dans cet ordre (d'autres blocs peuvent s'intercaler). */
export const SUITES: Readonly<Record<Famille, ReadonlyArray<ReadonlyArray<TypeBloc>>>> = {
  argent: [["formule"], ["tableau-commission", "simulateur"], ["exemple-contrat"], ["frise"]],
  guide: [["frise"], ["colonnes"], ["offre"]],
  question: [["paragraphes"], ["coches"]],
  comparatif: [["tableau"], ["paragraphes"], ["sites-officiels"]],
  sommaire: [["sommaire"]],
  profil: [["coches"], ["frise"], ["offre"], ["formule"]],
  metier: [["cas-concrets"], ["bulles"], ["offre"]],
  situation: [["situations"], ["formule"]],
};

export interface Entree {
  slug: string;
  brut: unknown;
}

export interface Options {
  racine: string;
  casPublie: CasPublie;
  droitVerifie?: ReadonlyArray<RelectureDroit>;
  chiffres?: ChiffresPages;
  envieExigee?: boolean;
}

export interface Rapport {
  slug: string;
  numero: string;
  famille: Famille | "?";
  erreurs: string[];
  /** Signalés, sans rougir. */
  avertissements: string[];
  blocages: string[];
  mots: number;
  propre: number;
  ressemblance: number;
  plusProche: string;
  partCommune: number;
}

/** Les textes en ligne, auxquels aucune page nouvelle ne doit ressembler. */
export function textesEnLigne(): Array<{ nom: string; textes: string[]; questions: string[] }> {
  const faq = faqPrincipale(chiffresApporteurs());
  return [
    {
      nom: "page d'entrée (faq.tsx)",
      textes: faq.flatMap((f) => [f.question, f.reponse]),
      questions: faq.map((f) => f.question),
    },
    {
      nom: "page d'entrée (contenu-2027.ts)",
      textes: FAQ.flatMap((f) => [f.q, f.r]),
      questions: FAQ.map((f) => f.q),
    },
    {
      nom: "en bref (llms)",
      textes: [
        EN_BREF_APPORTEURS_CORPS,
        ...APPORTEURS_QUESTIONS_LLMS.flatMap((q) => [q.question, q.reponse]),
      ],
      questions: APPORTEURS_QUESTIONS_LLMS.map((q) => q.question),
    },
  ];
}

const normaliser = (s: string): string => mots(s).join(" ");

/** Toutes les chaînes du fichier BRUT, sources exceptées. */
function brutes(v: unknown, sortie: string[] = []): string[] {
  if (typeof v === "string") sortie.push(v);
  else if (Array.isArray(v)) v.forEach((x) => brutes(x, sortie));
  else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) if (k !== "sources") brutes(x, sortie);
  }
  return sortie;
}

const NOMBRE_EN_LETTRES =
  "(?:une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille|millions?)";
/**
 * « pour cent » n'est un pourcentage qu'après un nombre (« quinze pour cent », « 15 pour cent ») : « une lettre pour
 * cent dirigeants » compte des personnes.
 */
const POUR_CENT = `(?<![\\p{L}\\d])(?:${NOMBRE_EN_LETTRES}|\\d+(?:[.,]\\d+)?)[\\s-]*pour[\\s-]*cents?(?!\\p{L})`;
const MONTANT_TAPE = new RegExp(
  `\\d[\\d\\s\\u00a0\\u202f.,]*(€|%|euros?\\b|EUR\\b)|${POUR_CENT}`,
  "iu",
);
/** « Vous n'avancez pas un euro » : une négation, pas un montant. */
const AUCUN_EURO = /(?<!\p{L})(pas|sans|ni)\s+(avancer\s+)?un\s+(seul\s+)?euro(?!\p{L})/giu;
/** « cinq cents euros », « mille quatre cent quatre-vingt-dix euros ». */
const MONTANT_EN_LETTRES = new RegExp(
  `(?<!\\p{L})${NOMBRE_EN_LETTRES}(?:[\\s-]+(?:et[\\s-]+)?${NOMBRE_EN_LETTRES})*[\\s-]+(?:d(?:e\\s+|['’]))?euros?(?!\\p{L})`,
  "iu",
);
const POURCENT = /(\d+(?:[.,]\d+)?)\s*(?:%|pour[\s-]*cents?(?!\p{L}))/giu;
const MONTANT_AFFICHE = new RegExp(`€|%|${POUR_CENT}`, "iu");
const porteLesMentions = (t: string) => /à titre indicatif/i.test(t) && /selon le contrat/i.test(t);
const AFFIRMATION = /vous devez|il est obligatoire|la loi (impose|oblige|exige)/i;

function verifierSource(s: Source, racine: string): string | null {
  if (s.type === "plan12A") return null;
  const base = resolve(racine);
  const fichier = resolve(base, s.fichier);
  if (!fichier.startsWith(base + sep) || !existsSync(fichier)) {
    return `source : fichier introuvable « ${s.fichier} »`;
  }
  return readFileSync(fichier, "utf8").includes(s.citation)
    ? null
    : `source : citation absente de ${s.fichier} : « ${s.citation} »`;
}

function controlerSeule(
  page: PageApporteur,
  entree: EntreeRegistre,
  brut: unknown,
  o: Options,
  c: ChiffresPages,
  questionsEnLigne: ReadonlySet<string>,
  avertissements: string[],
): string[] {
  const e: string[] = [];
  for (const t of brutes(brut)) {
    const sansNegation = t.replace(AUCUN_EURO, " ");
    if (MONTANT_TAPE.test(sansNegation) || MONTANT_EN_LETTRES.test(sansNegation)) {
      e.push(`montant ou pourcentage tapé en dur : « ${t} »`);
    }
  }

  // Longueurs et formes
  if (page.titre.length < 30 || page.titre.length > 60) {
    e.push(`titre : ${page.titre.length} caractères (30 à 60)`);
  }
  if (page.description.length < 70 || page.description.length > 160) {
    e.push(`description : ${page.description.length} caractères (70 à 160)`);
  }
  const deux = page.reponse.split(/(?<=[.?])\s+(?=\p{Lu})/u).filter(Boolean);
  if (deux.length !== 2) e.push(`réponse : ${deux.length} phrase(s) au lieu de deux`);
  if (page.publieLe && page.misAJour < page.publieLe) e.push("misAJour antérieur à publieLe");

  if ((o.envieExigee ?? ENVIE_EXIGEE) && page.publieLe) {
    if (page.accroche === undefined) e.push("accroche absente");
    if (page.vitrine === undefined) e.push("vitrine absente");
  }
  if (page.accroche !== undefined) {
    const n = mots(page.accroche).length;
    const [min, max] = ACCROCHE_MOTS;
    if (n < min || n > max) e.push(`accroche : ${n} mots (${min} à ${max})`);
    if (page.accroche.includes("?")) e.push("accroche : pas de question");
    // Les jetons sont développés dans `page` : le chiffre tapé se lit dans le fichier brut.
    if (/\d/.test((brut as { accroche?: string }).accroche ?? ""))
      e.push("accroche : chiffre tapé");
    if (/offert/i.test(page.accroche)) e.push("accroche : « offert » refusé");
  }
  if (page.vitrine) {
    const [min, max] = LEGENDE_MOTS;
    for (const [champ, mot] of LEGENDES) {
      const t = page.vitrine[champ];
      const n = mots(t).length;
      if (n < min || n > max) e.push(`vitrine : ${champ}, ${n} mots (${min} à ${max})`);
      if (!mot.test(t)) e.push(`vitrine : ${champ} ne dit pas son aperçu (${mot.source})`);
    }
    const v = page.vitrine;
    if ([v.intertitre, v.espace, v.pageWeb, v.carte].some((t) => /offert/i.test(t))) {
      e.push("vitrine : « offert » refusé (on écrit « à imprimer »)");
    }
  }

  const titres: Array<[string, string | undefined]> = [
    ...page.sections.map((s): [string, string | undefined] => [s.intertitre, s.accent]),
    ...(page.challenges
      ? [[page.challenges.intertitre, page.challenges.accent] as [string, string | undefined]]
      : []),
    ...(page.vitrine
      ? [[page.vitrine.intertitre, page.vitrine.accent] as [string, string | undefined]]
      : []),
    ...(page.ambiance
      ? [[page.ambiance.intertitre, page.ambiance.accent] as [string, string | undefined]]
      : []),
    ...(page.premierClient
      ? [[page.premierClient.intertitre, page.premierClient.accent] as [string, string | undefined]]
      : []),
    [page.appel.intertitre, page.appel.accent],
  ];
  if (!page.challenges) e.push("bloc « challenges » absent");
  else {
    const n = mots(page.challenges.texte).length;
    if (n < 18) e.push(`challenges : ${n} mots (18 à 40)`);
    if (!/challenge/i.test(page.challenges.texte) || !/prime/i.test(page.challenges.texte)) {
      e.push("challenges : le texte parle des challenges et des primes");
    }
  }
  if (!page.ambiance) e.push("bloc « ambiance » absent");
  else {
    for (const champ of ["parler", "avancer", "simples"] as const) {
      const n = mots(page.ambiance[champ]).length;
      if (n < 10 || n > 28) e.push(`ambiance : ${champ}, ${n} mots (10 à 28)`);
    }
  }
  if (!page.premierClient) e.push("bloc « premierClient » absent");
  else {
    for (const champ of ["connaissances", "visites"] as const) {
      const n = mots(page.premierClient[champ]).length;
      if (n < 12 || n > 32) e.push(`premierClient : ${champ}, ${n} mots (12 à 32)`);
    }
    if (!/flyer/i.test(`${page.premierClient.connaissances} ${page.premierClient.visites}`)) {
      e.push("premierClient : le texte parle des flyers");
    }
    if (/t[ée]l[ée]phon|appel/i.test(page.premierClient.visites)) {
      e.push("premierClient : on remet un flyer, on ne démarche pas par téléphone");
    }
  }
  if (page.questions.length < QUESTIONS_MIN || page.questions.length > QUESTIONS_MAX) {
    e.push(`${page.questions.length} question(s) (${QUESTIONS_MIN} à ${QUESTIONS_MAX})`);
  }
  if (page.questions.length > 0) {
    if (!page.questionsIntertitre) e.push("questions sans intertitre");
    else titres.push([page.questionsIntertitre, undefined]);
  }
  for (const [titre, accent] of titres) {
    if (!titre.trim().endsWith("?")) e.push(`intertitre sans question : « ${titre} »`);
    if (accent && !titre.includes(accent)) e.push(`accent « ${accent} » absent de « ${titre} »`);
  }
  if (page.h1Accent && !page.h1.includes(page.h1Accent)) e.push("h1Accent absent du grand titre");

  // Textes : paragraphes, mots interdits, montants
  const z = zones(page, c);
  for (const t of z.flatMap((x) => x.textes)) {
    const n = mots(t).length;
    // Les réunions de chiffres (« 1 490 ») comptent pour un mot.
    const nb = n - (t.match(/\d[\u00a0\u202f ]\d{3}/g)?.length ?? 0);
    if (nb > MOTS_PAR_PARAGRAPHE_MAX) {
      e.push(`paragraphe de ${nb} mots (40 au plus) : « ${t.slice(0, 60)}… »`);
    }
  }
  // Les constantes d'aperçu et la ligne de parrainage sont retirées une fois de leur zone : un contenu qui écrirait
  // les mêmes mots reste contrôlé.
  const lus = z.flatMap((x) => {
    const reste = [...x.textes];
    for (const t of x.exemptes ?? []) reste.splice(reste.lastIndexOf(t), 1);
    return reste;
  });
  const visibles = [page.titre, page.description, page.fil, ...lus];
  for (const t of visibles) {
    for (const nom of tournuresInterditesApporteurs(t, entree)) {
      e.push(`tournure interdite « ${nom} » : « ${t.slice(0, 80)} »`);
    }
    for (const m of t.matchAll(POURCENT)) {
      if (Number(m[1]!.replace(",", ".")) !== c.tauxPourcent) {
        e.push(`pourcentage autre que le taux lu : ${m[0]}`);
      }
    }
  }
  for (const zone of z) {
    const tout = zone.textes.join(" ");
    if (MONTANT_AFFICHE.test(tout) && !porteLesMentions(tout)) {
      e.push(`montant sans « à titre indicatif » et « selon le contrat » : zone « ${zone.nom} »`);
    }
  }
  // Le titre, la description et le fil sont lus seuls (résultats de recherche) : mentions complètes ou aucun montant.
  for (const champ of ["titre", "description", "fil"] as const) {
    if (MONTANT_AFFICHE.test(page[champ]) && !porteLesMentions(page[champ])) {
      e.push(`montant sans « à titre indicatif » et « selon le contrat » : ${champ}`);
    }
  }

  // Sources
  const ids = new Set<string>();
  for (const s of page.sections) {
    if (ids.has(s.id)) e.push(`section en double : ${s.id}`);
    ids.add(s.id);
    if (!BLOCS_SANS_FAIT.has(s.bloc.type) && !s.bloc.sources?.length) {
      e.push(`bloc sans source : ${s.id}`);
    }
  }
  page.questions.forEach((q) => {
    if (!q.sources?.length) e.push(`question sans source : « ${q.question} »`);
    if (questionsEnLigne.has(normaliser(q.question))) {
      e.push(`question déjà dans une FAQ en ligne : « ${q.question} »`);
    }
  });
  const toutes: Source[] = [
    ...page.sections.flatMap((s) => s.bloc.sources ?? []),
    ...page.questions.flatMap((q) => q.sources ?? []),
    ...(page.faitMetier?.sources ?? []),
  ];
  for (const s of toutes) {
    const faute = verifierSource(s, o.racine);
    if (faute) e.push(faute);
  }

  // Droit
  const texteEntier = visibles.join(" ");
  if (entree.droit) {
    if (!page.droit?.length) e.push("page [D] : champ droit[] absent");
    for (const d of page.droit ?? []) {
      if (!estOfficiel(d.adresseOfficielle))
        e.push(`adresse non officielle : ${d.adresseOfficielle}`);
      if (d.relecteurs[0] === d.relecteurs[1]) e.push("deux relecteurs différents exigés");
    }
    if (!texteEntier.toLowerCase().includes("information générale, pas un conseil")) {
      e.push("page [D] : mention « information générale, pas un conseil » absente");
    }
    for (const t of visibles) {
      if (AFFIRMATION.test(t.replace(/«[^»]*»/g, ""))) e.push(`affirmation de droit : « ${t} »`);
    }
  } else if (page.droit) {
    e.push("droit[] rempli sur une page qui n'est pas [D]");
  }

  // Liens
  const cible = (slug: string) => {
    if (!entreeParSlug(slug)) e.push(`lien vers une page inconnue : ${slug}`);
  };
  for (const l of page.liens) {
    if (l.type === "page") cible(l.slug);
    else if (l.type === "site" && !LIENS_SITE.has(l.href)) e.push(`lien hors liste : ${l.href}`);
    else if (l.type === "cas" && !o.casPublie(l.id)) e.push(`cas non publié : ${l.id}`);
  }
  for (const s of page.sections) {
    if (s.bloc.type === "cartes") s.bloc.cartes.forEach((x) => x.lien && cible(x.lien));
    if (s.bloc.type === "sommaire") s.bloc.themes.forEach((t) => t.slugs.forEach(cible));
    if (s.bloc.type === "sites-officiels") {
      for (const x of s.bloc.sites) {
        if (!estOfficiel(x.adresse)) e.push(`adresse non officielle : ${x.adresse}`);
      }
    }
  }
  for (const id of page.casLies ?? []) if (!o.casPublie(id)) e.push(`cas non publié : ${id}`);
  if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(entree.depuis))
    e.push(`depuis non conforme : ${entree.depuis}`);
  for (const id of page.avantages) if (!AVANTAGES[id]) e.push(`avantage inconnu : ${id}`);

  // Illustration : le socle ne connaît que celles du gabarit Argent (le lot 0b2 apporte son catalogue).
  if (
    entree.famille === "argent" &&
    !(ILLUSTRATIONS_DU_SOCLE as ReadonlyArray<string>).includes(page.illustration.nom)
  ) {
    e.push(`illustration absente du catalogue : ${page.illustration.nom}`);
  }
  const dessins = (CATALOGUE as Readonly<Record<string, ReadonlyArray<string>>>)[entree.famille];
  if (dessins && !dessins.includes(page.illustration.nom)) {
    e.push(`illustration absente du catalogue : ${page.illustration.nom}`);
  }

  if (entree.famille === "question" && !DESSINS_QUESTION.includes(page.illustration.nom)) {
    e.push(`illustration absente du catalogue : ${page.illustration.nom}`);
  }

  // Suite de blocs de la famille
  let i = 0;
  const types = page.sections.map((s) => s.bloc.type);
  for (const attendu of SUITES[entree.famille]) {
    const j = types.findIndex((t, k) => k >= i && attendu.includes(t));
    if (j < 0)
      e.push(`famille ${entree.famille} : bloc « ${attendu.join(" ou ")} » absent ou mal placé`);
    else i = j + 1;
  }
  if (entree.famille === "situation" && !texteEntier.includes(ETIQUETTE_SITUATION)) {
    e.push(`situation type sans l'étiquette « ${ETIQUETTE_SITUATION} »`);
  }

  // Tailles des exemples (F.10 et F.11)
  if (page.illustration.taille === "petite") {
    e.push("l'illustration principale montre une petite structure");
  }
  if (entree.famille !== "sommaire") {
    const ex = page.sections.flatMap((s) => (s.bloc.type === "exemples" ? s.bloc.exemples : []));
    const petites = ex.filter((x) => x.taille === "petite").length;
    if (ex.length === 0) e.push("aucun exemple d'entreprise (bloc « exemples »)");
    else {
      if (new Set(ex.map((x) => x.taille)).size < 2) e.push("tous les exemples ont la même taille");
      if (!ex.some((x) => x.taille === "pme")) e.push("aucun exemple de PME");
      if (petites > 1) e.push("plus d'un exemple de taille « petite »");
      if (petites === 0) avertissements.push("aucun exemple de petite structure");
      if (ex[0]!.taille === "petite" || ex[0]!.artisan)
        e.push("le premier exemple est une petite structure");
      if (ex.filter((x) => x.artisan).length > 1)
        e.push("plus d'un exemple d'artisan ou de commerce");
    }
  }
  return e;
}

export function controler(entrees: ReadonlyArray<Entree>, o: Options): Rapport[] {
  const c = o.chiffres ?? chiffresPages();
  const enLigne = textesEnLigne();
  const questionsEnLigne = new Set(enLigne.flatMap((x) => x.questions).map(normaliser));
  const rapports: Rapport[] = [];
  const valides: Array<{ r: Rapport; page: PageApporteur; famille: Famille }> = [];

  for (const { slug, brut } of entrees) {
    const r: Rapport = {
      slug,
      numero: "?",
      famille: "?",
      erreurs: [],
      avertissements: [],
      blocages: [],
      mots: 0,
      propre: 0,
      ressemblance: 0,
      plusProche: "",
      partCommune: 0,
    };
    rapports.push(r);
    const entree = entreeParSlug(slug);
    if (!entree) {
      r.erreurs.push("fichier sans ligne au registre");
      continue;
    }
    r.numero = entree.numero;
    r.famille = entree.famille;
    const lu = pageSchema.safeParse(brut);
    if (!lu.success) {
      r.erreurs.push(...lu.error.issues.map((i) => `schéma : ${i.path.join(".")} ${i.message}`));
      continue;
    }
    if (lu.data.slug !== slug) r.erreurs.push(`le champ slug ne vaut pas « ${slug} »`);
    let page: PageApporteur;
    try {
      page = developper(lu.data, c);
      r.erreurs.push(
        ...controlerSeule(page, entree, brut, o, c, questionsEnLigne, r.avertissements),
      );
    } catch (err) {
      r.erreurs.push((err as Error).message);
      continue;
    }
    r.blocages.push(
      ...blocagesOuverture(page, entree, {
        droitVerifie: o.droitVerifie ?? DROIT_VERIFIE,
        casPublie: o.casPublie,
      }),
    );
    const gabarit = `src/features/pages-apporteurs/gabarits/${NOM_GABARIT[entree.famille]}.tsx`;
    if (!existsSync(resolve(o.racine, gabarit))) r.blocages.push("gabarit pas encore écrit");
    valides.push({ r, page, famille: entree.famille });
  }

  // Comparaisons entre pages et avec les textes en ligne
  const donnees = valides.map((v) => {
    const propres = textesPropres(v.page, c);
    return {
      ...v,
      suites: suites(propres),
      longues: suites(propres, TAILLE_TEXTE_PROPRE),
      phrases: phrases(propres),
    };
  });
  const ligne = enLigne.map((x) => ({
    nom: x.nom,
    suites: suites(x.textes),
    longues: suites(x.textes, TAILLE_TEXTE_PROPRE),
  }));
  for (const d of donnees) {
    const autres = [
      ...donnees
        .filter((x) => x !== d)
        .map((x) => ({ nom: x.r.slug, suites: x.suites, longues: x.longues })),
      ...ligne,
    ];
    d.r.propre = textePropre(
      d.longues,
      autres.map((x) => x.longues),
    );
    for (const a of autres) {
      const part = ressemblance(d.suites, a.suites);
      if (part >= d.r.ressemblance) {
        d.r.ressemblance = part;
        d.r.plusProche = a.nom;
      }
    }
    const tout = zones(d.page, c).flatMap((z) => z.textes);
    d.r.mots = tout.reduce((n, t) => n + mots(t).length, 0);
    const commun = textesCommuns(d.page, c).reduce((n, t) => n + mots(t).length, 0);
    d.r.partCommune = d.r.mots === 0 ? 0 : commun / d.r.mots;

    const seuil = SEUILS[d.famille];
    if (d.r.ressemblance > seuil.ressemblance) {
      d.r.erreurs.push(
        `ressemblance ${pc(d.r.ressemblance)} avec ${d.r.plusProche} (au plus ${pc(seuil.ressemblance)})`,
      );
    }
    if (d.r.propre < seuil.propre) {
      d.r.erreurs.push(`texte propre ${pc(d.r.propre)} (au moins ${pc(seuil.propre)})`);
    }
    if (d.r.partCommune > PART_COMMUNE_MAX) {
      d.r.erreurs.push(`avantages et formule : ${pc(d.r.partCommune)} du texte (un quart au plus)`);
    }
    d.page.questions.forEach((q, i) => {
      if (d.page.questions.slice(0, i).some((y) => proches(q.question, y.question))) {
        d.r.erreurs.push(`question « ${q.question} » posée deux fois dans la page`);
      }
    });
    for (const x of donnees) {
      if (x === d) continue;
      for (const q of d.page.questions) {
        const jumelle = x.page.questions.find((y) => proches(q.question, y.question));
        if (jumelle) {
          d.r.erreurs.push(`question « ${q.question} » déjà posée par ${x.r.slug}`);
        }
      }
      const n = communes(d.phrases, x.phrases);
      if (n.length > PHRASES_COMMUNES_MAX) {
        d.r.erreurs.push(`${n.length} phrases identiques avec ${x.r.slug} (3 au plus)`);
      }
      const [ici, la] = [d.page.challenges, x.page.challenges];
      if (ici && la) {
        for (const champ of ["intertitre", "texte"] as const) {
          if (proches(ici[champ], la[champ])) {
            d.r.erreurs.push(`challenges : ${champ} trop proche de ${x.r.slug}`);
          }
        }
      }
      if (d.page.accroche && x.page.accroche && proches(d.page.accroche, x.page.accroche)) {
        d.r.erreurs.push(`accroche trop proche de ${x.r.slug}`);
      }
      const [ma, sa] = [d.page.vitrine, x.page.vitrine];
      if (ma && sa) {
        for (const [champ] of LEGENDES) {
          if (proches(ma[champ], sa[champ])) {
            d.r.erreurs.push(`vitrine : ${champ} trop proche de ${x.r.slug}`);
          }
        }
      }
      const [notre, leur] = [d.page.ambiance, x.page.ambiance];
      if (notre && leur) {
        for (const champ of ["intertitre", "parler", "avancer", "simples"] as const) {
          if (proches(notre[champ], leur[champ])) {
            d.r.erreurs.push(`ambiance : ${champ} trop proche de ${x.r.slug}`);
          }
        }
      }
      const [mien, sien] = [d.page.premierClient, x.page.premierClient];
      if (mien && sien) {
        for (const champ of ["intertitre", "connaissances", "visites"] as const) {
          if (proches(mien[champ], sien[champ])) {
            d.r.erreurs.push(`premierClient : ${champ} trop proche de ${x.r.slug}`);
          }
        }
      }
      for (const champ of ["titre", "description", "h1", "reponse"] as const) {
        if (normaliser(d.page[champ]) === normaliser(x.page[champ])) {
          d.r.erreurs.push(`${champ} identique à ${x.r.slug}`);
        }
      }
    }
  }
  return rapports;
}

/** Même question à quelques mots près (les petits mots ne comptent pas). */
export function proches(a: string, b: string): boolean {
  const sens = (t: string) => new Set(mots(normaliser(t)).filter((m) => m.length > 3));
  const [x, y] = [sens(a), sens(b)];
  const communs = [...x].filter((m) => y.has(m)).length;
  const total = new Set([...x, ...y]).size;
  return total > 0 && communs / total > QUESTIONS_PROCHES_MAX;
}

export const pc = (n: number): string => `${Math.round(n * 100)} %`;

export function tableau(rapports: ReadonlyArray<Rapport>): string {
  const lignes = [
    "| N° | Sujet | Mots | Texte propre | Ressemblance | Page la plus proche | Avantages et formule | Erreurs | Ouverture |",
    "|---|---|---|---|---|---|---|---|---|",
    ...rapports.map(
      (r) =>
        `| ${r.numero} | ${r.slug} | ${r.mots} | ${pc(r.propre)} | ${pc(r.ressemblance)} | ${r.plusProche} | ${pc(r.partCommune)} | ${r.erreurs.length} | ${r.blocages.length ? r.blocages.join(" ; ") : "rien ne bloque"} |`,
    ),
  ];
  return lignes.join("\n");
}
