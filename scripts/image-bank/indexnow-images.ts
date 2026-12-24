// Envoi IndexNow des pages d'image de la galerie : ÉTEINT PAR DÉFAUT, essai à blanc.
//
//   pnpm exec tsx scripts/image-bank/indexnow-images.ts [--base=https://axion-ia.com] [--delai=1000]
//
// Rien de neuf côté envoi, tout est réutilisé :
//   - lecture des plans du site et contrôle de chaque page : `controle-en-ligne.mjs` ;
//   - choix des adresses (une fois par `lastmod`, plafond du jour) : `indexnow-delta.ts` ;
//   - soumission : `submitToIndexNow`, comme le cron `daily-indexnow-resubmit.ts`.
//
// Une page n'est retenue que si elle a vraiment changé ET si son contrôle en ligne est sans défaut.
//
// 🔒 Sans les TROIS conditions suivantes, la liste est affichée et rien ne part :
//   1. `INDEXNOW_IMAGES_ENABLED=true` ;
//   2. l'argument `--envoyer` ;
//   3. l'état partagé avec le cron (`INDEXNOW_ETAT_FICHIER`) est lisible. Sans lui, le cron
//      signalerait les mêmes pages une seconde fois et le plafond du jour serait faux.
// Le cron quotidien signale déjà les pages d'image modifiées : ce script ne sert qu'à ne pas
// attendre son passage après un import.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { submitToIndexNow } from "../../src/lib/indexnow";
import {
  PLAFOND_QUOTIDIEN,
  appliquerEnvoi,
  choisirUrlsAEnvoyer,
  jourUtc,
  lireEtat,
} from "../../src/lib/seo/indexnow-delta";
import { controler, estDeLaGalerie, lirePlans } from "./controle-en-ligne.mjs";

const BASE_PAR_DEFAUT = "https://axion-ia.com";
const DELAI_PAR_DEFAUT_MS = 1000;
const DELAI_MINIMAL_MS = 200;

export interface Bilan {
  /** 0 : tout va bien ; 1 : plan illisible, page en défaut ou envoi refusé ; 2 : envoi interdit. */
  readonly code: 0 | 1 | 2;
  /** Pages saines à signaler. */
  readonly aSignaler: ReadonlyArray<string>;
  /** Vrai seulement si un moteur a accepté le lot. */
  readonly envoye: boolean;
}

export interface Options {
  readonly base?: string;
  readonly delaiMs?: number;
  readonly envoyer?: boolean;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: Date;
  readonly fetch?: typeof globalThis.fetch;
  readonly soumettre?: typeof submitToIndexNow;
  readonly journal?: (ligne: string) => void;
}

/** Ce qui empêche un envoi réel (vide = permis). */
export function verrousFermes(
  base: string,
  env: Readonly<Record<string, string | undefined>>,
  etatLu: boolean,
): string[] {
  const fermes: string[] = [];
  if (env["INDEXNOW_IMAGES_ENABLED"] !== "true")
    fermes.push("INDEXNOW_IMAGES_ENABLED n'est pas « true »");
  if (!env["INDEXNOW_KEY"]) fermes.push("INDEXNOW_KEY est absente");
  if (!etatLu)
    fermes.push("l'état partagé avec le cron (INDEXNOW_ETAT_FICHIER) est absent ou illisible");
  if (base !== BASE_PAR_DEFAUT) fermes.push(`l'adresse n'est pas ${BASE_PAR_DEFAUT}`);
  return fermes;
}

