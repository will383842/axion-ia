"use server";

/**
 * Lecture de la proposition de déduction de la Journée IA pour l'éditeur de devis (PR D5).
 * LECTURE SEULE : rien n'est écrit ici. Les écritures passent par les cinq portes d'écriture des
 * devis, qui rejouent la règle (`deduction-journee-ia/application.ts`).
 */
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdminWrite } from "@/server/actions/qualiopi/_guards";
import {
  deductionActivePourClient,
  jourDeParis,
} from "@/server/qualiopi/devis/deduction-journee-ia/branchement";
import { journeesDuClient } from "@/server/qualiopi/devis/deduction-journee-ia/sources";
import {
  construireVue,
  VUE_INACTIVE,
  type VueDeduction,
} from "@/server/qualiopi/devis/deduction-journee-ia/vue";
import { offreDevisV1 } from "@/server/qualiopi/devis/offre-devis";

type ActionResult<T> = { data: T } | { error: string };

const entreeSchema = z.object({
  clientId: z.string().uuid(),
  activite: z.enum(["formation", "un_a_un", "audit", "implementation", "site_web"]).nullable(),
  journeeIa: z.boolean(),
  /** Devis classique : les lignes ORDINAIRES (la ligne de déduction n'y figure pas). */
  lignes: z
    .array(
      z.object({
        designation: z.string().max(500),
        quantite: z.number().finite().positive(),
        prixUnitaireHtCents: z.number().int(),
        offreTierId: z.string().max(80).optional(),
        offreCode: z.string().max(40).optional(),
      }),
    )
    .max(200),
  /** Devis à formules : l'offre (la déduction y est conditionnelle). */
  offre: z.unknown().optional(),
  replacesDevisId: z.string().uuid().nullable().optional(),
  /** Journée choisie par l'admin parmi plusieurs. */
  journeeDevisId: z.string().uuid().optional(),
  /** Date de la journée saisie par l'admin quand aucune source ne la donne (`AAAA-MM-JJ`). */
  dateJourneeSaisie: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export async function lireDeductionJourneeIaAction(
  input: z.input<typeof entreeSchema>,
): Promise<ActionResult<VueDeduction>> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return { data: VUE_INACTIVE };
  await requireAdminWrite();
  const p = entreeSchema.safeParse(input);
  if (!p.success) return { error: "Données invalides" };
  const v = p.data;

  if (!(await deductionActivePourClient(v.clientId))) return { data: VUE_INACTIVE };

  let offre = null;
  // `offre: null` = devis à formules dont la saisie n'est pas encore une offre valide.
  if (v.offre === null) return { data: { ...VUE_INACTIVE, actif: true } };
  if (v.offre !== undefined) {
    const o = offreDevisV1.safeParse(v.offre);
    // Une offre encore en cours de saisie n'a pas de base calculable : pas de proposition.
    if (!o.success) return { data: { ...VUE_INACTIVE, actif: true } };
    offre = o.data;
  }
  const aujourdhuiParis = jourDeParis();
  const journees = await journeesDuClient(v.clientId, aujourdhuiParis, prisma);
  return {
    data: construireVue(
      {
        devis: {
          journeeIa: v.journeeIa,
          activite: v.activite,
          lignes: v.lignes,
          offre,
          replacesDevisId: v.replacesDevisId ?? null,
        },
        journees,
        aujourdhuiParis,
      },
      true,
      v.journeeDevisId,
      v.dateJourneeSaisie ?? null,
    ),
  };
}
