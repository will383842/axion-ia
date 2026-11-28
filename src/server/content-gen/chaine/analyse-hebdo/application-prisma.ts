/**
 * Adaptation Prisma de l'application des propositions (C15). Aucune règle métier ici : elle vit
 * dans `application.ts`, testable sans base.
 *
 * Le versionnage s'appuie sur `ContentTemplateHistory` (snapshot PRE-édition) et
 * `ContentTemplate.version`. L'audit passe par le journal SOC2 existant (`ContentGenAuditLog`).
 *
 * Atomicité : `enTransaction` exécute la réservation conditionnelle (`updateMany` sur le statut),
 * le snapshot, l'écriture du gabarit et le statut final dans UN seul `prisma.$transaction`. Une
 * panne au milieu ou une double application simultanée n'écrit donc rien de partiel.
 */

import type { Prisma, PrismaClient } from "../../../../../prisma/generated/client";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/server/content-gen/audit-log";
import { guardTemplateSystemPrompt } from "@/server/content-gen/template-resolver";
import {
  aRetourArriere,
  appliquerProposition,
  gabaritSlugDe,
  refuserProposition,
  reporterProposition,
  retourArriereProposition,
  type AppliqueeRow,
  type AuditInput,
  type GabaritRow,
  type PortsApplication,
  type PortsTransaction,
  type PropositionRow,
  type ResultatDecision,
  type SnapshotRow,
  type StatutChange,
} from "./application";

type ClientApplication = Pick<
  PrismaClient,
  "contenuProposition" | "contentTemplate" | "contentTemplateHistory"
>;

type PrismaApplication = ClientApplication & Pick<PrismaClient, "$transaction">;

export interface PropositionVue {
  readonly id: string;
  readonly semaine: string;
  readonly type: string;
  readonly role: string | null;
  readonly constat: string;
  readonly hypothese: string;
  readonly changement: string;
  readonly effetAttendu: string | null;
  readonly risque: string | null;
  readonly critereEvaluation: string | null;
  readonly statut: string;
  readonly decidePar: string | null;
  readonly decideLe: string | null;
  readonly gabaritSlug: string | null;
  readonly templateVersionRef: string | null;
  readonly retourArriere: boolean;
}

/** Données de statut communes à `update` et `updateMany`. */
function donneesStatut(data: StatutChange): {
  statut: string;
  decidePar: string;
  decideLe: Date;
  templateVersionRef?: string | null;
  resultatMesure?: Prisma.InputJsonValue;
} {
  const update: {
    statut: string;
    decidePar: string;
    decideLe: Date;
    templateVersionRef?: string | null;
    resultatMesure?: Prisma.InputJsonValue;
  } = {
    statut: data.statut,
    decidePar: data.decidePar,
    decideLe: data.decideLe,
  };
  if (data.templateVersionRef !== undefined) update.templateVersionRef = data.templateVersionRef;
  if (data.resultatMesure !== undefined) {
    update.resultatMesure = data.resultatMesure as Prisma.InputJsonValue;
  }
  return update;
}

/**
 * Opérations liées à un client Prisma (global ou transactionnel). La même fabrique sert aux deux :
 * c'est ce qui garantit que le code exécuté dans `$transaction` est exactement celui testé.
 */