export async function preparerEnvoi({
  base = BASE_PAR_DEFAUT,
  delaiMs = DELAI_PAR_DEFAUT_MS,
  envoyer = false,
  env = process.env,
  maintenant = new Date(),
  fetch = globalThis.fetch,
  soumettre = submitToIndexNow,
  journal = console.log,
}: Options = {}): Promise<Bilan> {
  const fichierEtat = env["INDEXNOW_ETAT_FICHIER"];
  const etat =
    fichierEtat && existsSync(fichierEtat) ? lireEtat(readFileSync(fichierEtat, "utf8")) : null;

  const fermes = verrousFermes(base, env, etat !== null);
  if (envoyer && fermes.length > 0) {
    journal(`Envoi refusé, rien n'est parti : ${fermes.join(" ; ")}.`);
    return { code: 2, aSignaler: [], envoye: false };
  }

  let plansIllisibles = 0;
  const entrees = await lirePlans({
    base,
    delaiMs,
    fetch,
    echec: (url) => {
      plansIllisibles += 1;
      journal(`Plan du site illisible : ${url}`);
    },
  });
  const galerie = entrees.filter((e) => estDeLaGalerie(e.loc, base));
  if (galerie.length === 0) {
    journal("Aucune page de la galerie dans les plans du site.");
    return { code: 1, aSignaler: [], envoye: false };
  }

  const choix = choisirUrlsAEnvoyer(galerie, etat, maintenant, PLAFOND_QUOTIDIEN);
  journal(
    `${galerie.length} pages de galerie au plan du site · modifiées ${choix.aEnvoyer.length}` +
      ` · déjà signalées ${choix.dejaSignalees} · trop anciennes ${choix.tropAnciennes}` +
      ` · sans date ${choix.sansDate} · reportées (plafond) ${choix.plafonnees}`,
  );
  if (choix.amorcage) {
    journal("Pas d'état du cron ici : seules les pages modifiées depuis 26 h sont comptées.");
  }

  const saines = new Set<string>();
  if (choix.aEnvoyer.length > 0) {
    const controle = await controler({ base, delaiMs, entrees: choix.aEnvoyer, fetch, journal });
    for (const url of controle.saines) saines.add(url);
  }
  const retenues = choix.aEnvoyer.filter((u) => saines.has(u.loc));
  const aSignaler = retenues.map((u) => u.loc);
  const ecartees = choix.aEnvoyer.length - retenues.length;
  const code = plansIllisibles > 0 || ecartees > 0 ? 1 : 0;

  journal(`À signaler : ${aSignaler.length} · écartées car en défaut : ${ecartees}`);
  for (const url of aSignaler) journal(`  ${url}`);

  if (!envoyer) {
    journal("ESSAI À BLANC : rien n'a été envoyé.");
    return { code, aSignaler, envoye: false };
  }
  if (aSignaler.length === 0) return { code, aSignaler, envoye: false };

  const resultat = await soumettre(new URL(base).host, env["INDEXNOW_KEY"] ?? "", aSignaler);
  for (const j of resultat.journal ?? []) journal(`${j.endpoint} → ${j.statut ?? "sans réponse"}`);
  if (!resultat.accepted) {
    journal("Aucun moteur n'a accepté l'envoi.");
    return { code: 1, aSignaler, envoye: false };
  }
  const suivant = appliquerEnvoi(
    etat,
    galerie,
    { ...choix, aEnvoyer: retenues },
    resultat.accepted,
    maintenant,
  );
  if (fichierEtat) writeFileSync(fichierEtat, JSON.stringify(suivant));
  journal(
    `Envoyé et accepté par ${resultat.accepted} (${suivant.quota[jourUtc(maintenant)] ?? 0} adresses aujourd'hui).`,
  );
  return { code, aSignaler, envoye: true };
}

export function lireArguments(
  arguments_: ReadonlyArray<string>,
): Pick<Options, "base" | "delaiMs" | "envoyer"> {
  const options: { base?: string; delaiMs?: number; envoyer?: boolean } = {};
  for (const argument of arguments_) {
    const [, nom, valeur] = argument.match(/^--(base|delai)=(.+)$/) ?? [];
    if (argument === "--envoyer") options.envoyer = true;
    else if (nom === "base" && valeur) options.base = valeur.replace(/\/+$/, "");
    else if (nom === "delai" && valeur && /^\d+$/.test(valeur)) {
      options.delaiMs = Math.max(DELAI_MINIMAL_MS, Number(valeur));
    } else throw new Error(`argument inconnu : ${argument}`);
  }
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  preparerEnvoi(lireArguments(process.argv.slice(2))).then(
    ({ code }) => {
      process.exitCode = code;
    },
    (erreur: unknown) => {
      console.error(`Impossible : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
      process.exitCode = 2;
    },
  );
}
