/**
 * Redirections DÉCLARÉES (R8) : mise en forme, en lecture seule, de ce que le site annonce rediriger.
 *
 * Sources lisibles sans réseau : les règles de `next.config.ts > redirects()` (module
 * `@/lib/redirections/regles-next`, sans importer la configuration) et la carte `legacy-redirects`
 * (celle du proxy). Seules les sources à chemin exact sont sondées ; un motif à
 * paramètres (`:locale`, `(fr|en)`, `*`) est compté « non sondé », jamais deviné.
 */
import { readdirSync } from "node:fs";
import { CAS_CONCRETS_AFFICHES } from "../adaptateur/axion-content-preuves-sociales";
import {
  DESTINATION_IMAGE_RETIREE,
  SLUGS_IMAGES_RETIREES,
} from "../adaptateur/axion-lib-galerie-images-retirees";
import {
  REDIRECTIONS_DOUBLONS,
  RENOMMAGES_SLUG,
  cheminRedirectionGalerie,
} from "../adaptateur/axion-lib-galerie-redirections-g9-3";
import { cheminVisibilite } from "../adaptateur/axion-lib-visibilite-redirections";
import { listerRedirectionsLegacy } from "../adaptateur/axion-lib-legacy-redirects";
import { SLUGS_RETIRES } from "../adaptateur/axion-lib-presse-communiques-retires";
import { redirectionsAnciensCasConcrets } from "../adaptateur/axion-lib-redirections-anciens-cas-concrets";
import { reglesDeRedirection } from "../adaptateur/axion-lib-redirections-regles-next";
import { SLUGS_AUDIT_RETIRES } from "../adaptateur/axion-lib-refonte-audit-retires";
import { REFONTE } from "../adaptateur/axion-lib-refonte-pages";
import { SLUGS_POUR_RETIRES } from "../adaptateur/axion-lib-refonte-pour-retires";

export interface Declaration {
  readonly source: string;
  readonly destination: string;
  /**
   * Statut déclaré (301 et 308 sont des redirections permanentes ; 302 et 307 temporaires).
   * 410 : page retirée pour de bon, sans destination (`destination` vide).
   */
  readonly statut: 301 | 302 | 307 | 308 | 410;
  readonly origine: string;
  /** Écrit au relevé à la place de `source` (préfixe de la console, jamais relevé). */
  readonly etiquette?: string;
  /** Un seul saut contrôlé : la cible est protégée (connexion), elle n'est pas suivie. */
  readonly sansCible?: boolean;
}

export interface RegleDeclaree {
  readonly source: string;
  readonly destination: string;
  readonly statusCode?: number;
  readonly permanent?: boolean;
  readonly has?: unknown;
  readonly missing?: unknown;
}

export interface Declarations {
  readonly sondables: ReadonlyArray<Declaration>;
  /** Règles à motif, à condition (`has`/`missing`) ou vers l'extérieur : non sondées. */
  readonly nonSondees: number;
}

const MOTIF = /[:(*)]/;

function statutDe(r: RegleDeclaree): Declaration["statut"] | null {
  const s = r.statusCode ?? (r.permanent ? 308 : 307);
  return s === 301 || s === 302 || s === 307 || s === 308 ? s : null;
}

export function depuisRegles(regles: ReadonlyArray<RegleDeclaree>, origine: string): Declarations {
  const sondables: Declaration[] = [];
  let nonSondees = 0;
  for (const r of regles) {
    const statut = statutDe(r);
    if (
      statut === null ||
      r.has !== undefined ||
      r.missing !== undefined ||
      MOTIF.test(r.source) ||
      !r.source.startsWith("/") ||
      !r.destination.startsWith("/")
    ) {
      nonSondees += 1;
      continue;
    }
    sondables.push({ source: r.source, destination: r.destination, statut, origine });
  }
  return { sondables, nonSondees };
}

