/**
 * Chargeur des contenus ENRICHIS des cas concrets. SERVEUR SEULEMENT.
 *
 * Un fichier par cas, relié au catalogue par `id`. Validation au chargement (une fois par processus) : schéma
 * strict, identifiant du fichier = identifiant du contenu, cas présent au catalogue, image de l'exemple déclarée.
 * Un contenu invalide lève : la page ne se construit pas avec des données fausses.
 *
 * Ajouter un cas enrichi = copier son fichier dans `src/content/cas-concrets/enrichis/`, son image dans
 * `public/images/cas-concrets/exemples/`, et ajouter UNE ligne à `BRUTS` (chemin littéral, pour le bundler).
 */
import "server-only";

import { CatalogueInvalideError, casParId } from "./chargeur";
import { motifNonPubliable } from "./enrichi";
import { schemaEnrichi, type CasEnrichi } from "./types";
import { avecEspacesInsecables } from "./typographie";

/* eslint-disable @typescript-eslint/no-require-imports */
const BRUTS: Readonly<Record<string, unknown>> = {
  "AA-02": require("../../content/cas-concrets/enrichis/AA-02.json"),
  "AA-09": require("../../content/cas-concrets/enrichis/AA-09.json"),
  "AA-11": require("../../content/cas-concrets/enrichis/AA-11.json"),
  "AA-14": require("../../content/cas-concrets/enrichis/AA-14.json"),
  "AA-51": require("../../content/cas-concrets/enrichis/AA-51.json"),
  "AO-13": require("../../content/cas-concrets/enrichis/AO-13.json"),
  "AO-40": require("../../content/cas-concrets/enrichis/AO-40.json"),
  "AO-51": require("../../content/cas-concrets/enrichis/AO-51.json"),
  "CV-11": require("../../content/cas-concrets/enrichis/CV-11.json"),
  "CV-27": require("../../content/cas-concrets/enrichis/CV-27.json"),
  "CV-40": require("../../content/cas-concrets/enrichis/CV-40.json"),
  "CV-52": require("../../content/cas-concrets/enrichis/CV-52.json"),
  "G-27": require("../../content/cas-concrets/enrichis/G-27.json"),
  "IS-15": require("../../content/cas-concrets/enrichis/IS-15.json"),
  "IS-18": require("../../content/cas-concrets/enrichis/IS-18.json"),
  "JC-11": require("../../content/cas-concrets/enrichis/JC-11.json"),
  "JC-25": require("../../content/cas-concrets/enrichis/JC-25.json"),
  "MC-19": require("../../content/cas-concrets/enrichis/MC-19.json"),
  "MC-33": require("../../content/cas-concrets/enrichis/MC-33.json"),
  "MC-37": require("../../content/cas-concrets/enrichis/MC-37.json"),
  "ME-13": require("../../content/cas-concrets/enrichis/ME-13.json"),
  "ME-19": require("../../content/cas-concrets/enrichis/ME-19.json"),
  "ME-45": require("../../content/cas-concrets/enrichis/ME-45.json"),
  "MV-02": require("../../content/cas-concrets/enrichis/MV-02.json"),
  "MV-27": require("../../content/cas-concrets/enrichis/MV-27.json"),
  "NV-56": require("../../content/cas-concrets/enrichis/NV-56.json"),
  "OC-17": require("../../content/cas-concrets/enrichis/OC-17.json"),
  "OC-18": require("../../content/cas-concrets/enrichis/OC-18.json"),
  "OC-20": require("../../content/cas-concrets/enrichis/OC-20.json"),
  "OC-52": require("../../content/cas-concrets/enrichis/OC-52.json"),
  "OR-03": require("../../content/cas-concrets/enrichis/OR-03.json"),
  "OR-14": require("../../content/cas-concrets/enrichis/OR-14.json"),
  "OR-27": require("../../content/cas-concrets/enrichis/OR-27.json"),
  "OR-35": require("../../content/cas-concrets/enrichis/OR-35.json"),
  "PI-02": require("../../content/cas-concrets/enrichis/PI-02.json"),
  "PI-22": require("../../content/cas-concrets/enrichis/PI-22.json"),
  "PI-52": require("../../content/cas-concrets/enrichis/PI-52.json"),
  "SA-03": require("../../content/cas-concrets/enrichis/SA-03.json"),
  "SA-22": require("../../content/cas-concrets/enrichis/SA-22.json"),
  "SP-21": require("../../content/cas-concrets/enrichis/SP-21.json"),
  "SP-24": require("../../content/cas-concrets/enrichis/SP-24.json"),
  "SP-50": require("../../content/cas-concrets/enrichis/SP-50.json"),
  "SP-66": require("../../content/cas-concrets/enrichis/SP-66.json"),
  "TR-11": require("../../content/cas-concrets/enrichis/TR-11.json"),
};
/* eslint-enable @typescript-eslint/no-require-imports */

/**
 * Valide des contenus enrichis bruts (`{ identifiant: contenu }`) et y pose les espaces insécables.
 * `existe` : le cas est-il au catalogue ?
 */
export function validerEnrichis(
  bruts: Readonly<Record<string, unknown>>,
  existe: (id: string) => boolean,
): ReadonlyMap<string, CasEnrichi> {
  const defauts: string[] = [];
  const parId = new Map<string, CasEnrichi>();
  const requetes = new Map<string, string>();
  for (const [nom, brut] of Object.entries(bruts)) {
    const lu = schemaEnrichi.safeParse(brut);
    if (!lu.success) {
      for (const p of lu.error.issues) defauts.push(`${nom} · ${p.path.join(".")} : ${p.message}`);
      continue;
    }
    const e = avecEspacesInsecables(lu.data);
    if (e.id !== nom) defauts.push(`${nom} · le fichier porte l'identifiant ${e.id}`);
    if (!existe(e.id)) defauts.push(`${nom} · cas absent du catalogue`);
    if (e.image.decisive >= e.image.lignes.length)
      defauts.push(`${nom} · image.decisive hors des lignes de l'image`);
    const deja = requetes.get(e.requete_principale);
    if (deja) defauts.push(`${nom} · requête principale déjà prise par ${deja}`);
    requetes.set(e.requete_principale, nom);
    parId.set(e.id, e);
  }
  if (defauts.length > 0) throw new CatalogueInvalideError(defauts);
  return parId;
}

let memo: ReadonlyMap<string, CasEnrichi> | null = null;

function charger(): ReadonlyMap<string, CasEnrichi> {
  memo ??= validerEnrichis(BRUTS, (id) => casParId(id) !== null);
  return memo;
}

/** Le contenu enrichi d'un cas, ou `null` s'il n'en a pas encore. */
export function enrichiParId(id: string): CasEnrichi | null {
  return charger().get(id) ?? null;
}

/** Identifiants des cas qui ont un contenu enrichi, publiable ou non. */
export function idsEnrichis(): string[] {
  return [...charger().keys()];
}

/** Identifiants des cas dont le contenu enrichi peut être publié (aucune tournure interdite, aucun point de droit). */
export function idsPretsAPublier(): string[] {
  return [...charger().values()].filter((e) => motifNonPubliable(e) === null).map((e) => e.id);
}
