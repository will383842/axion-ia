// Copie des données d'un apporteur (art. 15), seconde partie : comptes, TVA, factures, relevés, documents remis,
// fin de contrat, page. Chaque lecture est filtrée par SON identifiant et choisit ses colonnes.
//
// Table pas encore migrée (fenêtre app/worker) : rubrique vide. Lecture en panne : la rubrique est nommée dans
// `illisibles`, jamais présentée comme vide.

import { estTableOuColonneAbsente } from "@/lib/commercial-application/reponse-entrante";
import { prisma } from "@/lib/prisma";

const MOTIF_SUR_DEMANDE = "motif disponible sur demande écrite sous un mois (contact@axion-ia.com)";
const motifDit = (m: string | null): string | null => (m ? MOTIF_SUR_DEMANDE : null);

export type AutresRubriques = Awaited<ReturnType<typeof autresRubriquesDe>>;

export async function autresRubriquesDe(apporteurId: string) {
  const where = { apporteurId };
  const illisibles: string[] = [];
  const lire = async <T>(nom: string, vide: T, lecture: () => Promise<T>): Promise<T> => {
    try {
      return await lecture();
    } catch (e) {
      if (!estTableOuColonneAbsente(e)) illisibles.push(nom);
      return vide;
    }
  };

  const [
    historiqueComptes,
    changementsDeCompte,
    virements,
    changementsRegimeTva,
    facturesEmises,
    relevesMensuels,
    documentsRemis,
    resiliation,
    classement,
    controleRegistre,
    carteDeVisite,
    invitationsPage,
    demandesRecuesParSaPage,
    suivisDesDemandes,
    entreprisesConfiees,
    declarationsEnAttente,
  ] = await Promise.all([
    lire("historiqueComptes", [], async () =>
      (
        await prisma.apporteurIbanHistorique.findMany({
          where,
          orderBy: { creeAt: "asc" },
          select: { ibanFin4: true, enVigueurDe: true, enVigueurJusqua: true, creeAt: true },
        })
      ).map((l) => ({
        finDuCompte: l.ibanFin4,
        enVigueurDe: l.enVigueurDe,
        enVigueurJusqua: l.enVigueurJusqua,
        noteLe: l.creeAt,
      })),
    ),
    lire("changementsDeCompte", [], async () =>
      (
        await prisma.apporteurChangementIban.findMany({
          where,
          orderBy: { demandeeAt: "asc" },
          select: {
            statut: true,
            origine: true,
            ibanFin4: true,
            ancienIbanFin4: true,
            demandeeAt: true,
            demandeNavigateur: true,
            confirmeeAt: true,
            confirmationNavigateur: true,
            opposeeAt: true,
            annuleeAt: true,
            expireeAt: true,
            traiteeAt: true,
            motifRefus: true,
          },
        })
      ).map((l) => ({
        statut: l.statut,
        origine: l.origine,
        finDuCompteDemande: l.ibanFin4,
        finDuCompteDAvant: l.ancienIbanFin4,
        demandeLe: l.demandeeAt,
        appareilDeLaDemande: l.demandeNavigateur,
        confirmeLe: l.confirmeeAt,
        appareilDeLaConfirmation: l.confirmationNavigateur,
        contesteLe: l.opposeeAt,
        annuleLe: l.annuleeAt,
        expireLe: l.expireeAt,
        decideLe: l.traiteeAt,
        motifDuRefus: motifDit(l.motifRefus),
      })),
    ),
    lire("virements", [], async () =>
      (
        await prisma.apporteurVirementCompte.findMany({
          where,
          orderBy: { verseAt: "asc" },
          select: { autofactureNumero: true, ibanFin4: true, verseAt: true },
        })
      ).map((l) => ({
        facture: l.autofactureNumero,
        finDuCompte: l.ibanFin4,
        verseLe: l.verseAt,
      })),
    ),
    lire("changementsRegimeTva", [], async () =>
      (
        await prisma.apporteurRegimeTvaChangement.findMany({
          where,
          orderBy: { effetAu: "asc" },
          select: {
            regimeAvant: true,
            numeroTvaAvant: true,
            regimeTva: true,
            numeroTva: true,
            effetAu: true,
            saisiAt: true,
            annuleAt: true,
          },
        })
      ).map((l) => ({
        regimeAvant: l.regimeAvant,
        numeroTvaAvant: l.numeroTvaAvant,
        regimeTva: l.regimeTva,
        numeroTva: l.numeroTva,
        effetLe: l.effetAu,
        saisiLe: l.saisiAt,
        annuleLe: l.annuleAt,
      })),
    ),
    lire("facturesEmises", [], async () =>
      (
        await prisma.pieceAutofactureApporteur.findMany({
          where,
          orderBy: { emiseAt: "asc" },
          select: {
            numero: true,
            genre: true,
            regimeTva: true,
            numeroTva: true,
            totalHtCents: true,
            totalTvaCents: true,
            totalTtcCents: true,
            factureRectifiee: true,
            emiseAt: true,
            echeanceAt: true,
          },
        })
      ).map(({ emiseAt, echeanceAt, ...l }) => ({
        ...l,
        emiseLe: emiseAt,
        echeanceLe: echeanceAt,
      })),
    ),
    // Un relevé préparé mais pas envoyé n'est pas encore un compte rendu à la personne : daté, sans somme.
    lire("relevesMensuels", [], async () =>
      (
        await prisma.releveMensuelApporteur.findMany({
          where,
          orderBy: [{ periode: "asc" }, { rang: "asc" }],
          select: {
            numero: true,
            periode: true,
            rang: true,
            statut: true,
            nbLignes: true,
            facturesHtCents: true,
            avoirsHtCents: true,
            viresTtcCents: true,
            enAttenteHtCents: true,
            cumulAnneeHtCents: true,
            envoyeAt: true,
          },
        })
      ).map(({ numero, periode, rang, statut, envoyeAt, ...sommes }) => ({
        numero,
        periode,
        rang,
        statut,
        envoyeLe: envoyeAt,
        ...(envoyeAt ? sommes : {}),
      })),
    ),
    lire("documentsRemis", [], async () => {
      const lecture = {
        where,
        orderBy: { remisAt: "asc" as const },
        select: { documentId: true, versionSha256: true, contexte: true, remisAt: true },
      };
      const lues = await Promise.all([
        prisma.apporteurDocumentRemis.findMany(lecture),
        prisma.documentEnvoyeRemis.findMany(lecture),
      ]);
      return lues.flat().map((l) => ({
        document: l.documentId,
        empreinteDuFichier: l.versionSha256,
        occasion: l.contexte,
        remisLe: l.remisAt,
      }));
    }),
    lire("resiliation", null, async () => {
      const l = await prisma.apporteurResiliation.findUnique({
        where,
        select: {
          initiative: true,
          fondement: true,
          notifieeLe: true,
          effetLe: true,
          miseEnDemeureLe: true,
          motif: true,
        },
      });
      return l ? { ...l, motif: motifDit(l.motif) } : null;
    }),
    lire("classement", null, async () => {
      const l = await prisma.apporteurReseauRetrait.findUnique({
        where,
        select: { retireAt: true, remisLe: true, motif: true },
      });
      return l ? { classeLe: l.retireAt, remisLe: l.remisLe, motif: motifDit(l.motif) } : null;
    }),
    lire("controleRegistre", null, async () => {
      const l = await prisma.apporteurControleRegistre.findUnique({
        where,
        select: { dernierControleAt: true, etat: true, etatDepuis: true },
      });
      return l
        ? { dernierControleLe: l.dernierControleAt, etat: l.etat, depuisLe: l.etatDepuis }
        : null;
    }),
    lire("carteDeVisite", null, () =>
      prisma.apporteurCarteCode.findUnique({
        where,
        select: { code: true, creeLe: true, desactiveLe: true },
      }),
    ),
    lire("invitationsPage", [], async () =>
      (
        await prisma.teamPageInvitation.findMany({
          where,
          orderBy: { enfileeAt: "asc" },
          select: { rang: true, resultat: true, enfileeAt: true },
        })
      ).map((l) => ({ rang: l.rang, resultat: l.resultat, envoyeeLe: l.enfileeAt })),
    ),
    // Jamais le client : ni son nom, ni ses numéros, ni la référence de sa demande.
    lire("demandesRecuesParSaPage", [], async () =>
      (
        await prisma.teamMemberDemande.findMany({
          where,
          orderBy: { creeAt: "asc" },
          select: { creeAt: true, issue: true, issueAt: true, declareeAt: true },
        })
      ).map((l) => ({
        recueLe: l.creeAt,
        issue: l.issue,
        issueLe: l.issueAt,
        declareeLe: l.declareeAt,
      })),
    ),
    lire("suivisDesDemandes", [], async () =>
      (
        await prisma.teamMemberSuivi.findMany({
          where,
          orderBy: { gesteAt: "asc" },
          select: { geste: true, gesteAt: true, choix: true, rappelPrevuAt: true },
        })
      ).map((l) => ({
        geste: l.geste,
        le: l.gesteAt,
        choix: l.choix,
        rappelPrevuLe: l.rappelPrevuAt,
      })),
    ),
    lire("entreprisesConfiees", [], async () =>
      (
        await prisma.apporteurAffectationForcee.findMany({
          where,
          orderBy: { creeAt: "asc" },
          select: { siren: true, creeAt: true },
        })
      ).map((l) => ({ siren: l.siren, confieeLe: l.creeAt, motif: MOTIF_SUR_DEMANDE })),
    ),
    lire("declarationsEnAttente", [], async () =>
      (
        await prisma.declarationEnAttente.findMany({
          where,
          orderBy: { recueAt: "asc" },
          select: { siren: true, recueAt: true, statut: true, informeeAt: true, clotureeAt: true },
        })
      ).map((l) => ({
        siren: l.siren,
        recueLe: l.recueAt,
        statut: l.statut,
        informeLe: l.informeeAt,
        closeLe: l.clotureeAt,
      })),
    ),
  ]);

  return {
    historiqueComptes,
    changementsDeCompte,
    virements,
    changementsRegimeTva,
    facturesEmises,
    relevesMensuels,
    documentsRemis,
    resiliation,
    classement,
    controleRegistre,
    carteDeVisite,
    invitationsPage,
    demandesRecuesParSaPage,
    suivisDesDemandes,
    entreprisesConfiees,
    declarationsEnAttente,
    /** Rubriques qui n'ont pas pu être lues : la copie est alors incomplète. */
    illisibles,
  };
}
