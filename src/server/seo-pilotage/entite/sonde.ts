/**
 * P-ia-13 — Sonde mensuelle « les mêmes faits partout sur l'entreprise ».
 *
 * Compare ce que l'API publique Recherche d'entreprises dit de l'entreprise (nom, siège, code NAF,
 * état) à ce que le site publie : le nœud JSON-LD `Organization` et les fichiers `llms`. Lit aussi
 * Wikidata (alias attendu) EN SIMPLE CONSTAT : aucune écriture externe, jamais.
 *
 * ÉTEINTE PAR DÉFAUT : sans `ENTITE_SONDE_ENABLED="true"` exact, la tâche saute avant tout appel
 * réseau et toute écriture. Aucune migration : le dernier relevé va dans `ContentGenConfig`
 * (clé `seo_entite_dernier`), un seul document remplacé à chaque passage.
 *
 * Règle d'or des alertes : une source illisible ne produit AUCUN écart (un doute se tait, il est
 * seulement noté « indisponible » dans le relevé). Les écarts portent des libellés fixes : jamais
 * de texte brut venu d'une API. Aucun nom de ville littéral dans ce fichier : le siège attendu
 * vient du SSOT d'identité légale.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import {
  IDENTITE_LEGALE,
  WIKIDATA_QNUMBER_AXIONIA_DEFAUT,
} from "../adaptateur/axion-lib-identite-legale-ssot";
import type { Alerte } from "../alertes/detecteurs";
import { requeteBornee, texteBorne, type Fetcher } from "../sondes/http";

export const CLE_CONFIG_ENTITE = "seo_entite_dernier";
export const ALIAS_WIKIDATA_ATTENDU = "Axion-IA.com";
const URL_API = "https://recherche-entreprises.api.gouv.fr/search";
const LIMITE_TEXTE = 5_000_000;
/** Wikimedia refuse les clients sans agent identifiable. */
const AGENT = "Axion-IA.com-sonde-entite (https://axion-ia.com)";

export function sondeEntiteActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["ENTITE_SONDE_ENABLED"] === "true";
}

