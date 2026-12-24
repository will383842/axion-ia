/**
 * Lectures de l'en-tête de la fiche (lot B1). LECTURE SEULE : `client_taches`, `EmailOutbox`,
 * `projet_suivis` et `clients_contacts` ne sont jamais écrits ici. Chaque lecture est protégée :
 * une panne devient `{ ok: false }` (affichée « Lecture impossible »), jamais 0 ni « rien ».
 */

import type { Client360 } from "@/server/qualiopi/crm/clients";
import { estGabaritInterne } from "@/features/dossier-client/gabarits-internes";
import { lireFilDesEchanges } from "@/features/dossier-client/fil-des-echanges";
import { lireProjetsDuClient, lireRencontresDuClient } from "@/features/dossier-client/queries";
import {
  assemblerPrestations,
  lireSuivisDesProjets,
} from "@/features/dossier-client/suivi-prestations";
import { lireQuestionnairesDeLaFiche } from "@/features/dossier-client/questionnaires-de-la-fiche";
import { prisma } from "@/lib/prisma";
import { regimeTvaDepuisConfig, TAUX_TVA_STANDARD } from "@/server/qualiopi/legal/tva";
import { calculerEncoursDuCents } from "@/server/qualiopi/crm/clients";
import { estFactureOuverte } from "@/server/qualiopi/financements/statuts-facture";
import { resteReclamableCents } from "@/server/qualiopi/financements/facture-vivante";

/** Ce que la lecture de l'en-tête demande au contexte de la fiche (structurel : `features/` ne remonte pas vers `components/`). */
export interface ContexteEnTete {
  readonly clientId: string;
  readonly adminPrefix: string;
  readonly voitEchanges: boolean;
  readonly maintenant: Date;
}
export type LireClient = (id: string) => Promise<Client360 | null>;

import { calculerPipeline, type PipelineCalcule } from "./pipeline";
import { signeParLeClient } from "@/server/qualiopi/devis/pas-signe-par-le-client";
import { devisEnAttentePourPipeline, type DevisEnAttente } from "./pipeline-devis";
import { santeDuCompte, type SanteDuCompte } from "./sante-du-compte";

export type Lecture<T> = { readonly ok: true; readonly valeur: T } | { readonly ok: false };

async function proteger<T>(lecture: () => Promise<T>): Promise<Lecture<T>> {
  try {
    return { ok: true, valeur: await lecture() };
  } catch {
    return { ok: false };
  }
}

export interface TacheOuverte {
  readonly intitule: string;
  readonly echeanceLe: Date;
  readonly responsable: string;
  /** Échéance (jour de Paris) antérieure à aujourd'hui. */
  readonly enRetard: boolean;
}

export interface ProchainRendezVous {
  readonly debutPrevu: Date;
  readonly titre: string;
}

export interface DernierEmail {
  /** `null` : aucun e-mail parti. */
  readonly le: Date | null;
  /** Une source du fil n'a pas pu être lue : la date peut être incomplète. */
  readonly incomplet: boolean;
}

export interface QuestionnaireEnTete {
  readonly recus: number;
  readonly attendus: number | null;
  readonly avantLe: Date | null;
}

export interface EnTete {
  readonly statut: string;
  readonly prochaineTache: Lecture<TacheOuverte | null>;
  readonly nbTachesOuvertes: Lecture<number>;
  readonly nbEmailsAValider: Lecture<number>;
  readonly prochainRendezVous: Lecture<ProchainRendezVous | null>;
  readonly dernierEmail: Lecture<DernierEmail>;
  readonly pipeline: Lecture<PipelineCalcule>;
  /** Devis envoyés en attente de réponse (`null` : aucun) : ils priment sur le montant saisi du pipeline. */
  readonly devisEnAttente: Lecture<DevisEnAttente | null>;
  readonly sante: Lecture<SanteDuCompte>;
  readonly encours: Lecture<{ ttcCents: number; avantLe: Date | null; enRetard: boolean }>;
  /** `null` dans la lecture : aucun questionnaire envoyé. */
  readonly questionnaire: Lecture<QuestionnaireEnTete | null>;
  readonly nbRendezVous: Lecture<number>;
  readonly nbPrestations: Lecture<number>;
  readonly nbPersonnes: Lecture<number>;
  readonly nbDevisEtFactures: Lecture<number>;
}

