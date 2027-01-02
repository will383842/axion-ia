// Console › « Mon mois » : LECTURE SEULE. Aucune écriture, aucun e-mail, aucun calcul d'argent neuf.
//
// Chaque bloc lit avec les fonctions de sa page d'origine : les primes (page des primes d'un
// challenge), les relevés (« Relevés mensuels » et la page d'une période), les virements
// (« Versement du mois »). Les sommes affichées sont donc celles de ces pages.

import { prisma } from "@/lib/prisma";

import { validerPrime } from "./actions-primes-console";
import { lireVentes, recompterPrime } from "./challenge-constat";
import { lireChallenge } from "./challenge-donnees";
import { lirePaliers, niveauDe, rangsVisesPar } from "./challenge-paliers";
import { lirePrimeCompriseDe } from "./challenge-prime-comprise";
import {
  estPrimeCompriseLue,
  jourParisDe,
  lirePrimeComprise,
  montantEnLettres,
} from "./challenge-regles";
import { MESSAGE_CHALLENGE_FERME, MESSAGE_CONTRAT_ILLISIBLE } from "./contrat-primes-reglement";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { deMois } from "./prime-challenge";
import { voiesDesPrimes } from "./primes-contrat-en-vigueur";
import { versionContratSignee } from "./regles";
import { moisPrecedent } from "./releve-mensuel/periode";
import {
  anomaliesDePeriode,
  lireVuePeriode,
  lireVueStatistiques,
  type AnomalieEcran,
  type CartesStatistiques,
} from "./releve-mensuel/statistiques";
import { lireVersementDuMois, type VersementDuMoisLu } from "./versement-du-mois";
import { lireVersementsEnExamen, type VersementEnExamen } from "./versements-en-examen";

/**
 * Le maximum d'un lot de `validerPrimesEnLotAction`, qui ne l'exporte pas (fichier « use server »).
 * Un essai relit ce fichier et rougit si les deux nombres s'écartent.
 */
export const MAXIMUM_DU_LOT = 30;

/** La forme d'une ligne de « Primes à valider » (`lirePrimesATraiter`), que la page transmet. */
export interface PrimeListee {
  cle: string;
  id: string;
  challengeId: string;
  challenge: string;
  nom: string;
  precision: string | null;
  cas: "a_valider" | "complement" | "a_reprendre";
  montantCents: number | null;
  nbJournees: number;
  atteintLe: string;
}

// ── 1. Les primes ────────────────────────────────────────────────────────────────────────────

export interface PrimePrete extends PrimeListee {
  /** Ce qu'un clic verserait aujourd'hui, quand c'est moins que la somme affichée. */
  verifiable: string | null;
  /** Le motif laissé sur la prime par le dernier contrôle qui l'a refusée. */
  dernierControle: string | null;
}

export interface PrimeEnAttente extends PrimeListee {
  raison: string;
}

export interface PrimesDuMois {
  pretes: PrimePrete[];
  attente: PrimeEnAttente[];
}

const RIEN_DE_VERIFIABLE =
  "Rien n'est vérifiable aujourd'hui (rapport, délai ou contrôle en attente).";

