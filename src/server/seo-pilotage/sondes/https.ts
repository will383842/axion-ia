/**
 * Sonde HTTPS (lot 15) : échéance du certificat, HSTS (max-age ≥ 6 mois) et contenu mixte
 * (ressource `http://` dans une page `https://`). Aucune clé requise.
 * La lecture du certificat est INJECTÉE (`lireCertificat`) : `null` = illisible, le point devient
 * « inconnu » (`null`), jamais un nombre de jours inventé.
 */
import tls from "node:tls";

import { requeteBornee, texteBorne, type Fetcher } from "./http";

export const CERTIFICAT_JOURS_MIN = 21;
export const HSTS_MAX_AGE_MIN = 15_552_000;

export type LireCertificat = (hote: string) => Promise<{ readonly finLe: Date } | null>;

export interface DepsHttps {
  readonly fetcher: Fetcher;
  readonly hote: string;
  readonly pages: ReadonlyArray<string>;
  readonly lireCertificat?: LireCertificat;
  readonly maintenant?: () => Date;
  readonly delaiMs?: number;
}

export interface SondeHttpsResultat {
  readonly statut: "ok" | "signale";
  readonly certificatJoursRestants: number | null;
  readonly hstsOk: boolean | null;
  readonly contenuMixte: number;
  readonly pagesEnErreur: number;
}

/** Lecture réelle du certificat (TLS, délai court). */
export const lireCertificatTls: LireCertificat = (hote) =>
  new Promise((resolve) => {
    const fin = (v: { finLe: Date } | null) => {
      socket.destroy();
      resolve(v);
    };
    const socket = tls.connect({ host: hote, port: 443, servername: hote, timeout: 8_000 }, () => {
      const c = socket.getPeerCertificate();
      const d = c?.valid_to ? new Date(c.valid_to) : null;
      fin(d && !Number.isNaN(d.getTime()) ? { finLe: d } : null);
    });
    socket.on("error", () => fin(null));
    socket.on("timeout", () => fin(null));
  });

export function hstsSuffisant(entete: string | null): boolean {
  const m = /max-age=(\d+)/i.exec(entete ?? "");
  return m ? Number(m[1]) >= HSTS_MAX_AGE_MIN : false;
}

const RESSOURCE_MIXTE =
  /(?:<(?:img|script|iframe|source|video|audio)\b[^>]*\bsrc|<link\b[^>]*\bhref)\s*=\s*["']http:\/\//i;

export async function sondeHttps(deps: DepsHttps): Promise<SondeHttpsResultat> {
  const cert = await (deps.lireCertificat ?? lireCertificatTls)(deps.hote).catch(() => null);
  const jours = cert
    ? Math.floor(
        (cert.finLe.getTime() - (deps.maintenant ?? (() => new Date()))().getTime()) / 86_400_000,
      )
    : null;
  let hstsOk: boolean | null = null;
  let mixte = 0;
  let enErreur = 0;
  for (const chemin of deps.pages) {
    const r = await requeteBornee(deps.fetcher, `https://${deps.hote}${chemin}`, {}, deps.delaiMs);
    if (!r.ok || r.res.status >= 500) {
      enErreur += 1;
      continue;
    }
    if (hstsOk === null) hstsOk = hstsSuffisant(r.res.headers.get("strict-transport-security"));
    else if (!hstsSuffisant(r.res.headers.get("strict-transport-security"))) hstsOk = false;
    if (RESSOURCE_MIXTE.test(await texteBorne(r.res))) mixte += 1;
  }
  const signale =
    jours === null || // certificat illisible : l'inconnu n'est jamais « ok »
    jours < CERTIFICAT_JOURS_MIN ||
    hstsOk === false ||
    mixte > 0 ||
    enErreur > 0;
  return {
    statut: signale ? "signale" : "ok",
    certificatJoursRestants: jours,
    hstsOk,
    contenuMixte: mixte,
    pagesEnErreur: enErreur,
  };
}
