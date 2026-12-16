import { vi } from "vitest";

/**
 * Faux `$queryRaw` de `resoudreLieu` : rejoue en mémoire le SQL paramétré (`lower(translate(nom, $1, $2)) = $3`
 * trié `nom, code`, `LIMIT $4`) sur deux tables de test. Le `translate` de Postgres est refait ici à partir
 * des PARAMÈTRES reçus : si l'appel changeait de forme (concaténation, paramètre absent), les tests rougiraient.
 */
export type VilleTest = {
  slug: string;
  name: string;
  departmentCode: string;
  latitude: number;
  longitude: number;
};
export type CommuneTest = {
  nom: string;
  departement: string;
  latitude: number;
  longitude: number;
  codeInsee?: string;
};

export const lieux = { villes: [] as VilleTest[], communes: [] as CommuneTest[] };
export const reinitialiserLieux = () => {
  lieux.villes = [];
  lieux.communes = [];
};

function translate(texte: string, de: string, vers: string): string {
  let r = "";
  for (const c of texte) {
    const i = de.indexOf(c);
    r += i < 0 ? c : (vers[i] ?? "");
  }
  return r;
}

export const fauxQueryRaw = vi.fn(async (strings: TemplateStringsArray, ...v: unknown[]) => {
  const sql = strings.join("?");
  const [de, vers, cle, limite] = v as [string, string, string, number];
  const plie = (t: string) => translate(t, de, vers).toLowerCase();
  const ville = /FROM\s+cities/.test(sql);
  const lignes = ville
    ? lieux.villes
        .filter((x) => plie(x.name) === cle)
        .sort((a, b) => (a.name + a.slug).localeCompare(b.name + b.slug))
    : lieux.communes
        .filter((x) => plie(x.nom) === cle)
        .sort((a, b) => (a.nom + (a.codeInsee ?? "")).localeCompare(b.nom + (b.codeInsee ?? "")));
  return lignes.slice(0, limite);
});
