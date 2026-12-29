// L'ACCUEIL de l'espace dans le nouveau design (écran E-02, apporteur aguerri) : héros, « À faire
// maintenant », « Mon activité en bref », « Mes entreprises en cours », « Pour mes clients », « Raccourcis »,
// « Nouveautés » (absente sans source), « Une question ? ». SERVEUR, zéro JavaScript client nouveau.
//
// Mêmes lectures que l'ancien accueil (`_vues/VueAccueil.tsx`, intact) : les lignes « À faire maintenant »,
// le prochain versement et les trois dernières entreprises viennent des MÊMES sources, rien n'est recalculé.
// « Prime du mois » : la règle du challenge publié, SEULEMENT si son interrupteur est allumé (aucun montant en
// dur). Aucune annonce, aucune carte « Présenter un contact » (pas de source de cooptation). Le dépôt des
// attestations (#depot) et le compte bancaire (#compte) restent en bas tant que « Mon compte » (DS-12) n'est
// pas fusionné. Vue administrateur : même rendu, lecture seule, aucun formulaire.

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
import { AIDE_PIECE, LIBELLE_PIECE, PIECES_VIGILANCE } from "@/features/apporteurs-reseau/regles";
import { lireResiliationEnCours } from "@/features/apporteurs-reseau/resiliation";
import { libelleMotif } from "@/features/apporteurs-reseau/signature";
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
import { lireVueEmail } from "../changement-email-lecture";
import { BlocPourDemarrer } from "../_communs/BlocPourDemarrer";
import { vueCarteAppel } from "../demandes/appel/appel-vue";
import { lireAccueilDemandes, lireDemandesPourEspace } from "../demandes/lecture";
import { lireAccueilAppel } from "../demandes/lecture-accueil-appel";
import { TEXTES_DEMANDES } from "../demandes/textes-demandes";
import { TEXTES_GARDE } from "../demandes/textes-garde";
import { DepotPiece } from "../DepotPiece";
import { EspaceCadre } from "../EspaceCadre";
import { MonAdresseEmail } from "../MonAdresseEmail";
import { MonCompteBancaire, type VueCompte } from "../MonCompteBancaire";
import { ACCUEIL } from "../_vues/textes-accueil";
import { CompteEtat } from "../_vues/CompteEtat";
import { estConsole, lienDocument, lienOnglet, type ContexteEspace } from "../_vues/contexte";
import { LienInerte } from "../_vues/LienInerte";
import { PieceEtat } from "../_vues/PieceEtat";
import { TEXTES_ESPACE } from "../textes-espace";
import { TEXTES } from "../textes";
import { texteEtatAvecResteV10 } from "./textes-v10/etats";
import { dateAffichable, echeancePassee } from "./textes-v10/commissions";
import { piecesADeposer } from "./commissions/pieces-attendues";
import {
  argentEnAttente,
  prochainVersement,
  virementsParEcheance,
} from "./commissions/prochain-versement";
import { TEXTES_VERSEMENTS_V10 as V } from "./textes-v10/versements";
import { TEXTES_COMPTE_V10 } from "./textes-v10/compte";
import { AccueilPremierJour, TetePremierJour } from "./accueil/AccueilPremierJour";
import { ActiviteEnBref, type ChiffreVersement } from "./accueil/ActiviteEnBref";
import { EtatPageWeb } from "./accueil/EtatPageWeb";
import { TEXTES_ETAT_PAGE_WEB } from "./accueil/etat-page-web";
import { EntreprisesEnCours } from "./accueil/EntreprisesEnCours";
import { dernieresEnCours, estEnCours } from "./accueil/entreprises-en-cours";
import { Nouveautes } from "./accueil/Nouveautes";
import { PrimeDuMois } from "./accueil/PrimeDuMois";
import { AnnonceEtReglements } from "./accueil/AnnonceEtReglements";
import { PageSurLeSite, RetirerMaPage } from "./accueil/PageSurLeSite";
import { PourMesClientsCarte, type EntreeClients } from "./accueil/PourMesClientsCarte";
import { Raccourcis, type Raccourci } from "./accueil/Raccourcis";
import { EncartAvenantPage, lireEncartAvenantPage } from "./accueil/EncartAvenantPage";
import { HerosAccueil } from "./accueil/HerosAccueil";
import { Bloc } from "./blocs/Bloc";
import { lireVosChallenges } from "./challenge/lecture";
import { horsPremiersPas, PremiersPasPremierJour } from "./challenge/PremiersPas";
import { VosChallenges } from "./challenge/VosChallenges";
import { EnTeteSection } from "./blocs/EnTeteSection";
import { TEXTES_ACCUEIL_V10 as T } from "./textes-v10/accueil";

