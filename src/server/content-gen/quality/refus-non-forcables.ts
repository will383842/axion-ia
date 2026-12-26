/**
 * Points qu'AUCUNE approbation ne franchit (ni normale, ni groupée, ni « Approuver quand même ») :
 * un prix Axion hors grille (B03), une promesse de financement (OPCO, CPF, Qualiopi) et un texte
 * caché (B15). Il faut corriger le texte, puis approuver.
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

export type NatureRefus = "prix" | "financement" | "texte_cache" | "incalculable";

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
const MOTIF_CACHE = "Texte caché au lecteur, ou consigne adressée aux intelligences artificielles";
const MOTIF_ILLISIBLE =
  "Les contrôles de prix, de financement et de texte caché ne peuvent pas être faits : le corps de l'article est illisible";

const MAX_PHRASE = 300;

const court = (t: string): string => (t.length > MAX_PHRASE ? `${t.slice(0, MAX_PHRASE)}…` : t);
const sansEspaces = (t: string): string => t.replace(/\s+/g, " ").trim();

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
    /<[a-z][^>]*(?:\sstyle\s*=\s*(?:"[^"]*(?:display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|opacity\s*:\s*0|transparent|text-indent\s*:\s*-|-\d{4,}px)[^"]*"|'[^']*(?:display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|opacity\s*:\s*0|transparent|text-indent\s*:\s*-|-\d{4,}px)[^']*')|\shidden(?=[\s=>/]))[^>]*>\s*([^<]+)/gi;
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
      const phrase = phrases.find((p) => p.includes(cherche)) ?? cherche;
      points.push({ nature: "prix", phrase: court(phrase), motif: MOTIF_PRIX });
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

    const cache = evaluerB15(contenu);
    if (cache.statut === "echec") {
      const passages = passagesCaches(contenu.corpsHtml);
      const preuves = cache.preuves ?? [];
      const cites = passages.length > 0 ? passages : [preuves[0] ?? ""];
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
  return (
    `Interdit de publication dans le texte : même en forçant, ce texte ne part pas. ${cites}${reste}. ` +
    "Rien n'est approuvé. Faites retirer ou réécrire ce passage (« Demander des modifications »), puis approuvez de nouveau."
  );
}
