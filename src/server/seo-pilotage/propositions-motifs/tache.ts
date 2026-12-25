/**
 * Tâche `propositions-motifs` (V2-8, K10) : propositions de correction par motif, hebdomadaires (lundi 11 h 17).
 *
 * ÉTEINTE PAR DÉFAUT : sans `SEO_PROPOSITIONS_MOTIFS_ENABLED="true"` EXACT (et `CONTENT_PILOTAGE_SEO="true"`),
 * elle saute AVANT toute lecture. Table absente (fenêtre « deux conteneurs ») : « saute : table absente ».
 *
 * N'ÉCRIT QUE des lignes « ouvertes » dans `SeoOpportunite`, détecteur `m` (jamais un redirect, une 410, un
 * envoi). Upsert idempotent sur `(semaine, détecteur, cible)` ; `etat` n'est volontairement PAS dans `update` :
 * une décision humaine survit au recalcul. Aucun appel réseau, aucune IA.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { CLE_CONFIG_COHERENCE, type EtatCoherence } from "../coherence-plan/tache";
import { buildStub, estTableAbsente, pilotageSeoActif } from "../interrupteur";
import {
  CLE_TITRES_DESCRIPTIONS,
  etatTitresFrais,
  lireEtatTitres,
} from "../adaptateur/axion-server-site-explorer-titres-descriptions";
import { LIBELLES_CAUSE, RECETTES } from "../diagnostic/recettes";
import {
  proposerCorrections,
  proposerReecrituresTitres,
  type AdresseInventaire,
  type ContexteConsignes,
  type PropositionMotif,
} from "./consignes";

export const DETECTEUR_MOTIFS = "m";
const MS_JOUR = 86_400_000;

export function propositionsMotifsActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_PROPOSITIONS_MOTIFS_ENABLED"] === "true" && pilotageSeoActif(env);
}

export interface DepsPropositionsMotifs {
  readonly prisma: Pick<
    PrismaClient,
    "seoUrlConnue" | "seoOpportunite" | "contentGenConfig" | "articleSlugHistory"
  >;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
}

export type IssuePropositionsMotifs =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly propositions: number; readonly decisions: number };

/** Lundi (UTC) de la semaine de `d`, en date seule. */
function lundiDe(d: Date): Date {
  const j = new Date(`${d.toISOString().slice(0, 10)}T00:00:00.000Z`);
  const ecart = (j.getUTCDay() + 6) % 7;
  return new Date(j.getTime() - ecart * MS_JOUR);
}

