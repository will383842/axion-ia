/**
 * Points qu'AUCUNE approbation ne franchit (ni normale, ni groupée, ni « Approuver quand même ») :
 * un prix Axion hors grille (B03), une promesse de financement (OPCO, CPF, Qualiopi), une
 * certification de la maison et un texte caché (B15). Il faut corriger le texte, puis approuver.
 *
 * Aucun contrôle neuf : ce module appelle `evaluerB03`, `evaluerB15` et
 * `controlerSurfacePublication` sur le texte ACTUEL, puis retrouve la phrase à citer.
 * Un contrôle qui ne peut pas être fait n'est jamais compté comme réussi.
 */

import { detecterInterdits, type CodeInterdit } from "@/lib/contenu/interdits-publication";
import { evaluerB03, surfaceDuContenu } from "@/server/content-gen/porte-qualite/criteres/doctrine";
import { evaluerB15 } from "@/server/content-gen/porte-qualite/criteres/texte-cache";
import { texteDe } from "@/server/content-gen/porte-qualite/html";
import { contenuDepuisSortie } from "@/server/content-gen/porte-qualite/observation";
import { controlerSurfacePublication } from "@/server/content-gen/quality/barrieres-publication";
import { financementPublicAutoriseAujourdhui } from "@/server/content-gen/quality/doctrine-check";

export type NatureRefus = "prix" | "financement" | "certification" | "texte_cache" | "incalculable";

export interface PointNonForcable {
  readonly nature: NatureRefus;
  /** Phrase à corriger (texte brut, jamais du HTML) ; `null` si elle ne peut pas être isolée. */
  readonly phrase: string | null;
  readonly motif: string;
}

const CODES_FINANCEMENT: ReadonlySet<string> = new Set<CodeInterdit>([
  "qualiopi",
  "cpf",
  "financement-100",
  "financement-public",
  "numero-legal",
]);

const MOTIF_PRIX = "Prix d'une offre Axion-IA.com qui n'est pas dans la grille des tarifs";
const MOTIF_FINANCEMENT = "Promesse ou mention de financement interdite (OPCO, CPF, Qualiopi)";
const MOTIF_CERTIFICATION = "Certification, label ou agrément qu'Axion-IA.com n'a pas";
const MOTIF_CACHE = "Texte caché au lecteur, ou consigne adressée aux intelligences artificielles";
const MOTIF_ILLISIBLE =
  "Les contrôles de prix, de financement et de texte caché ne peuvent pas être faits : le corps de l'article est illisible";

const MAX_PHRASE = 300;

const court = (t: string): string => (t.length > MAX_PHRASE ? `${t.slice(0, MAX_PHRASE)}…` : t);
const sansEspaces = (t: string): string => t.replace(/\s+/g, " ").trim();

const sansAccents = (t: string): string =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘]/g, "'");

/** La maison nommée : Axion, ou une de ses offres à nom propre. */
const NOM_MAISON = /axion|journees?[ -]ia|diagnostics?[ -]ia/;
/** « nous / notre / nos » ne désigne un prix de la maison qu'avec un mot d'offre ou de vente. */
const PRONOM_MAISON = /\b(?:nous|notre|nos)\b/;
const MOT_OFFRE =
  /\b(?:offres?|tarifs?|forfaits?|journees?|demi-journees?|audits?|diagnostics?|formations?|interventions?|accompagnements?|coachings?|ateliers?|automatisations?|mises?[ -]en[ -]place|factur\w*|propos\w*)\b/;

/** La phrase parle-t-elle d'un prix d'Axion-IA.com ? « HT » ou « TTC » seuls ne suffisent pas. */
function prixDeLaMaison(phrase: string): boolean {
  const t = sansAccents(phrase);
  return NOM_MAISON.test(t) || (PRONOM_MAISON.test(t) && MOT_OFFRE.test(t));
}

/** « Nous sommes un organisme certifié » : sujet = la maison, jamais un tiers. */
const CERTIFICATION_MAISON =
  /\b(?:axion-?ia(?:\.com)?|nous|notre (?:cabinet|equipe|organisme|entreprise))\s+(?:sommes|est|avons ete|a ete)\s+(?:(?:officiellement|bien|desormais|aussi|egalement)\s+)?(?:(?:un|une)\s+)?(?:(?:organisme|centre|cabinet|entreprise|prestataire|societe)\s+)?(?:(?:de|en)\s+formation\s+)?(?:(?:officiellement|bien|desormais|aussi|egalement)\s+)?(?:certifie|agree|labellise|accredite|homologue)e?s?\b/;

/** Phrases lisibles d'un champ : une fin de bloc coupe la phrase. */
function phrasesDe(html: string): string[] {
  return texteDe(
    html.replace(/<\/(?:h[1-6]|p|li|td|th|tr|dd|dt|blockquote|div|section)\s*>/gi, "$&. "),
  )
    .split(/(?<=[.!?])\s+/)
    .map((p) => sansEspaces(p).replace(/^\.\s*|\s+\.$/g, ""))
    .filter((p) => /[\p{L}\p{N}]/u.test(p));
}

/** Passage visé par un masquage : le texte qui suit la balise au style caché ou à l'attribut hidden. */
function passagesCaches(corps: string): string[] {
  const out: string[] = [];
  const re =
    /<[a-z][^>]*(?:\sstyle\s*=\s*(?:"[^"]*(?:display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|opacity\s*:\s*0|(?<![-\w])color\s*:\s*transparent|text-indent\s*:\s*-|-\d{4,}px)[^"]*"|'[^']*(?:display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|opacity\s*:\s*0|(?<![-\w])color\s*:\s*transparent|text-indent\s*:\s*-|-\d{4,}px)[^']*')|\shidden(?=[\s=>/]))[^>]*>\s*([^<]+)/gi;
  for (const m of corps.matchAll(re)) out.push(sansEspaces(texteDe(m[1] ?? "")));
  return out.filter(Boolean);
}

