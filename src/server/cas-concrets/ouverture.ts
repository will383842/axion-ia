/**
 * Ouvrir la vague suivante et rafraîchir ce que le site sert. SITE SEULEMENT (`next/cache`) : le worker passe par la
 * route interne `/api/internal/cas-concrets/vagues`.
 *
 * En cas de doute, rien ne s'ouvre, rien ne se ferme : la base est lue AVANT toute invalidation, et une ligne
 * d'ouverture n'est qu'ajoutée (`create`), jamais modifiée ni supprimée.
 */
import "server-only";

import { revalidatePath } from "next/cache";

import { prisma } from "@/lib/prisma";
import { casParId, tousLesCas } from "@/lib/cas-concrets/chargeur";
import { casConcretsAllumes } from "@/lib/cas-concrets/cle";
import { memoriser } from "@/lib/cas-concrets/etat-effectif";
import {
  CLE_CONTROLE,
  CLE_OUVERTURE_AUTO,
  PREFIXE_CLES_CAS_CONCRETS,
  PREFIXE_CLE_VAGUE,
  aParis,
  cleVague,
  fusionner,
  lireControle,
  lireMode,
  prochaineOuverture,
  type Controle,
  type Decision,
  type LigneReglage,
  type ModeOuverture,
} from "@/lib/cas-concrets/ouverture-etat";
import { casPublies, reglesDePublication } from "@/lib/cas-concrets/publication";
import { urlCas } from "@/lib/cas-concrets/seo";
import { etatSituations, situationsOuvertes } from "@/lib/cas-concrets/situations-publication";
import { urlSituation } from "@/lib/cas-concrets/situations-seo";
import { verifierVagues } from "@/lib/cas-concrets/vagues";
import { VAGUES, type Vague } from "@/lib/cas-concrets/vagues-config";
import { purgerToutEdge } from "@/server/cache/revalidate-and-purge";

/** Cas qui ne doivent jamais être en ligne : sondés par le contrôle, refusés à l'ouverture. */
export const CAS_JAMAIS_OUVERTS: ReadonlyArray<string> = [
  "SA-18",
  "CV-32",
  "TR-14",
  "AO-42",
  "SP-15",
];

interface Reglages {
  lignes: LigneReglage[];
  mode: unknown;
  controle: unknown;
}

/** Lit la base (lève si elle ne répond pas) et complète la mémoire des ouvertures. */
async function lireReglages(): Promise<Reglages> {
  const lues = await prisma.setting.findMany({
    where: { key: { startsWith: PREFIXE_CLES_CAS_CONCRETS } },
    select: { key: true, value: true },
  });
  return {
    lignes: lues.filter((l) => l.key.startsWith(PREFIXE_CLE_VAGUE)),
    mode: lues.find((l) => l.key === CLE_OUVERTURE_AUTO)?.value,
    controle: lues.find((l) => l.key === CLE_CONTROLE)?.value,
  };
}

export interface PageOuverte {
  url: string;
  vague: string;
  type: "cas" | "situation";
}

export interface AdressesAttendues {
  ouvertes: PageOuverte[];
  /** Doivent répondre 404 et n'apparaître nulle part : cas interdits et vague suivante. */
  fermees: string[];
}

/** Les adresses attendues en ligne et celles à sonder, pour un état des vagues. */
export function adressesAttendues(vagues: ReadonlyArray<Vague>): AdressesAttendues {
  const allume = casConcretsAllumes();
  if (!allume) return { ouvertes: [], fermees: [] };
  const etat = { allume, vagues };
  const vagueDuCas = new Map(vagues.flatMap((v) => v.cas.map((id) => [id, v.nom] as const)));
  const ouvertes: PageOuverte[] = casPublies(etat).map((c) => ({
    url: urlCas(c.slug),
    vague: vagueDuCas.get(c.id)!,
    type: "cas",
  }));
  // La vague d'une situation : la première qui suffit à l'ouvrir.
  const vues = new Set<string>();
  const publiees = vagues.filter((v) => v.publiee);
  publiees.forEach((v, i) => {
    const jusquIci = { allume, vagues: publiees.slice(0, i + 1) };
    for (const s of situationsOuvertes(etatSituations(jusquIci))) {
      if (vues.has(s.slug)) continue;
      vues.add(s.slug);
      ouvertes.push({ url: urlSituation(s.slug), vague: v.nom, type: "situation" });
    }
  });
  const suivante = vagues.find((v) => !v.publiee);
  const fermees = [...CAS_JAMAIS_OUVERTS, ...(suivante?.cas ?? [])].flatMap((id) => {
    const c = casParId(id);
    return c ? [urlCas(c.slug)] : [];
  });
  return { ouvertes, fermees };
}

const MOTIFS_DE_ROUTE: ReadonlyArray<string> = [
  "/[locale]/cas-concrets/[slug]",
  "/[locale]/cas-concrets/situations/[slug]",
  "/[locale]/cas-concrets/liste/[...filtres]",
  "/[locale]/cas-concrets",
];

