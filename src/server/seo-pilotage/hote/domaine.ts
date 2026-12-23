/**
 * Nom de domaine (R7) : expiration et statuts (RDAP, sans clé), serveurs de noms, DS et CAA.
 * Relu chaque semaine ; une source en panne rend « indisponible », jamais « ok » ni écart.
 * La dernière expiration connue est gardée, pour que l'alerte à J-7 parte même RDAP en panne.
 */
import { Resolver } from "node:dns/promises";
import { connect } from "node:tls";

const URL_RDAP = "https://rdap.verisign.com/com/v1/domain/";
const TIMEOUT_MS = 10_000;
const CORPS_MAX = 200_000;
export const JOURS_ENTRE_RELEVES = 7;

export interface EnregistrementCaa {
  readonly issue?: string | undefined;
  readonly issuewild?: string | undefined;
  readonly iodef?: string | undefined;
}

export type EtatCaa = "autorise" | "exclut" | "absent" | "indetermine";

export interface EtatDomaine {
  readonly etat: "ok" | "ecart" | "indisponible";
  readonly releveLe: string;
  /** `AAAA-MM-JJ` ; `null` = jamais lue. */
  readonly expire: string | null;
  readonly statuts: ReadonlyArray<string>;
  readonly ns: "cloudflare" | "autre" | null;
  readonly ds: boolean | null;
  readonly caa: EtatCaa | null;
}

export interface DepsDomaine {
  readonly fetchImpl?: typeof fetch;
  readonly ns?: (hote: string) => Promise<string[]>;
  readonly caa?: (hote: string) => Promise<ReadonlyArray<EnregistrementCaa>>;
  /** Organisation émettrice du certificat servi ; `null` = illisible. */
  readonly emetteur?: (hote: string) => Promise<string | null>;
}

/** Organisation du certificat → domaines CAA qui l'autorisent. */
const DOMAINES_CAA: ReadonlyArray<readonly [RegExp, ReadonlyArray<string>]> = [
  [/let's encrypt/i, ["letsencrypt.org"]],
  [/google trust services/i, ["pki.goog"]],
  [/digicert/i, ["digicert.com"]],
  [/sectigo/i, ["sectigo.com", "comodoca.com"]],
  [/ssl corp/i, ["ssl.com"]],
];

/** Un CAA qui exclurait l'émetteur actuel ferait refuser le renouvellement du certificat. */
export function caaAutorise(
  records: ReadonlyArray<EnregistrementCaa>,
  emetteur: string | null,
): EtatCaa {
  const valeurs = (k: "issue" | "issuewild"): string[] =>
    records.flatMap((r) => {
      const v = r[k];
      return v === undefined ? [] : [(v.split(";")[0] ?? "").trim().toLowerCase()];
    });
  const listes = [valeurs("issue"), valeurs("issuewild")].filter((l) => l.length > 0);
  if (listes.length === 0) return "absent";
  const domaines = DOMAINES_CAA.find(([re]) => re.test(emetteur ?? ""))?.[1];
  if (!domaines) return "indetermine";
  return listes.every((l) => l.some((v) => domaines.includes(v))) ? "autorise" : "exclut";
}

const resolveur = new Resolver({ timeout: 5_000, tries: 2 });

/** `[]` si l'enregistrement n'existe pas ; lève si le résolveur est en panne. */
async function caaReel(hote: string): Promise<ReadonlyArray<EnregistrementCaa>> {
  try {
    return await resolveur.resolveCaa(hote);
  } catch (e) {
    if ((e as { code?: unknown }).code === "ENODATA") return [];
    throw e;
  }
}

function emetteurReel(hote: string): Promise<string | null> {
  return new Promise((resolve) => {
    const s = connect({ host: hote, port: 443, servername: hote, timeout: TIMEOUT_MS }, () => {
      const o: unknown = s.getPeerCertificate()?.issuer?.O;
      s.destroy();
      resolve(typeof o === "string" ? o : null);
    });
    const echec = (): void => {
      s.destroy();
      resolve(null);
    };
    s.on("timeout", echec);
    s.on("error", echec);
  });
}

interface Rdap {
  readonly expire: string;
  readonly statuts: string[];
  readonly ds: boolean | null;
}

async function lireRdap(hote: string, f: typeof fetch): Promise<Rdap | null> {
  try {
    const r = await f(`${URL_RDAP}${encodeURIComponent(hote)}`, {
      headers: { Accept: "application/rdap+json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!r.ok) return null;
    const j = JSON.parse((await r.text()).slice(0, CORPS_MAX)) as {
      events?: Array<{ eventAction?: unknown; eventDate?: unknown }>;
      status?: unknown;
      secureDNS?: { delegationSigned?: unknown };
    };
    const date = j.events?.find((e) => e.eventAction === "expiration")?.eventDate;
    if (typeof date !== "string" || !Number.isFinite(Date.parse(date))) return null;
    const ds = j.secureDNS?.delegationSigned;
    return {
      expire: new Date(date).toISOString().slice(0, 10),
      statuts: Array.isArray(j.status)
        ? j.status.filter((s): s is string => typeof s === "string").slice(0, 10)
        : [],
      ds: typeof ds === "boolean" ? ds : null,
    };
  } catch {
    return null;
  }
}

export async function releverDomaine(
  hote: string,
  precedent: EtatDomaine | null,
  maintenant: Date,
  deps: DepsDomaine = {},
): Promise<EtatDomaine> {
  if (precedent && precedent.etat !== "indisponible") {
    const age = (maintenant.getTime() - Date.parse(precedent.releveLe)) / 86_400_000;
    if (age < JOURS_ENTRE_RELEVES) return precedent;
  }
  const lire = async <T>(f: () => Promise<T>): Promise<T | null> => {
    try {
      return await f();
    } catch {
      return null;
    }
  };
  const [rdap, serveurs, records, emetteur] = await Promise.all([
    lireRdap(hote, deps.fetchImpl ?? fetch),
    lire(() => (deps.ns ?? ((h) => resolveur.resolveNs(h)))(hote)),
    lire(() => (deps.caa ?? caaReel)(hote)),
    lire(() => (deps.emetteur ?? emetteurReel)(hote)),
  ]);
  const ns =
    serveurs === null || serveurs.length === 0
      ? null
      : serveurs.every((s) => /\.ns\.cloudflare\.com\.?$/i.test(s))
        ? "cloudflare"
        : "autre";
  const caa = records === null ? null : caaAutorise(records, emetteur);
  return {
    etat:
      ns === "autre" || caa === "exclut"
        ? "ecart"
        : rdap === null || ns === null || caa === null || caa === "indetermine"
          ? "indisponible"
          : "ok",
    releveLe: maintenant.toISOString().slice(0, 10),
    expire: rdap?.expire ?? precedent?.expire ?? null,
    statuts: rdap?.statuts ?? [],
    ns,
    ds: rdap?.ds ?? null,
    caa,
  };
}