/** Carte du proxy : `/x` → `/fr/<cible>` en UN saut permanent. */
export function declarationsLegacy(): Declarations {
  const sondables = listerRedirectionsLegacy().map(([source, cible]): Declaration => ({
    source,
    destination: `/fr${cible}`,
    statut: 301,
    origine: "legacy",
  }));
  return { sondables, nonSondees: 0 };
}

/**
 * Pages retirées, redirigées en 301 par le proxy (adresses FR seulement : l'anglais est désactivé),
 * et anciens cas concrets retirés (règles de `next.config.ts`, mêmes conditions).
 */
export function declarationsRetraits(): Declarations {
  const vers = (destination: string) => (source: string) => ({
    source,
    destination,
    statut: 301 as const,
    origine: "retraits",
  });
  const proxy: Declarations = {
    sondables: [
      ...[...SLUGS_POUR_RETIRES].map((s) => `/fr/pour/${s}`).map(vers("/fr")),
      // « strategic-eti » est le slug anglais : il n'existe pas sous /fr en lien public.
      ...[...SLUGS_AUDIT_RETIRES].map((s) => `/fr/audit/${s}`).map(vers("/fr/audit")),
      ...[...SLUGS_RETIRES].map((s) => `/fr/presse/${s}`).map(vers("/fr/presse")),
    ],
    nonSondees: 0,
  };
  const cas = CAS_CONCRETS_AFFICHES
    ? []
    : redirectionsAnciensCasConcrets((REFONTE.pages["cas-concrets"] as string) === "nouvelle");
  return fusionner(proxy, depuisRegles(cas, "anciens-cas-concrets"));
}