/** Normalisation de comparaison : sans accents ni ponctuation, minuscules, espaces simples. */
export function normaliser(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Un code NAF s'écrit « 8559A » ou « 85.59A » : on compare sans le point. */
export function normaliserNaf(s: string): string {
  return s.replace(/[.\s]/g, "").toUpperCase();
}

export interface FaitsApi {
  readonly nom: string;
  readonly naf: string | null;
  readonly codePostal: string | null;
  readonly commune: string | null;
  /** « A » actif, « C » cessé (code officiel). */
  readonly etat: string | null;
}

/** Lit la première entreprise dont le SIREN correspond ; `null` si absente ou illisible. */
export function faitsDepuisReponseApi(corps: unknown, siren: string): FaitsApi | null {
  if (typeof corps !== "object" || corps === null) return null;
  const resultats = (corps as Record<string, unknown>)["results"];
  if (!Array.isArray(resultats)) return null;
  const ligne = resultats.find(
    (r): r is Record<string, unknown> =>
      typeof r === "object" && r !== null && (r as Record<string, unknown>)["siren"] === siren,
  );
  if (!ligne) return null;
  const texte = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
  const siege =
    typeof ligne["siege"] === "object" && ligne["siege"] !== null
      ? (ligne["siege"] as Record<string, unknown>)
      : {};
  const nom = texte(ligne["nom_raison_sociale"]) ?? texte(ligne["nom_complet"]);
  if (!nom) return null;
  return {
    nom,
    naf: texte(ligne["activite_principale"]) ?? texte(siege["activite_principale"]),
    codePostal: texte(siege["code_postal"]),
    commune: texte(siege["libelle_commune"]),
    etat: texte(ligne["etat_administratif"]),
  };
}

export interface FaitsSite {
  /** `legalName` du nœud JSON-LD Organization. */
  readonly legalNameJsonLd: string | null;
  /** Textes des fichiers `llms` (courts + complets), vides si illisibles. */
  readonly llms: ReadonlyArray<string>;
}

export interface ConstatWikidata {
  readonly statut: "lu" | "indisponible";
  readonly aliasPresent: boolean | null;
}

/** Alias FR/EN de l'entité Wikidata (JSON `Special:EntityData`). */
export function aliasWikidataPresent(
  corps: unknown,
  qnumber: string,
  alias: string,
): boolean | null {
  if (typeof corps !== "object" || corps === null) return null;
  const entites = (corps as Record<string, unknown>)["entities"];
  const entite =
    typeof entites === "object" && entites !== null
      ? (entites as Record<string, unknown>)[qnumber]
      : null;
  if (typeof entite !== "object" || entite === null) return null;
  const e = entite as Record<string, unknown>;
  const valeurs: string[] = [];
  for (const groupe of ["aliases", "labels"] as const) {
    const g = e[groupe];
    if (typeof g !== "object" || g === null) continue;
    for (const l of Object.values(g as Record<string, unknown>)) {
      for (const v of Array.isArray(l) ? l : [l]) {
        const val = (v as Record<string, unknown> | null)?.["value"];
        if (typeof val === "string") valeurs.push(val);
      }
    }
  }
  const cible = normaliser(alias);
  return valeurs.some((v) => normaliser(v) === cible);
}

export interface EntiteAttendue {
  readonly nomLegal: string;
  readonly codePostal: string;
  readonly commune: string;
  /** Code NAF de référence (réglage `ENTITE_NAF_ATTENDU`) ; `null` : seul l'état de l'API est lu. */
  readonly nafAttendu: string | null;
}

export function entiteAttendue(
  env: Readonly<Record<string, string | undefined>> = process.env,
): EntiteAttendue {
  const naf = env["ENTITE_NAF_ATTENDU"];
  return {
    nomLegal: IDENTITE_LEGALE.legalName,
    codePostal: IDENTITE_LEGALE.codePostal,
    commune: IDENTITE_LEGALE.ville,
    nafAttendu: naf && /^\d{2}\.?\d{2}[A-Z]$/i.test(naf.trim()) ? naf.trim() : null,
  };
}

/** Compare, en ne rendant que des libellés fixes. Source illisible (`null`) : aucun écart. */
export function comparerEntite(
  api: FaitsApi | null,
  site: FaitsSite,
  attendu: EntiteAttendue,
): Alerte[] {
  const sortie: Alerte[] = [];
  const action =
    "Vérifier l'avis de situation Sirene et le Kbis, puis aligner le site (SSOT d'identité légale) ou signaler l'écart au registre.";
  if (api) {
    // Le nom du registre est la forme « AXION IA » ; la forme sociale suit ou non, on compare le début.
    const nomApi = normaliser(api.nom);
    const nomSite = normaliser(attendu.nomLegal);
    if (!nomSite.startsWith(nomApi) && !nomApi.startsWith(nomSite)) {
      sortie.push({
        cle: "entite-nom",
        titre: "Le nom de l'entreprise diffère du registre",
        quoi: "Le nom publié par l'API Recherche d'entreprises ne correspond pas à la dénomination du site.",
        action,
      });
    }
    if (
      (api.codePostal && api.codePostal !== attendu.codePostal) ||
      (api.commune && normaliser(api.commune) !== normaliser(attendu.commune))
    ) {
      sortie.push({
        cle: "entite-siege",
        titre: "Le siège diffère du registre",
        quoi: "Le siège (code postal ou commune) lu à l'API ne correspond pas à celui du SSOT d'identité légale.",
        action,
      });
    }
    if (
      attendu.nafAttendu &&
      api.naf &&
      normaliserNaf(api.naf) !== normaliserNaf(attendu.nafAttendu)
    ) {
      sortie.push({
        cle: "entite-naf",
        titre: "Le code NAF diffère du registre",
        quoi: "Le code NAF lu à l'API ne correspond pas au code de référence réglé pour la sonde.",
        action,
      });
    }
    if (api.etat && api.etat !== "A") {
      sortie.push({
        cle: "entite-etat",
        titre: "L'entreprise n'est plus active au registre",
        quoi: "L'état administratif lu à l'API n'est plus « actif ».",
        action,
        grave: true,
      });
    }
  }
  if (
    site.legalNameJsonLd !== null &&
    normaliser(site.legalNameJsonLd) !== normaliser(attendu.nomLegal)
  ) {
    sortie.push({
      cle: "entite-jsonld",
      titre: "Le JSON-LD Organization diffère du SSOT",
      quoi: "Le nom légal du JSON-LD Organization ne correspond pas à la dénomination du SSOT d'identité légale.",
      action,
    });
  }
  const textes = site.llms.filter((t) => t.length > 0);
  if (
    textes.length > 0 &&
    textes.some((t) => !normaliser(t).includes(normaliser(attendu.nomLegal)))
  ) {
    sortie.push({
      cle: "entite-llms",
      titre: "Un fichier llms ne porte pas la dénomination légale",
      quoi: "Au moins un fichier llms lu ne mentionne pas la dénomination légale de l'entreprise.",
      action,
    });
  }
  return sortie;
}

/** `legalName` du nœud Organization dans les blocs JSON-LD d'une page ; `null` si absent/illisible. */
export function legalNameDepuisHtml(html: string): string | null {
  const blocs = html.matchAll(
    /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi,
  );
  const visiter = (n: unknown): string | null => {
    if (Array.isArray(n)) {
      for (const x of n) {
        const r = visiter(x);
        if (r) return r;
      }
      return null;
    }
    if (typeof n !== "object" || n === null) return null;
    const o = n as Record<string, unknown>;
    if (o["@type"] === "Organization" && typeof o["legalName"] === "string") return o["legalName"];
    return visiter(o["@graph"]);
  };
  for (const m of blocs) {
    try {
      const r = visiter(JSON.parse(m[1] ?? ""));
      if (r) return r;
    } catch {
      /* bloc illisible : on passe au suivant */
    }
  }
  return null;
}

export interface DepsEntite {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetcher?: Fetcher;
  readonly maintenant?: () => Date;
  /** Hôte public du site (tests : hôte inventé). */
  readonly hote?: string;
}

export type IssueEntite =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly ecarts: number;
      readonly statuts: Readonly<Record<string, string>>;
    };