/** Les mêmes conditions que les cases « Origine contrôlée » de la page des primes d'un challenge. */
export async function lirePrimesDuMois(
  primes: readonly PrimeListee[],
  o: { peutDecider: boolean; maintenant: Date },
): Promise<PrimesDuMois> {
  const resultat: PrimesDuMois = { pretes: [], attente: [] };
  // « À reprendre » n'est pas une validation : la page des primes la porte.
  const aDecider = primes.filter((p) => p.cas !== "a_reprendre");
  if (aDecider.length === 0) return resultat;
  const paliers = challengesPaliersActifs();
  const lues = new Map(
    (
      await prisma.challengePrime.findMany({
        where: { id: { in: aDecider.map((p) => p.id) } },
        select: { id: true, apporteurId: true, motif: true, palierRang: true },
      })
    ).map((p) => [p.id, p]),
  );

  let ventes: ReturnType<typeof lireVentes> | null = null;
  const lireLesVentes = () => (ventes ??= lireVentes(true, true, true));

  for (const challengeId of [...new Set(aDecider.map((p) => p.challengeId))]) {
    const duChallenge = aDecider.filter((p) => p.challengeId === challengeId);
    const challenge = await lireChallenge(challengeId);
    if (!challenge) throw new Error("challenge d'une prime introuvable");
    const apporteurs = await prisma.apporteurReseau.findMany({
      where: {
        id: {
          in: duChallenge.flatMap((p) => {
            const a = lues.get(p.id)?.apporteurId;
            return a ? [a] : [];
          }),
        },
      },
      select: { id: true, signatureApporteur: true },
    });
    const voies = await voiesDesPrimes(apporteurs, challenge, o.maintenant);
    const sansVersion = new Set(
      apporteurs
        .filter((a) => versionContratSignee(a.signatureApporteur) === null)
        .map((a) => a.id),
    );

    // Prime d'un challenge du mois comprise dans les niveaux visés : le niveau attend les ventes.
    const regle = lirePrimeComprise(challenge.reglement ?? "");
    const publie =
      paliers && estPrimeCompriseLue(regle)
        ? await prisma.challengeApporteur.findUnique({
            where: { id: challengeId },
            select: {
              id: true,
              version: true,
              niveau: true,
              seuil: true,
              primeHtCents: true,
              reglement: true,
            },
          })
        : null;
    let vises: readonly number[] = [];
    if (publie && niveauDe(publie) === "demarrage" && estPrimeCompriseLue(regle)) {
      const niveaux = (await lirePaliers([publie])).get(publie.id) ?? null;
      vises = niveaux ? (rangsVisesPar(regle.seuilsVises, niveaux) ?? []) : [];
    }

    for (const p of duChallenge) {
      const lue = lues.get(p.id);
      const apporteurId = lue?.apporteurId ?? "";
      const attendre = (raison: string) => resultat.attente.push({ ...p, raison });
      if (p.cas === "complement") {
        attendre(
          "Complément d'une prime déjà validée : il se valide sur la page des primes du challenge.",
        );
        continue;
      }
      if (!voies?.has(apporteurId)) {
        attendre(
          voies !== null && sansVersion.has(apporteurId)
            ? MESSAGE_CONTRAT_ILLISIBLE
            : voies === null
              ? "Les avenants n'ont pas pu être lus. Rechargez la page dans un instant."
              : "Mandat non accepté : le contrat en vigueur ne prévoit pas encore cette prime.",
        );
        continue;
      }
      if (voies.get(apporteurId) === "ferme") {
        attendre(MESSAGE_CHALLENGE_FERME);
        continue;
      }
      if ((lue?.motif ?? "").startsWith("[contrôle] lien_client")) {
        attendre(
          "Adresse ou domaine d'e-mail en commun avec un client : à vérifier sur la page des primes.",
        );
        continue;
      }
      if (publie && lue?.palierRang != null && vises.includes(lue.palierRang)) {
        const c = await lirePrimeCompriseDe({
          challenge: publie,
          apporteurId,
          aujourdhui: jourParisDe(o.maintenant),
          recompter: recompterPrime,
          ventes: lireLesVentes,
        });
        if (c.etat === "lue" && c.attente) {
          const mois = c.mois.split(" ")[0] ?? c.mois;
          const jusqu = c.jusquAu.split("-").reverse().join("/");
          attendre(
            `En attente : une vente ${deMois(mois)} attend son paiement, ce niveau se valide plus tard. Le paiement compte jusqu'au ${jusqu}.`,
          );
          continue;
        }
      }
      let verifiable: string | null = null;
      // La validation elle-même, sans rien écrire. En échec, elle ne dit rien : le clic revérifie tout.
      if (o.peutDecider && paliers && lue?.palierRang != null && p.montantCents !== null) {
        try {
          const r = await validerPrime(p.id, true, "", undefined, undefined, true);
          if (r.ok && r.verifiableHtCents !== undefined && r.verifiableHtCents < p.montantCents) {
            if (r.verifiableHtCents === 0) {
              attendre(RIEN_DE_VERIFIABLE);
              continue;
            }
            verifiable = `${montantEnLettres(r.verifiableHtCents)} HT vérifiables aujourd'hui : un clic ne verse que cette somme.`;
          }
        } catch {
          // Rien à afficher pour cette ligne.
        }
      }
      const motif = lue?.motif ?? "";
      resultat.pretes.push({
        ...p,
        verifiable,
        dernierControle: motif.startsWith("[contrôle] ")
          ? motif.slice(motif.indexOf(" : ") + 3).trim() || null
          : null,
      });
    }
  }
  const parNom = (a: PrimeListee, b: PrimeListee) =>
    a.nom.localeCompare(b.nom, "fr") || a.cle.localeCompare(b.cle);
  resultat.pretes.sort(parNom);
  resultat.attente.sort(parNom);
  return resultat;
}

/** Un montant inconnu : pas de total, plutôt qu'un total faux (même règle que « Primes à valider »). */
export function totalDesPrimes(primes: ReadonlyArray<{ montantCents: number | null }>) {
  return primes.every((p) => p.montantCents !== null)
    ? primes.reduce((t, p) => t + p.montantCents!, 0)
    : null;
}

