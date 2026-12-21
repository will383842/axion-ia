/**
 * Console apporteurs — Server Action de l'écran « Interrupteurs » (IMP-42).
 *
 * `basculerInterrupteurEquipeAction` allume ou éteint UN interrupteur `equipe.*` de la liste fermée.
 * Le mécanisme d'écriture est l'existant (`ecrireInterrupteurEquipe`) ; la trace (qui, quand, ancien et
 * nouvel état) passe par le journal existant (`journaliser`, `exiger: true`) : c'est la SEULE trace de la
 * bascule (l'écriture est appelée avec `tracer: false`, sinon la commande et l'écran doubleraient la ligne).
 * Les variables `APPORTEUR_*` ne se changent PAS ici : elles vivent dans Coolify.
 *
 * Refus d'allumer un interrupteur dont le « parent » est éteint (`PREREQUIS_ALLUMAGE`) ; éteindre est toujours permis.
 *
 * Garde : super administrateur seul (acte `piloter_interrupteurs_apporteurs`), vérifiée ICI, pas seulement
 * par l'écran. Second temps de confirmation vérifié ici aussi ; un interrupteur sensible demande en plus
 * l'accusé de lecture de l'avertissement.
 */

"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { adminPath } from "@/lib/admin-path";
import { ETIQUETTE_CARTE_COLLABORATEURS } from "@/lib/equipe/carte-etiquette";
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE_ECRAN } from "@/features/apporteurs-reseau/console/interrupteurs-lecture";
import {
  RISQUES_EQUIPE,
  type EtatBasculeInterrupteur,
} from "@/features/apporteurs-reseau/console/interrupteurs-registre";
import { EXPIRATION_IMMEDIATE } from "@/server/cache/expiration-immediate";
import { requireAdminRead } from "@/server/actions/knowledge/_guards";
import { MOTIF_REFUS, peutEngager } from "@/server/auth/habilitations";
import {
  CLES_EQUIPE,
  ecrireInterrupteurEquipe,
  lireInterrupteursEquipe,
  refusPrerequisAllumage,
  viderCacheInterrupteursEquipe,
} from "@/server/equipe/interrupteurs";
import { journaliser } from "@/server/journal/journaliser";

// Même garde que `requireHabilitation` du domaine qualiopi, recopiée ici pour ne pas importer ce domaine
// (garde `qualiopi:isolation-check`) : session admin lue, puis habilitation de l'acte.
async function requireHabilitation(acte: "piloter_interrupteurs_apporteurs") {
  const session = await requireAdminRead();
  if (!peutEngager(session.role, acte)) {
    throw new Error(`forbidden: ${MOTIF_REFUS[acte]}`);
  }
  return session;
}

const schema = z.object({
  cle: z.string().refine((c) => (CLES_EQUIPE_ECRAN as readonly string[]).includes(c), {
    message: "Interrupteur inconnu.",
  }),
  actif: z.boolean(),
  confirmer: z.boolean().optional(),
  accuseRisque: z.boolean().optional(),
});

/**
 * Ces deux interrupteurs décident si une page provisoire figure sur la carte (accueil, hub, départements) : on
 * expire l'étiquette de la carte et les pages qui la lisent tout de suite, sans attendre l'heure du cache.
 * Un échec ici ne défait jamais la bascule déjà écrite et tracée.
 */
function expirerCarteSiProvisoire(cle: string): void {
  if (cle !== CLES_EQUIPE.pageProvisoire && cle !== CLES_EQUIPE.provisoireSurCarte) return;
  try {
    revalidateTag(ETIQUETTE_CARTE_COLLABORATEURS, EXPIRATION_IMMEDIATE);
    revalidatePath("/fr");
    revalidatePath("/fr/equipe");
  } catch {
    // Le filet est l'expiration horaire de la carte.
  }
}

export async function basculerInterrupteurEquipeAction(input: {
  cle: string;
  actif: boolean;
  confirmer?: boolean;
  accuseRisque?: boolean;
}): Promise<EtatBasculeInterrupteur> {
  let session;
  try {
    session = await requireHabilitation("piloter_interrupteurs_apporteurs");
  } catch (e) {
    const m = e instanceof Error ? e.message.replace(/^forbidden: /, "") : "Accès refusé.";
    return { ok: false, error: m };
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const inconnu = parsed.error.issues.some((i) => i.path[0] === "cle");
    return { ok: false, error: inconnu ? "Interrupteur inconnu." : "Demande invalide." };
  }
  const { actif, confirmer, accuseRisque } = parsed.data;
  const cle = parsed.data.cle as (typeof CLES_EQUIPE_ECRAN)[number];
  if (confirmer !== true) {
    return { ok: false, error: "La bascule demande une confirmation explicite (deuxième temps)." };
  }
  if (RISQUES_EQUIPE[cle] && accuseRisque !== true) {
    return {
      ok: false,
      error:
        "Cet interrupteur est sensible : lisez l'avertissement et cochez la case pour confirmer.",
    };
  }
  try {
    viderCacheInterrupteursEquipe();
    const avant = (await lireInterrupteursEquipe([cle]))[cle].actif;
    if (avant === actif) return { ok: true, actif, message: "Aucun changement." };
    if (actif) {
      const refus = await refusPrerequisAllumage(cle, (c) => lireInterrupteursEquipe(c));
      if (refus) return { ok: false, error: refus };
    }
    // Trace d'abord : un échec du journal ne laisse jamais une bascule sans trace.
    await journaliser(
      prisma,
      {
        action: "apporteurs.interrupteur_bascule",
        targetType: "site_setting",
        changes: { cle, avant, apres: actif },
        session: { userId: session.userId },
      },
      { exiger: true },
    );
    await ecrireInterrupteurEquipe(cle, actif, session.userId, new Date(), { tracer: false });
    revalidatePath(adminPath("fr", "apporteurs/interrupteurs"));
    expirerCarteSiProvisoire(cle);
    return {
      ok: true,
      actif,
      message: `Enregistré : ${avant ? "allumé" : "éteint"} → ${actif ? "allumé" : "éteint"}.`,
    };
  } catch {
    return {
      ok: false,
      error: "La bascule ou sa trace a échoué : vérifiez l'état affiché avant de recommencer.",
    };
  }
}