const slugDe = (chemin: string): string | null => {
  const m = /^\/(?:fr\/)?blog\/([^/?#]+)$/.exec(chemin);
  return m?.[1] ?? null;
};

export function details(p: PropositionMotif): Record<string, unknown> {
  return {
    action: p.action,
    motif: p.motif,
    famille: p.famille,
    chemin: p.chemin,
    preuves: p.preuves,
    ...(p.cibleProposee !== undefined ? { cibleProposee: p.cibleProposee } : {}),
    sources: p.sources,
    decision: p.decision,
  };
}

export async function tachePropositionsMotifs(
  deps: DepsPropositionsMotifs,
): Promise<IssuePropositionsMotifs> {
  const env = deps.env ?? process.env;
  if (!propositionsMotifsActif(env)) return { issue: "saute", motif: "eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "stub" };
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const { prisma } = deps;

  try {
    const lignes = await prisma.seoUrlConnue.findMany({
      where: { dernierCode: { not: null } },
      select: {
        chemin: true,
        famille: true,
        etatAttendu: true,
        dernierCode: true,
        codeChangeLe: true,
        creeLe: true,
        vuGscPerfLe: true,
        statutHttp: true,
      },
    });
    const adresses: AdresseInventaire[] = lignes.map((l) => ({
      chemin: l.chemin,
      famille: l.famille,
      etatAttendu: l.etatAttendu,
      dernierCode: l.dernierCode,
      depuis: l.codeChangeLe ?? l.creeLe,
      affichageLe: l.vuGscPerfLe,
      statutHttp: l.statutHttp,
    }));

    // Contrôle du plan (V2-1) : sans état terminé, aucune cible n'est « vérifiée » (aucun 301 proposé).
    const etat = (
      await prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_COHERENCE } })
    )?.value as Partial<EtatCoherence> | null | undefined;
    const ecarts = new Set<string>();
    let plan = false;
    if (etat && etat.termine === true && Array.isArray(etat.ecarts)) {
      plan = true;
      for (const e of etat.ecarts) {
        try {
          ecarts.add(new URL(e.url).pathname);
        } catch {
          ecarts.add(e.url);
        }
      }
    }
    const auPlan = new Set(lignes.filter((l) => l.famille === "au_plan").map((l) => l.chemin));
    const liensRediriges = new Map<string, string[]>();
    if (plan) {
      for (const e of etat?.ecarts ?? []) {
        if (e.motif !== "lien_redirige" || !e.cible) continue;
        const cible = pathDe(e.cible);
        const l = liensRediriges.get(cible) ?? [];
        l.push(pathDe(e.url));
        liensRediriges.set(cible, l);
      }
    }

    // Successeurs : historique des adresses d'articles (ancien slug → slug actuel publié).
    const enErreur = adresses.filter((a) => a.dernierCode === "introuvable_404");
    const anciens = new Map<string, string>();
    for (const a of enErreur) {
      const s = slugDe(a.chemin);
      if (s) anciens.set(s, a.chemin);
    }
    const successeurs = new Map<string, string>();
    if (anciens.size > 0) {
      const hist = await prisma.articleSlugHistory.findMany({
        where: { oldLocale: "fr", oldSlug: { in: [...anciens.keys()] } },
        select: {
          oldSlug: true,
          article: {
            select: {
              status: true,
              translations: { where: { locale: "fr" }, select: { slug: true } },
            },
          },
        },
      });
      for (const h of hist) {
        const chemin = anciens.get(h.oldSlug);
        const nouveau = h.article.translations[0]?.slug;
        if (chemin && nouveau && h.article.status === "published" && nouveau !== h.oldSlug) {
          successeurs.set(chemin, `/fr/blog/${nouveau}`);
        }
      }
    }

    const ctx: ContexteConsignes = {
      maintenant,
      successeurs,
      cibleVerifiee: (c) => plan && auPlan.has(c) && !ecarts.has(c),
      liensRediriges,
    };
    // R10 : gabarits de titre en défaut (instantané du worker d'anomalies) ; absent ou illisible = aucun.
    const titres = lireEtatTitres(
      (await prisma.contentGenConfig.findUnique({ where: { key: CLE_TITRES_DESCRIPTIONS } }))
        ?.value ?? null,
    );
    // Instantané périmé (worker arrêté, interrupteur éteint) : pas de proposition sur un état ancien.
    const titresFrais = titres && etatTitresFrais(titres, maintenant) ? titres : null;
    const propositions = [
      ...proposerCorrections(adresses, ctx),
      ...proposerReecrituresTitres(
        titresFrais?.gabarits ?? [],
        LIBELLES_CAUSE.titre_gabarit,
        RECETTES.titre_gabarit.etapes,
      ),
    ];
    const semaine = lundiDe(maintenant);
    // Une proposition déjà tranchée (traitée ou écartée) une semaine passée ne revient pas chaque lundi.
    const tranchees = new Set(
      (
        await prisma.seoOpportunite.findMany({
          where: { detecteur: DETECTEUR_MOTIFS, etat: { in: ["traitee", "ecartee"] } },
          select: { cible: true },
        })
      ).map((l) => l.cible),
    );
    for (const p of propositions) {
      if (tranchees.has(p.cible)) continue;
      const d = JSON.parse(JSON.stringify(details(p))) as object;
      await prisma.seoOpportunite.upsert({
        where: {
          semaine_detecteur_cible: { semaine, detecteur: DETECTEUR_MOTIFS, cible: p.cible },
        },
        // `etat` n'est volontairement PAS dans `update` : une décision humaine survit au recalcul.
        update: { priorite: p.priorite, details: d },
        create: {
          semaine,
          detecteur: DETECTEUR_MOTIFS,
          cible: p.cible,
          typePage: null,
          priorite: p.priorite,
          details: d,
        },
      });
    }
    return {
      issue: "fait",
      propositions: propositions.length,
      decisions: propositions.filter((p) => p.decision).length,
    };
  } catch (e) {
    if (estTableAbsente(e)) return { issue: "saute", motif: "table_absente" };
    throw e;
  }
}

function pathDe(u: string): string {
  try {
    return new URL(u).pathname;
  } catch {
    return u;
  }
}