export interface Lot {
  challengeId: string;
  challenge: string;
  /** Les primes proposées dans ce geste, au plus le maximum d'un lot. */
  proposees: PrimePrete[];
  /** Celles qui viendront au geste suivant. */
  ensuite: number;
}

/** Un lot par challenge : l'action valide les primes d'UN challenge à la fois. */
export function lotsDesPrimes(pretes: readonly PrimePrete[]): Lot[] {
  return [...new Set(pretes.map((p) => p.challengeId))]
    .map((challengeId) => {
      const toutes = pretes.filter((p) => p.challengeId === challengeId);
      return {
        challengeId,
        challenge: toutes[0]!.challenge,
        proposees: toutes.slice(0, MAXIMUM_DU_LOT),
        ensuite: Math.max(0, toutes.length - MAXIMUM_DU_LOT),
      };
    })
    .sort((a, b) => a.challenge.localeCompare(b.challenge, "fr"));
}

// ── 2. Les relevés ───────────────────────────────────────────────────────────────────────────

export interface RelevesDuMois {
  periode: string;
  /** Les sommes de la page « Relevés mensuels » pour ce mois. */
  cartes: CartesStatistiques;
  anomalies: AnomalieEcran[];
  aEnvoyer: number;
  dejaEnvoyes: number;
  echecs: number;
  /** Un apporteur attendu n'a pas de relevé. */
  bloque: boolean;
  origines: number;
  /** Date du dernier envoi quand tout est parti, sinon `null`. */
  toutEnvoyeAt: Date | null;
}

/** Le mois clos, celui qu'on envoie. Mêmes comptes que la page de la période. */
export async function lireRelevesDuMois(
  maintenant: Date,
  voitIdentite: boolean,
): Promise<RelevesDuMois> {
  const periode = moisPrecedent(maintenant);
  const [vue, statistiques] = await Promise.all([
    lireVuePeriode(periode, voitIdentite),
    lireVueStatistiques(maintenant),
  ]);
  const anomalies = anomaliesDePeriode(vue);
  // Relevés d'ORIGINE seulement : le bouton global ne vise jamais un rectificatif.
  const origines = vue.releves.filter((r) => r.rang === 0 && r.statut !== "ecarte");
  const bloque = anomalies.some((a) => a.code === "completude");
  const toutParti = origines.length > 0 && origines.every((r) => r.statut === "envoye") && !bloque;
  return {
    periode,
    cartes: statistiques.cartes,
    anomalies,
    aEnvoyer: origines.filter((r) => r.statut === "prepare").length,
    dejaEnvoyes: origines.filter((r) => r.statut === "envoye").length,
    echecs: origines.filter((r) => r.statut === "echec").length,
    bloque,
    origines: origines.length,
    toutEnvoyeAt: toutParti
      ? new Date(Math.max(...origines.map((r) => r.envoyeAt?.getTime() ?? 0)))
      : null,
  };
}

// ── 3. Les virements ─────────────────────────────────────────────────────────────────────────

export interface VirementsDuMois {
  lu: VersementDuMoisLu;
  /** Tous les examens en cours, et ceux qu'aucune ligne de la liste ne porte. */
  examens: VersementEnExamen[];
  seuls: VersementEnExamen[];
}

export async function lireVirementsDuMois(maintenant: Date): Promise<VirementsDuMois> {
  const [lu, examens] = await Promise.all([
    lireVersementDuMois(maintenant),
    // Lecture seule d'affichage, comme sur « Versement du mois » : une panne ne casse pas la liste.
    lireVersementsEnExamen(maintenant).catch(() => [] as VersementEnExamen[]),
  ]);
  const affiches = new Set(
    [
      ...lu.personnes.flatMap((p) => [...p.groupees, ...p.autres]),
      ...lu.aPart.map((x) => x.piece),
    ].map((v) => v.numero),
  );
  return { lu, examens, seuls: examens.filter((x) => !affiches.has(x.numero)) };
}

// ── « Rien à faire » ─────────────────────────────────────────────────────────────────────────

/**
 * Vrai seulement quand les TROIS lectures ont abouti et qu'aucune ne porte de geste. Une lecture
 * absente (`null` : panne, droit manquant, réglage éteint) n'est jamais « rien à faire ».
 */
export function rienAFaire(e: {
  primes: PrimesDuMois | null;
  releves: RelevesDuMois | null;
  virements: VirementsDuMois | null;
}): boolean {
  const { primes, releves, virements } = e;
  if (!primes || !releves || !virements) return false;
  return (
    primes.pretes.length === 0 &&
    primes.attente.length === 0 &&
    releves.aEnvoyer === 0 &&
    releves.echecs === 0 &&
    !releves.bloque &&
    virements.lu.personnes.length === 0 &&
    virements.lu.aPart.length === 0 &&
    virements.seuls.length === 0
  );
}