async function lireJson(fetcher: Fetcher, url: string): Promise<unknown> {
  const r = await requeteBornee(fetcher, url, {
    headers: { accept: "application/json", "user-agent": AGENT },
  });
  if (!r.ok || !r.res.ok) return null;
  try {
    return JSON.parse(await texteBorne(r.res));
  } catch {
    return null;
  }
}

async function lireTexte(fetcher: Fetcher, url: string): Promise<string> {
  const r = await requeteBornee(fetcher, url);
  if (!r.ok || !r.res.ok) return "";
  const texte = await texteBorne(r.res, LIMITE_TEXTE + 1);
  // Corps tronqué : l'absence d'une mention n'est pas prouvée, la source est tenue pour illisible.
  return texte.length > LIMITE_TEXTE ? "" : texte;
}

export async function tacheEntite(deps: DepsEntite): Promise<IssueEntite> {
  const env = deps.env ?? process.env;
  if (!sondeEntiteActive(env)) return { issue: "saute", motif: "sonde_entite_eteinte" };
  if (env["DATABASE_URL"]?.includes("stub.invalid")) return { issue: "saute", motif: "build_stub" };
  const fetcher = deps.fetcher ?? fetch;
  const hote = deps.hote ?? "axion-ia.com";
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const attendu = entiteAttendue(env);

  const corpsApi = await lireJson(
    fetcher,
    `${URL_API}?q=${encodeURIComponent(IDENTITE_LEGALE.siren)}&per_page=5`,
  );
  const api = faitsDepuisReponseApi(corpsApi, IDENTITE_LEGALE.siren);

  const llms = await Promise.all(
    ["llms.txt", "llms-full.txt"].map((f) => lireTexte(fetcher, `https://${hote}/${f}`)),
  );
  const site: FaitsSite = {
    legalNameJsonLd: legalNameDepuisHtml(await lireTexte(fetcher, `https://${hote}/fr`)),
    llms,
  };

  // Wikidata : simple constat, lecture seule.
  // Même repli que le `sameAs` publié : la variable surcharge la constante du SSOT.
  const fromEnv = env["WIKIDATA_QNUMBER_AXIONIA"];
  const q = fromEnv && /^Q\d+$/.test(fromEnv) ? fromEnv : WIKIDATA_QNUMBER_AXIONIA_DEFAUT;
  let wikidata: ConstatWikidata = { statut: "indisponible", aliasPresent: null };
  {
    const corps = await lireJson(
      fetcher,
      `https://www.wikidata.org/wiki/Special:EntityData/${q}.json`,
    );
    const present = aliasWikidataPresent(corps, q, ALIAS_WIKIDATA_ATTENDU);
    if (present !== null) wikidata = { statut: "lu", aliasPresent: present };
  }

  const ecarts = comparerEntite(api, site, attendu);
  const json = JSON.parse(
    JSON.stringify({
      releveLe: maintenant.toISOString(),
      api: api ? "lu" : "indisponible",
      wikidata,
      ecarts,
    }),
  ) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_ENTITE },
    create: {
      key: CLE_CONFIG_ENTITE,
      value: json,
      description: "Dernier relevé de la sonde entité (P-ia-13), remplacé à chaque passage.",
    },
    update: { value: json },
  });
  return {
    issue: "fait",
    ecarts: ecarts.length,
    statuts: {
      api: api ? "lu" : "indisponible",
      wikidata:
        wikidata.statut === "lu"
          ? wikidata.aliasPresent
            ? "alias_present"
            : "alias_absent"
          : "indisponible",
    },
  };
}

