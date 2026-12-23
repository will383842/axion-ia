/**
 * Données d'une fiche formation v2027, dérivées du catalogue partagé (lecture seule, aucune écriture).
 * Toute durée est retirée du texte public (décision du 16/12/2026) ; aucun prix (« sur devis »).
 */
import { FORMATIONS_V2, getFormationV2, type FormationV2 } from "@/content/formations/catalog-v2";
import {
  getFormationEffectif,
  getFormationEvaluation,
  getFormationMateriel,
} from "@/content/formations/catalog-v2-facts";
import { EFFECTIF_MAX, EFFECTIF_MIN } from "@/content/formations/effectif";
import { GENERALES, METIERS, SECTEURS, SEMINAIRE_SLUG, SURCOUCHE_FICHES } from "./contenu-2027";

/** Retire « (4 heures) », « — 4h », « , 1 jour » et « demi-journée » d'un titre ou d'une phrase. */
export function sansDuree(texte: string): string {
  return texte
    .replace(/\s*\(\s*\d+\s*(?:h|heures?|jours?)\s*\)/gi, "")
    .replace(/\s*[—–-]\s*(?:\d+\s*(?:h|heures?|jours?)\b|journée complète)/gi, "")
    .replace(/,\s*\d+\s*(?:h|heures?|jours?)\b/gi, "")
    .replace(/\s+en une journ[ée]e\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Durée DE FORMATION dite dans un texte du catalogue (décision du 16/12 : aucune durée affichée).
 * Les durées narratives (« depuis trois jours », « sous 48 heures », « à 19 h ») ne sont pas visées.
 */
export const DUREE_FORMATION =
  /demi-journ[ée]e|journ[ée]e compl[eè]te|(?:en|sur)\s+(?:une|1)\s+journ[ée]e|(?<!depuis |à )\b(?:deux|2|trois|3)\s+jours\b|\b4\s*heures\b|\bjour\s*[12]\b|\b(?:matin|après-midi)\s*(?:J\d\s*)?[·—–-]|\bJ[12]\b|\bjourn[ée]e\b(?!\s+IA)/i;

/** Formes interdites du registre qui peuvent venir du catalogue partagé (écartées ICI, le catalogue reste intact). */
const A_ECARTER =
  /\bPME\b|garanti|outre-mer|étranger|france métropolitaine|\b(?:[3567]|trois|cinq|six|sept)\s+fois\b|[×x]\s?7\b|prix ferme|offert|cadeau|satisfait ou rembours|certifi[ée]e?s?\s+qualiopi|temps perdu en t[âa]ches administratives/i;
const TRIO_MOTS: ReadonlyArray<RegExp> = [
  /ressais/i,
  /devis/i,
  /relanc/i,
  /comptes?[\s-]+rendus?/i,
];

/** Une phrase ou un élément de liste est repris tel quel seulement s'il ne dit rien d'interdit. */
const DUREE_IMPLICITE = /\ble matin\b|\ble même jour\b|\ble jour même\b/i;
export function phraseOk(p: string): boolean {
  if (A_ECARTER.test(p) || DUREE_FORMATION.test(p) || DUREE_IMPLICITE.test(p)) return false;
  return TRIO_MOTS.filter((m) => m.test(p)).length < 2;
}

/** Retire d'un texte les phrases interdites ; chaîne vide si rien ne reste. */
export function epurer(texte: string): string {
  return texte
    .split(/(?<=[.!?])\s+/)
    .filter(phraseOk)
    .join(" ")
    .trim();
}

export type CleBarre = "cadre" | "demo" | "atelier" | "controle";

export interface FicheDonnees {
  slug: string;
  nom: string;
  /** Nom complet pour le fil d'Ariane (« IA pour les RH »). */
  nomFil: string;
  axe: string | null;
  categorie: "generale" | "metier" | "secteur" | "seminaire";
  h1: { avant: string; accent?: string };
  h1Texte: string;
  metaTitre: string;
  metaDescription: string;
  enBref: string;
  /** Phrase d'appui sous le titre (maquette) ; absente = pas de ligne. */
  appui: string | null;
  /** Pictogramme de chaque situation (même ordre) ; absent = celui de la formation. */
  iconesSituations: ReadonlyArray<string> | null;
  pastilles: readonly [string, string, string];
  avantApres: { avant: string; apres: string } | null;
  situations: ReadonlyArray<{ titre: string; detail: string }>;
  modules: ReadonlyArray<{ n: number; titre: string }>;
  barre: ReadonlyArray<{ cle: CleBarre; label: string; poids: number }>;
  publicVise: string;
  objectifs: ReadonlyArray<string>;
  benefice: string;
  pratique: { format: string; materiel: string; evaluation: string };
  faq: ReadonlyArray<{ q: string; r: string }>;
  voisines: ReadonlyArray<{ nom: string; href: string; icone: string | null }>;
  listeHref: string;
  listeNom: string;
}

const LIBELLE_BARRE: Record<CleBarre, string> = {
  cadre: "Cadre",
  demo: "Démo",
  atelier: "Atelier",
  controle: "Contrôle",
};

function minutes(temps?: string): number {
  const m = temps?.match(/(\d+)\s*'/);
  return m ? Number(m[1]) : 1;
}

function barreDe(f: FormationV2): FicheDonnees["barre"] {
  const poids: Record<CleBarre, number> = { cadre: 0, demo: 0, atelier: 0, controle: 0 };
  for (const s of f.programme) {
    for (const st of s.steps) {
      if (st.type === "pause") continue;
      const cle: CleBarre =
        st.type === "demonstration"
          ? "demo"
          : st.type === "pratique"
            ? "atelier"
            : st.type === "verification"
              ? "controle"
              : "cadre";
      poids[cle] += minutes(st.temps);
    }
  }
  const total = Object.values(poids).reduce((a, b) => a + b, 0) || 1;
  return (Object.keys(poids) as CleBarre[])
    .filter((c) => poids[c] > 0)
    .map((c) => ({ cle: c, label: LIBELLE_BARRE[c], poids: Math.round((poids[c] / total) * 100) }));
}

/** Questions retenues sur la fiche : ni prix, ni Journée IA, ni durée (plafond de pages par texte, N3 d). */
const QUESTION_ECARTEE =
  /prix|tarif|co[uû]t|financ|journ[ée]e ia|dur[ée]e|combien de temps|qualiopi|opco|cpf/i;

function faqDe(f: FormationV2): FicheDonnees["faq"] {
  return f.faqs
    .filter((x) => !QUESTION_ECARTEE.test(x.question) && phraseOk(x.question))
    .filter((x) => phraseOk(x.reponse.split(/(?<=[.!?])\s+/)[0] ?? ""))
    .map((x) => ({ q: x.question, r: epurer(x.reponse) }))
    .filter((x) => x.r.split(/\s+/).length >= 15)
    .slice(0, 4);
}

function titreSituation(texte: string): { titre: string; detail: string } | null {
  const [tete, ...reste] = texte.split(/\s[—–]\s/);
  const titre = (tete ?? texte).trim();
  if (!phraseOk(titre)) return null;
  const phrases = reste.join(" — ").split(/(?<=[.!?])\s+/);
  let premiere = phrases.shift() ?? "";
  // une citation « … ? » ne se coupe pas au milieu
  while (
    (premiere.match(/«/g) ?? []).length > (premiere.match(/»/g) ?? []).length &&
    phrases.length > 0
  ) {
    premiere += ` ${phrases.shift()}`;
  }
  const detail = epurer(premiere.trim());
  return detail ? { titre, detail } : null;
}

/** Titre de module sans repère de temps (« Matin — Jour 1 : … » devient « … »), première lettre en capitale. */
function titreModule(brut: string): string {
  let t = brut;
  for (let i = 0; i < 3; i++) {
    t = t
      .replace(/^(?:Matin|Après-midi)(?:\s*J\d)?\s*[·—–-]\s*/i, "")
      .replace(/^(?:Module|Jour)\s*\d+\s*[:·—–-]\s*/i, "")
      .trim();
  }
  if (!phraseOk(t)) return t.includes(":") ? (t.split(":")[0] ?? "").trim() : "";
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Nom public d'une formation : titre du catalogue sans durée, ou titre de la surcouche. */
export function nomPublic(f: FormationV2): string {
  return GENERALES[f.slugFr]?.titre ?? sansDuree(f.titreFr);
}

/** Description publique d'une formation (celle de sa fiche 2027) : surcouche, sinon catalogue sans durée. */
export function descriptionPublique(f: FormationV2): string {
  return SURCOUCHE_FICHES[f.slugFr]?.metaDescription ?? sansDuree(f.metaDescriptionFr);
}

export function listeSlugsFiches(): string[] {
  return FORMATIONS_V2.map((f) => f.slugFr);
}

/** Accent d'un titre sans accent écrit : le dernier mot (au moins 4 lettres), jamais un mot-outil. */
function accentParDefaut(h1: string): string | null {
  const dernier = h1.trim().split(/\s+/).pop() ?? "";
  return /^[\p{L}-]{4,}$/u.test(dernier) ? dernier : null;
}

export function preparerFiche(slug: string): FicheDonnees | null {
  const f = getFormationV2(slug);
  if (!f) return null;
  const sur = SURCOUCHE_FICHES[f.slugFr] ?? {};
  const categorie = f.seminaire ? "seminaire" : (f.categorie ?? "generale");
  const nomCourt =
    METIERS[f.slugFr]?.nom ?? SECTEURS[f.slugFr]?.nom ?? f.axeLabelFr ?? nomPublic(f);
  // H1 court (≤ 45 caractères visés) et apostrophes typographiques ; le titre long du catalogue reste celui de `<title>`.
  const h1Texte = (sur.h1Court ?? sansDuree(f.h1Fr)).replace(/'/g, "\u2019");
  // Mot en italique orange : celui de la surcouche, sinon la fin du titre (après « : » s'il y en a un, sinon le dernier mot).
  const accent = sur.titreAccent ?? accentParDefaut(h1Texte);
  const h1 =
    accent && h1Texte.endsWith(accent)
      ? { avant: h1Texte.slice(0, -accent.length), accent }
      : { avant: h1Texte };
  const accrocheSure = phraseOk(f.accrocheFr) ? f.accrocheFr : null;
  const effectifPlage = f.seminaire
    ? getFormationEffectif(f)
    : `${EFFECTIF_MIN} à ${EFFECTIF_MAX} personnes`;
  const enBref =
    sur.enBref ??
    `Axion-IA.com forme vos équipes à l’IA sur leurs propres dossiers, de ${EFFECTIF_MIN} à ${EFFECTIF_MAX} personnes, sur site partout en France ou à distance${accrocheSure ? ` : ${accrocheSure.replace(/[.\s]+$/, "")}` : ""}. Sur devis.`;
  const metaTitreBrut = sur.metaTitre ?? sansDuree(f.metaTitleFr);
  const metaTitre = /Axion-IA\.com\s*$/.test(metaTitreBrut)
    ? metaTitreBrut
    : `${metaTitreBrut} · Axion-IA.com`;
  const parentMetier = f.categorie === "metier";
  const voisins = FORMATIONS_V2.filter(
    (x) => x.id !== f.id && !x.seminaire && x.categorie === f.categorie,
  ).map((x) => ({
    nom: METIERS[x.slugFr]?.nom ?? SECTEURS[x.slugFr]?.nom ?? nomPublic(x),
    href: `/formations/${x.slugFr}`,
    icone: METIERS[x.slugFr]?.icone ?? SECTEURS[x.slugFr]?.icone ?? null,
  }));
  const aa = f.avantApresFr
    ? { avant: sur.avant ?? f.avantApresFr.avant, apres: sur.apres ?? f.avantApresFr.apres }
    : null;
  const avantApres = aa && phraseOk(aa.avant) && phraseOk(aa.apres) ? aa : null;
  return {
    slug: f.slugFr,
    nom: nomCourt,
    nomFil: nomPublic(f),
    axe: f.axeLabelFr ?? null,
    categorie,
    h1,
    h1Texte,
    metaTitre,
    metaDescription: descriptionPublique(f),
    enBref,
    appui: sur.appui ?? null,
    iconesSituations: sur.icones ?? null,
    pastilles: sur.pastilles ?? ["Sur site ou à distance", effectifPlage, "Sur devis"],
    avantApres,
    situations:
      sur.situations ??
      (f.casUsageFr ?? [])
        .map((c) => titreSituation(c.texteFr))
        .filter((x): x is { titre: string; detail: string } => x !== null),
    modules: f.programme.map((s, i) => ({
      n: i + 1,
      titre: sur.modules?.[i] ?? (titreModule(s.titreFr) || `Module ${i + 1}`),
    })),
    barre: barreDe(f),
    publicVise: epurer(f.publicViseFr),
    objectifs: f.objectifsFr.filter(phraseOk),
    benefice: epurer(f.beneficeDirigeantFr),
    pratique: {
      format:
        sur.format ??
        `Sur site, partout en France, ou à distance. De ${EFFECTIF_MIN} à ${EFFECTIF_MAX} stagiaires par session.`,
      materiel: epurer(getFormationMateriel(f)),
      evaluation: epurer(getFormationEvaluation(f)),
    },
    faq: sur.faq ?? faqDe(f),
    voisines: voisins,
    listeHref: parentMetier
      ? "/formations/metiers"
      : f.categorie === "secteur"
        ? "/formations/secteurs"
        : "/formations",
    listeNom: parentMetier
      ? "Tous les métiers"
      : f.categorie === "secteur"
        ? "Tous les secteurs"
        : "Toutes les formations",
  };
}

export { SEMINAIRE_SLUG };
