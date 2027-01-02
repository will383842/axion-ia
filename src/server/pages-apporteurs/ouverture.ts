/**
 * Ouvrir le prochain groupe de pages et rafraîchir ce que le site sert. SITE SEULEMENT (`next/cache`) : le worker
 * passe par la route interne `/api/internal/pages-apporteurs/vagues`.
 *
 * En cas de doute, rien ne s'ouvre, rien ne se ferme : la base est lue AVANT toute invalidation, et les lignes
 * d'ouverture ne sont qu'ajoutées (`createMany`, tout ou rien), jamais modifiées ni supprimées.
 */
import "server-only";

import { revalidatePath } from "next/cache";

import { contrat2_11Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-11";
import { contrat2_12Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-12";
import { contrat2_13Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-13";
import { DROIT_VERIFIE, PAGES_OUVERTES } from "@/features/pages-apporteurs/interrupteurs";
import { cheminPage } from "@/features/pages-apporteurs/liens";
import { lireContenu } from "@/features/pages-apporteurs/publication";
import { entreeParSlug } from "@/features/pages-apporteurs/registre";
import { JAMAIS_OUVERTES, RETIREES, VAGUES_PAGES } from "@/features/pages-apporteurs/vagues/config";
import {
  CLE_CONTROLE,
  CLE_DEPART,
  CLE_GOOGLE,
  CLE_OUVERTURE_AUTO,
  PREFIXE_CLES_PAGES,
  PREFIXE_CLE_PAGE,
  VAGUE_PLANCHER,
  cleDePage,
  decider,
  lireDepart,
  lireGoogle,
  lireModePages,
  lirePagesOuvertes,
  prochaineVague,
  type Decision,
  type EntreeDecision,
  type LigneReglage,
  type MesureGoogle,
  type ModePages,
  type PageEnBase,
  type PageEnLigne,
  type ProchaineVague,
} from "@/features/pages-apporteurs/vagues/etat";
import {
  etatDepuisPages,
  memoriserPages,
  pagesOuvrables,
} from "@/features/pages-apporteurs/vagues/etat-effectif";
import { lireControle, aParis, type Controle } from "@/lib/cas-concrets/ouverture-etat";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { purgerToutEdge } from "@/server/cache/revalidate-and-purge";
import { journaliser } from "@/server/journal/journaliser";

export function contratActif(): string {
  if (contrat2_13Actif()) return "2.13";
  if (contrat2_12Actif()) return "2.12";
  if (contrat2_11Actif()) return "2.11";
  return "2.9";
}

/** La version que ce site sert (la même que l'en-tête `x-axion-build-sha`, figée à la construction). */
export function versionDuSite(): string | null {
  const v = process.env.NEXT_PUBLIC_SENTRY_RELEASE || process.env.BUILD_SHA;
  return v && v !== "dev" ? v : null;
}

const adresse = (slug: string): string => `${SITE_URL}${cheminPage(slug)}`;

interface Reglages {
  lignes: LigneReglage[];
  enBase: Map<string, PageEnBase>;
  valeur: (cle: string) => unknown;
}

/** Lit la base (lève si elle ne répond pas) et complète la mémoire des ouvertures. */
async function lireReglages(): Promise<Reglages> {
  const lues = await prisma.setting.findMany({
    where: { key: { startsWith: PREFIXE_CLES_PAGES } },
    select: { key: true, value: true },
  });
  const pages = memoriserPages(lues);
  const lignes = [...lues.filter((l) => !l.key.startsWith(PREFIXE_CLE_PAGE)), ...pages];
  return {
    lignes,
    enBase: lirePagesOuvertes(pages),
    valeur: (cle) => lignes.find((l) => l.key === cle)?.value,
  };
}

/** Les pages du code, datées de leur publication. */
async function plancher(): Promise<Array<{ slug: string; ouverteLe: string }>> {
  return Promise.all(
    PAGES_OUVERTES.filter((s) => !RETIREES.includes(s)).map(async (slug) => ({
      slug,
      ouverteLe: `${(await lireContenu(slug))?.publieLe ?? "2026-12-27"}T00:00:00.000Z`,
    })),
  );
}

async function entreeDeDecision(r: Reglages, maintenant: Date): Promise<EntreeDecision> {
  const aOuvrir = VAGUES_PAGES.flatMap((v) => v.slugs).filter((s) => !r.enBase.has(s));
  return {
    mode: r.valeur(CLE_OUVERTURE_AUTO),
    controle: r.valeur(CLE_CONTROLE),
    google: r.valeur(CLE_GOOGLE),
    depart: r.valeur(CLE_DEPART),
    lignes: r.lignes,
    maintenant,
    version: versionDuSite(),
    contrat: contratActif(),
    ouvrables: await pagesOuvrables(aOuvrir, maintenant),
    plancher: await plancher(),
  };
}

export interface BilanReconciliation {
  /** Pages ouvertes par la base. Zéro : celles du code suffisent, rien à invalider ni à purger. */
  adresses: number;
}

/**
 * Fait relire au site l'état de la base. La base est lue D'ABORD : si elle ne répond pas, on lève et RIEN n'est
 * invalidé. NE PURGE PAS Cloudflare (Next n'applique `revalidatePath` qu'après la fin de la route) : l'appelant
 * envoie ensuite l'action « purger ».
 */
export async function reconcilierPages(): Promise<BilanReconciliation> {
  const { enBase } = await lireReglages();
  const etat = await etatDepuisPages(enBase);
  const ajoutees = etat.ouvertes.filter((s) => enBase.has(s));
  if (ajoutees.length === 0) return { adresses: 0 };
  revalidatePath("/[locale]/devenir-commercial-ia/guide/[slug]", "page");
  // Les pages du code aussi : de nouveaux liens y apparaissent.
  for (const slug of etat.ouvertes) revalidatePath(cheminPage(slug));
  revalidatePath("/sitemap-recrutement.xml");
  revalidatePath("/sitemap-index.xml");
  return { adresses: ajoutees.length };
}

/** Vide Cloudflare. Lève si la purge est configurée et a échoué : l'appelant recommence. */
export async function purgerPages(): Promise<{ purgee: boolean }> {
  const { purgee, configure } = await purgerToutEdge("pages-apporteurs");
  if (configure && !purgee) throw new Error("purge Cloudflare en échec");
  return { purgee };
}

export type Ouverture =
  | {
      ouverte: string;
      slugs: string[];
      google: "mesure" | "date";
      reconciliation: BilanReconciliation | null;
    }
  | Extract<Decision, { attendre: string }>;

const estDoublon = (err: unknown): boolean =>
  typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2002";

/** Ouvre le prochain groupe si TOUTES les conditions sont réunies. Lève si la base ne répond pas. */
export async function ouvrirProchainePages(maintenant: Date = new Date()): Promise<Ouverture> {
  const reglages = await lireReglages();
  const decision = decider(await entreeDeDecision(reglages, maintenant));
  if ("attendre" in decision) return decision;

  const { nom, slugs } = decision.ouvrir;
  const value = { date: aParis(maintenant).jour, ouverteLe: maintenant.toISOString(), vague: nom };
  const data = slugs.map((slug) => ({
    key: cleDePage(slug),
    value,
    description: "Pages apporteurs : page ouverte (ne pas modifier)",
  }));
  try {
    await prisma.setting.createMany({ data });
  } catch (err) {
    if (estDoublon(err)) return { attendre: `${nom} est déjà ouverte`, code: "jour" };
    throw err;
  }
  memoriserPages(data);
  // Une trace pour la console. Les pages sont déjà ouvertes : un journal en panne n'y change rien.
  const note = await journaliser(prisma, {
    action: "apporteurs_pages.vague_ouverte",
    targetType: "setting",
    changes: { vague: nom, pages: slugs.length, google: decision.google },
    session: null,
  });
  if (!note) console.error(`[pages-apporteurs] ouverture de ${nom} non notée au journal`);
  const ouverte = { ouverte: nom, slugs, google: decision.google };
  try {
    return { ...ouverte, reconciliation: await reconcilierPages() };
  } catch (err) {
    // Les pages SONT écrites ; le worker rejouera la réconciliation.
    console.error(`[pages-apporteurs] ${nom} ouverte, réconciliation à refaire :`, err);
    return { ...ouverte, reconciliation: null };
  }
}

export interface EtatOuverturePages {
  mode: ModePages;
  ouvertes: Array<PageEnLigne & { url: string }>;
  /** Doivent répondre 404 : une page interdite, les pages retirées et toutes les pages non ouvertes. */
  fermees: string[];
  prochaine: (ProchaineVague & { decision: Decision }) | null;
  /** Pages de droit non relues, pas encore ouvertes. */
  droitEnAttente: string[];
  controle: Controle | null;
  google: MesureGoogle | null;
  depart: string | null;
  contrat: string;
}

/** Tout ce que le contrôle et la console ont besoin de savoir. Lève si la base ne répond pas. */
export async function etatOuverturePages(
  maintenant: Date = new Date(),
): Promise<EtatOuverturePages> {
  const reglages = await lireReglages();
  const entree = await entreeDeDecision(reglages, maintenant);
  const etat = await etatDepuisPages(reglages.enBase);
  const ouvertes = new Set(etat.ouvertes);
  const datesDuCode = new Map(entree.plancher.map((p) => [p.slug, p.ouverteLe]));
  const toutes = [...VAGUES_PAGES.flatMap((v) => v.slugs), ...JAMAIS_OUVERTES, ...RETIREES];
  const prochaine = prochaineVague(VAGUES_PAGES, new Set(reglages.enBase.keys()), entree.ouvrables);
  return {
    mode: lireModePages(entree.mode),
    ouvertes: etat.ouvertes.map((slug) => {
      const enBase = reglages.enBase.get(slug);
      return {
        url: adresse(slug),
        slug,
        vague: enBase?.vague ?? VAGUE_PLANCHER,
        ouverteLe: enBase?.ouverteLe ?? datesDuCode.get(slug)!,
      };
    }),
    fermees: [...new Set(toutes)].filter((s) => !ouvertes.has(s)).map(adresse),
    prochaine: prochaine ? { ...prochaine, decision: decider(entree) } : null,
    droitEnAttente: VAGUES_PAGES.flatMap((v) => v.slugs).filter(
      (s) =>
        !ouvertes.has(s) &&
        entreeParSlug(s)?.droit === true &&
        !DROIT_VERIFIE.some((d) => d.slug === s),
    ),
    controle: lireControle(entree.controle),
    google: lireGoogle(entree.google),
    depart: lireDepart(entree.depart),
    contrat: entree.contrat,
  };
}