/** Minuit (UTC) du jour civil de Paris : `echeance_le` est une colonne DATE. */
export function aujourdhuiParis(maintenant: Date): Date {
  const s = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(maintenant);
  return new Date(`${s}T00:00:00.000Z`);
}

async function construire(ctx: ContexteEnTete, lireClient: LireClient): Promise<EnTete | null> {
  const id = ctx.clientId;
  const aujourdhui = aujourdhuiParis(ctx.maintenant);
  const client = await proteger(async () => {
    const c = await lireClient(id);
    if (c === null) throw new Error("fiche illisible");
    return c;
  });

  // Les projets sont lus UNE fois : le compteur « Prestations » et le pipeline partagent cette lecture.
  const projetsLus = proteger(() => lireProjetsDuClient(id));

  const [
    prochaineTache,
    nbTachesOuvertes,
    nbTachesEnRetard,
    nbEmailsAValider,
    rendezVous,
    fil,
    projets,
    pipelineBrut,
    questionnaires,
    nbPersonnes,
    nbDevis,
    devisEnvoyes,
  ] = await Promise.all([
    proteger(async () => {
      const t = await prisma.clientTache.findFirst({
        where: { clientId: id, faiteLe: null },
        orderBy: [{ echeanceLe: "asc" }, { createdAt: "asc" }],
        select: { intitule: true, echeanceLe: true, responsableLabel: true },
      });
      return t === null
        ? null
        : {
            intitule: t.intitule,
            echeanceLe: t.echeanceLe,
            responsable: t.responsableLabel,
            enRetard: t.echeanceLe.getTime() < aujourdhui.getTime(),
          };
    }),
    proteger(() => prisma.clientTache.count({ where: { clientId: id, faiteLe: null } })),
    proteger(() =>
      prisma.clientTache.count({
        where: { clientId: id, faiteLe: null, echeanceLe: { lt: aujourdhui } },
      }),
    ),
    proteger(() =>
      prisma.emailOutbox.count({ where: { clientId: id, statut: "a_valider", effaceLe: null } }),
    ),
    proteger(() => lireRencontresDuClient(id)),
    proteger(() => lireFilDesEchanges(id, ctx.adminPrefix)),
    projetsLus,
    // La panne de `projet_suivis` ne touche que le pipeline : le compteur « Prestations » ne dépend que des projets.
    proteger(async () => {
      const lus = await projetsLus;
      if (!lus.ok) throw new Error("projets illisibles");
      const ps = lus.valeur;
      const suivis = await lireSuivisDesProjets(ps.map((p) => p.id));
      if (suivis === null) throw new Error("suivis illisibles");
      const chances =
        ps.length === 0
          ? []
          : await prisma.projetSuivi.findMany({
              where: { projetId: { in: ps.map((p) => p.id) } },
              select: { projetId: true, probabilitePct: true },
            });
      const parProjet = new Map(chances.map((c) => [c.projetId, c.probabilitePct]));
      return assemblerPrestations(ps, suivis).map((p) => ({
        etape: p.etape as string,
        montantCents: p.montantCents,
        probabilitePct: parProjet.get(p.projetId) ?? null,
      }));
    }),
    proteger(() => lireQuestionnairesDeLaFiche(id)),
    proteger(() => prisma.clientContact.count({ where: { clientId: id, statut: "actif" } })),
    proteger(() => prisma.devis.count({ where: { clientId: id } })),
    // Lecture seule : mêmes totaux que le PDF (`montantsDevis` + `computeTotauxFacture`).
    proteger(async () => {
      const devis = await prisma.devis.findMany({
        // Échu = « Expiré » dans la liste : exclu, SAUF signé par le client (contresignature en
        // attente : le job d'expiration ne l'expire jamais, c'est un devis gagné).
        where: {
          clientId: id,
          statut: "envoye",
          OR: [{ dateValidite: { gte: ctx.maintenant } }, signeParLeClient],
        },
        select: {
          id: true,
          statut: true,
          activite: true,
          offre: true,
          lignes: true,
          montantTotalHtCents: true,
          sentAt: true,
          createdAt: true,
        },
      });
      if (devis.length === 0) return null;
      // Import paresseux : la configuration tire next-auth, inutile aux autres lectures de l'en-tête.
      const { getQualiopiConfig } = await import("@/server/qualiopi/config/site-settings");
      const regime = regimeTvaDepuisConfig(await getQualiopiConfig("regime_tva"));
      const taux = (await getQualiopiConfig("taux_tva_standard_percent")) || TAUX_TVA_STANDARD;
      const { formulesActives } = await import("@/server/qualiopi/devis/interrupteur-formules");
      return devisEnAttentePourPipeline(
        devis,
        regime,
        taux,
        await formulesActives(undefined, { clientId: id }),
      );
    }),
  ]);

  const sante: Lecture<SanteDuCompte> =
    rendezVous.ok && fil.ok && fil.valeur.sourcesEnPanne === 0 && nbTachesEnRetard.ok && client.ok
      ? {
          ok: true,
          valeur: santeDuCompte({
            maintenant: ctx.maintenant,
            dernierEchangeLe: dernierEchange(rendezVous.valeur, fil.valeur.fil, ctx.maintenant),
            nbFacturesEnRetard: nbFacturesEnRetard(client.valeur.facturesFormation, aujourdhui),
            nbTachesEnRetard: nbTachesEnRetard.valeur,
          }),
        }
      : { ok: false };

  const encours: EnTete["encours"] = client.ok
    ? (() => {
        const avantLe = plusProcheEcheance(client.valeur.facturesFormation);
        return {
          ok: true as const,
          valeur: {
            ttcCents: calculerEncoursDuCents(client.valeur.facturesFormation),
            avantLe,
            enRetard: avantLe !== null && aujourdhuiParis(avantLe).getTime() < aujourdhui.getTime(),
          },
        };
      })()
    : { ok: false };

  const prochainRdv: EnTete["prochainRendezVous"] = rendezVous.ok
    ? { ok: true, valeur: prochainRendezVous(rendezVous.valeur, ctx.maintenant) }
    : { ok: false };

  const dernierEmail: EnTete["dernierEmail"] = (() => {
    if (!fil.ok) return { ok: false };
    const le = dernierEmailParti(fil.valeur.fil, ctx.maintenant);
    const incomplet = fil.valeur.sourcesEnPanne > 0;
    return le === null && incomplet ? { ok: false } : { ok: true, valeur: { le, incomplet } };
  })();

  const questionnaire: EnTete["questionnaire"] = questionnaires.ok
    ? { ok: true, valeur: resumerQuestionnaire(questionnaires.valeur) }
    : { ok: false };

  return {
    statut: client.ok ? client.valeur.statut : "",
    prochaineTache,
    nbTachesOuvertes,
    nbEmailsAValider,
    prochainRendezVous: prochainRdv,
    dernierEmail,
    pipeline: pipelineBrut.ok
      ? { ok: true, valeur: calculerPipeline(pipelineBrut.valeur) }
      : { ok: false },
    devisEnAttente: devisEnvoyes,
    sante,
    encours,
    questionnaire,
    nbRendezVous: rendezVous.ok
      ? { ok: true, valeur: rendezVous.valeur.filter((r) => !r.estTestInterne).length }
      : { ok: false },
    nbPrestations: projets.ok ? { ok: true, valeur: projets.valeur.length } : { ok: false },
    nbPersonnes,
    nbDevisEtFactures:
      nbDevis.ok && client.ok
        ? { ok: true, valeur: nbDevis.valeur + client.valeur.facturesFormation.length }
        : { ok: false },
  };
}