export function pointsNonForcables(contentType: string, sortie: unknown): PointNonForcable[] {
  const illisible: PointNonForcable[] = [
    { nature: "incalculable", phrase: null, motif: MOTIF_ILLISIBLE },
  ];
  try {
    const contenu = contenuDepuisSortie(contentType, sortie);
    if (!contenu) return illisible;
    const champs = Object.values(surfaceDuContenu(contenu)).filter((v): v is string => !!v);
    const phrases = [...new Set(champs.flatMap(phrasesDe))];
    const points: PointNonForcable[] = [];

    for (const montant of evaluerB03(contenu).preuves ?? []) {
      const cherche = sansEspaces(montant);
      // Seul un prix de la maison se refuse sans forçage ; les autres échecs B03 restent des
      // refus ordinaires de la porte. Montant introuvable : on ne sait pas, on refuse.
      const porteuses = phrases.filter((p) => p.includes(cherche));
      const phrase = porteuses.length > 0 ? porteuses.find(prixDeLaMaison) : cherche;
      if (phrase) points.push({ nature: "prix", phrase: court(phrase), motif: MOTIF_PRIX });
    }

    const opts = {
      actualite: contentType === "blog_from_rss",
      financementPublicAutorise: financementPublicAutoriseAujourdhui(),
    };
    // Le contrôle de surface lit le corps dans `bodyText` : on lui donne aussi le texte du HTML
    // PUBLIÉ, pour qu'un `bodyText` absent ou en retard ne laisse rien passer.
    const brut = sortie as Record<string, unknown>;
    const fautes = controlerSurfacePublication(
      {
        ...brut,
        bodyText: [
          texteDe(contenu.corpsHtml),
          typeof brut.bodyText === "string" ? brut.bodyText : "",
        ].join(" . "),
      },
      opts,
    );
    for (const faute of fautes) {
      if (!CODES_FINANCEMENT.has(faute.code)) continue;
      const phrase =
        phrases.find((p) => detecterInterdits(p, opts).some((d) => d.code === faute.code)) ??
        faute.extrait;
      points.push({ nature: "financement", phrase: court(phrase), motif: MOTIF_FINANCEMENT });
    }

    for (const phrase of phrases) {
      const t = sansAccents(phrase);
      const partenariat =
        /\b(?:axion|nous|notre)\b.*\b(?:certifie|agree|labellise|accredite|homologue)/.test(t) &&
        !/\bne\b|\bn'/.test(t) &&
        detecterInterdits(phrase, opts).some((d) => d.code === "partenariat");
      if (partenariat || CERTIFICATION_MAISON.test(t)) {
        points.push({
          nature: "certification",
          phrase: court(phrase),
          motif: MOTIF_CERTIFICATION,
        });
      }
    }

    const cache = evaluerB15(contenu);
    if (cache.statut === "echec") {
      const passages = passagesCaches(contenu.corpsHtml);
      const preuves = cache.preuves ?? [];
      // Une consigne aux modèles est citée par SA phrase, pas par un paragraphe masqué voisin.
      const consignes = preuves.flatMap((preuve) => {
        const extrait = /^consigne aux modèles .*?: « ([\s\S]*) »$/.exec(preuve)?.[1];
        if (!extrait) return [];
        const cherche = sansEspaces(extrait);
        return [phrases.find((p) => sansAccents(p).includes(cherche)) ?? cherche];
      });
      const trouves = [...passages, ...consignes];
      const cites = trouves.length > 0 ? trouves : [preuves[0] ?? ""];
      for (const passage of cites) {
        points.push({
          nature: "texte_cache",
          phrase: passage ? court(passage) : null,
          motif: MOTIF_CACHE,
        });
      }
    }

    // Une même phrase n'est citée qu'une fois par motif.
    return [...new Map(points.map((p) => [`${p.nature}|${p.phrase}`, p])).values()];
  } catch {
    return illisible;
  }
}

/** Refus lisible pour la console : cite la phrase et dit quoi faire. `null` = rien à refuser. */
export function messageRefusNonForcable(contentType: string, sortie: unknown): string | null {
  const points = pointsNonForcables(contentType, sortie);
  if (points.length === 0) return null;
  if (points[0]!.nature === "incalculable") {
    return `${MOTIF_ILLISIBLE}. Rien n'est approuvé. Demandez des modifications ou relancez la génération.`;
  }
  const cites = points
    .slice(0, 3)
    .map((p) => (p.phrase ? `${p.motif} : « ${p.phrase} »` : p.motif))
    .join(" ; ");
  const reste = points.length > 3 ? ` (et ${points.length - 3} autre(s))` : "";
  // Une sortie de chaîne ne passe pas par « Demander des modifications » : la sortie est la main.
  const autre =
    typeof sortie === "object" && sortie !== null && "chaine" in sortie
      ? ""
      : " (ou utilisez « Demander des modifications »)";
  return (
    `Interdit de publication dans le texte : même en forçant, ce texte ne part pas. ${cites}${reste}. ` +
    `Rien n'est approuvé. Sur la fiche, retirez ou réécrivez ce passage avec « Corriger un passage »${autre}, puis approuvez de nouveau.`
  );
}