const jourParis = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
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
    encartChallenge,
    vosChallenges,
    annonceChallenge,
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
    lireEncartPourEspace(),
    // « Vos challenges » (5-E5, 5-E6) : `null` sans rien lire tant que les paliers sont éteints.
    lireVosChallenges(dossier.id, maintenant),
    // Dès le 20, l'annonce du mois suivant s'AJOUTE à la prime en cours. Même interrupteur.
    lireAnnoncePourEspace(),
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

  // Identité ou RC pro refusée après la signature : redéposée ici. Le RIB passe par « Mon compte bancaire ».
  const refusees = piecesRefuseesApresSignature(dossier.pieces);
  const ribRefuse = dossier.pieces.some((p) => p.type === "rib" && p.statut === "a_retransmettre");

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
  const aFacturer = (espaceCommissions?.horsEntreprise ?? []).filter(
    (c) => c.etat === "facture_a_envoyer",
  );
  if (aFacturer.length > 0)
    lignes.push({
      texte: aFacturer.some((c) => c.factureRefusee) ? V.aFaireRefaire : V.aFaireFacture,
      href: lienDocument(contexte, "/mes-commissions"),
    });
  if (avenant) lignes.push({ texte: ACCUEIL.avenant, href: lienDocument(contexte, avenant) });
  if (vigilance && piecesADeposer(dossier.pieces, maintenant).length > 0)
    lignes.push({ texte: ACCUEIL.pieces, href: "#depot" });
  if (refusees.length > 0) lignes.push({ texte: ACCUEIL.pieceRefusee, href: "#pieces-refusees" });
  if (!dossier.ibanSaisi) lignes.push({ texte: ACCUEIL.compteBancaire, href: "#compte" });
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
  // La date en feuille de calendrier, lue de la pièce, seulement quand la phrase dit « au plus tard le … » :
  // jamais quand le total du mois est affiché (et jamais pendant un gel, traité avant).
  const feuilleDe = (vue: NonNullable<typeof espaceCommissions>) => {
    const v = vue.versementMensuel?.prochain ? undefined : virementsParEcheance(vue)[0];
    const max = !v || v.prime ? null : dateAffichable(v.echeanceLe, v.factureLe);
    if (!max || echeancePassee(max, maintenant)) return {};
    const [jour = "", ...reste] = jourParis(max).split(" ");
    return { feuille: { jour, mois: reste.join(" ") } };
  };
  const chiffre: ChiffreVersement | null = !commissions
    ? null
    : espaceCommissions?.virementsGeles && argentEnAttente(espaceCommissions)
      ? { genre: "gele", phrase: V.gel[espaceCommissions.virementsGeles] }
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
              ...feuilleDe(espaceCommissions!),
            };

  const fiche = fichesActives
    ? (fichesAffichables().find((f) => f.cle === "journee-ia") ?? null)
    : null;
  const aCommander = fichesActives && (carteVisiteActive() || fichesAffichables().length > 0);
  const entreesClients: EntreeClients[] = [];
  if (fiche && afficheAllumee)
    entreesClients.push({
      cle: fiche.cle,
      libelle: T.ficheJourneeIa,
      action: T.imprimer,
      icone: "imprimer",
      href: lienDocument(contexte, `/supports/fiche/${fiche.cle}/pdf`),
    });
  if (carteVisiteActive())
    entreesClients.push({
      cle: "carte",
      libelle: T.carte,
      action: T.telechargerCarte,
      icone: "telecharger",
      href: lienDocument(contexte, "/supports/carte/pdf?format=complet&dl=1"),
    });

  const raccourcis: Raccourci[] = [
    {
      cle: "declarer",
      libelle: T.declarer,
      icone: "declarer",
      href: enConsole ? null : `${base}/entreprises#declarer`,
    },
  ];
  if (fiche)
    raccourcis.push({
      cle: "fiche",
      libelle: T.imprimerFiche,
      icone: "imprimer",
      href: lienOnglet(contexte, "/supports#fiches"),
    });
  if (carteVisiteActive())
    raccourcis.push({
      cle: "carte",
      libelle: T.telechargerCarte,
      icone: "telecharger",
      href: lienDocument(contexte, "/supports/carte/pdf?format=complet&dl=1"),
    });
  if (page?.etat === "en_ligne")
    raccourcis.push({
      cle: "page",
      libelle: T.partagerPage,
      icone: "partager",
      href: lienDocument(contexte, "/ma-page"),
    });

  // Premier jour : aucune déclaration. L'état « chargement » est `loading.tsx` ; l'état « erreur », `EtatErreur`.
  const premierJour = declarations.length === 0;
  // Sans entreprise, l'argent (parrainage, prime) et un challenge où la personne a déjà une prime ou un
  // accord se montrent quand même.
  const activiteMontree = !!chiffre && (!premierJour || chiffre.genre !== "aucun");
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

  const activite = chiffre ? (
    <ActiviteEnBref
      chiffre={chiffre}
      versesParMois={stats ? stats.mois.slice(-6).map((m) => m.verseCents) : null}
      href={lienOnglet(contexte, "/stats")}
    />
  ) : null;

  return (
    <EspaceCadre
      actif="accueil"
      base={base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : { contexte })}
      prenom={dossier.prenom}
      titre={premierJour ? T.bienvenue(dossier.prenom) : TEXTES_ESPACE.bonjour(dossier.prenom)}
    >
      <div data-accueil-v10="">
        <EncartAvenantAppel etat={encartAvenantAppel} base={base} corps18 />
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
            <TetePremierJour contexte={contexte} />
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
            <ul className="mt-3 grid gap-3.5">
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

        {refusees.length > 0 || ribRefuse ? (
          <section
            id="pieces-refusees"
            aria-labelledby="titre-pieces-refusees"
            className="mt-8 grid scroll-mt-20 gap-3"
          >
            <EnTeteSection id="titre-pieces-refusees" titre={ACCUEIL.piecesRefuseesTitre} />
            {ribRefuse ? (
              <p>
                <a href="#compte" className={LIEN_LIGNE}>
                  {ACCUEIL.ribRefuse}
                </a>
              </p>
            ) : null}
            <ul className="grid gap-3">
              {refusees.map((t) => {
                const p = dossier.pieces.find((x) => x.type === t) ?? null;
                const piece = p
                  ? { statut: p.statut, motif: p.motif, nomFichier: p.nomFichier }
                  : null;
                const motifLibelle = p ? libelleMotif(p.motif) : null;
                return contexte.mode === "console" ? (
                  <PieceEtat
                    key={t}
                    libelle={LIBELLE_PIECE[t]}
                    piece={piece}
                    motifLibelle={motifLibelle}
                  />
                ) : (
                  <DepotPiece
                    corps18
                    key={t}
                    id={contexte.id}
                    jeton={contexte.jeton}
                    type={t}
                    libelle={LIBELLE_PIECE[t]}
                    aide={AIDE_PIECE[t]}
                    piece={piece}
                    motifLibelle={motifLibelle}
                  />
                );
              })}
            </ul>
          </section>
        ) : null}

        {fin && !fichesActives ? (
          <div className="sb-bloc mt-3.5" data-fond="sable">
            <p>{TEXTES.finDeContratLigne(fin.dernierJourCourt, fin.preavis)}</p>
          </div>
        ) : null}

        {/* M-07 : le bloc se replie quand la page est en ligne et qu'une entreprise est déclarée
            (les trois liens restent dans l'Aide). */}
        {pourDemarrer &&
        !(pourDemarrer.some((e) => e.cle === "page" && e.fait) && declarations.length > 0) ? (
          <BlocPourDemarrer etapes={pourDemarrer} v10 />
        ) : null}

        {surLeSite && !enConsole ? <PageSurLeSite base={base} /> : null}
        {page === null ? (
          <p className="mt-8 text-[18px]">{TEXTES_ETAT_PAGE_WEB.indisponible}</p>
        ) : page.eligible ? (
          <EtatPageWeb
            etat={page.etat}
            href={lienDocument(contexte, "/ma-page")}
            provisoireEnLigne={slugProvisoire !== null}
          />
        ) : null}
        {provisoireEnLigne && !enConsole ? <RetirerMaPage base={base} /> : null}

        {premierJour ? (
          <AccueilPremierJour
            contexte={contexte}
            fiche={fiche !== null}
            affiche={afficheAllumee}
            carte={carteVisiteActive()}
            premiersPas={<PremiersPasPremierJour challenges={vosChallenges} contexte={contexte} />}
            sansActiviteVide={activiteMontree}
          />
        ) : null}

        {/* Fiches éteintes : les deux chiffres que l'accueil actuel porte en vignettes. */}
        {fichesActives ? null : (
          <dl className="mt-3.5 grid grid-cols-2 gap-3.5">
            <div className="sb-bloc" data-fond="vert">
              <dt className="font-semibold">{T.entreprisesSuivies}</dt>
              <dd className="text-[length:var(--sb-chiffre)] font-extrabold">
                {declarations.filter((d) => estEnCours(d.etat)).length}
              </dd>
            </div>
            {stats ? (
              <div className="sb-bloc" data-fond="vert">
                <dt className="font-semibold">{T.verseDouzeMois}</dt>
                <dd className="text-[length:var(--sb-chiffre)] font-extrabold">
                  {stats.verseCentsPeriode === 0 && !stats.reprisesCentsPeriode
                    ? "—"
                    : montantSigne(stats.verseCentsPeriode, euros)}
                  {stats.reprisesCentsPeriode > 0 ? (
                    <span className="block text-[18px] font-semibold">
                      {detailReprises(
                        stats.verseBrutCentsPeriode,
                        stats.reprisesCentsPeriode,
                        euros,
                      )}
                    </span>
                  ) : null}
                </dd>
              </div>
            ) : null}
          </dl>
        )}

        {premierJour ? null : (
          <EntreprisesEnCours
            aDejaDeclare={declarations.length > 0}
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
            }))}
            hrefToutes={lienOnglet(contexte, "/entreprises")}
          />
        )}
        {(demandes?.lien || demandesAppel?.rubrique) && !enConsole ? (
          <p className="mt-2">
            <a href={`${base}/demandes`} className={LIEN_LIGNE}>
              {TEXTES_DEMANDES.accueilLien}
            </a>
          </p>
        ) : null}
        {/* Premier jour : la carte de la prime, avec son règlement, reste celle de toujours. */}
        {challengesMontres ? (
          <VosChallenges
            challenges={
              premierJour
                ? vosChallenges!.filter((c) => c.genre !== "premiers_pas")
                : vosChallenges!
            }
            contexte={contexte}
          />
        ) : (
          // Déjà en carte « Premiers pas » au premier jour : sa règle n'est pas dite deux fois.
          <PrimeDuMois vue={horsPremiersPas(encartChallenge, vosChallenges)} contexte={contexte} />
        )}
        {/* Un challenge déjà en carte dans « Vos challenges » n'est pas annoncé une seconde fois. */}
        <AnnonceEtReglements
          annonce={
            challengesMontres && vosChallenges?.some((c) => c.vue.id === annonceChallenge?.id)
              ? null
              : annonceChallenge
          }
          contexte={contexte}
        />
        {premierJour ? null : <PourMesClientsCarte entrees={entreesClients} />}
        {premierJour ? null : <Raccourcis raccourcis={raccourcis} />}
        {aCommander ? (
          <p className="mt-3">
            <a href={lienOnglet(contexte, "/supports#bien-imprimer")} className={LIEN_LIGNE}>
              {ACCUEIL.commander} →
            </a>
          </p>
        ) : null}
        <Nouveautes items={[]} />

        <section className="mt-3.5">
          <div className="sb-bloc" data-fond="sable">
            <h2 className="font-extrabold">{T.questionTitre}</h2>
            <p>{T.questionLigne}</p>
            <a href={lienOnglet(contexte, "/aide")} className={`${LIEN_LIGNE} self-start`}>
              {T.allerAide} →
            </a>
          </div>
        </section>

        {/* Tant que « Mon compte » (DS-12) n'est pas fusionné : le dépôt des attestations et le compte bancaire. */}
        {vigilance ? (
          <section
            id="depot"
            aria-labelledby="titre-depot"
            className="mt-8 grid scroll-mt-20 gap-3"
          >
            <EnTeteSection id="titre-depot" titre={TEXTES.piecesDemandeesTitre} />
            <ul className="grid gap-3">
              {PIECES_VIGILANCE.map((t) => {
                const p = dossier.pieces.find((x) => x.type === t) ?? null;
                const piece = p
                  ? { statut: p.statut, motif: p.motif, nomFichier: p.nomFichier }
                  : null;
                const motifLibelle = p?.statut === "a_retransmettre" ? libelleMotif(p.motif) : null;
                return contexte.mode === "console" ? (
                  <PieceEtat
                    key={t}
                    libelle={LIBELLE_PIECE[t]}
                    piece={piece}
                    motifLibelle={motifLibelle}
                  />
                ) : (
                  <DepotPiece
                    corps18
                    key={t}
                    id={contexte.id}
                    jeton={contexte.jeton}
                    type={t}
                    libelle={LIBELLE_PIECE[t]}
                    aide={AIDE_PIECE[t]}
                    piece={piece}
                    motifLibelle={motifLibelle}
                    avecDate={t === "vigilance"}
                  />
                );
              })}
            </ul>
          </section>
        ) : null}
        <div id="compte" className="mt-8 scroll-mt-20">
          {sectionCompte ? (
            contexte.mode === "apporteur" ? (
              <MonCompteBancaire
                corps18
                id={dossier.id}
                jeton={contexte.jeton}
                vue={sectionCompte}
                aConfirmer={TEXTES_COMPTE_V10.compteBancaire.aConfirmer}
              />
            ) : (
              <CompteEtat
                vue={sectionCompte}
                aConfirmer={TEXTES_COMPTE_V10.compteBancaire.aConfirmer}
              />
            )
          ) : null}
        </div>
      </div>
    </EspaceCadre>
  );
}