/** Dossiers de `src/app` (comme `next.config.ts`) ; introuvables (image sans sources) : aucun. */
function racinesApp(): string[] {
  try {
    return readdirSync("./src/app", { withFileTypes: true })
      .filter((d) => d.isDirectory() && !/^[[(_]/.test(d.name))
      .map((d) => d.name);
  } catch {
    return [];
  }
}

/** Les règles de `next.config.ts`, lues dans le module qu'il lit lui aussi. */
export function declarationsNext(): Declarations {
  return depuisRegles(reglesDeRedirection(racinesApp()), "next.config");
}

/**
 * Motif d'une règle (`/:locale(fr|en)/x`, `/fr/blog/:taxo(tag|auteur)/:rest*`) en expression régulière. Ne
 * connaît que les formes écrites dans le dépôt ; un essai compare chaque règle au moteur de Next.
 */
export function motifEnRegExp(source: string): RegExp {
  const corps = source
    .split("/")
    .filter((s) => s !== "")
    .map((s) => {
      const m = /^:\w+(\([^()]+\))?([*+?]?)$/.exec(s);
      if (!m) return `/${s.replace(/[.+?^${}()|[\]\\*]/g, "\\$&")}`;
      const valeur = m[1] ? `(?:${m[1].slice(1, -1)})` : "[^/]+";
      if (m[2] === "*") return `(?:/${valeur})*`;
      if (m[2] === "+") return `(?:/${valeur})+`;
      return m[2] === "?" ? `(?:/${valeur})?` : `/${valeur}`;
    })
    .join("");
  return new RegExp(`^${corps}/?$`, "i");
}

/** Le site redirige-t-il ce chemin exprès ? Règles de `next.config.ts` (motifs compris), proxy et galerie. */
export function lecteurDeRedirections(): (pathname: string) => boolean {
  const { sondables } = fusionner(declarationsRetraits(), declarationsGalerie());
  const exacts = new Set(sondables.filter((d) => d.statut !== 410).map((d) => d.source));
  const motifs = (reglesDeRedirection(racinesApp()) as ReadonlyArray<RegleDeclaree>)
    // À condition (`has`, `missing`) : la redirection ne vaut pas pour tout le monde, on ne conclut rien.
    .filter((r) => statutDe(r) !== null && r.has === undefined && r.missing === undefined)
    .map((r) => motifEnRegExp(r.source));
  return (pathname) => exacts.has(pathname) || motifs.some((m) => m.test(pathname));
}

export function fusionner(...lots: ReadonlyArray<Declarations>): Declarations {
  const vues = new Set<string>();
  const sondables: Declaration[] = [];
  for (const l of lots)
    for (const d of l.sondables) {
      if (vues.has(d.source)) continue;
      vues.add(d.source);
      sondables.push(d);
    }
  return { sondables, nonSondees: lots.reduce((n, l) => n + l.nonSondees, 0) };
}

/**
 * Sources dont la destination en `noindex` est VOULUE : liste fermée, adresse par adresse (sans `/fr`,
 * comme la sonde les compare). Une destination en `noindex` hors de cette liste reste un écart.
 */
export function sourcesVersNoindexVoulu(): ReadonlySet<string> {
  return new Set([
    // Page « merci » supprimée : réservation de la visio avec paramètre d'origine, non indexée.
    "/facebook/merci",
    // Même page « merci », sous son adresse apporteurs.
    "/apporteur-affaires/merci",
    // Ancienne page de visio du Tour (éteint) : sa remplaçante n'a pas vocation à être indexée.
    "/appel/tour-de-france-ia",
    // Anciennes images de galerie, nommées une à une par les tables de redirection : la fiche
    // d'arrivée peut être volontairement en `noindex`.
    ...declarationsGalerie().sondables.map((d) => d.source.replace(/^\/fr(?=\/)/, "")),
  ]);
}

/** Carte de la galerie (proxy) : doublons, renommages et images retirées, en UN saut. */
export function declarationsGalerie(): Declarations {
  const slugs = [
    ...Object.keys(REDIRECTIONS_DOUBLONS),
    ...Object.keys(RENOMMAGES_SLUG),
    ...SLUGS_IMAGES_RETIREES,
  ];
  const sondables: Declaration[] = [];
  for (const slug of new Set(slugs)) {
    const source = `/fr/galerie/${slug}`;
    const destination = cheminRedirectionGalerie(source) ?? DESTINATION_IMAGE_RETIREE;
    sondables.push({ source, destination, statut: 301, origine: "galerie" });
  }
  return { sondables, nonSondees: 0 };
}

const ANCIENS_ECRANS_CONSOLE = [
  "analytics",
  "content-gen/keyword-tracking",
  "content-gen/keyword-strategy",
] as const;

/**
 * Anciens écrans de la console (proxy, 308). Sans le préfixe de la console (variable absente), rien
 * n'est sondé. Le préfixe n'est jamais écrit au relevé.
 */
export function declarationsVisibilite(prefixe: string | undefined): Declarations {
  if (!prefixe) return { sondables: [], nonSondees: ANCIENS_ECRANS_CONSOLE.length };
  const sondables: Declaration[] = [];
  for (const ecran of ANCIENS_ECRANS_CONSOLE) {
    const source = `/fr/${prefixe}/${ecran}`;
    const destination = cheminVisibilite(source, prefixe);
    if (!destination) continue;
    sondables.push({
      source,
      destination,
      statut: 308,
      origine: "visibilite",
      etiquette: `/fr/<console>/${ecran}`,
      sansCible: true,
    });
  }
  return { sondables, nonSondees: 0 };
}

/** Familles que le proxy retire en 410 (`/ia-<ville>`, adresses d'un miroir externe) : un témoin chacune. */
const TEMOINS_410 = ["/fr/ia-paris", "/en/ia-lyon", "/ia-caen"] as const;

export function declarationsDisparues(): Declarations {
  return {
    sondables: TEMOINS_410.map((source): Declaration => ({
      source,
      destination: "",
      statut: 410,
      origine: "proxy-410",
    })),
    nonSondees: 0,
  };
}
