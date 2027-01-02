/**
 * Challenges d'apporteurs — pour qui le contrat EN VIGUEUR prévoit-il les primes ?
 *
 * Garde UNIQUE, partagée par l'action « Valider » et la page des primes : elles ne peuvent pas se
 * contredire. La version jugée est celle en vigueur à `maintenant` (`avenant/cible.ts`) : la version
 * signée, ou la cible d'un avenant ENREGISTRÉ dont la date d'effet est atteinte. Un avenant proposé,
 * seulement accepté, refusé, retiré ou à effet futur ne compte pas. Même source que la console des
 * avenants (`lireAvenantsEnregistres`), en UNE lecture groupée.
 */
import * as Sentry from "@sentry/nextjs";

import { prisma } from "@/lib/prisma";

import { jourParis } from "./autofacture-donnees";
import { versionEnVigueur } from "./avenant/cible";
import { lireAvenantsEnregistres } from "./avenant/depot";
import { chargerReferences } from "./challenge-periode-personne";
import { fenetreIndividuelle, reglesFenetreDe } from "./challenge-regles";
import { contratCouvreLesPrimes } from "./contrat-primes";
import {
  reglementDuSansAvenant,
  reglementFermeAuRefus,
  reglementPeriodePersonnelle,
} from "./contrat-primes-reglement";
import { erreurNeutre } from "./nom-erreur-neutre";
import { ajouterJours, versionContratSignee } from "./regles";

/**
 * Les identifiants couverts. Version signée illisible : non couvert. `null` : les avenants n'ont pas
 * pu être lus, rien n'est supposé (l'appelant refuse pour tous).
 */
export async function apporteursCouvertsParLesPrimes(
  apporteurs: ReadonlyArray<{ id: string; signatureApporteur: unknown }>,
  maintenant: Date,
): Promise<ReadonlySet<string> | null> {
  let avenants: Map<string, unknown[]>;
  try {
    avenants = await lireAvenantsEnregistres(apporteurs.map((a) => a.id));
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-avenants" },
    });
    return null;
  }
  return new Set(
    apporteurs
      .filter((a) =>
        contratCouvreLesPrimes(
          versionEnVigueur(
            versionContratSignee(a.signatureApporteur),
            avenants.get(a.id) ?? null,
            maintenant,
          ),
        ),
      )
      .map((a) => a.id),
  );
}

/**
 * Comment la prime de CE challenge se valide, par apporteur : `autofacture` (le contrat en vigueur la
 * prévoit), `facture_apporteur` (le règlement la doit sans avenant : la personne établit sa facture) ou
 * `ferme` (avenant refusé avant la publication, et pas accepté à temps ensuite). Absent : le contrat
 * s'oppose à la validation. `null` : lecture en échec, l'appelant refuse pour tous.
 */
export type VoiePrime = "autofacture" | "facture_apporteur" | "ferme";

export async function voiesDesPrimes(
  apporteurs: ReadonlyArray<{ id: string; signatureApporteur: unknown }>,
  challenge: { id: string; reglement?: string | undefined },
  maintenant: Date,
): Promise<ReadonlyMap<string, VoiePrime> | null> {
  const couverts = await apporteursCouvertsParLesPrimes(apporteurs, maintenant);
  if (couverts === null) return null;
  const voies = new Map<string, VoiePrime>([...couverts].map((id) => [id, "autofacture"]));
  if (reglementDuSansAvenant(challenge.reglement)) {
    for (const a of apporteurs)
      // Signature illisible : aucun contrat lu, rien n'est supposé.
      if (!couverts.has(a.id) && versionContratSignee(a.signatureApporteur) !== null)
        voies.set(a.id, "facture_apporteur");
  }
  if (!reglementFermeAuRefus(challenge.reglement)) return voies;
  try {
    for (const id of await fermesParUnRefus(
      apporteurs.map((a) => a.id),
      challenge,
    ))
      voies.set(id, "ferme");
  } catch (err) {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-prime-avenants" },
    });
    return null;
  }
  return voies;
}

/** « AAAA-MM-JJ » plus `n` jours civils. */
function jourPlus(jour: string, n: number): string {
  return ajouterJours(new Date(`${jour}T00:00:00.000Z`), n)
    .toISOString()
    .slice(0, 10);
}

/**
 * Ceux à qui le challenge est fermé : un avenant qui prévoit les primes, refusé AVANT la publication, et
 * aucun accepté au plus tard le dernier jour (le dernier de SES jours si la période est propre à chacun).
 * Pas de réponse : ouvert. Un refus n'a pas de suite : sa dernière écriture est le jour du refus. Une date
 * manquante laisse fermé : la prime reste « à valider », rien n'est perdu.
 */
async function fermesParUnRefus(
  ids: readonly string[],
  challenge: { id: string; reglement?: string | undefined },
): Promise<string[]> {
  if (ids.length === 0) return [];
  const reponses = (
    await prisma.apporteurAvenant.findMany({
      where: {
        apporteurId: { in: [...ids] },
        statut: { in: ["decline", "accepte", "enregistre"] },
      },
      select: {
        apporteurId: true,
        statut: true,
        versionCible: true,
        updatedAt: true,
        accepteAt: true,
      },
    })
  ).filter((r) => contratCouvreLesPrimes(r.versionCible));
  const refus = reponses.filter((r) => r.statut === "decline");
  if (refus.length === 0) return [];

  const c = await prisma.challengeApporteur.findUnique({
    where: { id: challenge.id },
    select: {
      publieAt: true,
      finLe: true,
      debutLe: true,
      paiementJusquAu: true,
      dureeIndividuelleJours: true,
      departAuPlusTotLe: true,
      entrantsDepuis: true,
      entrantsJusquAu: true,
      reserveApresId: true,
    },
  });
  const publieAt = c?.publieAt ?? null;
  const concernes = [
    ...new Set(
      refus.filter((r) => publieAt === null || r.updatedAt < publieAt).map((r) => r.apporteurId),
    ),
  ];
  if (!c || publieAt === null || concernes.length === 0) return concernes;

  const duree = c.dureeIndividuelleJours;
  const personnelle =
    duree !== null || !!c.reserveApresId || reglementPeriodePersonnelle(challenge.reglement);
  const signeLe = new Map(
    personnelle
      ? (
          await prisma.apporteurReseau.findMany({
            where: { id: { in: concernes } },
            select: { id: true, signeParSocieteAt: true },
          })
        ).map((a) => [a.id, a.signeParSocieteAt])
      : [],
  );
  const [reserve] = c.reserveApresId ? await chargerReferences([c]) : [];
  const dernierJour = (id: string): string | null => {
    if (!personnelle) return c.finLe.toISOString().slice(0, 10);
    const signe = signeLe.get(id);
    if (!signe) return null;
    const signature = jourParis(signe);
    // Réservé : sa période, celle que lit tout le reste.
    if (reserve) return fenetreIndividuelle(reglesFenetreDe(reserve), signature)?.finLe ?? null;
    if (duree === null) return null;
    const depart = c.departAuPlusTotLe?.toISOString().slice(0, 10) ?? signature;
    return jourPlus(signature > depart ? signature : depart, duree);
  };
  return concernes.filter((id) => {
    const dernier = dernierJour(id);
    return !reponses.some(
      (r) =>
        r.apporteurId === id &&
        r.statut !== "decline" &&
        r.accepteAt !== null &&
        dernier !== null &&
        jourParis(r.accepteAt) <= dernier,
    );
  });
}
