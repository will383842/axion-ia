// La vue « Accueil » de l'espace d'un apporteur (plan ACCES-ESPACE-APPORTEUR, lot 3).
//
// Le CORPS de `page.tsx`, déplacé ici SANS réécriture pour être rendu à l'identique par deux
// pages : celle de l'apporteur (`contexte.mode === "apporteur"`, avec son jeton) et la route
// console « Voir son espace » (`contexte.mode === "console"`, LECTURE SEULE, sans jeton).
//
// Mode console : aucun formulaire, aucune action serveur, aucun jeton. Chaque bouton ou
// formulaire de l'apporteur est remplacé par un encart inerte (`ActionReservee`) ; chaque lien
// vers un document ou une page hors menu est un texte non cliquable (`LienInerte`) ; les
// liens entre onglets passent par `lienOnglet`. Le mode apporteur rend exactement le HTML
// d'avant (test d'égalité dans `vues-console-accueil-entreprises.spec.tsx`).
//
// Aucune écriture : les lecteurs appelés ici ne font que lire.

import { avenantPageEnAttente } from "@/features/apporteurs-reseau/avenant-page/en-attente";
import { lireResiliationEnCours } from "@/features/apporteurs-reseau/resiliation";

import { empreinte, texteDuContrat } from "@/features/apporteurs-reseau/contrat-pdf";
import { lireVersionASigner } from "@/features/apporteurs-reseau/version-a-signer-lecture";
import { lireDeclarationsDe } from "@/features/apporteurs-reseau/declaration-entreprise";
import { vigilanceDemandeeA, type DossierVue } from "@/features/apporteurs-reseau/donnees";
import { lireEspaceCommissions } from "@/features/apporteurs-reseau/espace-commissions";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";
import { depotAutorise } from "@/features/apporteurs-reseau/dossier-ferme";
import { AIDE_PIECE, LIBELLE_PIECE, PIECES_VIGILANCE } from "@/features/apporteurs-reseau/regles";
import {
  etatDeLaPage,
  registreIndisponibleMarque,
  libelleMotif,
  manquesDuDossier,
  piecesDemandees,
  piecesDeposables,
  valeursDuContrat,
} from "@/features/apporteurs-reseau/signature";
import { piecesRefuseesApresSignature } from "@/features/apporteurs-reseau/signature-regles";
import { gelDe } from "@/features/apporteurs-reseau/virement-compte";
import { detailReprises, montantSigne } from "@/features/apporteurs-reseau/stats-espace";
import { lireStatsEspace } from "@/features/apporteurs-reseau/stats-espace-lecture";

import { BarresMois } from "../BarresMois";
import {
  AnnonceChallenge,
  EncartChallenge,
  LienReglementsPasses,
  lireAnnoncePourEspace,
  lireEncartPourEspace,
} from "../challenge/EncartChallenge";
import { lireSuiteDePremiersPas, MAJ_EN_COURS, SuitePremiersPas } from "./VueChallenge";
import { ContratLisible } from "../ContratLisible";
import { pageEquipeDemandable } from "@/features/apporteurs-reseau/page-equipe-lecture";
import {
  pageProvisoireEnLigne,
  surLeSiteProposable,
} from "@/features/apporteurs-reseau/page-provisoire-espace";
import { BlocSurLeSite } from "../ma-page/sur-le-site/EncartSurLeSite";
import { TEXTES_PAGE } from "../ma-page/textes";
import { lireAccueilDemandes } from "../demandes/lecture";
import { lireAccueilAppel } from "../demandes/lecture-accueil-appel";
import { TEXTES_DEMANDES } from "../demandes/textes-demandes";
import { TEXTES_GARDE } from "../demandes/textes-garde";
import { Coquille, EcranEtat } from "../Coquille";
import { DepotPiece } from "../DepotPiece";
import { DossierEnLigne, type DossierPublic } from "../DossierEnLigne";
import {
  EncartAvenantAppel,
  lireEtatEncartAvenantAppel,
} from "../avenant-appel/EncartAvenantAppel";
import { lienAccordFacture } from "../_communs/lien-accord-facture";
import { EspaceCadre } from "../EspaceCadre";
import { TEXTES } from "../textes";
import { TEXTES_DECLARATION, texteEtatAvecReste } from "../textes-declaration";
import { TEXTES_ESPACE } from "../textes-espace";
import { lireVueEmail } from "../changement-email-lecture";
import { MonAdresseEmail } from "../MonAdresseEmail";
import { MonCompteBancaire, type VueCompte } from "../MonCompteBancaire";
import { lireSectionCompte } from "@/features/apporteurs-reseau/changement-iban-espace-lecture";
import { dateReponseAuPlusTot } from "@/features/apporteurs-reseau/changement-iban-espace";

import { carteVisiteActive } from "@/features/apporteurs-reseau/interrupteur-carte-visite";
import { fichesAffichables } from "@/features/apporteurs-reseau/supports/catalogue";
import { supportsFichesActifs } from "@/features/apporteurs-reseau/supports/interrupteur";
import { prisma } from "@/lib/prisma";

import { lirePourDemarrer, type EtapeEtat } from "@/features/apporteurs-reseau/pour-demarrer/etat";

import { BlocPourDemarrer } from "../_communs/BlocPourDemarrer";
import { ActionReservee } from "./ActionReservee";
import { ACCUEIL } from "./textes-accueil";
import { CompteEtat } from "./CompteEtat";
import {
  AnnonceChallengeConsole,
  EncartChallengeConsole,
  LienReglementsPassesConsole,
} from "./ChallengeConsole";
import { estConsole, lienDocument, lienOnglet, type ContexteEspace } from "./contexte";
import { departementsProposes } from "@/features/apporteurs-reseau/page-provisoire-regles";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { LienInerte } from "./LienInerte";
import { PieceEtat } from "./PieceEtat";
import { TEXTES_VUES_CONSOLE } from "./textes-vues-console";
import { jourEnLettres, jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";

/** « 24 décembre 2026 », heure de Paris : comme dans l'e-mail « de nouveau disponible ». */
const dateLongue = (d: Date): string => jourEnLettres(jourParisDe(d), true);

const jourParis = (d: Date): string => jourEnLettres(jourParisDe(d), true);

const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;

const LIEN =
  "text-terracotta-deep inline-flex min-h-[44px] items-center gap-2 text-[17px] font-bold underline underline-offset-4";

/** Une vignette de l'accueil : un libellé, une valeur (ou un tiret, jamais un « 0 € »). */
function Vignette({
  libelle,
  fond,
  children,
}: {
  libelle: string;
  fond: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`min-w-0 rounded-2xl p-4 ${fond}`}>
      <p className="text-[14px] font-semibold">{libelle}</p>
      <div className="mt-1 text-[20px] font-bold">{children}</div>
    </div>
  );
}

