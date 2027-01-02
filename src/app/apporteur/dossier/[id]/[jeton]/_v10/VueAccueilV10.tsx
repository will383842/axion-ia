// L'ACCUEIL de l'espace dans le nouveau design (écran E-02) : le PREMIER JOUR (`accueil/AccueilPremierJour`,
// aucune entreprise et 30 jours au plus), sinon héros, « À faire
// maintenant », « Mon activité en bref », « Mes entreprises en cours », « Pour mes clients », « Raccourcis »,
// « Nouveautés » (absente sans source), « Une question ? ». SERVEUR, zéro JavaScript client nouveau.
//
// Mêmes lectures que l'ancien accueil (`_vues/VueAccueil.tsx`, intact) : les lignes « À faire maintenant »,
// le prochain versement et les trois dernières entreprises viennent des MÊMES sources, rien n'est recalculé.
// « Prime du mois » : la règle du challenge publié, SEULEMENT si son interrupteur est allumé (aucun montant en
// dur). Aucune annonce, aucune carte « Présenter un contact » (pas de source de cooptation). Le dépôt des
// attestations et le compte bancaire sont dans « Mes documents » : `#depot` et `#compte` y mènent
// (`AncresDuDepot`). Vue administrateur : même rendu, lecture seule, aucun formulaire.

import { flyerALaPlaceDeLAffiche } from "@/features/apporteurs-reseau/supports/flyers-2027/remplacement";
import { miniatureFlyer } from "@/features/apporteurs-reseau/supports/flyers-2027/vue";
import { annuaireOuvert } from "@/features/apporteurs-reseau/annuaire/ouverture";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import { ChallengeCourt } from "./accueil/ChallengeCourt";
import { MesSupports, Verses } from "./accueil/VersesEtSupports";
import { grouperDeclarations } from "./entreprises/BandeResume";
import { TEXTES_CHALLENGE_V10 as TC } from "./textes-v10/challenge";
import { avenantPageEnAttente } from "@/features/apporteurs-reseau/avenant-page/en-attente";
import { lireSectionCompte } from "@/features/apporteurs-reseau/changement-iban-espace-lecture";
import { dateReponseAuPlusTot } from "@/features/apporteurs-reseau/changement-iban-espace";
import { lireDeclarationsDe } from "@/features/apporteurs-reseau/declaration-entreprise";
import { vigilanceDemandeeA, type DossierVue } from "@/features/apporteurs-reseau/donnees";
import { lireEspaceCommissions } from "@/features/apporteurs-reseau/espace-commissions";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";
import { carteVisiteActive } from "@/features/apporteurs-reseau/interrupteur-carte-visite";
import {
  lireVuePageEquipe,
  lireVuePageEquipeV2,
  type VuePageEquipeV2,
} from "@/features/apporteurs-reseau/page-equipe-lecture";
import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import {
  pageProvisoireEnLigne,
  slugPageProvisoireEnLigne,
  surLeSiteProposable,
} from "@/features/apporteurs-reseau/page-provisoire-espace";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { lireResiliationEnCours } from "@/features/apporteurs-reseau/resiliation";
import { piecesRefuseesApresSignature } from "@/features/apporteurs-reseau/signature-regles";
import { fichesAffichables } from "@/features/apporteurs-reseau/supports/catalogue";
import { supportsFichesActifs } from "@/features/apporteurs-reseau/supports/interrupteur";
import { afficheJourneeIaActive } from "@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees";
import { detailReprises, montantSigne } from "@/features/apporteurs-reseau/stats-espace";
import { lireStatsEspace } from "@/features/apporteurs-reseau/stats-espace-lecture";
import { prisma } from "@/lib/prisma";

import { lireAnnoncePourEspace, lireEncartPourEspace } from "../challenge/EncartChallenge";
import { lirePourDemarrer } from "@/features/apporteurs-reseau/pour-demarrer/etat";

