// Contrôle d'un lot de fiches de la galerie : règles de la chaîne de réécriture
// (`controlerFiche`), unicité entre fiches (`controlerUnicite`), longueur de texte.
// Utilisé par les tests des lots « transformation » et « architecte IA ».
// En ligne de commande : tsx src/server/image-bank/__tests__/controle-lot-galerie.ts <fichier.json>...

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { controlerFiche, type FicheReecrite } from "../reecriture/controles-fiche";
import { controlerUnicite, type FicheComparee } from "../reecriture/unicite";

export interface EntreeLot {
  slug: string;
  module: string;
  villeSlug: string | null;
  texteImage: string;
  fiche: Record<string, unknown> & Partial<FicheReecrite>;
  width: number;
  height: number;
}

const RACINE = process.cwd();
export const lire = (rel: string): EntreeLot[] =>
  JSON.parse(readFileSync(join(RACINE, rel), "utf8")) as EntreeLot[];

export const FICHIERS_EXISTANTS = [
  "docs/image-bank/williams/fiches.json",
  "docs/image-bank/banque-2026-12/fiches.json",
];

export const mots = (t: string): number => (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;

/** Mots lus sur la page : description, légende, résumé, questions et réponses. */
export function motsDeLaPage(e: EntreeLot): number {
  const f = e.fiche as unknown as FicheReecrite;
  return (
    mots(f.description) +
    mots(f.caption) +
    mots(f.aiSummary) +
    (f.faq ?? []).reduce((n, q) => n + mots(q.question) + mots(q.reponse), 0)
  );
}

export const comparable = (e: EntreeLot): FicheComparee => {
  const f = e.fiche as unknown as FicheReecrite;
  return {
    slug: e.slug,
    title: f.title,
    alt: f.alt,
    caption: f.caption,
    description: f.description,
    aiSummary: f.aiSummary,
    metaDescription: f.metaDescription,
    faq: f.faq ?? [],
  };
};

/**
 * Seule dérogation au refus de tout chiffre : l'année « 2027 », repère porté par trois visuels de
 * l'architecte IA (une date, pas un résultat). Elle est remplacée par un mot avant le contrôle des
 * règles ; tout autre chiffre reste refusé.
 */
const ANNEE_REPERE = /\b2027\b/g;
const sansAnneeRepere = (v: unknown): unknown =>
  typeof v === "string"
    ? v.replace(ANNEE_REPERE, "prochaine")
    : Array.isArray(v)
      ? v.map(sansAnneeRepere)
      : v && typeof v === "object"
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sansAnneeRepere(x)]))
        : v;

export function controlerLot(lot: EntreeLot[], autres: EntreeLot[]) {
  const toutes = [...lot, ...autres].map(comparable);
  return lot.map((e) => ({
    slug: e.slug,
    mots: motsDeLaPage(e),
    manquements: controlerFiche(sansAnneeRepere(e.fiche) as FicheReecrite, {
      slug: e.slug,
      module: e.module as never,
      villeSlug: e.villeSlug,
      texteImage: e.texteImage,
    }).filter((m) => m.bloquant !== false),
    doublons: controlerUnicite(comparable(e), toutes),
  }));
}

const sortie = (t: string): void => void process.stdout.write(`${t}\n`);

if (process.argv[1]?.endsWith("controle-lot-galerie.ts")) {
  const fichiers = process.argv.slice(2);
  const lot = fichiers.flatMap(lire);
  const autres = [...FICHIERS_EXISTANTS.flatMap(lire)];
  let rouge = 0;
  for (const r of controlerLot(lot, autres)) {
    const ok = r.manquements.length === 0 && r.doublons.length === 0 && r.mots >= 300;
    if (!ok) rouge++;
    sortie(`${ok ? "OK " : "KO "} ${r.slug} — ${r.mots} mots`);
    for (const m of r.manquements)
      sortie(
        `   · [${m.critere}] ${m.champ} : ${m.message}${m.extrait ? ` « ${m.extrait} »` : ""}`,
      );
    for (const d of r.doublons)
      sortie(`   · doublon ${d.champ} : ${d.message} (${d.proche}, ${d.score.toFixed(2)})`);
  }
  sortie(`${rouge} fiche(s) à reprendre sur ${lot.length}`);
  process.exit(rouge ? 1 : 0);
}
