/**
 * Challenges d'apporteurs — « Premiers pas », le challenge de démarrage (lot 5-E2). Atteint par le WORKER.
 *
 * Chacun a sa période (`fenetreIndividuelle`, lot 5-B6) : elle part de la plus tardive de la date de départ
 * du challenge et de sa contresignature, pour la durée inscrite au challenge. Aucune date ni durée ici.
 *
 * La prime naît AU FRANCHISSEMENT, pendant la période, dès que le client a payé en entier. Ensuite, le
 * constat ordinaire (`constaterChallenges`) la recompte, complète son niveau et, la période finie, crée
 * les primes payées tard. Les niveaux sont des montants en tout : une seule prime par personne.
 *
 * Tout est éteint tant que `APPORTEUR_CHALLENGES_PALIERS_ENABLED` ne vaut pas « true ». Aucun envoi à
 * l'apporteur.
 */
import type { Prisma } from "../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";

import { alerteInterne } from "./alerte-interne";
import {
  alerterNiveauFerme,
  lireVentes,
  niveauDejaRefuse,
  niveauxPubliesIntacts,
  primeFermeeParUnePersonne,
  recompterPrime,
} from "./challenge-constat";
import { lirePaliers, palierDu } from "./challenge-paliers";
import { lireNiveauxDeLaPersonne } from "./challenge-prime-comprise";
import {
  challengeConstatable,
  estPrimeRetablie,
  fenetreDeLaPrime,
  fenetreIndividuelle,
  jourParisDe,
  MOTIF_REFUS_RECOMPTE,
  reglesFenetreDe,
  reunirFenetres,
  type Fenetre,
  type ReglesFenetre,
  type StatutChallenge,
} from "./challenge-regles";
import { idsDossiersEssai } from "./dossiers-essai-lecture";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { challengesPrimesActifs } from "./interrupteur-challenges-primes";
import { tableAbsente } from "./reservation-presentation";
import { signalerErreurReseau } from "./signaler";

const actifs = (): boolean => challengesPaliersActifs() && challengesPrimesActifs();

const jour = (d: Date): string => d.toISOString().slice(0, 10);
const dateDuJour = (j: string): Date => new Date(`${j}T00:00:00.000Z`);

/** Les challenges de démarrage qui peuvent encore faire naître un droit. */
async function lireDemarrages() {
  const lus = await prisma.challengeApporteur.findMany({
    where: { niveau: "demarrage", statut: { in: ["publie", "archive"] }, publieAt: { not: null } },
  });
  return lus.filter((c) =>
    challengeConstatable({
      debutLe: jour(c.debutLe),
      finLe: jour(c.finLe),
      statut: c.statut as StatutChallenge,
      archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
    }),
  );
}

type Demarrage = Awaited<ReturnType<typeof lireDemarrages>>[number];

/** Sans durée, départ ni date limite de paiement, la période de chacun ne se calcule pas. */
const regleComplete = (c: Demarrage): boolean =>
  !!c.dureeIndividuelleJours && !!c.departAuPlusTotLe && !!c.paiementJusquAu;

/**
 * La période de comptage d'UNE personne sur ce challenge, ou `null` s'il ne lui est pas ouvert. La fenêtre
 * déjà écrite sur sa prime reste acquise ; l'archivage l'arrête.
 */
export function periodePremiersPas(
  c: Omit<Parameters<typeof reglesFenetreDe>[0], "reserveApresId" | "reserveApres"> & {
    statut: string;
    archiveAt: Date | null;
    /** Challenge réservé : la même lecture, avec sa référence chargée (`chargerReferences`). */
    reserveApresId?: string | null;
    reserveApres?: ReglesFenetre | null;
  },
  signeLe: string | null,
  prime: Parameters<typeof fenetreDeLaPrime>[0] | null,
): Fenetre | null {
  const f = reunirFenetres(
    prime ? fenetreDeLaPrime(prime) : null,
    fenetreIndividuelle(
      reglesFenetreDe({
        ...c,
        reserveApresId: c.reserveApresId ?? null,
        reserveApres: c.reserveApres ?? null,
      }),
      signeLe,
    ),
  );
  if (!f) return null;
  const arret = c.statut === "archive" && c.archiveAt ? jourParisDe(c.archiveAt) : null;
  // Arrêté avant son premier jour : ce challenge ne lui a jamais été ouvert.
  if (arret !== null && arret < f.debutLe) return null;
  return arret !== null && arret < f.finLe ? { ...f, finLe: arret } : f;
}

/**
 * Étape `accueil-premiers-pas`, avant « commissions ». La période de chacun se déduit de sa
 * contresignature : rien n'est à écrire ni à envoyer. Il reste à prévenir l'équipe si un challenge de
 * démarrage publié ne permet pas de la calculer.
 */
export async function etapeAccueilPremiersPas(maintenant: Date): Promise<void> {
  if (!actifs()) return;
  for (const c of await lireDemarrages()) {
    if (regleComplete(c)) continue;
    await alerteInterne({
      jobId: `challenge-premiers-pas-reglage-${c.id}`,
      code: "challenge_premiers_pas_reglage",
      titre: "Challenge de démarrage : réglage incomplet",
      message:
        "La durée de chacun, la date de départ ou la date limite de paiement manque sur ce challenge : les Journées ne sont pas comptées au fil de l'eau.",
      cibleType: "challenge",
      cibleId: c.id,
      niveau: "critique",
      maintenant,
    });
  }
}

/**
 * Étape `constat-franchissement`, après « constat-primes » et avant « autofacturation ». Crée la prime « à
 * valider » de qui atteint un niveau PENDANT sa période, et rouvre celle que le recompte seul avait
 * refusée. Ne touche à aucune autre prime (une prime fermée par une personne est seulement signalée). Rend le nombre de primes créées. Une personne en échec
 * n'arrête pas les suivantes ; l'étape lève à la fin, le passage prévient alors l'équipe.
 */