import {
  EncartAvenantAppel,
  lireEtatEncartAvenantAppel,
} from "../avenant-appel/EncartAvenantAppel";
import { lienAccordFacture } from "../_communs/lien-accord-facture";
import { lireVueEmail } from "../changement-email-lecture";
import { BlocPourDemarrer } from "../_communs/BlocPourDemarrer";
import { vueCarteAppel } from "../demandes/appel/appel-vue";
import { lireAccueilDemandes, lireDemandesPourEspace } from "../demandes/lecture";
import { lireAccueilAppel } from "../demandes/lecture-accueil-appel";
import { TEXTES_DEMANDES } from "../demandes/textes-demandes";
import { TEXTES_GARDE } from "../demandes/textes-garde";
import { EspaceCadre } from "../EspaceCadre";
import { MonAdresseEmail } from "../MonAdresseEmail";
import { type VueCompte } from "../MonCompteBancaire";
import { ACCUEIL } from "../_vues/textes-accueil";
import { estConsole, lienDocument, lienOnglet, type ContexteEspace } from "../_vues/contexte";
import { LienInerte } from "../_vues/LienInerte";
import { TEXTES_ESPACE } from "../textes-espace";
import { TEXTES } from "../textes";
import { texteEtatAvecResteV10 } from "./textes-v10/etats";
import { piecesADeposer } from "./commissions/pieces-attendues";
import {
  argentEnAttente,
  feuilleDuVersement,
  prochainVersement,
  duEnPreparation,
} from "./commissions/prochain-versement";
import { TEXTES_VERSEMENTS_V10 as V } from "./textes-v10/versements";
import { TEXTES_COMPTE_V10 } from "./textes-v10/compte";
import {
  AccueilPremierJour,
  EntreprisesAVenir,
  estPremierJour,
  TetePremierJour,
  VerseSansEntreprise,
} from "./accueil/AccueilPremierJour";
import { AncresDuDepot } from "./accueil/AncresDuDepot";
import { ActiviteEnBref, type ChiffreVersement } from "./accueil/ActiviteEnBref";
import { EtatPageWeb } from "./accueil/EtatPageWeb";
import { TEXTES_ETAT_PAGE_WEB } from "./accueil/etat-page-web";
import { EntreprisesEnCours } from "./accueil/EntreprisesEnCours";
import { dernieresEnCours, estEnCours } from "./accueil/entreprises-en-cours";
import { Nouveautes } from "./accueil/Nouveautes";
import { lireSuiteDePremiersPas, SuitePremiersPas } from "../_vues/VueChallenge";
import { AnnonceEtReglements } from "./accueil/AnnonceEtReglements";
import { PageSurLeSite, RetirerMaPage } from "./accueil/PageSurLeSite";
import { type EntreeClients } from "./accueil/PourMesClientsCarte";
import { Raccourcis, type Raccourci } from "./accueil/Raccourcis";
import { EncartAvenantPage, lireEncartAvenantPage } from "./accueil/EncartAvenantPage";
import { HerosAccueil } from "./accueil/HerosAccueil";
import { Bloc } from "./blocs/Bloc";
import { lireVosChallenges } from "./challenge/lecture";
import {
  horsPremiersPas,
  PremierePrime,
  PremiersPasPremierJour,
  primeDuPremierJour,
} from "./challenge/PremiersPas";
import { TEXTES_ACCUEIL_V10 as T } from "./textes-v10/accueil";
import { dateEspace } from "./textes-v10/challenge";

const jourParis = (d: Date): string => dateEspace(d);
/** Mise en forme seule d'un montant déjà calculé : jamais un calcul. */
const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/**
 * Les demandes d'appel vues de l'accueil, jugées comme sur l'accueil actuel (`lireAccueilAppel`). `ancre` vise la
 * première carte qui attend un geste ; introuvable ou illisible, le lien mène à la page entière.
 */
async function demandesDAppel(apporteurId: string, maintenant: Date) {
  const lu = await lireAccueilAppel(apporteurId, maintenant);
  if (!lu.attendUnGeste) return { ...lu, ancre: "" };
  try {
    // La plus urgente d'abord : la liste arrive de la plus récente à la plus ancienne.
    const [d] = (await lireDemandesPourEspace(apporteurId, maintenant))
      .filter((x) => x.appel && vueCarteAppel(x.appel, maintenant, true).actif)
      // Sans heure limite (`null`) : en dernier.
      .sort(
        (a, b) => (a.appel!.fin?.getTime() ?? Infinity) - (b.appel!.fin?.getTime() ?? Infinity),
      );
    return { ...lu, ancre: d ? `#demande-${d.id}` : "" };
  } catch {
    return { ...lu, ancre: "" };
  }
}

/** La page de l'avenant qui attend une réponse (contrat d'abord), ou `null`. */
async function avenantAOuvrir(apporteurId: string): Promise<"/avenant" | "/avenant-page" | null> {
  if (await avenantAttend(apporteurId)) return "/avenant";
  return (await avenantPageEnAttente(apporteurId)) ? "/avenant-page" : null;
}

/** Un avenant « proposé » attend l'accord (une erreur de lecture : rien). */
async function avenantAttend(apporteurId: string): Promise<boolean> {
  try {
    const a = await prisma.apporteurAvenant.findFirst({
      where: { apporteurId },
      orderBy: { numero: "desc" },
      select: { statut: true },
    });
    return a?.statut === "propose";
  } catch {
    return false;
  }
}

