/**
 * Réservation d'une dépense AVANT toute dépense (L6) — modèle de `reserverCout`
 * (blog-claude-ledger.ts) : transaction + verrou consultatif, ligne créée AU MONTANT ACCORDÉ, cumuls
 * recalculés EN L'INCLUANT, tout dépassement annule la transaction.
 * Le verrou se prend par `$executeRaw` (JAMAIS `$queryRaw` : la colonne `void` ne se désérialise pas).
 */
import type { PrismaClient } from "../../../../../prisma/generated/client";
import { plafondsEquipe, type PlafondsEquipe } from "../plafonds";
import { lireCumuls } from "./cumuls";
import { accorder, enDixMilliemes, type CodeRefus } from "./decider";

export type ClientReservation = Pick<PrismaClient, "$transaction" | "seoEquipeDepense">;

export interface DemandeReservation {
  cleIdem: string;
  semaine: string;
  mode: string;
  compte: string;
  demandeUsd: number;
  runId: string | null;
  maintenant?: Date;
  /**
   * Défaut : les plafonds de l'équipe (variables d'environnement). `null` (un plafond manque) ⇒ refus
   * `plafonds_absents` pour tout compte payé. Les tests injectent leurs propres valeurs.
   */
  plafonds?: PlafondsEquipe | null;
}

export type ResultatReservation =
  { ok: true; id: string; accordeUsd: number; rejoue: boolean } | { ok: false; refus: CodeRefus };

class Annulation extends Error {
  constructor(readonly refus: CodeRefus) {
    super(refus);
  }
}

const estP2002 = (e: unknown) => (e as { code?: unknown } | null)?.code === "P2002";

/**
 * Une clé rejouée ne rend la ligne existante QUE si elle est encore `reservee` et porte la même
 * demande (semaine, mode, compte, run). Ligne déjà soldée ⇒ refus : sinon un second passage sous
 * la même clé dépenserait sans réservation (son solde serait « rejoué » ou refusé, jamais compté).
 */
async function dejaReservee(
  c: Pick<PrismaClient["seoEquipeDepense"], "findUnique">,
  d: Pick<DemandeReservation, "cleIdem" | "semaine" | "mode" | "compte" | "runId">,
): Promise<ResultatReservation | null> {
  const l = await c.findUnique({ where: { cleIdem: d.cleIdem } });
  if (!l) return null;
  const meme =
    l.semaine === d.semaine &&
    l.mode === d.mode &&
    l.compte === d.compte &&
    (l.runId ?? null) === (d.runId ?? null);
  if (!meme || l.etat !== "reservee") return { ok: false, refus: "cle_deja_utilisee" };
  return { ok: true, id: l.id, accordeUsd: Number(l.reserveUsd), rejoue: true };
}

export async function reserver(
  prisma: ClientReservation,
  d: DemandeReservation,
): Promise<ResultatReservation> {
  const maintenant = d.maintenant ?? new Date();
  const plafonds = d.plafonds === undefined ? plafondsEquipe() : d.plafonds;
  const ctx = { semaine: d.semaine, mode: d.mode, runId: d.runId };
  try {
    return await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('seo_equipe_depense'))`;

        // Idempotence : une réservation rejouée rend la MÊME ligne, sans seconde réservation.
        const existante = await dejaReservee(tx.seoEquipeDepense, d);
        if (existante) return existante;

        let accordeUsd = 0;
        if (d.compte !== "forfait") {
          if (!plafonds) throw new Annulation("plafonds_absents");
          const avant = await lireCumuls(tx, ctx, maintenant);
          const decision = accorder(avant, d.demandeUsd, plafonds);
          if ("refus" in decision) throw new Annulation(decision.refus);
          accordeUsd = decision.accordeUsd;
        }

        const ligne = await tx.seoEquipeDepense.create({
          data: {
            cleIdem: d.cleIdem,
            semaine: d.semaine,
            mode: d.mode,
            compte: d.compte,
            reserveUsd: accordeUsd,
            runId: d.runId,
            reserveLe: maintenant,
          },
          select: { id: true },
        });

        // Cumuls recalculés EN INCLUANT la ligne posée : filet contre toute erreur du calcul « avant ».
        if (d.compte !== "forfait" && plafonds) {
          const apres = await lireCumuls(tx, ctx, maintenant);
          const dm = (usd: number) => enDixMilliemes(usd);
          if (apres.passage > dm(plafonds.passage)) throw new Annulation("plafond_passage");
          if (apres.jour > dm(plafonds.jour)) throw new Annulation("plafond_jour");
          if (apres.semaine > dm(plafonds.semaine)) throw new Annulation("plafond_semaine");
          if (apres.mois > dm(plafonds.mois)) throw new Annulation("plafond_mois");
        }
        return { ok: true as const, id: ligne.id, accordeUsd, rejoue: false };
      },
      { maxWait: 10_000, timeout: 15_000 },
    );
  } catch (e) {
    if (e instanceof Annulation) return { ok: false, refus: e.refus };
    if (estP2002(e)) {
      // Deux demandes de même clé ont couru sans se voir : la seconde rend la ligne de la première.
      const l = await dejaReservee(prisma.seoEquipeDepense, d);
      if (l) return l;
    }
    throw e;
  }
}