/** Un e-mail PARTI, et pas une alerte interne au fondateur. */
function estEmailPartiAuClient(x: {
  genre: string;
  statutEmail?: string;
  gabarit?: string;
}): boolean {
  return x.genre === "email" && x.statutEmail === "sent" && !estGabaritInterne(x.gabarit);
}

/** Dernier rendez-vous tenu OU dernier e-mail parti (`statutEmail === "sent"`), le plus récent. */
export function dernierEchange(
  rendezVous: ReadonlyArray<{
    statut: string | null;
    debutPrevu: Date | null;
    estTestInterne: boolean;
  }>,
  fil: ReadonlyArray<{ genre: string; statutEmail?: string; gabarit?: string; date: Date }>,
  maintenant: Date,
): Date | null {
  const dates = [
    ...rendezVous
      .filter((r) => r.statut === "tenu" && r.debutPrevu !== null && !r.estTestInterne)
      .map((r) => r.debutPrevu!),
    ...fil.filter(estEmailPartiAuClient).map((x) => x.date),
  ].filter((d) => d.getTime() <= maintenant.getTime());
  return dates.length === 0 ? null : new Date(Math.max(...dates.map((d) => d.getTime())));
}

type FactureEnTete = Parameters<typeof resteReclamableCents>[0] & {
  statut: string;
  avoirDeId: string | null;
  echeanceAt: Date | null;
};