/** « Mon compte bancaire » : une erreur de lecture ne casse pas l'espace (la section disparaît). */
async function vueSectionCompte(apporteurId: string): Promise<VueCompte | null> {
  try {
    const s = await lireSectionCompte(apporteurId, false);
    const base = { fin4: s.fin4, demandeId: s.demandeId };
    switch (s.etat.etat) {
      case "absente":
        return null;
      case "confirmee":
        return {
          ...base,
          etat: "confirmee",
          demandee: jourParis(s.demandeeAt ?? new Date()),
          reponse: jourParis(dateReponseAuPlusTot(s.confirmeeAt ?? new Date())),
        };
      case "refusee":
        return { ...base, etat: "refusee", motif: s.etat.motif };
      default:
        return { ...base, etat: s.etat.etat };
    }
  } catch {
    return null;
  }
}

/** L'état réel de la page web : v2 quand « Ma page » v2 est allumée, comme l'écran lui-même ; illisible : `null`. */
async function etatReelDeLaPage(dossier: DossierVue): Promise<VuePageEquipeV2 | null> {
  try {
    return (await maPageV2Active())
      ? await lireVuePageEquipeV2(dossier)
      : { ...(await lireVuePageEquipe(dossier)), brouillon: null };
  } catch (err) {
    signalerErreurReseau("accueil : lecture de la page web impossible", err);
    return null;
  }
}

const LIEN_LIGNE =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

