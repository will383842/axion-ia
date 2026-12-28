// Console, fiche d'un apporteur : ses deux compteurs « Présenter un contact » (lot 5-F4), en LECTURE seule.
// La part de 10 % (article 4.6) d'un côté, les primes de présentation de l'autre : totaux seulement.

import { AdminCard } from "@/components/admin/ui";
import { challengesCooptationActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-cooptation";
import { STATUTS_COMMISSION_ETEINTE } from "@/features/apporteurs-reseau/prime-challenge";
import { euros } from "@/features/apporteurs-reseau/regles";
import { capturerException } from "@/lib/observability/sentry-capture";
import { prisma } from "@/lib/prisma";

export interface Compteur {
  readonly nombre: number;
  /** Lignes dont le montant n'est pas encore calculé : hors du total. */
  readonly sansMontant: number;
  readonly totalCents: number;
}

export type CompteursPresentationVus =
  "erreur" | { readonly part: Compteur; readonly primes: Compteur };

function compter(montants: ReadonlyArray<number | null>): Compteur {
  return {
    nombre: montants.length,
    sansMontant: montants.filter((m) => m === null).length,
    totalCents: montants.reduce<number>((t, m) => t + (m ?? 0), 0),
  };
}

/** `null` : réglage éteint, ou rôle qui ne voit pas les données de la fiche ; rien n'est lu. */
export async function lireCompteursPresentation(
  apporteurId: string,
  autorise: boolean,
): Promise<CompteursPresentationVus | null> {
  if (!autorise || !challengesCooptationActifs()) return null;
  try {
    const [parts, primes] = await Promise.all([
      prisma.commissionApporteur.findMany({
        where: { apporteurId, parrainage: true },
        select: { montantCents: true, statut: true },
      }),
      prisma.challengePrime.findMany({
        where: {
          apporteurId,
          presenteId: { not: null },
          statut: { in: ["a_valider", "validee"] },
        },
        select: { montantHtCents: true, montantCorrigeHtCents: true },
      }),
    ]);
    return {
      part: compter(
        parts
          .filter((c) => !STATUTS_COMMISSION_ETEINTE.includes(c.statut))
          .map((c) => c.montantCents),
      ),
      primes: compter(primes.map((p) => p.montantCorrigeHtCents ?? p.montantHtCents)),
    };
  } catch (err) {
    capturerException(err, { tags: { action: "apporteurs", step: "presentation-compteurs" } });
    return "erreur";
  }
}

function Ligne({ libelle, c }: { libelle: string; c: Compteur }) {
  return (
    <div>
      <dt className="text-[color:var(--color-admin-fg-muted)]">{libelle}</dt>
      <dd className="font-medium">
        {c.nombre} · {euros(c.totalCents)}
        {c.sansMontant > 0 ? ` (dont ${c.sansMontant} sans montant)` : ""}
      </dd>
    </div>
  );
}

export function CompteursPresentation({ vu }: { vu: CompteursPresentationVus }) {
  return (
    <AdminCard>
      <h2 className="mb-[var(--space-admin-2)] font-semibold">Présenter un contact : compteurs</h2>
      {vu === "erreur" ? (
        <p role="alert">Lecture impossible pour le moment : rechargez la page.</p>
      ) : (
        <dl className="flex flex-col gap-[var(--space-admin-2)]">
          <Ligne libelle="Part de 10 % (article 4.6), lignes en cours ou versées" c={vu.part} />
          <Ligne libelle="Primes de présentation, à valider ou validées" c={vu.primes} />
        </dl>
      )}
    </AdminCard>
  );
}