/** « Mon compte bancaire » : jamais une erreur de lecture ne casse l'espace (la section disparaît). */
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

/** Le dépôt d'une pièce : le vrai pour l'apporteur, son ÉTAT en texte pour l'équipe. */
function Depot({
  contexte,
  ...p
}: {
  contexte: ContexteEspace;
} & Omit<React.ComponentProps<typeof DepotPiece>, "id" | "jeton">) {
  if (estConsole(contexte)) {
    return <PieceEtat libelle={p.libelle} piece={p.piece} motifLibelle={p.motifLibelle} />;
  }
  return <DepotPiece id={contexte.id} jeton={contexte.jeton} {...p} />;
}

/** L'écran sans menu : la coquille de l'apporteur, ou un simple bloc (sans aide) en console. */
function Enveloppe({
  contexte,
  titre,
  children,
}: {
  contexte: ContexteEspace;
  titre: string;
  children: React.ReactNode;
}) {
  if (!estConsole(contexte)) return <Coquille titre={titre}>{children}</Coquille>;
  return (
    <div data-enveloppe-console="" className="mx-auto w-full max-w-2xl p-4">
      <p className="mb-3 font-serif text-[22px] font-medium">{titre}</p>
      {children}
    </div>
  );
}

/** La page de l'avenant qui attend une réponse (contrat d'abord), ou `null`. */
async function avenantAOuvrir(apporteurId: string): Promise<"/avenant" | "/avenant-page" | null> {
  if (await avenantAttend(apporteurId)) return "/avenant";
  return (await avenantPageEnAttente(apporteurId)) ? "/avenant-page" : null;
}

/** Un avenant « proposé » attend l'accord de la personne (jamais une erreur de lecture : alors, rien). */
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

const ACTION_BASE =
  "flex min-h-[96px] min-w-0 flex-col justify-center rounded-2xl border p-4 text-[18px] leading-snug";

/** Une action de « Que voulez-vous faire ? » : un titre, une phrase, un lien (ou son texte inerte en console). */
function Action({
  titre,
  aide,
  href,
  principale = false,
}: {
  titre: string;
  aide: string;
  href: string | null;
  principale?: boolean;
}) {
  const classe = principale
    ? `${ACTION_BASE} bg-terracotta border-terracotta text-white min-[900px]:col-span-2`
    : `${ACTION_BASE} bg-bg border-border text-fg`;
  const corps = (
    <>
      <span className="text-[20px] font-bold">{titre}</span>
      <span className="mt-1">{aide}</span>
    </>
  );
  return href ? (
    <a href={href} className={classe}>
      {corps}
    </a>
  ) : (
    <div className={classe}>{corps}</div>
  );
}

type Declarations = Awaited<ReturnType<typeof lireDeclarationsDe>>;

/**
 * Les cartes de l'accueil : les trois dernières déclarations. Une entreprise de nouveau disponible a une date
 * limite : elle passe devant et reste affichée même si elle est ancienne.
 */
function dernieresDeclarations(declarations: Declarations): Declarations {
  const aRedeclarer = declarations.filter((d) => d.redeclarableJusquAu);
  return [
    ...aRedeclarer,
    ...declarations
      .filter((d) => !d.redeclarableJusquAu)
      .slice(0, Math.max(0, 3 - aRedeclarer.length)),
  ];
}

/** À droite d'une carte : son état, ou « De nouveau disponible » avec le bouton « Déclarer ». */
function EtatOuRedeclaration({
  d,
  contexte,
}: {
  d: Declarations[number];
  contexte: ContexteEspace;
}) {
  if (!d.redeclarableJusquAu) {
    return (
      <span className="text-fg-soft min-w-0 text-right text-[18px] font-semibold">
        {texteEtatAvecReste(d.etat, d.jusquAu, d.joursRestants, jourParis, d.rendezVousPris)}
      </span>
    );
  }
  return (
    <div className="min-w-0 text-right">
      <p className="text-[18px] font-semibold">
        {TEXTES_DECLARATION.deNouveauDisponible(dateLongue(d.redeclarableJusquAu))}
      </p>
      {contexte.mode === "apporteur" ? (
        <a href={`${contexte.base}/entreprises#declarer`} className={`${LIEN} text-[18px]`}>
          {TEXTES_DECLARATION.declarer}
          <span className="sr-only"> : {d.denomination}</span>
        </a>
      ) : null}
    </div>
  );
}