export async function VueAccueilV10({
  dossier,
  contexte,
  codeEmail,
}: {
  dossier: DossierVue;
  contexte: ContexteEspace;
  /** La valeur de `?email=` (retour de « Mon adresse e-mail ») : un code fermé, jamais une adresse. */
  codeEmail?: string;
}): Promise<React.JSX.Element> {
  const maintenant = new Date();
  const base = contexte.base;
  const enConsole = estConsole(contexte);
  const commissions = mesCommissionsActive();
  const fichesActives = supportsFichesActifs();
  const [
    vigilance,
    fin,
    sectionCompte,
    declarations,
    espaceCommissions,
    stats,
    avenant,
    demandes,
    page,
    pourDemarrer,
    encart_,
    vosChallenges,
    annonce_,
    suitePremiersPas,
    surLeSite,
    provisoireEnLigne,
    slugProvisoire,
    demandesAppel,
    encartAvenantAppel,
    encartAvenantPage,
    vueEmail,
    afficheAllumee,
  ] = await Promise.all([
    vigilanceDemandeeA(dossier.id),
    lireResiliationEnCours(dossier.id),
    vueSectionCompte(dossier.id),
    lireDeclarationsDe(dossier.id),
    // Lecture impossible : l'accueil s'affiche et dit « indisponible », jamais « aucun virement ».
    commissions
      ? lireEspaceCommissions({ id: dossier.id, regimeTva: dossier.regimeTva }, maintenant).catch(
          (err: unknown) => {
            signalerErreurReseau("accueil : lecture des virements impossible", err);
            return null;
          },
        )
      : Promise.resolve(null),
    commissions ? lireStatsEspace(dossier.id, maintenant, 12) : Promise.resolve(null),
    enConsole ? Promise.resolve(null) : avenantAOuvrir(dossier.id),
    enConsole ? Promise.resolve(null) : lireAccueilDemandes(dossier.id, maintenant),
    etatReelDeLaPage(dossier),
    // « Pour démarrer » (DS-26) : seulement chez la personne, avec SON id et SON jeton.
    enConsole ? Promise.resolve(null) : lirePourDemarrer(dossier, base),
    // « Prime du mois » : la règle publiée, lue seulement si `APPORTEUR_CHALLENGES_ESPACE_ENABLED` est « true »
    // (éteint : `null`, rien n'est lu). Aucune donnée d'apporteur.
    lireEncartPourEspace(dossier.id),
    // « Vos challenges » (5-E5, 5-E6) : `null` sans rien lire tant que les paliers sont éteints.
    lireVosChallenges(dossier.id, maintenant),
    // Dès le 20, l'annonce du mois suivant s'AJOUTE à la prime en cours. Même interrupteur.
    lireAnnoncePourEspace(dossier.id),
    lireSuiteDePremiersPas(dossier.id, maintenant),
    // « Votre page sur le site » et « Retirer ma page » : seulement pour la personne elle-même.
    enConsole ? Promise.resolve(false) : surLeSiteProposable(dossier.id),
    enConsole ? Promise.resolve(false) : pageProvisoireEnLigne(dossier.id),
    // « Votre page est en ligne » : seulement si l'adresse répond vraiment au public.
    enConsole ? Promise.resolve(null) : slugPageProvisoireEnLigne(dossier.id),
    // Demandes d'appel et avenant « option d'appel » : jamais en console (aucun geste possible).
    enConsole ? Promise.resolve(null) : demandesDAppel(dossier.id, maintenant),
    enConsole ? Promise.resolve(null) : lireEtatEncartAvenantAppel(dossier.id),
    enConsole ? Promise.resolve(false) : lireEncartAvenantPage(dossier.id),
    // Lu seulement au retour d'un changement d'adresse : sinon la carte vit dans « Mon compte ».
    enConsole || codeEmail === undefined ? Promise.resolve(null) : lireVueEmail(dossier.id),
    // L'affiche éteinte, son PDF répond « introuvable » : le lien ne doit pas exister.
    fichesActives ? afficheJourneeIaActive() : Promise.resolve(false),
  ]);

  const encartChallenge = encart_.vue;
  const annonceChallenge = annonce_.vue;
  const majEnCours = encart_.majEnCours || annonce_.majEnCours;

  // Identité ou RC pro refusée après la signature : redéposée ici. Le RIB passe par « Mon compte bancaire ».
  const refusees = piecesRefuseesApresSignature(dossier.pieces);
  const ribRefuse = dossier.pieces.some((p) => p.type === "rib" && p.statut === "a_retransmettre");

  const versDocuments = (ancre: string) => `${lienOnglet(contexte, "/documents")}${ancre}`;

  // « À faire maintenant » : MÊMES lignes, même ordre et même lecture que l'ancien accueil. Trois au plus,
  // sauf les gestes qui bloquent un contrat ou un versement : aucun n'est jamais coupé.
  const lignes: { texte: string; href: string | null; info?: boolean }[] = [];
  // En tête, comme sur l'accueil actuel : une demande d'appel a une heure limite.
  if (demandesAppel?.attendUnGeste)
    lignes.push({
      texte: ACCUEIL.demandeAppel,
      href: `${lienDocument(contexte, "/demandes")}${demandesAppel.ancre}`,
    });
  // Les gestes qui bloquent une prime : accord sur le règlement, puis la facture.
  if (!enConsole && vosChallenges?.some((c) => c.aAccepter))
    lignes.push({
      texte: V.aFaireReglement,
      href: lienDocument(contexte, "/challenge"),
    });
  // Accord possible et pas encore donné : une seule consigne, l'accord (lien en tête). La facture que la
  // personne préfère écrire elle-même reste dans son repli, sur « Mes commissions ».
  const aFacturer = (espaceCommissions?.horsEntreprise ?? []).filter(
    (c) => c.etat === "facture_a_envoyer" && !c.accordPossible,
  );
  if (aFacturer.length > 0)
    lignes.push({
      texte: aFacturer.some((c) => c.factureRefusee) ? V.aFaireRefaire : V.aFaireFacture,
      href: lienDocument(contexte, "/mes-commissions"),
    });
  if (avenant) lignes.push({ texte: ACCUEIL.avenant, href: lienDocument(contexte, avenant) });
  if (vigilance && piecesADeposer(dossier.pieces, maintenant).length > 0)
    lignes.push({ texte: ACCUEIL.pieces, href: versDocuments("#depot") });
  if (refusees.length > 0)
    lignes.push({ texte: ACCUEIL.pieceRefusee, href: versDocuments("#depot") });
  if (!dossier.ibanSaisi)
    lignes.push({ texte: ACCUEIL.compteBancaire, href: versDocuments("#compte") });
  // Un changement de compte à confirmer ou refusé : le bloc n'est plus sur l'Accueil, la ligne y mène.
  if (sectionCompte?.etat === "a-confirmer")
    lignes.push({
      texte: TEXTES_COMPTE_V10.compteBancaire.aConfirmer.titre,
      href: versDocuments("#compte"),
    });
  else if (sectionCompte?.etat === "refusee" || ribRefuse)
    lignes.push({ texte: ACCUEIL.ribRefuse, href: versDocuments("#compte") });
  const gestes = lignes.length;
  if (demandes?.fenetreOuverte && !enConsole)
    lignes.push({ texte: ACCUEIL.rappel, href: lienDocument(contexte, "/demandes") });
  // Fiches éteintes : l'accueil actuel écrit la phrase complète du préavis, plus bas.
  if (fin && fichesActives)
    lignes.push({ texte: ACCUEIL.preavis(fin.dernierJourLe), href: null, info: true });
  const aFaire = lignes.slice(0, Math.max(3, gestes));

  // Le prochain versement : le MÊME calcul que « Mes commissions ». Lecture impossible ou liste
  // coupée : « information indisponible », jamais « aucun virement ».
  const virementIndisponible =
    espaceCommissions === null || !!espaceCommissions.virementsIndisponibles;
  const prochain =
    espaceCommissions === null ? null : prochainVersement(espaceCommissions, maintenant);
  const feuille = espaceCommissions && feuilleDuVersement(espaceCommissions, maintenant);
  // Entre la naissance de la commission et la facture : le montant dû, sans date.
  const du =
    espaceCommissions === null || virementIndisponible ? null : duEnPreparation(espaceCommissions);
  const chiffre: ChiffreVersement | null = !commissions
    ? null
    : espaceCommissions?.virementsGeles && argentEnAttente(espaceCommissions)
      ? { genre: "gele", phrase: V.gel[espaceCommissions.virementsGeles] }
      : prochain === null && du !== null
        ? {
            genre: "montant",
            montant: `${euros(du).replace(/ (?=€)/, "\u00a0")} HT`,
            quand: T.duFactureEnPreparation,
          }
        : prochain === null
          ? {
              genre: "aucun",
              phrase: virementIndisponible ? ACCUEIL.virementIndisponible : ACCUEIL.aucunVirement,
            }
          : prochain.htCents === null
            ? { genre: "verification", quand: prochain.quand }
            : {
                genre: "montant",
                montant: `${euros(prochain.htCents)} HT`,
                quand: prochain.quand,
                ...(feuille ? { feuille } : {}),
              };

  const fiche = fichesActives
    ? (fichesAffichables().find((f) => f.cle === "journee-ia") ?? null)
    : null;
  const aCommander = fichesActives && (carteVisiteActive() || fichesAffichables().length > 0);
  const entreesClients: EntreeClients[] = [];
  // Le flyer 2027 remplace l'affiche, comme dans « Mes supports ».
  const flyer = fiche && afficheAllumee ? flyerALaPlaceDeLAffiche(dossier.telephone) : null;
  if (fiche && afficheAllumee)
    entreesClients.push({
      cle: fiche.cle,
      libelle: flyer ? T.flyerJourneeIa : T.ficheJourneeIa,
      action: T.imprimer,
      icone: "imprimer",
      href: lienDocument(
        contexte,
        flyer ? `/supports/flyer/${flyer.cle}/pdf` : `/supports/fiche/${fiche.cle}/pdf`,
      ),
      ...(flyer ? { miniature: miniatureFlyer(flyer) } : {}),
    });
  if (carteVisiteActive())
    entreesClients.push({
      cle: "carte",
      libelle: T.carte,
      action: T.telechargerCarte,
      icone: "telecharger",
      href: lienDocument(contexte, "/supports/carte/pdf?format=complet&dl=1"),
    });

  // Les quatre de la maquette ; un raccourci dont la page est éteinte cède sa place aux suivants.
  const possibles: Array<Raccourci | false> = [
    (await annuaireOuvert(dossier)) && {
      cle: "trouver",
      libelle: T.raccourciTrouver,
      icone: "entreprises",
      href: lienDocument(contexte, "/entreprises/trouver"),
    },
    page?.etat === "en_ligne" && {
      cle: "page",
      libelle: T.partagerPage,
      icone: "partager",
      href: lienDocument(contexte, "/ma-page"),
    },
    kitReseauxActif() && {
      cle: "images",
      libelle: T.raccourciImages,
      icone: "photo",
      href: lienDocument(contexte, "/supports/kit-reseaux"),
    },
    {
      cle: "ecrire",
      libelle: T.raccourciEcrire,
      icone: "bouee",
      href: lienOnglet(contexte, "/aide"),
    },
    {
      cle: "declarer",
      libelle: T.declarer,
      icone: "declarer",
      href: enConsole ? null : `${base}/entreprises#declarer`,
    },
    fiche !== null && {
      cle: "fiche",
      libelle: T.imprimerFiche,
      icone: "imprimer",
      href: lienOnglet(contexte, "/supports#fiches"),
    },
    carteVisiteActive() && {
      cle: "carte",
      libelle: T.telechargerCarte,
      icone: "telecharger",
      href: lienDocument(contexte, "/supports/carte/pdf?format=complet&dl=1"),
    },
  ];
  const raccourcis = possibles.filter((r): r is Raccourci => r !== false).slice(0, 4);

  // L'état « chargement » est `loading.tsx` ; l'état « erreur », `EtatErreur`.
  const sansEntreprise = declarations.length === 0;
  const premierJour = estPremierJour(declarations.length, dossier.signeParSocieteAt, maintenant);
  // Sans entreprise, l'argent (parrainage, prime) et un challenge où la personne a déjà une prime ou un
  // accord se montrent quand même.
  const activiteMontree = !!chiffre && (!sansEntreprise || chiffre.genre !== "aucun");
  const verse = !stats
    ? null
    : stats.verseCentsPeriode === 0 && !stats.reprisesCentsPeriode
      ? "—"
      : `${montantSigne(stats.verseCentsPeriode, euros)} HT`;
  const detailVerse =
    stats && stats.reprisesCentsPeriode > 0
      ? detailReprises(stats.verseBrutCentsPeriode, stats.reprisesCentsPeriode, euros)
      : null;
  // Aucune entreprise : « Versés » ne reste que s'il y a eu de l'argent.
  const argentVerse = verse !== null && verse !== "—";
  const versesMontres = !sansEntreprise || argentVerse;
  const primePremierJour = premierJour ? primeDuPremierJour(vosChallenges) : null;
  const challengesMontres =
    !!vosChallenges &&
    (!premierJour ||
      vosChallenges.some(
        (c) =>
          c.genre !== "premiers_pas" &&
          ((c.avancement !== null &&
            c.avancement !== "indisponible" &&
            c.avancement.prime !== null) ||
            (c.acceptation.demandee && c.acceptation.accepteLe !== null)),
      ));

  // Les challenges en bref : ceux de la personne, sinon les règles publiées (sans interrupteur, rien).
  const encart = challengesEspaceActifs() ? horsPremiersPas(encartChallenge, vosChallenges) : null;
  const defis = challengesMontres
    ? vosChallenges!
        .filter((c) => !c.replie && (!premierJour || c.genre !== "premiers_pas"))
        .map((c) => ({ vue: c.vue, c }))
    : (encart ? [encart, ...(encart.autres ?? [])] : []).map((vue) => ({
        vue,
        c: null,
      }));

  // En ligne, l'état de la page ne demande aucun geste : il se lit sous la mosaïque, pas en tête.
  const pageEnLigne = page?.etat === "en_ligne" && slugProvisoire === null;

  const activite =
    chiffre && activiteMontree ? (
      <ActiviteEnBref
        chiffre={chiffre}
        versesParMois={stats ? stats.mois.slice(-6).map((m) => m.verseCents) : null}
        href={lienOnglet(contexte, "/stats")}
      />
    ) : null;

  const lienAccord = enConsole ? null : await lienAccordFacture(dossier.id, base);
  // « Demandes reçues » : seulement s'il y en a. Lecture impossible : le lien reste.
  const demandesMontrees =
    !enConsole &&
    !!(demandes?.lien || demandesAppel?.rubrique) &&
    (await lireDemandesPourEspace(dossier.id, maintenant).then(
      (l) => l.length > 0,
      () => true,
    ));
  // Dit une fois sous les challenges ; un accord déjà donné n'est plus réclamé.
  const accordDu = defis.some(
    (d) => d.vue.acceptationRequise && !(d.c?.acceptation.demandee && d.c.acceptation.accepteLe),
  );
  const blocPage = (
    <>
      {surLeSite && !enConsole ? <PageSurLeSite base={base} /> : null}
      {page === null ? (
        <p className="mt-8 text-[18px]">{TEXTES_ETAT_PAGE_WEB.indisponible}</p>
      ) : page.eligible && !pageEnLigne ? (
        <EtatPageWeb
          etat={page.etat}
          href={lienDocument(contexte, "/ma-page")}
          provisoireEnLigne={slugProvisoire !== null}
        />
      ) : null}
      {provisoireEnLigne && !enConsole ? <RetirerMaPage base={base} /> : null}
    </>
  );
  const blocSuite = (
    <>
      <SuitePremiersPas suite={suitePremiersPas} />
      {majEnCours ? (
        <p className="sb-bloc mt-3.5" data-fond="sable" data-maj-challenges="">
          {TC.indisponible}
        </p>
      ) : null}
    </>
  );
  const blocAnnonce = (
    <AnnonceEtReglements
      annonce={
        challengesMontres && vosChallenges?.some((c) => c.vue.id === annonceChallenge?.id)
          ? null
          : annonceChallenge
      }
      contexte={contexte}
    />
  );
  return (
    <EspaceCadre
      actif="accueil"
      base={base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : { contexte })}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={premierJour ? T.bienvenue(dossier.prenom) : TEXTES_ESPACE.bonjour(dossier.prenom)}
      titreDansLaVue
    >
      <div data-accueil-v10="">
        {enConsole ? null : <AncresDuDepot base={base} />}
        <EncartAvenantAppel etat={encartAvenantAppel} base={base} corps18 />
        {lienAccord}
        {encartAvenantPage ? <EncartAvenantPage base={base} /> : null}
        {vueEmail && !enConsole ? (
          <MonAdresseEmail
            id={dossier.id}
            jeton={contexte.mode === "apporteur" ? contexte.jeton : null}
            vue={vueEmail}
            {...(codeEmail !== undefined ? { code: codeEmail } : {})}
            console={false}
          />
        ) : null}
        {/* La tête d'abord (l'argent, puis « Déclarer ») : « Pour démarrer » reste affiché longtemps, il vient après. */}
        {premierJour ? (
          <>
            <TetePremierJour contexte={contexte} titre={T.bienvenue(dossier.prenom)} />
            {/* Sans entreprise, l'argent (parrainage, prime) se montre quand même. */}
            {activiteMontree ? (
              <div className="mt-3.5">
                <Bloc fond="encre">{activite}</Bloc>
              </div>
            ) : null}
          </>
        ) : (
          <HerosAccueil
            prenom={dossier.prenom}
            contexte={contexte}
            courbe={stats?.mois.slice(-6).some((m) => m.verseCents > 0) ?? false}
            titre={
              <h1 className="sb-titre-page">
                {TEXTES_ESPACE.bonjour("").trimEnd()} <em data-accent="">{dossier.prenom}</em>
              </h1>
            }
          >
            {activite}
          </HerosAccueil>
        )}

        {/* DEM-1e : un encart neutre quand une fenêtre de rappel est ouverte. Aucun nombre. */}
        {demandes && demandes.offresEnCours > 0 && !enConsole ? (
          <p className="sb-bloc mt-3.5" data-fond="peche">
            {TEXTES_GARDE.accueilOffres(demandes.offresEnCours, demandes.offreLimite)}{" "}
            <a href={`${base}/demandes`} className={LIEN_LIGNE}>
              {TEXTES_GARDE.accueilOffresLien}
            </a>
          </p>
        ) : null}

        {demandes?.fenetreOuverte && !enConsole ? (
          <p className="sb-bloc mt-3.5" data-fond="peche">
            {TEXTES_DEMANDES.accueilEncart}{" "}
            <a href={`${base}/demandes`} className={LIEN_LIGNE}>
              {TEXTES_DEMANDES.accueilEncartLien}
            </a>
          </p>
        ) : null}

        {aFaire.length > 0 ? (
          <section className="mt-3.5" data-a-faire="">
            <h2 className="text-[length:var(--sb-carte)] font-extrabold">{ACCUEIL.afaireTitre}</h2>
            {/* Autant de colonnes que de gestes : un seul bouton prend toute la largeur, sans vide à côté. */}
            <ul className="mt-3 grid gap-3.5 min-[1100px]:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]">
              {aFaire.map((l, i) => (
                <li key={l.texte} className="flex">
                  {l.href ? (
                    <a
                      href={l.href}
                      className="sb-bloc min-h-[64px] w-full justify-center font-extrabold"
                      data-fond={i === 0 ? "terracotta" : "pechevif"}
                    >
                      {l.texte} →
                    </a>
                  ) : (
                    <div className="sb-bloc w-full" data-fond="sable">
                      {l.info ? (
                        <p>{l.texte}</p>
                      ) : (
                        <p className="font-bold">
                          <LienInerte texte={l.texte} />
                        </p>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {fin && !fichesActives ? (
          <div className="sb-bloc mt-3.5" data-fond="sable">
            <p>{TEXTES.finDeContratLigne(fin.dernierJourCourt, fin.preavis)}</p>
          </div>
        ) : null}

        {primePremierJour ? (
          <AccueilPremierJour
            contexte={contexte}
            prime={
              <>
                <PremiersPasPremierJour
                  challenges={primePremierJour.entieres}
                  contexte={contexte}
                />
                <PremierePrime prime={primePremierJour.premiere} contexte={contexte} />
              </>
            }
          />
        ) : null}

        {/* Ordre (à l'ordinateur) : les entreprises, les challenges, « Versé » et « Mes supports », puis le
            reste. Chaque bloc prend toute la largeur : aucun trou à côté d'une carte plus haute. Au premier
            jour, la page d'accueil web et la suite restent avant les challenges. */}
        {premierJour ? (
          <>
            {blocPage}
            {blocSuite}
          </>
        ) : sansEntreprise ? (
          <EntreprisesAVenir contexte={contexte} />
        ) : (
          <EntreprisesEnCours
            aDejaDeclare
            entreprises={dernieresEnCours(declarations).map((d) => ({
              id: d.id,
              nom: d.denomination,
              etat: texteEtatAvecResteV10(
                d.etat,
                d.jusquAu,
                d.joursRestants,
                jourParis,
                d.rendezVousPris,
              ),
              etape: d.etape,
              jours: d.etat === "reservee" && !d.rendezVousPris ? d.joursRestants : null,
            }))}
            hrefToutes={lienOnglet(contexte, "/entreprises")}
          />
        )}

        {challengesMontres && defis.length === 0 && !sansEntreprise ? (
          <div className="sb-bloc mt-3.5" data-fond="sable" data-vos-challenges="">
            <h2 className="font-extrabold">{TC.titre}</h2>
            <p>{TC.aucun}</p>
          </div>
        ) : null}
        {defis.length ? (
          <div
            className="mt-3.5 grid gap-3.5 min-[1100px]:grid-cols-2"
            {...(challengesMontres ? { "data-vos-challenges": "" } : { "data-prime-du-mois": "" })}
          >
            {defis.map((d, i) => (
              <div
                key={d.vue.id}
                // Un nombre impair : le dernier prend toute la rangée.
                className={`min-w-0 ${i === defis.length - 1 && defis.length % 2 === 1 ? "min-[1100px]:col-span-2" : ""}`}
              >
                <ChallengeCourt vue={d.vue} contexte={contexte} c={d.c} />
              </div>
            ))}
            <p className="min-[1100px]:col-span-2">
              {challengesMontres ? TC.libreEtFaitFoi : TC.faitFoi}
              {accordDu ? ` ${TC.accordDemande}` : null}
            </p>
          </div>
        ) : null}
        {premierJour ? null : blocSuite}
        {/* Un challenge déjà en carte n'est pas annoncé une seconde fois. */}
        {premierJour ? null : blocAnnonce}

        {/* L'une sous l'autre : côte à côte, la plus courte laissait un vide sous son texte. */}
        {!premierJour && versesMontres ? (
          <div className="mt-3.5">
            {sansEntreprise ? (
              <VerseSansEntreprise montant={verse!} detail={detailVerse} />
            ) : (
              <Verses
                montant={verse}
                detail={detailVerse}
                suivies={
                  fichesActives ? null : declarations.filter((d) => estEnCours(d.etat)).length
                }
                declarees={declarations.length}
                protegees={grouperDeclarations(declarations).protegees.length}
              />
            )}
          </div>
        ) : null}
        {premierJour ? null : (
          <div className="mt-3.5 empty:hidden">
            <MesSupports
              entrees={entreesClients}
              fiche={fiche?.cle ?? null}
              commander={
                aCommander
                  ? {
                      href: lienOnglet(contexte, "/supports#bien-imprimer") ?? "",
                      libelle: ACCUEIL.commander,
                    }
                  : null
              }
            />
          </div>
        )}

        {/* M-07 : le bloc se replie quand la page est en ligne et qu'une entreprise est déclarée
            (les trois liens restent dans l'Aide). */}
        {!premierJour &&
        pourDemarrer &&
        !(pourDemarrer.some((e) => e.cle === "page" && e.fait) && declarations.length > 0) ? (
          <BlocPourDemarrer etapes={pourDemarrer} v10 />
        ) : null}
        {premierJour ? null : blocPage}
        {demandesMontrees ? (
          <p className="mt-2">
            <a href={`${base}/demandes`} className={LIEN_LIGNE}>
              {TEXTES_DEMANDES.accueilLien}
            </a>
          </p>
        ) : null}
        {premierJour ? blocAnnonce : <Raccourcis raccourcis={raccourcis} />}
        {page !== null && page.eligible && pageEnLigne ? (
          <EtatPageWeb
            etat={page.etat}
            href={lienDocument(contexte, "/ma-page")}
            provisoireEnLigne={false}
          />
        ) : null}
        <Nouveautes items={[]} />

        {premierJour ? (
          <section className="mt-3.5">
            <div className="sb-bloc" data-fond="sable">
              <h2 className="font-extrabold">{T.questionTitre}</h2>
              <p>{T.questionLigne}</p>
              <a href={lienOnglet(contexte, "/aide")} className={`${LIEN_LIGNE} self-start`}>
                {T.allerAide} →
              </a>
            </div>
          </section>
        ) : null}
      </div>
    </EspaceCadre>
  );
}