function operations(client: ClientApplication): PortsTransaction & {
  readonly chargerProposition: (id: string) => Promise<PropositionRow | null>;
  readonly listerAppliquees: () => Promise<ReadonlyArray<AppliqueeRow>>;
  readonly lireGabarit: (slug: string) => Promise<GabaritRow | null>;
  readonly lireSnapshot: (id: string) => Promise<SnapshotRow | null>;
} {
  return {
    async chargerProposition(id: string): Promise<PropositionRow | null> {
      return client.contenuProposition.findUnique({
        where: { id },
        select: {
          id: true,
          semaine: true,
          type: true,
          role: true,
          constat: true,
          hypothese: true,
          changement: true,
          statut: true,
          templateVersionRef: true,
          resultatMesure: true,
        },
      });
    },

    async changerStatut(id: string, data: StatutChange): Promise<void> {
      await client.contenuProposition.update({
        where: { id },
        data: donneesStatut(data),
      });
    },

    async changerStatutSi(id: string, statutAttendu: string, data: StatutChange): Promise<boolean> {
      // La condition de statut est DANS la requête : deux exécutions simultanées ne peuvent pas
      // toutes deux obtenir count === 1.
      const { count } = await client.contenuProposition.updateMany({
        where: { id, statut: statutAttendu },
        data: donneesStatut(data),
      });
      return count === 1;
    },

    async listerAppliquees(): Promise<ReadonlyArray<AppliqueeRow>> {
      const rows = await client.contenuProposition.findMany({
        where: { statut: "appliquee" },
        select: { id: true, semaine: true, role: true, resultatMesure: true },
      });
      return rows.map((r) => ({
        id: r.id,
        semaine: r.semaine,
        role: r.role,
        gabaritSlug: gabaritSlugDe(r.resultatMesure),
        retourArriere: aRetourArriere(r.resultatMesure),
      }));
    },

    async lireGabarit(slug: string): Promise<GabaritRow | null> {
      return client.contentTemplate.findUnique({
        where: { slug },
        select: { id: true, slug: true, systemPrompt: true },
      });
    },

    async creerSnapshot(gabaritId: string, changedBy: string): Promise<string> {
      const gabarit = await client.contentTemplate.findUniqueOrThrow({
        where: { id: gabaritId },
        select: {
          systemPrompt: true,
          userPromptTemplate: true,
          outputSchemaZod: true,
          defaultModel: true,
          defaultTemperature: true,
          defaultMaxTokens: true,
        },
      });
      // Calcul de version DANS la transaction : le max + 1 ne peut pas être lu hors du verrou.
      const dernier = await client.contentTemplateHistory.findFirst({
        where: { templateId: gabaritId },
        orderBy: { version: "desc" },
        select: { version: true },
      });
      const cree = await client.contentTemplateHistory.create({
        data: {
          templateId: gabaritId,
          version: (dernier?.version ?? 0) + 1,
          systemPrompt: gabarit.systemPrompt,
          userPromptTemplate: gabarit.userPromptTemplate,
          outputSchemaZod: gabarit.outputSchemaZod,
          model: gabarit.defaultModel,
          defaultTemperature: gabarit.defaultTemperature?.toString() ?? null,
          defaultMaxTokens: gabarit.defaultMaxTokens,
          changedBy,
        },
      });
      return cree.id;
    },

    async ecrireGabarit(gabaritId: string, systemPrompt: string): Promise<void> {
      await client.contentTemplate.update({
        where: { id: gabaritId },
        data: { systemPrompt, version: { increment: 1 } },
      });
    },

    async lireSnapshot(id: string): Promise<SnapshotRow | null> {
      const s = await client.contentTemplateHistory.findUnique({
        where: { id },
        select: {
          systemPrompt: true,
          userPromptTemplate: true,
          outputSchemaZod: true,
          model: true,
          defaultTemperature: true,
          defaultMaxTokens: true,
        },
      });
      return s === null
        ? null
        : {
            systemPrompt: s.systemPrompt,
            userPromptTemplate: s.userPromptTemplate,
            outputSchemaZod: s.outputSchemaZod,
            defaultModel: s.model,
            defaultTemperature: s.defaultTemperature?.toString() ?? null,
            defaultMaxTokens: s.defaultMaxTokens,
          };
    },

    async restaurerSnapshot(
      gabaritId: string,
      snapshot: SnapshotRow,
      changedBy: string,
    ): Promise<void> {
      void changedBy; // La trace du retour arrière est dans l'audit et le snapshot courant.
      await client.contentTemplate.update({
        where: { id: gabaritId },
        data: {
          // `exactOptionalPropertyTypes` interdit `undefined` dans une mise à jour Prisma :
          // un champ absent du snapshot n'est pas réécrit (même comportement que `?? undefined`).
          ...(snapshot.systemPrompt !== null ? { systemPrompt: snapshot.systemPrompt } : {}),
          ...(snapshot.userPromptTemplate !== null
            ? { userPromptTemplate: snapshot.userPromptTemplate }
            : {}),
          ...(snapshot.outputSchemaZod !== null
            ? { outputSchemaZod: snapshot.outputSchemaZod }
            : {}),
          defaultModel: snapshot.defaultModel,
          defaultTemperature: snapshot.defaultTemperature,
          defaultMaxTokens: snapshot.defaultMaxTokens,
          version: { increment: 1 },
        },
      });
    },
  };
}