export interface BilanReconciliation {
  /** Adresses ouvertes par la base. Zéro : le plancher du code suffit, rien à invalider ni à purger. */
  adresses: number;
}

/**
 * Fait relire au site l'état de la base. La base est lue D'ABORD : si elle ne répond pas, on lève et RIEN n'est
 * invalidé.
 *
 * NE PURGE PAS Cloudflare : Next n'applique `revalidatePath` qu'APRÈS la fin de la route. Purger ici laisserait
 * Cloudflare regarder l'ancienne page. L'appelant envoie ensuite l'action « purger ».
 */
export async function reconcilier(): Promise<BilanReconciliation> {
  const { lignes } = await lireReglages();
  if (!casConcretsAllumes()) return { adresses: 0 };
  const vagues = fusionner(VAGUES, memoriser(lignes));
  const parBase = new Set(
    vagues.filter((v, i) => v.publiee && !VAGUES[i]!.publiee).map((v) => v.nom),
  );
  const adresses = adressesAttendues(vagues).ouvertes.filter((p) => parBase.has(p.vague));
  if (adresses.length === 0) return { adresses: 0 };
  for (const motif of MOTIFS_DE_ROUTE) revalidatePath(motif, "page");
  // En plus des motifs : chaque adresse ouverte par la base (hors plancher du code).
  for (const p of adresses) revalidatePath(new URL(p.url).pathname);
  return { adresses: adresses.length };
}

/** Vide Cloudflare. Lève si la purge est configurée et a échoué : l'appelant recommence. */
export async function purger(): Promise<{ purgee: boolean }> {
  const { purgee, configure } = await purgerToutEdge("cas-concrets");
  if (configure && !purgee) throw new Error("purge Cloudflare en échec");
  return { purgee };
}

export type Ouverture =
  { ouverte: string; reconciliation: BilanReconciliation | null } | { attendre: string };

const estDoublon = (err: unknown): boolean =>
  typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2002";

/** Ouvre la vague suivante si TOUTES les conditions sont réunies. Lève si la base ne répond pas. */
export async function ouvrirProchaine(maintenant: Date = new Date()): Promise<Ouverture> {
  if (!casConcretsAllumes()) return { attendre: "les cas concrets sont éteints" };
  const reglages = await lireReglages();
  const decision = prochaineOuverture({ ...reglages, maintenant, vagues: VAGUES });
  if ("attendre" in decision) return decision;

  const nom = decision.ouvrir;
  const value = { date: aParis(maintenant).jour, ouverteLe: maintenant.toISOString() };
  const futur = fusionner(VAGUES, [...reglages.lignes, { key: cleVague(nom), value }]);
  const defauts = verifierVagues(futur, tousLesCas(), reglesDePublication());
  const interdits = futur
    .filter((v) => v.publiee)
    .flatMap((v) => v.cas)
    .filter((id) => CAS_JAMAIS_OUVERTS.includes(id));
  if (defauts.length > 0 || interdits.length > 0 || !futur.find((v) => v.nom === nom)?.publiee) {
    console.error(`[cas-concrets] ouverture de ${nom} refusée :`, [...defauts, ...interdits]);
    return { attendre: `${nom} ne respecte pas les règles de publication : rien n'est ouvert` };
  }

  try {
    await prisma.setting.create({
      data: {
        key: cleVague(nom),
        value,
        description: "Cas concrets : vague ouverte (ne pas modifier)",
      },
    });
  } catch (err) {
    if (estDoublon(err)) return { attendre: `${nom} est déjà ouverte` };
    throw err;
  }
  memoriser([{ key: cleVague(nom), value }]);
  try {
    return { ouverte: nom, reconciliation: await reconcilier() };
  } catch (err) {
    // La vague EST écrite ; le worker rejouera la réconciliation.
    console.error(`[cas-concrets] ${nom} ouverte, réconciliation à refaire :`, err);
    return { ouverte: nom, reconciliation: null };
  }
}

export interface EtatOuverture extends AdressesAttendues {
  mode: ModeOuverture;
  prochaine: {
    nom: string;
    date: string;
    /** Ce qui se passerait maintenant avec le réglage actuel. */
    decision: Decision;
    /** Ce qui se passerait en mode marche (message du mode essai). */
    siMarche: Decision;
  } | null;
  dernierControle: Controle | null;
}

/** Tout ce que le contrôle et la console ont besoin de savoir. Lève si la base ne répond pas. */
export async function etatOuverture(maintenant: Date = new Date()): Promise<EtatOuverture> {
  const reglages = await lireReglages();
  const vagues = fusionner(VAGUES, memoriser(reglages.lignes));
  const suivante = vagues.find((v) => !v.publiee);
  const entree = { ...reglages, maintenant, vagues: VAGUES };
  return {
    mode: lireMode(reglages.mode),
    ...adressesAttendues(vagues),
    prochaine: suivante
      ? {
          nom: suivante.nom,
          date: suivante.date,
          decision: prochaineOuverture(entree),
          siMarche: prochaineOuverture({ ...entree, mode: { mode: "marche" } }),
        }
      : null,
    dernierControle: lireControle(reglages.controle),
  };
}