/** Le corps de l'accueil simplifié : à faire maintenant, que voulez-vous faire, où en sont mes entreprises. */
function AccueilSimple({
  dossier,
  contexte,
  vigilance,
  finLe,
  avenantEnAttente,
  rappel,
  demandeAppel,
  rubriqueDemandes,
  commissions,
  prochainVirement,
  annonce = null,
  virementIndisponible,
  virementGele = false,
  pieceRefusee = false,
  declarations,
  pourDemarrer,
  encartSurLeSite = null,
}: {
  dossier: DossierVue;
  contexte: ContexteEspace;
  vigilance: boolean;
  finLe: string | null;
  avenantEnAttente: "/avenant" | "/avenant-page" | null;
  rappel: boolean;
  /** Une demande d'appel attend un geste (jamais en console). */
  demandeAppel: boolean;
  /** « Demandes reçues » a du contenu : un lien durable depuis l'accueil. */
  rubriqueDemandes: boolean;
  commissions: boolean;
  prochainVirement: {
    echeanceLe: Date;
    montants: { htCents: number } | null;
  } | null;
  /** Versement mensuel allumé seulement. */
  annonce?: { htCents: number | null; quand: string } | null;
  /** La lecture des virements a échoué ou est incomplète : ne rien affirmer. */
  virementIndisponible: boolean;
  /** Demande de changement de compte en cours : aucune date ni montant annoncé. */
  virementGele?: boolean;
  /** Identité ou RC pro refusée après la signature : à redéposer plus bas. */
  pieceRefusee?: boolean;
  declarations: Awaited<ReturnType<typeof lireDeclarationsDe>>;
  /** « Pour démarrer » (DS-26) : les trois étapes, `null` en console (lecture seule, aucun lien). */
  pourDemarrer: readonly EtapeEtat[] | null;
  /** « Votre page sur le site » : remonté juste après « À faire maintenant » (visible sans défiler à 390 px). */
  encartSurLeSite?: React.ReactNode;
}) {
  const base = contexte.base;
  const console_ = estConsole(contexte);
  // « À faire maintenant » : trois lignes au plus, dans l'ordre du plan ; le préavis est une information.
  const lignes: { texte: string; href: string | null; info?: boolean }[] = [];
  // En tête : une demande d'appel a une heure limite, et la liste est coupée à trois.
  if (demandeAppel)
    lignes.push({ texte: ACCUEIL.demandeAppel, href: lienDocument(contexte, "/demandes") });
  if (avenantEnAttente)
    lignes.push({ texte: ACCUEIL.avenant, href: lienDocument(contexte, avenantEnAttente) });
  if (vigilance) lignes.push({ texte: ACCUEIL.pieces, href: "#depot" });
  if (pieceRefusee) lignes.push({ texte: ACCUEIL.pieceRefusee, href: "#pieces-refusees" });
  if (!dossier.ibanSaisi) lignes.push({ texte: ACCUEIL.compteBancaire, href: "#compte" });
  if (rappel) lignes.push({ texte: ACCUEIL.rappel, href: lienDocument(contexte, "/demandes") });
  if (finLe) lignes.push({ texte: ACCUEIL.preavis(finLe), href: null, info: true });
  const afaire = lignes.slice(0, 3);

  const aDesFiches = fichesAffichables().length > 0;
  const aCommander = carteVisiteActive() || aDesFiches;
  const virementTexte = !commissions
    ? null
    : virementGele && (prochainVirement || annonce)
      ? ACCUEIL.virementGele
      : annonce
        ? ACCUEIL.virementAnnonce(
            annonce.htCents === null ? null : euros(annonce.htCents),
            annonce.quand,
          )
        : prochainVirement
          ? prochainVirement.montants === null
            ? ACCUEIL.virementEnVerification(jourParis(prochainVirement.echeanceLe))
            : ACCUEIL.virement(
                euros(prochainVirement.montants.htCents),
                jourParis(prochainVirement.echeanceLe),
              )
          : virementIndisponible
            ? ACCUEIL.virementIndisponible
            : ACCUEIL.aucunVirement;
  const dernieres = dernieresDeclarations(declarations);

  return (
    <>
      {pourDemarrer ? <BlocPourDemarrer etapes={pourDemarrer} /> : null}
      {afaire.length > 0 ? (
        <section
          aria-labelledby="a-faire"
          className="bg-sand mt-5 rounded-2xl p-5 text-[18px]"
          data-a-faire=""
        >
          <h2 id="a-faire" className="font-serif text-[24px] font-medium">
            {ACCUEIL.afaireTitre}
          </h2>
          <ul className="mt-2 grid gap-1">
            {afaire.map((l) => (
              <li key={l.texte}>
                {l.href ? (
                  <a href={l.href} className={`${LIEN} text-[18px]`}>
                    {l.texte} →
                  </a>
                ) : l.info ? (
                  <p className="py-2">{l.texte}</p>
                ) : (
                  <p className="py-2 font-bold">
                    <LienInerte texte={l.texte} />
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {encartSurLeSite}

      <section aria-labelledby="que-faire" className="mt-6">
        <h2 id="que-faire" className="font-serif text-[24px] font-medium">
          {ACCUEIL.questionTitre}
        </h2>
        <div className="mt-3 grid gap-3 min-[900px]:grid-cols-5">
          {console_ ? (
            <div className="min-[900px]:col-span-2">
              <ActionReservee libelle={TEXTES_VUES_CONSOLE.declarer} />
            </div>
          ) : (
            <Action
              principale
              titre={`+ ${ACCUEIL.declarer}`}
              aide={ACCUEIL.declarerAide}
              href={`${base}/entreprises#declarer`}
            />
          )}
          {aDesFiches ? (
            <Action
              titre={ACCUEIL.remettre}
              aide={ACCUEIL.remettreAide}
              href={lienOnglet(contexte, "/supports#remettre")}
            />
          ) : null}
          {aCommander ? (
            <Action
              titre={ACCUEIL.commander}
              aide={ACCUEIL.commanderAide}
              href={lienOnglet(contexte, "/supports#imprimer")}
            />
          ) : null}
          {virementTexte ? (
            <Action
              titre={ACCUEIL.commissions}
              aide={virementTexte}
              href={lienOnglet(contexte, "/mes-commissions")}
            />
          ) : null}
        </div>
      </section>

      <section aria-labelledby="mes-entreprises" className="mt-6">
        <h2 id="mes-entreprises" className="font-serif text-[24px] font-medium">
          {ACCUEIL.entreprisesTitre}
        </h2>
        {dernieres.length === 0 ? (
          <p className="mt-2 text-[18px] leading-relaxed">{ACCUEIL.entreprisesVide}</p>
        ) : (
          <ul className="mt-2 grid gap-2">
            {dernieres.map((d) => (
              <li
                key={d.id}
                className="bg-paper border-border flex min-w-0 items-start justify-between gap-3 rounded-2xl border p-4"
              >
                <p className="min-w-0 text-[18px] font-bold break-words">{d.denomination}</p>
                <EtatOuRedeclaration d={d} contexte={contexte} />
              </li>
            ))}
          </ul>
        )}
        <a href={lienOnglet(contexte, "/entreprises")} className={`${LIEN} mt-2 text-[18px]`}>
          {ACCUEIL.toutesLesEntreprises} →
        </a>
      </section>

      {rubriqueDemandes ? (
        <p className="mt-6">
          <a href={`${base}/demandes`} className={`${LIEN} text-[18px]`}>
            {TEXTES_DEMANDES.accueilLien}
          </a>
        </p>
      ) : null}
    </>
  );
}

export async function VueAccueil({
  dossier,
  contexte,
  codeEmail,
  signature,
}: {
  dossier: DossierVue;
  contexte: ContexteEspace;
  /** La valeur de `?email=` (retour de « Mon adresse e-mail ») : un code fermé, jamais une adresse. */
  codeEmail?: string;
  /** Nouvel espace : les écrans de signature, posés par la page. */
  signature?: { contrat: React.ReactNode; signe: React.ReactNode };
}): Promise<React.JSX.Element | null> {
  // MODE RESTREINT (2026-10-07) : retiré du réseau ou contrat résilié, avec de l'argent
  // encore en jeu. Seul le dépôt des attestations de vigilance reste ouvert — ni signature,
  // ni déclaration, ni dossier (les actions le refusent aussi). Sans argent en jeu, la
  // lecture a déjà rendu `null` : le lien de l'espace est coupé.
  if (dossier.restreint) {
    // Contrat résilié : seule la vigilance reste admise, comme côté serveur (`depotAutorise`).
    // Retiré du réseau (dossier signé) : les deux pièces, comme avant.
    const piecesOffertes = PIECES_VIGILANCE.filter((t) => depotAutorise(dossier.statut, t));
    return (
      <Enveloppe contexte={contexte} titre={TEXTES.bonjour(dossier.prenom)}>
        <EcranEtat
          pastilleTexte={TEXTES.restreintPastille}
          titre={TEXTES.restreintTitre}
          ligne={TEXTES.restreintLigne}
        />
        {/* `#depot` (e-mails) : posée dès que le dossier porte des pièces (toujours, pour un dossier signé). */}
        <ul
          {...(dossier.pieces.length > 0
            ? { id: "depot", className: "mt-5 grid scroll-mt-20 gap-3" }
            : { className: "mt-5 grid gap-3" })}
        >
          {piecesOffertes.map((t) => {
            const p = dossier.pieces.find((x) => x.type === t) ?? null;
            return (
              <Depot
                key={t}
                contexte={contexte}
                type={t}
                libelle={LIBELLE_PIECE[t]}
                aide={AIDE_PIECE[t]}
                piece={p ? { statut: p.statut, motif: p.motif, nomFichier: p.nomFichier } : null}
                motifLibelle={p?.statut === "a_retransmettre" ? libelleMotif(p.motif) : null}
                avecDate={t === "vigilance"}
                attenteLisible
              />
            );
          })}
        </ul>
        {/* Un résilié relit son contrat signé, s'il a un fichier (sinon la route répond 404). */}
        {dossier.statut === "resilie" &&
        dossier.aContratSigne &&
        espaceV10Pour(dossier.id) &&
        contexte.mode === "apporteur" ? (
          <p className="mt-4">
            <a href={`${contexte.base}/contrat?dl=1`} className={`${LIEN} text-[18px]`}>
              {TEXTES.restreintContrat}
            </a>
          </p>
        ) : null}
        {/* Nouvel espace allumé : un résilié à qui l'on doit de l'argent atteint ses pièces. */}
        {dossier.statut === "resilie" && espaceV10Pour(dossier.id) && mesCommissionsActive() ? (
          <p className="mt-4">
            <a href={lienOnglet(contexte, "/mes-commissions")} className={`${LIEN} text-[18px]`}>
              {TEXTES.restreintVoirCommissions}
            </a>
          </p>
        ) : null}
      </Enveloppe>
    );
  }
  const etat = etatDeLaPage(dossier.statut);
  // Lien fermé : la page de l'apporteur rend un 404 neutre avant d'arriver ici, et la route
  // console annonce la fermeture. La vue ne dessine rien.
  if (etat === "neutre") return null;
  const titre = TEXTES.bonjour(dossier.prenom);

  if (etat === "a_verifier") {
    // Pièces à déposer : celles demandées par la console ET, registre muet, le Kbis (même calcul
    // serveur que le dépôt) : un dépôt par type.
    const demandees = piecesDeposables("a_verifier", {
      kbisExige: registreIndisponibleMarque(dossier.declarations),
      demandees: piecesDemandees(dossier),
    });
    const seulKbis = demandees.length === 1 && demandees[0] === "immatriculation";
    return (
      <Enveloppe contexte={contexte} titre={titre}>
        <EcranEtat
          pastilleTexte={TEXTES.recuPastille}
          titre={TEXTES.recuTitre}
          ligne={TEXTES.recuLigne}
        />
        {demandees.length > 0 ? (
          <section
            id="depot"
            aria-label={seulKbis ? TEXTES.kbisTitre : TEXTES.piecesDemandeesTitre}
            className="mt-5 scroll-mt-20"
          >
            <h2 className="font-serif text-[22px] font-medium">
              {seulKbis ? TEXTES.kbisTitre : TEXTES.piecesDemandeesTitre}
            </h2>
            <p className="text-fg-soft mt-1 mb-3 text-[16px]">
              {seulKbis ? TEXTES.kbisLigne : TEXTES.piecesDemandeesLigne}
            </p>
            <ul className="grid gap-3">
              {demandees.map((t) => {
                const p = dossier.pieces.find((x) => x.type === t) ?? null;
                return (
                  <Depot
                    key={t}
                    contexte={contexte}
                    type={t}
                    libelle={LIBELLE_PIECE[t]}
                    aide={t === "immatriculation" ? TEXTES.kbisAide : AIDE_PIECE[t]}
                    piece={
                      p ? { statut: p.statut, motif: p.motif, nomFichier: p.nomFichier } : null
                    }
                    motifLibelle={p?.statut === "a_retransmettre" ? libelleMotif(p.motif) : null}
                    avecDate={false}
                  />
                );
              })}
            </ul>
          </section>
        ) : null}
      </Enveloppe>
    );
  }

  if (etat === "signe") {
    const base = contexte.base;
    const maintenant = new Date();
    // Interrupteur « Mes commissions » : éteint, ni l'état de compte ni les statistiques ne sont lus.
    const commissions = mesCommissionsActive();
    // Toutes les lectures en parallèle : l'accueil ne fait attendre personne.
    const [
      vigilance,
      fin,
      encart_,
      annonce_,
      suitePremiersPas,
      sectionCompte,
      declarations,
      espaceCommissions,
      stats,
      pagePossible,
      provisoireEnLigne,
      surLeSite,
      demandesAccueil,
      vueEmail,
      accueilAppel,
    ] = await Promise.all([
      // Les attestations ne sont « demandées » qu'à l'approche du seuil : avant, pas de dépôt proposé.
      vigilanceDemandeeA(dossier.id),
      // Préavis de résiliation en cours (lot L1b) : une ligne d'information, rien à faire.
      lireResiliationEnCours(dossier.id),
      lireEncartPourEspace(dossier.id),
      // Dès le 20, l'annonce du mois suivant s'AJOUTE à l'encart en cours (elle ne le remplace pas).
      lireAnnoncePourEspace(dossier.id),
      lireSuiteDePremiersPas(dossier.id, maintenant),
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
      // « Ma page web » : proposée seulement si la clause est en vigueur pour ce contrat.
      pageEquipeDemandable(dossier),
      // Page provisoire en ligne : le bloc offre aussi « Retirer ma page du site » (la case de la signature le promet).
      contexte.mode === "apporteur" ? pageProvisoireEnLigne(dossier.id) : Promise.resolve(false),
      // Accord « page sur le site » donné depuis l'espace (interrupteur `equipe.accord_provisoire_signature`, éteint : rien).
      contexte.mode === "apporteur" ? surLeSiteProposable(dossier.id) : Promise.resolve(false),
      // DEM-1e : lien et encart seulement pour la personne elle-même, et seulement si
      // `equipe.fenetre_rappel` est allumé (éteint : le HTML d'avant, à l'identique, SAUF une offre déjà posée,
      // qui reste prenable et s'affiche jusqu'à son heure limite : la lecture des offres ne dépend pas de l'interrupteur).
      contexte.mode === "apporteur"
        ? lireAccueilDemandes(dossier.id, maintenant)
        : Promise.resolve(null),
      // « Mon adresse e-mail » : interrupteur éteint, `null` sans rien lire (l'écran n'apparaît pas).
      lireVueEmail(dossier.id),
      // Demandes d'appel : « À faire maintenant » et le lien durable. Jamais en console (aucun geste).
      contexte.mode === "apporteur"
        ? lireAccueilAppel(dossier.id, maintenant)
        : Promise.resolve(null),
    ]);
    const encartChallenge = encart_.vue;
    const annonceChallenge = annonce_.vue;
    // « Premiers pas » puis la suite ; une lecture en panne se dit, elle ne se tait pas.
    const blocSuite = (
      <>
        <SuitePremiersPas suite={suitePremiersPas} />
        {encart_.majEnCours || annonce_.majEnCours ? (
          <p data-maj-challenges="" className="mt-4 text-[18px]">
            {MAJ_EN_COURS}
          </p>
        ) : null}
      </>
    );
    const blocEmail = vueEmail ? (
      <MonAdresseEmail
        id={dossier.id}
        jeton={contexte.mode === "apporteur" ? contexte.jeton : null}
        vue={vueEmail}
        {...(codeEmail !== undefined ? { code: codeEmail } : {})}
        console={estConsole(contexte)}
      />
    ) : null;

    // Le virement annoncé le plus proche : celui dont l'échéance vient en premier.
    const virements = espaceCommissions
      ? [...espaceCommissions.virements].sort(
          (a, b) => a.echeanceLe.getTime() - b.echeanceLe.getTime(),
        )
      : [];
    const prochainVirement = virements[0] ?? null;
    const annonce = espaceCommissions?.versementMensuel?.prochain ?? null;
    const virementIndisponible =
      commissions && (espaceCommissions === null || !!espaceCommissions.virementsIndisponibles);
    // Virements gelés (changement de compte en cours) : aucune date n'est annoncée. Lecture en panne :
    // « au plus tard le » reste vrai.
    const virementGele =
      commissions &&
      (await gelDe(dossier.id, maintenant).then(
        (d) => d !== null,
        (err: unknown) => {
          signalerErreurReseau("accueil : lecture du changement de compte impossible", err);
          return false;
        },
      ));
    const refusees = piecesRefuseesApresSignature(dossier.pieces);
    const ribRefuse = dossier.pieces.some(
      (p) => p.type === "rib" && p.statut === "a_retransmettre",
    );
    const blocRefusees =
      refusees.length > 0 || ribRefuse ? (
        <section id="pieces-refusees" className="mt-6 grid scroll-mt-20 gap-3">
          {/* `#depot` (e-mails) : une pièce refusée passe avant les attestations. */}
          {refusees.length > 0 ? <span id="depot" className="block scroll-mt-20" /> : null}
          <h2 className="font-serif text-[22px] font-medium">{ACCUEIL.piecesRefuseesTitre}</h2>
          {ribRefuse ? (
            <p className="text-[18px]">
              <a href="#compte" className={LIEN}>
                {ACCUEIL.ribRefuse}
              </a>
            </p>
          ) : null}
          <ul className="grid gap-3">
            {refusees.map((t) => {
              const p = dossier.pieces.find((x) => x.type === t) ?? null;
              return (
                <Depot
                  key={t}
                  contexte={contexte}
                  type={t}
                  libelle={LIBELLE_PIECE[t]}
                  aide={AIDE_PIECE[t]}
                  piece={p ? { statut: p.statut, motif: p.motif, nomFichier: p.nomFichier } : null}
                  motifLibelle={p ? libelleMotif(p.motif) : null}
                  avecDate={false}
                />
              );
            })}
          </ul>
        </section>
      ) : null;
    // « Entreprises suivies » : tout ce qui n'est pas terminé (expiré ou non disponible).
    const enCours = declarations.filter(
      (d) => d.etat !== "expiree" && d.etat !== "terminee" && d.etat !== "non_disponible",
    ).length;
    // Les six derniers mois de la période lue (12 mois), du plus ancien au plus récent.
    const mois6 = stats ? stats.mois.slice(-6) : [];
    const maxVerse = Math.max(0, ...mois6.map((m) => Math.abs(m.verseCents)));

    // MENU SIMPLIFIÉ (interrupteur des fiches) : l'accueil « Que voulez-vous faire ? ». Éteint : l'accueil d'avant.
    if (supportsFichesActifs()) {
      const avenantEnAttente =
        contexte.mode === "apporteur" ? await avenantAOuvrir(dossier.id) : null;
      const encartAppel =
        contexte.mode === "apporteur" ? await lireEtatEncartAvenantAppel(dossier.id) : null;
      // « Pour démarrer » (DS-26) : seulement chez la personne, avec SON id et SON jeton.
      const pourDemarrer =
        contexte.mode === "apporteur" ? await lirePourDemarrer(dossier, base) : null;
      const lienAccord =
        contexte.mode === "apporteur" ? await lienAccordFacture(dossier.id, base) : null;
      return (
        <EspaceCadre
          actif="accueil"
          base={base}
          id={dossier.id}
          {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : { contexte })}
          prenom={dossier.prenom}
          titre={TEXTES_ESPACE.bonjour(dossier.prenom)}
        >
          <EncartAvenantAppel etat={encartAppel} base={base} />
          {lienAccord}
          <AccueilSimple
            dossier={dossier}
            contexte={contexte}
            vigilance={!!vigilance}
            finLe={fin ? fin.dernierJourLe : null}
            avenantEnAttente={avenantEnAttente}
            rappel={!!demandesAccueil?.fenetreOuverte && contexte.mode === "apporteur"}
            demandeAppel={!!accueilAppel?.attendUnGeste}
            rubriqueDemandes={!!accueilAppel?.rubrique}
            commissions={commissions}
            prochainVirement={prochainVirement}
            annonce={annonce}
            virementIndisponible={virementIndisponible}
            virementGele={virementGele}
            pieceRefusee={refusees.length > 0}
            declarations={declarations}
            pourDemarrer={pourDemarrer}
            encartSurLeSite={
              surLeSite && contexte.mode === "apporteur" ? (
                <BlocSurLeSite base={base} niveau="h2" />
              ) : null
            }
          />
          {blocSuite}
          {contexte.mode === "apporteur" ? (
            <EncartChallenge vue={encartChallenge} id={dossier.id} jeton={contexte.jeton} />
          ) : (
            <EncartChallengeConsole vue={encartChallenge} />
          )}
          {contexte.mode === "apporteur" ? (
            <AnnonceChallenge vue={annonceChallenge} id={dossier.id} jeton={contexte.jeton} />
          ) : (
            <AnnonceChallengeConsole vue={annonceChallenge} />
          )}
          {contexte.mode === "apporteur" ? (
            <LienReglementsPasses id={dossier.id} jeton={contexte.jeton} />
          ) : (
            <LienReglementsPassesConsole />
          )}
          {blocRefusees}
          {/* Le dépôt des attestations : la cible du lien « À faire maintenant ». */}
          {vigilance ? (
            <section
              {...(refusees.length > 0 ? {} : { id: "depot" })}
              className="mt-6 grid scroll-mt-20 gap-3"
            >
              <ul className="grid gap-3">
                {PIECES_VIGILANCE.map((t) => {
                  const p = dossier.pieces.find((x) => x.type === t) ?? null;
                  return (
                    <Depot
                      key={t}
                      contexte={contexte}
                      type={t}
                      libelle={LIBELLE_PIECE[t]}
                      aide={AIDE_PIECE[t]}
                      piece={
                        p ? { statut: p.statut, motif: p.motif, nomFichier: p.nomFichier } : null
                      }
                      motifLibelle={p?.statut === "a_retransmettre" ? libelleMotif(p.motif) : null}
                      avecDate={t === "vigilance"}
                    />
                  );
                })}
              </ul>
            </section>
          ) : null}
          {pagePossible || provisoireEnLigne ? (
            <section className="bg-paper border-border mt-6 rounded-2xl border p-4">
              <h2 className="font-serif text-[22px] font-medium">{TEXTES_PAGE.titre}</h2>
              {pagePossible ? (
                <>
                  <p className="text-fg-soft mt-1 text-[18px]">{TEXTES_PAGE.accueilLigne}</p>
                  {estConsole(contexte) ? (
                    <p className="mt-2 text-[18px] font-bold">
                      <LienInerte texte={TEXTES_PAGE.accueilBouton} />
                    </p>
                  ) : (
                    <a href={`${base}/ma-page`} className={`${LIEN} mt-2`}>
                      {TEXTES_PAGE.accueilBouton}
                    </a>
                  )}
                </>
              ) : null}
              {provisoireEnLigne && contexte.mode === "apporteur" ? (
                <p className="mt-2">
                  <a href={`${base}/ma-page/retirer`} className={LIEN}>
                    {TEXTES_PAGE.accueilRetrait}
                  </a>
                </p>
              ) : null}
            </section>
          ) : null}
          <div id="compte" className="scroll-mt-20">
            {sectionCompte ? (
              contexte.mode === "apporteur" ? (
                <MonCompteBancaire id={dossier.id} jeton={contexte.jeton} vue={sectionCompte} />
              ) : (
                <CompteEtat vue={sectionCompte} />
              )
            ) : null}
            {blocEmail}
          </div>
          {dossier.aContratSigne ? (
            estConsole(contexte) ? (
              <p className="mt-5 text-[18px] font-bold">
                <LienInerte texte={`↓ ${TEXTES.telechargerSigne}`} />
              </p>
            ) : (
              <a
                href={`${base}/contrat?dl=1`}
                target="_blank"
                rel="noopener"
                className="text-terracotta-deep mt-5 inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4"
              >
                ↓ {TEXTES.telechargerSigne}
              </a>
            )
          ) : null}
        </EspaceCadre>
      );
    }

    const compteAncien = !sectionCompte ? null : contexte.mode === "apporteur" ? (
      <MonCompteBancaire id={dossier.id} jeton={contexte.jeton} vue={sectionCompte} />
    ) : (
      <CompteEtat vue={sectionCompte} />
    );
    const encartAppelAncien =
      contexte.mode === "apporteur" ? await lireEtatEncartAvenantAppel(dossier.id) : null;
    const lienAccordAncien =
      contexte.mode === "apporteur" ? await lienAccordFacture(dossier.id, base) : null;
    return (
      <EspaceCadre
        actif="accueil"
        base={base}
        id={dossier.id}
        {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : { contexte })}
        prenom={dossier.prenom}
        titre={TEXTES_ESPACE.bonjour(dossier.prenom)}
      >
        <EncartAvenantAppel etat={encartAppelAncien} base={base} />
        {lienAccordAncien}
        {accueilAppel?.attendUnGeste ? (
          <section
            aria-labelledby="a-faire"
            className="bg-sand mt-4 rounded-2xl p-5"
            data-a-faire=""
          >
            <h2 id="a-faire" className="font-serif text-[22px] font-medium">
              {ACCUEIL.afaireTitre}
            </h2>
            <ul className="mt-2">
              <li>
                <a href={`${base}/demandes`} className={LIEN}>
                  {ACCUEIL.demandeAppel} →
                </a>
              </li>
            </ul>
          </section>
        ) : null}
        {/* 0. DEM-1e : un encart neutre quand une fenêtre de rappel est ouverte. Aucun nombre. */}
        {demandesAccueil && demandesAccueil.offresEnCours > 0 && contexte.mode === "apporteur" ? (
          <p className="bg-paper border-border mt-4 rounded-2xl border p-4 text-[16px]">
            {TEXTES_GARDE.accueilOffres(demandesAccueil.offresEnCours, demandesAccueil.offreLimite)}{" "}
            <a href={`${base}/demandes`} className={LIEN}>
              {TEXTES_GARDE.accueilOffresLien}
            </a>
          </p>
        ) : null}

        {demandesAccueil?.fenetreOuverte && contexte.mode === "apporteur" ? (
          <p className="bg-paper border-border mt-4 rounded-2xl border p-4 text-[16px]">
            {TEXTES_DEMANDES.accueilEncart}{" "}
            <a href={`${base}/demandes`} className={LIEN}>
              {TEXTES_DEMANDES.accueilEncartLien}
            </a>
          </p>
        ) : null}

        {blocRefusees}
        {/* 1. Les alertes, en haut, là où elles étaient déjà : préavis, vigilance et dépôt. */}
        {vigilance || fin ? (
          <section
            {...(vigilance && refusees.length === 0 && dossier.pieces.length > 0
              ? { id: "depot", className: "mt-4 grid scroll-mt-20 gap-3" }
              : { className: "mt-4 grid gap-3" })}
          >
            {fin ? (
              <p className="bg-paper border-border rounded-2xl border p-4 text-[18px]">
                {TEXTES.finDeContratLigne(fin.dernierJourCourt, fin.preavis)}
              </p>
            ) : null}
            {vigilance ? (
              <>
                <p className="bg-paper border-border rounded-2xl border p-4 text-[16px]">
                  {TEXTES.signeLigneVigilance}
                </p>
                <ul className="grid gap-3">
                  {PIECES_VIGILANCE.map((t) => {
                    const p = dossier.pieces.find((x) => x.type === t) ?? null;
                    return (
                      <Depot
                        key={t}
                        contexte={contexte}
                        type={t}
                        libelle={LIBELLE_PIECE[t]}
                        aide={AIDE_PIECE[t]}
                        piece={
                          p ? { statut: p.statut, motif: p.motif, nomFichier: p.nomFichier } : null
                        }
                        motifLibelle={
                          p?.statut === "a_retransmettre" ? libelleMotif(p.motif) : null
                        }
                        avecDate={t === "vigilance"}
                      />
                    );
                  })}
                </ul>
              </>
            ) : null}
          </section>
        ) : null}

        {/* 1 bis. « Votre page sur le site » : juste après les alertes, seulement quand l'accord est proposable. */}
        {surLeSite && contexte.mode === "apporteur" ? (
          <BlocSurLeSite base={base} niveau="h2" />
        ) : null}

        {/* 2. Le héros : la seule action de l'accueil. */}
        <section className="bg-terracotta mt-5 rounded-3xl p-6 text-white">
          <h2 className="font-serif text-[22px] font-medium">Une entreprise à nous présenter ?</h2>
          <p className="mt-2 text-[16px] leading-relaxed">
            Déclarez-la en quelques champs : elle rejoint ensuite « Mes entreprises ».
          </p>
          {estConsole(contexte) ? (
            <div className="text-fg mt-4">
              <ActionReservee libelle={TEXTES_VUES_CONSOLE.declarer} />
            </div>
          ) : (
            <a
              href={`${base}/entreprises#declarer`}
              className="text-terracotta-deep mt-4 inline-flex min-h-[48px] items-center rounded-full bg-white px-5 font-bold"
            >
              + Déclarer une entreprise
            </a>
          )}
        </section>

        {/* 3. Les vignettes : deux par ligne sur téléphone, quatre sur ordinateur. */}
        <section
          className="mt-5 grid grid-cols-2 gap-3 min-[900px]:grid-cols-4"
          aria-label="En un coup d'oeil"
        >
          {commissions ? (
            <Vignette libelle="Prochain virement" fond="bg-mocha text-mocha-fg">
              {virementGele && prochainVirement ? (
                <p className="text-[16px]">{ACCUEIL.virementGeleCourt}</p>
              ) : prochainVirement ? (
                <>
                  <p>
                    {(annonce ? annonce.htCents : (prochainVirement.montants?.htCents ?? null)) ===
                    null
                      ? "En vérification"
                      : `${euros(annonce ? annonce.htCents! : prochainVirement.montants!.htCents)} HT`}
                  </p>
                  <p className="text-[14px] font-semibold">
                    {annonce ? annonce.quand : jourParis(prochainVirement.echeanceLe)}
                  </p>
                </>
              ) : virementIndisponible ? (
                <p className="text-[16px]">{ACCUEIL.virementIndisponibleCourt}</p>
              ) : (
                "—"
              )}
            </Vignette>
          ) : null}
          <Vignette libelle="Entreprises suivies" fond="bg-paper border-border border">
            {enCours}
          </Vignette>
          {stats ? (
            <Vignette libelle="Versé sur 12 mois" fond="bg-sage-soft text-fg">
              {stats.verseCentsPeriode === 0 && !stats.reprisesCentsPeriode
                ? "—"
                : montantSigne(stats.verseCentsPeriode, euros)}
              {stats.reprisesCentsPeriode > 0 ? (
                <span className="block text-[14px] font-semibold">
                  {detailReprises(stats.verseBrutCentsPeriode, stats.reprisesCentsPeriode, euros)}
                </span>
              ) : null}
            </Vignette>
          ) : null}
        </section>

        {/* 4. Les versements des six derniers mois, et le détail dans l'onglet « Stats ». */}
        {stats ? (
          <section className="mt-6" aria-labelledby="verse-6-mois">
            <h2 id="verse-6-mois" className="font-serif text-[22px] font-medium">
              Versé ces 6 derniers mois
            </h2>
            <BarresMois mois={mois6} valeur="verseCents" max={maxVerse} couleur="bg-terracotta" />
            <a href={lienOnglet(contexte, "/stats")} className={`${LIEN} mt-2`}>
              Voir mes statistiques →
            </a>
          </section>
        ) : null}

        {/* 5. Les trois dernières déclarations, et le reste dans l'onglet « Entreprises ». */}
        <section className="mt-6" aria-labelledby="dernieres-nouvelles">
          <h2 id="dernieres-nouvelles" className="font-serif text-[22px] font-medium">
            Dernières nouvelles
          </h2>
          {declarations.length === 0 ? (
            <p className="text-fg-soft mt-2 text-[16px]">
              Aucune entreprise déclarée pour le moment.
            </p>
          ) : (
            <ul className="mt-2 grid gap-2">
              {dernieresDeclarations(declarations).map((d) => (
                <li
                  key={d.id}
                  className="bg-paper border-border flex min-w-0 items-start justify-between gap-3 rounded-2xl border p-4"
                >
                  <p className="min-w-0 text-[17px] font-bold break-words">{d.denomination}</p>
                  <EtatOuRedeclaration d={d} contexte={contexte} />
                </li>
              ))}
            </ul>
          )}
          <a href={lienOnglet(contexte, "/entreprises")} className={`${LIEN} mt-2`}>
            Toutes mes entreprises →
          </a>
        </section>

        {/* 6. Challenge publié : la règle seulement (invitation libre). */}
        {blocSuite}
        {contexte.mode === "apporteur" ? (
          <EncartChallenge vue={encartChallenge} id={dossier.id} jeton={contexte.jeton} />
        ) : (
          <EncartChallengeConsole vue={encartChallenge} />
        )}
        {/* 6 bis. L'annonce du mois suivant s'ajoute à l'encart, jamais à sa place. */}
        {contexte.mode === "apporteur" ? (
          <AnnonceChallenge vue={annonceChallenge} id={dossier.id} jeton={contexte.jeton} />
        ) : (
          <AnnonceChallengeConsole vue={annonceChallenge} />
        )}
        {contexte.mode === "apporteur" ? (
          <LienReglementsPasses id={dossier.id} jeton={contexte.jeton} />
        ) : (
          <LienReglementsPassesConsole />
        )}

        {/* 6 ter. Ma page web (lot 39) : un seul bloc, vers l'écran dédié. */}
        {pagePossible || provisoireEnLigne ? (
          <section className="bg-paper border-border mt-6 rounded-2xl border p-4">
            <h2 className="font-serif text-[22px] font-medium">{TEXTES_PAGE.titre}</h2>
            {pagePossible ? (
              <>
                <p className="text-fg-soft mt-1 text-[16px]">{TEXTES_PAGE.accueilLigne}</p>
                {estConsole(contexte) ? (
                  <p className="mt-2 text-[17px] font-bold">
                    <LienInerte texte={TEXTES_PAGE.accueilBouton} />
                  </p>
                ) : (
                  <a href={`${base}/ma-page`} className={`${LIEN} mt-2`}>
                    {TEXTES_PAGE.accueilBouton}
                  </a>
                )}
              </>
            ) : null}
            {provisoireEnLigne && contexte.mode === "apporteur" ? (
              <p className="mt-2">
                <a href={`${base}/ma-page/retirer`} className={LIEN}>
                  {TEXTES_PAGE.accueilRetrait}
                </a>
              </p>
            ) : null}
            {demandesAccueil?.lien && contexte.mode === "apporteur" ? (
              <p className="mt-2">
                <a href={`${base}/demandes`} className={LIEN}>
                  {TEXTES_DEMANDES.accueilLien}
                </a>
              </p>
            ) : null}
          </section>
        ) : null}

        {/* Lien durable vers « Demandes reçues », sauf s'il est déjà dans le bloc « Ma page web » ci-dessus. */}
        {accueilAppel?.rubrique &&
        !(demandesAccueil?.lien && (pagePossible || provisoireEnLigne)) ? (
          <p className="mt-5">
            <a href={`${base}/demandes`} className={LIEN}>
              {TEXTES_DEMANDES.accueilLien}
            </a>
          </p>
        ) : null}

        {/* 7. Le compte bancaire, puis le contrat signé. */}
        {/* RIB refusé : le lien « Pièces à remplacer » vise ce bloc (sinon aucune balise ajoutée). */}
        {ribRefuse && compteAncien ? (
          <div id="compte" className="scroll-mt-20">
            {compteAncien}
          </div>
        ) : (
          compteAncien
        )}
        {blocEmail}
        {dossier.aContratSigne ? (
          estConsole(contexte) ? (
            <p className="mt-5 text-[17px] font-bold">
              <LienInerte texte={`↓ ${TEXTES.telechargerSigne}`} />
            </p>
          ) : (
            <a
              href={`${base}/contrat?dl=1`}
              target="_blank"
              rel="noopener"
              className="text-terracotta-deep mt-5 inline-flex min-h-[48px] items-center gap-2 text-[17px] font-bold underline underline-offset-4"
            >
              ↓ {TEXTES.telechargerSigne}
            </a>
          )
        ) : null}
      </EspaceCadre>
    );
  }

  // Dossier modifiable (en cours, ou à compléter).
  if (contexte.mode === "console") {
    // Le parcours en 4 étapes n'est pas rejoué en vue administrateur : l'état et ce qui manque.
    const manques = manquesDuDossier(dossier);
    return (
      <Enveloppe contexte={contexte} titre={titre}>
        <EcranEtat
          pastilleTexte={TEXTES_VUES_CONSOLE.enCoursPastille}
          titre={TEXTES_VUES_CONSOLE.enCoursTitre(dossier.prenom)}
          ligne={TEXTES_VUES_CONSOLE.enCoursLigne}
        />
        <section className="mt-5" aria-label={TEXTES_VUES_CONSOLE.resteAFaire}>
          <p className="text-[17px] font-bold">{TEXTES_VUES_CONSOLE.resteAFaire}</p>
          {manques.length === 0 ? (
            <p className="text-fg-soft mt-1 text-[16px]">{TEXTES_VUES_CONSOLE.toutEstRempli}</p>
          ) : (
            <ul className="mt-1 list-disc pl-6 text-[16px]">
              {manques.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </section>
      </Enveloppe>
    );
  }
  const jeton = contexte.jeton;
  const publicDossier: DossierPublic = {
    id: dossier.id,
    jeton,
    kbisExige: registreIndisponibleMarque(dossier.declarations),
    statut: dossier.statut === "a_completer" ? "a_completer" : "dossier_en_cours",
    prenom: dossier.prenom,
    nom: dossier.nom,
    email: dossier.email,
    telephone: dossier.telephone,
    siren: dossier.siren,
    siret: dossier.siret ?? null,
    denomination: dossier.denomination,
    adresse: dossier.adresse,
    statutJuridique: dossier.statutJuridique,
    regimeTva: dossier.regimeTva,
    numeroTva: dossier.numeroTva,
    ibanMasque: dossier.ibanMasque,
    ibanSaisi: dossier.ibanSaisi,
    dernierMessage: dossier.statut === "a_completer" ? dossier.dernierMessage : null,
    pieces: dossier.pieces.map((p) => ({
      type: p.type,
      statut: p.statut,
      motif: p.motif,
      nomFichier: p.nomFichier,
    })),
  };

  // Première étape à montrer : la première qui reste à faire.
  const activiteFaite =
    !!dossier.siren &&
    !!dossier.statutJuridique &&
    !!dossier.regimeTva &&
    (dossier.regimeTva !== "assujetti" || !!dossier.numeroTva) &&
    dossier.ibanSaisi;
  const etapeInitiale =
    !dossier.siren || dossier.nom.trim() === "" || !dossier.telephone?.trim()
      ? 1
      : !activiteFaite
        ? 2
        : manquesDuDossier(dossier).length > 0
          ? 3
          : 4;

  // LA version à signer (même fonction que la signature serveur) : éteint, la version en service comme avant.
  const choix = await lireVersionASigner(dossier.id);
  const valeurs = valeursDuContrat(dossier, new Date());
  const texte = choix.gabarit
    ? texteDuContrat(valeurs, choix.version, choix.gabarit)
    : texteDuContrat(valeurs);
  // Empreinte du texte AFFICHÉ, renvoyée à la signature : si le contrat change entre-temps,
  // le serveur refuse au lieu de faire signer un texte que la personne n'a pas lu.
  const empreinteLue = empreinte(texte);
  // Case facultative « page sur le site dès la signature » : proposée seulement si l'interrupteur est allumé.
  const departementsPageProvisoire = (await interrupteurEquipeActif(
    CLES_EQUIPE.accordProvisoireSignature,
  ))
    ? departementsProposes()
    : undefined;

  return (
    <Coquille titre={titre} styleB={espaceV10Pour(dossier.id)}>
      <DossierEnLigne
        {...(signature ? { nouveau: signature } : {})}
        {...(departementsPageProvisoire ? { departementsPageProvisoire } : {})}
        dossier={publicDossier}
        etapeInitiale={etapeInitiale}
        contrat={
          choix.gabarit ? (
            <ContratLisible texte={texte} tableauxAuClavier />
          ) : (
            <ContratLisible texte={texte} />
          )
        }
        empreinteLue={empreinteLue}
        {...(choix.gabarit ? { versionContrat: choix.version } : {})}
        versionAffichee={choix.version}
        urlPdf={`/apporteur/dossier/${dossier.id}/${jeton}/contrat`}
      />
    </Coquille>
  );
}