/** Relevé mensuel : le même écart ne revient qu'au relevé suivant (28 jours), pas chaque jour. */
const REPETITION_S = 28 * 24 * 3600;

/** Écarts du dernier relevé, relus pour l'alerte console. Vieux de plus de 40 jours : on se tait. */
export function ecartsDepuisReleve(valeur: unknown, maintenant: Date): Alerte[] {
  if (typeof valeur !== "object" || valeur === null) return [];
  const v = valeur as Record<string, unknown>;
  const t = typeof v["releveLe"] === "string" ? Date.parse(v["releveLe"]) : NaN;
  if (!Number.isFinite(t) || maintenant.getTime() - t > 40 * 86_400_000) return [];
  if (!Array.isArray(v["ecarts"])) return [];
  return v["ecarts"].flatMap((e): Alerte[] => {
    if (typeof e !== "object" || e === null) return [];
    const o = e as Record<string, unknown>;
    if (
      typeof o["cle"] !== "string" ||
      !/^entite-[a-z]+$/.test(o["cle"]) ||
      typeof o["titre"] !== "string" ||
      typeof o["quoi"] !== "string" ||
      typeof o["action"] !== "string"
    ) {
      return [];
    }
    return [
      {
        cle: o["cle"],
        titre: o["titre"],
        quoi: o["quoi"],
        action: o["action"],
        // Grave (entreprise fermée au registre) : rappel quotidien, comme les autres alertes graves.
        ...(o["grave"] === true ? { grave: true } : { repetitionS: REPETITION_S }),
      },
    ];
  });
}