export function portsApplicationPrisma(client: PrismaApplication = prisma): PortsApplication {
  const ops = operations(client);
  return {
    ...ops,

    async verifierPrompt(prompt: string) {
      try {
        guardTemplateSystemPrompt(prompt);
        return { ok: true };
      } catch {
        return { ok: false, raison: "longueur ou motif d'injection refusé" };
      }
    },

    async journaliserAudit(input: AuditInput): Promise<void> {
      await writeAuditLog({
        action: input.action,
        settingKey: input.settingKey,
        oldValue: input.oldValue,
        newValue: input.newValue,
        actorEmail: input.actorEmail,
        description: input.description,
      });
    },

    // Transaction interactive : toutes les opérations de `fn` partagent le même client `tx`.
    enTransaction: <T>(fn: (tx: PortsTransaction) => Promise<T>) =>
      client.$transaction((tx) => fn(operations(tx))),

    maintenant: () => new Date(),
  };
}

export function appliquerPropositionPrisma(
  id: string,
  decidePar: string,
): Promise<ResultatDecision> {
  return appliquerProposition(id, decidePar, portsApplicationPrisma());
}

export function refuserPropositionPrisma(id: string, decidePar: string): Promise<ResultatDecision> {
  return refuserProposition(id, decidePar, portsApplicationPrisma());
}

export function reporterPropositionPrisma(
  id: string,
  decidePar: string,
): Promise<ResultatDecision> {
  return reporterProposition(id, decidePar, portsApplicationPrisma());
}

export function retourArrierePropositionPrisma(
  id: string,
  decidePar: string,
): Promise<ResultatDecision> {
  return retourArriereProposition(id, decidePar, portsApplicationPrisma());
}

/** Liste des propositions pour l'écran (C14 › Propositions). Lecture seule. */
export async function listerPropositions(
  client: ClientApplication = prisma,
  limite = 100,
): Promise<ReadonlyArray<PropositionVue>> {
  const rows = await client.contenuProposition.findMany({
    orderBy: [{ semaine: "desc" }, { createdAt: "desc" }],
    take: limite,
    select: {
      id: true,
      semaine: true,
      type: true,
      role: true,
      constat: true,
      hypothese: true,
      changement: true,
      effetAttendu: true,
      risque: true,
      critereEvaluation: true,
      statut: true,
      decidePar: true,
      decideLe: true,
      templateVersionRef: true,
      resultatMesure: true,
    },
  });
  return rows.map((r) => ({
    id: r.id,
    semaine: r.semaine.toISOString().slice(0, 10),
    type: r.type,
    role: r.role,
    constat: r.constat,
    hypothese: r.hypothese,
    changement: r.changement,
    effetAttendu: r.effetAttendu,
    risque: r.risque,
    critereEvaluation: r.critereEvaluation,
    statut: r.statut,
    decidePar: r.decidePar,
    decideLe: r.decideLe?.toISOString() ?? null,
    gabaritSlug: gabaritSlugDe(r.resultatMesure),
    templateVersionRef: r.templateVersionRef,
    retourArriere: aRetourArriere(r.resultatMesure),
  }));
}