/** Facture qui attend encore un paiement : ouverte, pas un avoir, avec un reste à réclamer. */
const estReclamee = (f: FactureEnTete): boolean =>
  f.avoirDeId === null && estFactureOuverte(f.statut) && resteReclamableCents(f) > 0;

/** Dernier e-mail PARTI (`statutEmail === "sent"`), jamais dans le futur. */
export function dernierEmailParti(
  fil: ReadonlyArray<{ genre: string; statutEmail?: string; gabarit?: string; date: Date }>,
  maintenant: Date,
): Date | null {
  const dates = fil
    .filter(estEmailPartiAuClient)
    .map((x) => x.date.getTime())
    .filter((t) => t <= maintenant.getTime());
  return dates.length === 0 ? null : new Date(Math.max(...dates));
}

/** Premier rendez-vous à venir (planifié, hors test interne), le plus proche d'abord. */
export function prochainRendezVous(
  rendezVous: ReadonlyArray<{
    statut: string | null;
    debutPrevu: Date | null;
    titre: string;
    estTestInterne: boolean;
  }>,
  maintenant: Date,
): ProchainRendezVous | null {
  const aVenir = rendezVous
    .filter(
      (r) =>
        !r.estTestInterne &&
        r.debutPrevu !== null &&
        r.debutPrevu.getTime() >= maintenant.getTime() &&
        (r.statut === null || r.statut === "planifie"),
    )
    .sort((a, b) => a.debutPrevu!.getTime() - b.debutPrevu!.getTime());
  const r = aVenir[0];
  return r === undefined ? null : { debutPrevu: r.debutPrevu!, titre: r.titre };
}

/**
 * Factures en retard : le statut `en_retard` est posé par une tâche planifiée, donc une facture
 * ouverte dont l'échéance (jour de Paris) est passée compte aussi.
 */
export function nbFacturesEnRetard(
  factures: ReadonlyArray<FactureEnTete>,
  aujourdhui: Date,
): number {
  return factures.filter(
    (f) =>
      estReclamee(f) &&
      (f.statut === "en_retard" ||
        (f.echeanceAt !== null && aujourdhuiParis(f.echeanceAt).getTime() < aujourdhui.getTime())),
  ).length;
}

export function plusProcheEcheance(factures: ReadonlyArray<FactureEnTete>): Date | null {
  const dates = factures
    .filter((f) => estReclamee(f) && f.echeanceAt !== null)
    .map((f) => f.echeanceAt!.getTime());
  return dates.length === 0 ? null : new Date(Math.min(...dates));
}

function resumerQuestionnaire(
  qs: Awaited<ReturnType<typeof lireQuestionnairesDeLaFiche>>,
): QuestionnaireEnTete | null {
  const dernier = qs.find((q) => q.envoyeLe !== null);
  if (dernier === undefined) return null;
  const suivi = dernier.parPersonne?.suivi;
  const avantLe = dernier.parPersonne?.expireLe ?? dernier.expireLe;
  return suivi != null
    ? { recus: suivi.total.recus, attendus: suivi.total.attendus, avantLe }
    : { recus: dernier.reponses.dirigeant, attendus: null, avantLe };
}

/** Une seule lecture par affichage : l'en-tête et les compteurs partagent le même `ctx`. */
const parContexte = new WeakMap<ContexteEnTete, Promise<EnTete | null>>();
export function lireEnTete(ctx: ContexteEnTete, lireClient: LireClient): Promise<EnTete | null> {
  if (!ctx.voitEchanges) return Promise.resolve(null);
  let p = parContexte.get(ctx);
  if (p === undefined) {
    p = construire(ctx, lireClient);
    parContexte.set(ctx, p);
  }
  return p;
}
