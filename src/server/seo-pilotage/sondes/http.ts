/**
 * Requête réseau BORNÉE des sondes hors API (lot 15). Un délai court par requête : une URL lente
 * ou muette ne bloque jamais le passage (le worker n'a qu'une file, `concurrency: 1`).
 * Jamais d'exception : le résultat dit « delai » ou « reseau », sans message brut (il pourrait
 * contenir une URL avec une clé).
 */
export type Fetcher = typeof fetch;

export const DELAI_REQUETE_MS = 8_000;

export type ReponseBornee =
  | { readonly ok: true; readonly res: Response }
  | { readonly ok: false; readonly motif: "delai" | "reseau" };

export async function requeteBornee(
  fetcher: Fetcher,
  url: string,
  init: RequestInit = {},
  delaiMs: number = DELAI_REQUETE_MS,
): Promise<ReponseBornee> {
  const ctrl = new AbortController();
  let expire = false;
  const minuteur = setTimeout(() => {
    expire = true;
    ctrl.abort();
  }, delaiMs);
  try {
    const res = await fetcher(url, { ...init, signal: ctrl.signal });
    return { ok: true, res };
  } catch {
    return { ok: false, motif: expire ? "delai" : "reseau" };
  } finally {
    clearTimeout(minuteur);
  }
}

export type Statut = "ok" | "signale";
export interface Indisponible {
  readonly statut: "indisponible";
  readonly motif: string;
}

/**
 * Lit un corps PAR MORCEAUX et s'arrête au plafond (en caractères) : le reste n'est jamais chargé.
 * Lève si le flux casse.
 */
export async function lireBorne(
  res: Response,
  max: number,
): Promise<{ readonly texte: string; readonly coupe: boolean }> {
  const lecteur = res.body?.getReader?.();
  if (!lecteur) {
    const t = await res.text();
    return { texte: t.slice(0, max), coupe: t.length > max };
  }
  const decodeur = new TextDecoder();
  let texte = "";
  for (;;) {
    const { done, value } = await lecteur.read();
    texte += done ? decodeur.decode() : decodeur.decode(value, { stream: true });
    if (texte.length > max) {
      await lecteur.cancel().catch(() => undefined);
      return { texte: texte.slice(0, max), coupe: true };
    }
    if (done) return { texte, coupe: false };
  }
}

/** Lit un corps texte borné (2 Mo) ; « » si illisible. */
export async function texteBorne(res: Response, max = 2_000_000): Promise<string> {
  try {
    return (await lireBorne(res, max)).texte;
  } catch {
    return "";
  }
}

export const HOTE_PAR_DEFAUT = "axion-ia.com";

/** Vrai seulement pour une adresse https de NOTRE hôte : les sondes n'appellent rien d'autre. */
export function surNotreHote(url: string, hote: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === hote;
  } catch {
    return false;
  }
}
