// Ce que l'écran « Contrat terminé » affiche : la date de fin, le prochain versement et l'attente
// d'une attestation. Le versement suit EXACTEMENT la règle de l'accueil (`VueAccueilV10`) : mêmes
// sources, aucun total, aucun calcul, et rien n'est annoncé pendant un changement de compte.
import { lireEspaceCommissions } from "@/features/apporteurs-reseau/espace-commissions";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { gelDe } from "@/features/apporteurs-reseau/virement-compte";
import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import { prisma } from "@/lib/prisma";

import { ACCUEIL } from "../../_vues/textes-accueil";
import { TEXTES_ACCUEIL_V10 } from "../textes-v10/accueil";
import { dateAffichable, echeancePassee, TEXTES_COMMISSIONS_V10 } from "../textes-v10/commissions";

export type VersementFin =
  | { genre: "phrase"; phrase: string }
  | {
      genre: "montant";
      /** « 1 000,00 € », sans « HT » ; `null` : montant en vérification. */
      montant: string | null;
      /** Une date à montrer en feuille de calendrier, sinon la phrase `quand`. */
      date: Date | null;
      quand: string;
    };

export interface FaitsFin {
  readonly resilieLe: Date | null;
  readonly versement: VersementFin | null;
  readonly attestationAttendue: boolean;
}

const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;

const jourParis = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

const signaler =
  <T>(quoi: string, repli: T) =>
  (err: unknown): T => {
    signalerErreurReseau(`contrat terminé : ${quoi}`, err);
    return repli;
  };

async function lireVersement(dossier: DossierVue, maintenant: Date): Promise<VersementFin | null> {
  if (!mesCommissionsActive()) return null;
  const [vue, gele] = await Promise.all([
    lireEspaceCommissions({ id: dossier.id, regimeTva: dossier.regimeTva }, maintenant).catch(
      signaler("virements illisibles", null),
    ),
    gelDe(dossier.id, maintenant).then(
      (d) => d !== null,
      signaler("changement de compte illisible", false),
    ),
  ]);
  if (vue === null) return { genre: "phrase", phrase: ACCUEIL.virementIndisponible };
  const prochain =
    [...vue.virements].sort((a, b) => a.echeanceLe.getTime() - b.echeanceLe.getTime())[0] ?? null;
  const annonce = vue.versementMensuel?.prochain ?? null;
  if (gele && (prochain !== null || annonce !== null))
    return { genre: "phrase", phrase: ACCUEIL.virementGele };
  if (prochain === null)
    return {
      genre: "phrase",
      phrase: vue.virementsIndisponibles ? ACCUEIL.virementIndisponible : ACCUEIL.aucunVirement,
    };
  if (annonce !== null && prochain.montants !== null)
    return {
      genre: "montant",
      montant: annonce.htCents === null ? null : euros(annonce.htCents),
      date: null,
      quand: annonce.quand,
    };
  const montant = prochain.montants === null ? null : euros(prochain.montants.htCents);
  if (prochain.prime)
    return { genre: "montant", montant, date: null, quand: TEXTES_COMMISSIONS_V10.virementPrime };
  const max = dateAffichable(prochain.echeanceLe, prochain.factureLe);
  if (max && echeancePassee(max, maintenant))
    return {
      genre: "montant",
      montant,
      date: null,
      quand: TEXTES_COMMISSIONS_V10.sansDateDeVersement,
    };
  return max
    ? {
        genre: "montant",
        montant,
        date: max,
        quand: TEXTES_ACCUEIL_V10.versementAuPlusTardLe(jourParis(max)),
      }
    : { genre: "montant", montant, date: null, quand: TEXTES_COMMISSIONS_V10.virementGroupe };
}

export async function lireFin(dossier: DossierVue, maintenant = new Date()): Promise<FaitsFin> {
  const [fiche, versement, enAttente] = await Promise.all([
    // `then` : même une erreur levée tout de suite est rattrapée.
    Promise.resolve()
      .then(() =>
        prisma.apporteurReseau.findUnique({
          where: { id: dossier.id },
          select: { resilieAt: true },
        }),
      )
      .catch(signaler("date de fin illisible", null)),
    lireVersement(dossier, maintenant),
    Promise.resolve()
      .then(() =>
        prisma.commissionApporteur.count({
          where: { apporteurId: dossier.id, statut: "en_attente_vigilance" },
        }),
      )
      .catch(signaler("attente d'attestation illisible", 0)),
  ]);
  return {
    resilieLe: fiche?.resilieAt ?? null,
    versement,
    attestationAttendue: enAttente > 0,
  };
}