export async function etapeConstatFranchissement(maintenant: Date): Promise<number> {
  if (!actifs()) return 0;
  let creees = 0;
  let echecs = 0;
  try {
    const aujourdhui = jourParisDe(maintenant);
    const challenges = (await lireDemarrages()).filter(
      (c) => regleComplete(c) && aujourdhui >= jour(c.debutLe),
    );
    if (challenges.length === 0) return 0;
    let ventes: ReturnType<typeof lireVentes> | null = null;
    const uneSeuleFois = () => (ventes ??= lireVentes(true, true, true));
    const ids = [...new Set((await uneSeuleFois()).map((v) => v.apporteurId))];
    if (ids.length === 0) return 0;
    const essais = await idsDossiersEssai(ids);
    const fiches = await prisma.apporteurReseau.findMany({
      where: { id: { in: ids } },
      select: { id: true, signeParSocieteAt: true },
    });
    const signeLe = new Map(
      fiches.map((a) => [
        a.id,
        a.signeParSocieteAt ? jourParisDe(a.signeParSocieteAt) : (null as string | null),
      ]),
    );

    for (const c of challenges) {
      const paliers = (await lirePaliers([c])).get(c.id);
      // Niveaux illisibles ou changés depuis la publication : « constat-primes » alerte déjà.
      if (!paliers || !niveauxPubliesIntacts(c, paliers)) continue;
      const seuil = paliers[0]!.seuil;
      const existantes = await prisma.challengePrime.findMany({ where: { challengeId: c.id } });
      for (const apporteurId of ids) {
        if (essais.has(apporteurId)) continue;
        const prime = existantes.find((p) => p.apporteurId === apporteurId) ?? null;
        const rouvrable =
          prime?.statut === "refusee" &&
          prime.motif === MOTIF_REFUS_RECOMPTE &&
          !prime.decideePar &&
          !prime.creeePar;
        // Fermée par une personne pendant la période : jamais rouverte, mais un niveau atteint se signale.
        const fermee = !!prime && !prime.creeePar && primeFermeeParUnePersonne(prime);
        if (prime && !rouvrable && !fermee) continue;
        const f = periodePremiersPas(c, signeLe.get(apporteurId) ?? null, prime);
        // La période finie, la prime payée tard est créée par « constat-primes ».
        if (!f || aujourdhui < f.debutLe || aujourdhui > f.finLe) continue;
        try {
          const r = await recompterPrime(
            { ...c, seuil, fenetreEnregistree: prime ? fenetreDeLaPrime(prime) : null },
            apporteurId,
            estPrimeRetablie(prime?.motif),
            uneSeuleFois,
          );
          const { pourVerser } = await lireNiveauxDeLaPersonne({
            challenge: c,
            publies: paliers,
            apporteurId,
            prime,
            nbJournees: r.nbJournees,
            maintenant,
            recompter: recompterPrime,
            ventes: uneSeuleFois,
          });
          const du = palierDu(pourVerser, r);
          if (!du) continue;
          if (prime && fermee) {
            if (!niveauDejaRefuse(prime, du.palier.marche))
              await alerterNiveauFerme(prime.id, du.palier.marche, maintenant);
            continue;
          }
          const donnees = {
            nbJournees: r.nbJournees,
            atteintLe: dateDuJour(du.atteintLe),
            preuves: r.preuves as unknown as Prisma.InputJsonValue,
            palierRang: du.palier.marche,
            montantHtCents: du.palier.montantHtCents,
            versionReglement: c.version ?? 1,
            empreinteReglement: c.reglementSha256 ?? null,
            fenetreDebutLe: dateDuJour(f.debutLe),
            fenetreFinLe: dateDuJour(f.finLe),
            fenetrePaiementJusquAu: f.paiementJusquAu ? dateDuJour(f.paiementJusquAu) : null,
          };
          if (!prime) {
            await prisma.challengePrime.create({
              data: { challengeId: c.id, apporteurId, statut: "a_valider", ...donnees },
            });
            creees += 1;
            continue;
          }
          // Conditionnelle : une décision arrivée entre-temps n'est pas écrasée.
          const rouverte = await prisma.challengePrime.updateMany({
            where: {
              id: prime.id,
              statut: "refusee",
              motif: MOTIF_REFUS_RECOMPTE,
              decideePar: null,
            },
            data: { statut: "a_valider", motif: null, decideeAt: null, ...donnees },
          });
          if (rouverte.count === 1)
            await alerteInterne({
              jobId: `challenge-prime-rouverte-${prime.id}-${maintenant.getTime()}`,
              code: "challenge_prime_rouverte",
              titre: "Prime de challenge de nouveau à valider",
              message:
                "Le compte d'une prime refusée automatiquement est remonté au-dessus du seuil : elle est de nouveau à valider.",
              cibleType: "challenge_prime",
              cibleId: prime.id,
              maintenant,
            });
        } catch (err) {
          // Un autre passage l'a créée : refus de l'unicité (P2002) ou du déclencheur de la base.
          if ((err as { code?: string } | null)?.code === "P2002") continue;
          if (
            !prime &&
            (await prisma.challengePrime
              .findFirst({ where: { challengeId: c.id, apporteurId } })
              .catch(() => null))
          )
            continue;
          echecs += 1;
          signalerErreurReseau("constat premiers pas : prime non constatée", err);
        }
      }
    }
  } catch (err) {
    if (tableAbsente(err)) return creees;
    throw err;
  }
  if (echecs > 0) throw new Error(`premiers pas : ${echecs} prime(s) non constatée(s)`);
  return creees;
}
