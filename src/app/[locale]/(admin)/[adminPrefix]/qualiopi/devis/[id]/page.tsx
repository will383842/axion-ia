/**
 * Admin — Qualiopi · Détail d&apos;un devis (T19 Cluster E4a).
 *
 * Affiche :
 *   - Fiche de statut (numéro, client, montant, financement, validité, mention TVA).
 *   - Lignes du devis.
 *   - `DevisLifecycleButtons` (envoyer / accepter / refuser selon statut).
 *
 * Server Component — auth + redirect, force-dynamic, noindex.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";

import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { BadgeEmailDevis } from "@/components/admin/qualiopi/BadgeEmailDevis";
import { AdminButton } from "@/components/admin/ui/AdminButton";
import { peutCorrigerBrouillonClassique } from "@/server/qualiopi/devis/brouillon-classique-modifiable";
import { DevisLifecycleButtons } from "@/components/admin/qualiopi/DevisLifecycleButtons";
import { DevisDelaiClient } from "@/components/admin/qualiopi/DevisDelaiClient";
import {
  bornesDelaiClient,
  delaisClientActifs,
  peutDemanderDelai,
} from "@/server/qualiopi/devis/delai-client";
import { ChoixClientSigne } from "@/components/admin/qualiopi/ChoixClientSigne";
import { offreDevisV1 } from "@/server/qualiopi/devis/offre-devis";
import { choixImprimable } from "@/server/qualiopi/devis/choix-exemplaire";
import { DevisContresignature } from "@/components/admin/qualiopi/DevisContresignature";
import {
  compterPlansAttendus,
  evaluerPlansManquants,
} from "@/server/qualiopi/devis/proposer-plans";
import { RelancerAcceptationDevis } from "@/components/admin/qualiopi/RelancerAcceptationDevis";
import {
  contresignerPieceAction,
  relancerAcceptationDevisAction,
} from "@/server/actions/qualiopi/piece-signature";
import { etatConfirmationCommande } from "@/server/qualiopi/devis/confirmation-commande";
import { signatureClientDuDevis } from "@/server/qualiopi/devis/signature-client-du-devis";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { DevisSuiviLivraison } from "@/components/admin/qualiopi/DevisSuiviLivraison";
import { peutDemarrerLivraison, peutMarquerLivre } from "@/server/qualiopi/devis/suivi-livraison";
import { EncaisserRapideButton } from "@/components/admin/qualiopi/EncaisserRapideButton";
import { etapePaiementDevis, LIBELLE_ETAPE_PAIEMENT } from "@/server/qualiopi/devis/etape-paiement";
import { libelleFacture } from "@/server/qualiopi/devis/etape-paiement-serveur";
import { resteDuNetCents } from "@/server/qualiopi/crm/clients";
import { formulesActives } from "@/server/qualiopi/devis/interrupteur-formules";
import {
  OffreDevisInvalideError,
  formulesDuDevis,
} from "@/server/qualiopi/documents/donnees-pdf-devis";
import { getQualiopiConfig } from "@/server/qualiopi/config/site-settings";
import { regimeTvaDepuisConfig } from "@/server/qualiopi/legal/tva";
import {
  LIBELLE_MONTANT_AU_CHOIX,
  ResumeFormulesDevis,
} from "@/components/admin/qualiopi/ResumeFormulesDevis";
import { lirePalierSuivant, totalHtLignesDevis } from "@/server/qualiopi/devis/palier-suivant";
import { FacturerDevisButtons } from "@/components/admin/qualiopi/FacturerDevisButtons";
import { getDevis } from "@/server/qualiopi/crm/devis";
import { bandeauEtatFonds } from "@/server/qualiopi/financements/etat-fonds-opco";
import { etatFondsDuClient } from "@/server/qualiopi/financements/etat-fonds-opco-lecture";
import { BandeauEtatFonds } from "@/components/admin/qualiopi/BandeauEtatFonds";
import { isQualiopiCertificationObtenue } from "@/server/qualiopi/config/flag";
import { avertissementEstimationAdmin } from "@/server/qualiopi/financements/estimation-certification";
import { getClient } from "@/server/qualiopi/crm/clients";
import { libelleReglementDevis } from "@/server/qualiopi/devis/libelles-reglement";
import { prisma } from "@/lib/prisma";
import { lireCanalEmission } from "@/server/qualiopi/devis/canal-emission";
import { peutEngager } from "@/server/auth/habilitations";
import { peutOuvrirPiecePdf } from "@/server/qualiopi/documents/acces-piece";
import { LOT_DEVIS_ASSISTANT } from "@/server/qualiopi/devis/interrupteur-assistant";
import { estActifPour, lireInterrupteurQualiopi } from "@/server/qualiopi/socle/interrupteurs";
import { emailDevisEnAttente } from "@/server/qualiopi/devis/email-devis-en-attente";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";
import { ValiditeBrouillon } from "@/components/admin/qualiopi/ValiditeBrouillon";
import {
  formatDateParis,
  validiteBrouillonModifiable,
  devisAEstimationTiersFigee,
} from "@/components/admin/qualiopi/devis-validite";
import { SiretEtablissementDevis } from "@/components/admin/qualiopi/SiretEtablissementDevis";
import { lireSiretsDevis } from "@/features/apporteurs-reseau/etablissement-presentation";
import {
  aideAdresseDevis,
  etatHorodatageDevis,
  urlPdfDevisEmis,
} from "@/server/qualiopi/devis/console-chaine-devis";
import {
  lireDateValiditeImprimee,
  validiteProlongeeDepuisPdf,
} from "@/server/qualiopi/documents/signature/devis-signature-queries";
import { lireHorodatagesDeSignatures } from "@/server/qualiopi/documents/signature/lire-horodatages";
import { PastilleHorodatage } from "@/components/admin/qualiopi/PastilleHorodatage";
import { RelanceDevisDepuisLaPage } from "@/components/admin/qualiopi/RelanceDevisDepuisLaPage";
import { lireMessageDeRetour } from "@/features/dossier-client/message-de-retour";
import { verserScanDevisSigneAction } from "@/server/actions/qualiopi/devis-scan-papier";
import {
  DevisScanPapierEntree,
  peutVerserScanPapier,
  libelleSignaturePapier,
} from "@/components/admin/qualiopi/DevisScanPapierEntree";
import { peutSignerPourOrganisme } from "@/server/qualiopi/documents/signature/garde-engagement";

export const dynamic = "force-dynamic";

/** Lot A4 — libellés de l'origine de l'estimation OPCO. */
const ORIGINE_ESTIMATION_LABELS = {
  bareme: "barème OPCO relevé",
  reglage_par_defaut: "réglages par défaut (aucun barème)",
  hors_fonds_legaux: "hors fonds légaux (50 salariés ou plus)",
} as const;
// B6b-1 : avant la certification, le titre n'emploie pas le mot « Qualiopi ».
export function generateMetadata(): Metadata {
  return {
    title: isQualiopiCertificationObtenue()
      ? "Qualiopi — Devis | Axion-IA Admin"
      : "Devis | Axion-IA Admin",
    robots: { index: false, follow: false },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers & libellés
// ─────────────────────────────────────────────────────────────────────────────

const STATUT_TONES: Record<string, "neutral" | "info" | "success" | "warning"> = {
  brouillon: "neutral",
  envoye: "warning",
  accepte: "success",
  refuse: "neutral",
  expire: "neutral",
  transforme_convention: "info",
};

const STATUT_LABELS: Record<string, string> = {
  brouillon: "Brouillon",
  envoye: "Envoyé",
  accepte: "Accepté",
  refuse: "Refusé",
  expire: "Expiré",
  transforme_convention: "Transformé en convention",
};

function maintenanceFacultativeDe(offre: unknown): boolean {
  const o = offreDevisV1.safeParse(offre);
  return o.success && o.data.achat?.maintenance.regle === "facultative";
}

function formatEur(cents: number): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

const formatDate = formatDateParis;

// ─────────────────────────────────────────────────────────────────────────────
// Types des lignes JSON
// ─────────────────────────────────────────────────────────────────────────────

interface DevisLigne {
  designation: string;
  quantite: number;
  prixUnitaireHtCents: number;
  offreTierId?: string;
  offreCode?: string;
}

/**
 * Référence d'offre lisible d'une ligne, quelle que soit sa génération.
 *
 * Deux formes coexistent en base et aucune migration ne les réconciliera : les
 * lignes émises avant ce correctif rangeaient un CODE (AXI-DEV-2026-002 porte
 * `"offreTierId": "AXI-OFF-201"`) OU un vrai tierId selon l'offre, parce que le
 * <select> émettait `tierId ?? code`. Les devis déjà émis sont des pièces
 * immuables : on lit les deux formes, on n'en réécrit aucune.
 */
function refOffre(ligne: DevisLigne): string | null {
  if (ligne.offreCode !== undefined && ligne.offreCode !== "") return ligne.offreCode;
  if (ligne.offreTierId !== undefined && ligne.offreTierId !== "") return ligne.offreTierId;
  return null;
}

function parseLignes(raw: unknown): DevisLigne[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (l): l is DevisLigne =>
      typeof l === "object" &&
      l !== null &&
      typeof (l as Record<string, unknown>).designation === "string",
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string; id: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export default async function QualiopiDevisDetailPage({ params, searchParams }: PageProps) {
  const { locale, adminPrefix, id } = await params;
  const sp = (await searchParams) ?? {};
  // Résultat scellé de « Préparer une relance » (un message forgé ne s'affiche pas).
  const messageRelance = lireMessageDeRetour(sp, "message");
  const erreurRelance = lireMessageDeRetour(sp, "erreur");
  const acces = await gardePage("consultation", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }

  const devis = await getDevis(id);
  if (!devis) notFound();

  // B6b-1 : lu une fois, côté serveur ; sans certification, aucun mot de tiers payeur.
  const certifie = isQualiopiCertificationObtenue();

  const client = await getClient(devis.clientId);
  // Lot OPCO A5 : suspension de la branche ou date limite de dépôt de l'OPCO.
  const bandeauFonds =
    certifie && client ? bandeauEtatFonds(await etatFondsDuClient(client)) : null;

  // Sous-lot 8G — même règle que celle appliquée au PDF, lue au même endroit :
  // deux calculs du même régime finiraient par diverger, et l'écran affirmerait
  // le contraire de la pièce.
  const avertissementEstimation = avertissementEstimationAdmin(devis.financementSuggere, certifie);

  // Factures déjà émises sur ce devis (hors avoirs/annulées) — alimente le
  // bloc « Facturer ce devis » (acompte / solde avec déduction).
  const facturesLiees = await prisma.factureFormation.findMany({
    where: { devisId: devis.id, statut: { not: "annulee" }, avoirDeId: null },
    select: {
      id: true,
      numero: true,
      montantHtCents: true,
      montantTtcCents: true,
      statut: true,
      lignes: true,
      payments: { select: { status: true, amountCents: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const dejaFactureHtCents = facturesLiees.reduce((acc, f) => acc + f.montantHtCents, 0);

  // Étape de paiement (CGV 6.5) : l'intervention ne démarre qu'après le virement d'acompte.
  const facturesPaiement = facturesLiees.map((f) => ({
    libelle: libelleFacture(f.lignes),
    statut: String(f.statut),
  }));
  const etapePaiement = etapePaiementDevis({}, facturesPaiement);
  const factureAcompteAttendue = facturesLiees.find(
    (f) =>
      etapePaiementDevis({}, [{ libelle: libelleFacture(f.lignes), statut: String(f.statut) }]) ===
      "acompte_attendu",
  );

  // Devis à formules : palier d'échéancier suivant (pré-remplit le bloc de facturation).
  // Inerte interrupteur éteint ou sans offre/formule retenue : le bloc reste celui d'avant.
  const totalLignesHtCents = totalHtLignesDevis(devis.lignes);
  const lecturePalier =
    devis.offre !== null &&
    devis.formuleRetenue !== null &&
    totalLignesHtCents !== null &&
    (await formulesActives(undefined, { clientId: devis.clientId }))
      ? lirePalierSuivant({
          offre: devis.offre,
          formuleRetenue: devis.formuleRetenue,
          totalHtCents: totalLignesHtCents,
          nbFacturesEmises: facturesLiees.length,
        })
      : null;

  // Devis à formules accepté dont AUCUN plan récurrent n'a été proposé (la proposition a échoué
  // après le COMMIT) : alerte persistante lue en base, la reprise repropose (idempotente).
  const devisAFormulesAccepte =
    devis.offreSha256 !== null &&
    devis.formuleRetenue !== null &&
    (devis.statut === "accepte" || devis.statut === "transforme_convention") &&
    (await formulesActives(undefined, { clientId: devis.clientId }));
  // 🔴 « Aucun plan en base » ne suffit PAS : une formule « achat » sans maintenance donne
  // normalement ZÉRO plan. Règle pure et testée : `evaluerPlansManquants`. `null` attendu = les
  // plans ne peuvent pas être calculés : message DISTINCT, jamais silencieux.
  const etatPlans = devisAFormulesAccepte
    ? evaluerPlansManquants(
        await compterPlansAttendus(devis.id),
        await prisma.planRecurrent.count({ where: { devisId: devis.id } }),
      )
    : "aucun";
  const plansAReproposer = etatPlans === "manquants";
  const plansImpossibles = etatPlans === "impossibles";

  // ── État RÉEL de la signature, lu du registre de preuve ──
  //
  // 🔴 Source de vérité = les lignes `document_signatures`, jamais le statut
  // dérivé porté par la pièce. Afficher le second sans le premier reproduirait
  // le défaut que ce chantier retire partout : une case « signé » sans
  // signataire, sans horodatage et sans empreinte.
  const signatures =
    devis.documentGenereId !== null
      ? await prisma.documentSignature.findMany({
          where: { documentGenereId: devis.documentGenereId, revokedAt: null },
          select: {
            id: true,
            partie: true,
            signataireNom: true,
            signataireQualite: true,
            signeAt: true,
            selfHash: true,
            methode: true,
            // Choix scellé (sceau V4) : lu en lecture seule pour l'affichage.
            hashVersion: true,
            choixOffre: true,
            choixOffreSha256: true,
            // Pièce annulée : ses signatures ne comptent pas (même règle que les gardes serveur).
            documentGenere: { select: { annuleeAt: true } },
          },
          // ⚠️ Même tri que la chaîne (`createdAt`, puis `id`) : trier sur
          // `signeAt` afficherait un ordre qui peut différer de celui du
          // chaînage, et donnerait à lire une séquence qui n'est pas la vraie.
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        })
      : [];
  // Horodatage : lecture SEULE, une requête pour toutes les signatures de la pièce.
  const etatHorodatage = etatHorodatageDevis(
    await lireHorodatagesDeSignatures(signatures.map((s) => s.id)).catch(() => null),
  );
  // Canal d'émission : en cas d'erreur de lecture, on garde l'affichage d'avant.
  const canal = await lireCanalEmission(prisma, devis).catch(() => "inconnu" as const);
  const remisEnMainPropre = canal === "main_propre";
  // même règle que les routes documents/[id], devis/[id]/apercu, pieces/[id]/exemplaire-signe
  const peutOuvrirPdf = peutOuvrirPiecePdf(acces.role);
  const urlPdfEmis = urlPdfDevisEmis(devis);
  // UN SEUL calcul, partagé par le bloc « Signature électronique » et le bloc « Actions » :
  // signature non révoquée ET pièce non annulée (`signatureClientDuDevis`, comme les gardes serveur).
  const { clientASigne, organismeASigne } = signatureClientDuDevis({
    documentGenere: {
      annuleeAt: signatures[0]?.documentGenere.annuleeAt ?? null,
      signatures,
    },
  });
  const signeParClient = clientASigne && !organismeASigne;
  const signatureClientPapier = signatures.some(
    (s) => s.partie === "client" && s.methode === "papier_scanne",
  );
  // Version suivante émise (non brouillon) : la prolongation n'est plus proposée sur celle-ci.
  const successeurEmis =
    (await prisma.devis.findFirst({
      where: { replacesDevisId: devis.id, statut: { not: "brouillon" } },
      select: { id: true },
    })) !== null;
  const pieceDuDevis =
    (devis.statut === "envoye" || devis.statut === "expire") &&
    devis.documentGenereId !== null &&
    !clientASigne
      ? await prisma.devis.findUnique({
          where: { id: devis.id },
          select: { documentGenere: { select: { annuleeAt: true, type: true } } },
        })
      : null;
  const pieceType = pieceDuDevis?.documentGenere?.type ?? null;
  const pieceAnnulee = pieceDuDevis?.documentGenere?.annuleeAt != null;
  // Même règle que l'action serveur : le signataire est celui de la fiche client.
  const signataireNomFiche = (client?.contactNom ?? client?.raisonSociale ?? "").trim();
  const peutVoirScan = peutSignerPourOrganisme(acces.role);
  // Devis CLASSIQUE seulement : pour un devis à formules, `acceptDevisAction` refuse l'acceptation
  // manuelle et la reprise est le bloc « relancer l'acceptation » (`repriseParRelance`).
  const signeDesDeuxParties =
    clientASigne &&
    organismeASigne &&
    (devis.statut === "envoye" || (devis.statut === "expire" && !successeurEmis)) &&
    devis.offreSha256 === null;
  const repriseParRelance =
    clientASigne && organismeASigne && devis.statut === "envoye" && devis.offreSha256 !== null;
  // « Le client demande un délai » : devis envoyé, valide, non signé, avec droit d'écriture. La
  // lecture du délai en cours est « ouverte en cas d'erreur » (aucun délai : on montre comme avant).
  const maintenantDelai = new Date();
  const delaiProposable = peutDemanderDelai({
    statut: devis.statut,
    clientASigne,
    signeParClient,
    signeDesDeuxParties,
    repriseParRelance,
    peutEcrire: acces.peutEcrire,
    dateValidite: devis.dateValidite,
    maintenant: maintenantDelai,
  });
  const finDelaiClient = delaiProposable
    ? ((
        await delaisClientActifs(prisma, maintenantDelai, [devis.id]).catch(
          () => new Map<string, Date>(),
        )
      ).get(devis.id) ?? null)
    : null;
  const bornesDelai = delaiProposable
    ? bornesDelaiClient(maintenantDelai, devis.dateValidite)
    : null;
  // X3 — devis CLASSIQUE (sans offre ni empreinte) signé des deux parties (pièce non annulée),
  // accepté : l'état de la confirmation de commande se lit en base, donc l'information qui suit
  // survit au rafraîchissement. « aucune » : reprise proposée (idempotente) ; « a_valider » : ligne
  // d'information persistante ; « autre » (approuvée, envoyée, refusée, journal) : rien.
  const classiqueSigneDesDeuxParties =
    devis.documentGenereId !== null &&
    devis.offre == null &&
    devis.offreSha256 === null &&
    clientASigne &&
    organismeASigne &&
    (devis.statut === "accepte" || devis.statut === "transforme_convention");
  const etatConfirmation = classiqueSigneDesDeuxParties
    ? await etatConfirmationCommande(devis.id)
    : null;
  const confirmationClassiqueAPreparer = etatConfirmation === "aucune";
  const confirmationClassiquePreparee = etatConfirmation === "a_valider";
  const identiteOrganisme = await getOrganismeIdentite();

  const emailEnAttente =
    devis.statut === "brouillon" && (await emailDevisEnAttente(prisma, devis.id));
  // Badge d'affichage (lecture seule) : un ancien devis « envoyé » peut aussi avoir une ligne en
  // attente. `emailEnAttente` ci-dessus garde son sens (brouillon seulement) pour les gardes.
  const emailEnAttentePourBadge =
    devis.statut === "envoye"
      ? await emailDevisEnAttente(prisma, devis.id).catch(() => false)
      : emailEnAttente;
  const devisBase = `/${locale}/${adminPrefix}/qualiopi/devis`;
  // Édition d'un brouillon à formules : lien proposé seulement interrupteur allumé.
  const peutModifierFormules =
    devis.statut === "brouillon" &&
    devis.offreSha256 !== null &&
    (await formulesActives(undefined, { clientId: devis.clientId }));
  // Brouillon CLASSIQUE : « Modifier le brouillon » mène à /corriger (REPLI D7).
  const estClassique = devis.offre === null && devis.offreSha256 === null;
  const peutCorrigerClassique = peutCorrigerBrouillonClassique(devis);
  // E19-2 : un brouillon qui a un brouillon d'assistant lié se rouvre dans l'assistant (même règle
  // que `new/page.tsx` : allumé, ou « essai » sur une fiche d'essai). Lecture seule.
  let rouvrirDansAssistant = false;
  if (devis.statut === "brouillon" && peutCorrigerClassique) {
    const etatAssistant = await lireInterrupteurQualiopi(LOT_DEVIS_ASSISTANT);
    if (etatAssistant !== "eteint") {
      const lie = await prisma.devisAssistantBrouillon.findUnique({
        where: { devisId: devis.id },
        select: { id: true },
      });
      if (lie) {
        const ficheEssai =
          etatAssistant === "essai"
            ? (await prisma.client.findFirst({
                where: { id: devis.clientId, testInterne: { isNot: null } },
                select: { id: true },
              })) !== null
            : false;
        rouvrirDansAssistant = estActifPour(etatAssistant, { estTestInterne: ficheEssai });
      }
    }
  }
  const lignes = parseLignes(devis.lignes);
  // Devis à formules, interrupteur allumé et aucune formule retenue : le montant se détermine au
  // choix du client — on résume les formules au lieu d'afficher 0,00 € et « Aucune ligne ».
  let resumeFormules: ReturnType<typeof formulesDuDevis>;
  if (devis.offre !== null && devis.formuleRetenue === null) {
    try {
      resumeFormules = formulesDuDevis(
        devis.offre,
        await formulesActives(undefined, { clientId: devis.clientId }),
        regimeTvaDepuisConfig(await getQualiopiConfig("regime_tva")),
      );
    } catch (err) {
      if (!(err instanceof OffreDevisInvalideError)) throw err;
      resumeFormules = undefined; // offre illisible : la fiche garde son affichage d'avant
    }
  }

  const aideAdresse = aideAdresseDevis({
    classique: estClassique,
    adresse: client?.contactEmail ?? null,
    statut: devis.statut,
  });

  const isExpired =
    (devis.statut === "brouillon" || devis.statut === "envoye") && devis.dateValidite < new Date();
  // Affichage du bloc « Validité » : le statut `expire` porte aussi la mention « (expiré) ».
  const validiteAfficheeExpiree = isExpired || devis.statut === "expire";
  // Date imprimée sur le PDF scellé (chaîne brute de la photo) : si elle diffère de la date en
  // cours, la validité a été prolongée après l'envoi. Lecture seule ; absente = rien d'affiché.
  // Affichage seulement : une lecture en échec ne doit jamais empêcher d'ouvrir la fiche.
  const dateImprimeeSurPdf = await (async () => {
    if (devis.documentGenereId === null) return null;
    try {
      const piece = await prisma.devis.findUnique({
        where: { id: devis.id },
        select: { documentGenere: { select: { metadata: true } } },
      });
      return lireDateValiditeImprimee(piece?.documentGenere?.metadata);
    } catch {
      return null;
    }
  })();
  const validiteProlongee = validiteProlongeeDepuisPdf(dateImprimeeSurPdf, devis.dateValidite);

  const infoLabelCls =
    "text-[length:var(--text-admin-xs)] tracking-wide text-[color:var(--color-admin-fg-muted)] uppercase";
  const infoValueCls =
    "mt-0.5 text-[length:var(--text-admin-sm)] font-medium text-[color:var(--color-admin-fg)]";
  const sectionHeadCls =
    "text-[length:var(--text-admin-base)] font-semibold text-[color:var(--color-admin-fg)] mb-[var(--space-admin-3)]";
  const cellCls = "px-[var(--space-admin-4)] py-[var(--space-admin-3)] align-top";
  const headCls =
    "px-[var(--space-admin-4)] py-[var(--space-admin-3)] text-left text-[length:var(--text-admin-xs)] font-semibold uppercase tracking-wide text-[color:var(--color-admin-fg-muted)]";

  const etatScan = {
    statut: devis.statut,
    offre: devis.offre,
    offreSha256: devis.offreSha256,
    documentGenereId: devis.documentGenereId,
    pieceType,
    pieceAnnulee,
    clientASigne,
    successeurEmis,
  };
  const signaturesElectroniques = signatures.filter((s) => s.methode !== "papier_scanne");
  const signaturesPapier = signatures.filter((s) => s.methode === "papier_scanne");
  // Date écrite par le client, recopiée au versement : lue dans le journal (transcription, le scan
  // fait foi). Au mieux : une lecture en échec n'empêche pas d'afficher la fiche.
  const datesEcritesParSignature = new Map<string, string>();
  if (signaturesPapier.length > 0) {
    const journal = await prisma.activityLog
      .findMany({
        where: {
          action: "qualiopi.devis.scan_papier_verse",
          targetType: "DocumentSignature",
          targetId: { in: signaturesPapier.map((s) => s.id) },
        },
        select: { targetId: true, changes: true },
        orderBy: { createdAt: "desc" },
      })
      .catch(() => []);
    for (const l of journal) {
      const c = l.changes as { dateEcriteParClient?: unknown } | null;
      const iso = c?.dateEcriteParClient;
      if (
        l.targetId !== null &&
        typeof iso === "string" &&
        !datesEcritesParSignature.has(l.targetId)
      ) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
        if (m) datesEcritesParSignature.set(l.targetId, `${m[3]}/${m[2]}/${m[1]}`);
      }
    }
  }
  // Pour un devis expiré, `isExpired` est faux : la validité dépassée se lit sur la date elle-même.
  const validiteDepasseeScan =
    (devis.statut === "envoye" || devis.statut === "expire") && devis.dateValidite < new Date();
  const ligneSignature = (s: (typeof signatures)[number]) => (
    <li
      key={s.id}
      className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-4)]"
    >
      <p className={infoLabelCls}>
        {s.partie === "client" ? "Accord du client" : "Contresignature de l'organisme"}
      </p>
      <p className={infoValueCls}>
        {s.signataireNom}
        {s.signataireQualite !== null ? ` — ${s.signataireQualite}` : ""}
      </p>
      <p className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
        {s.methode === "papier_scanne"
          ? libelleSignaturePapier(s.signeAt, identiteOrganisme.raisonSociale)
          : `Signé le ${s.signeAt.toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}`}
        {s.methode === "confirmation_accessible"
          ? " — confirmation nominative, sans tracé manuscrit"
          : ""}
      </p>
      {s.methode === "papier_scanne" && datesEcritesParSignature.has(s.id) && (
        <p className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
          {`Date écrite par le client : ${datesEcritesParSignature.get(s.id)} (recopiée au versement).`}
        </p>
      )}
      {s.methode === "papier_scanne" && s.partie === "client" && peutVoirScan && (
        <a
          href={`/api/qualiopi/devis/${devis.id}/scan-signe`}
          className="inline-flex min-h-[var(--target-admin-min-mobile)] items-center text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-accent)] underline underline-offset-4"
        >
          Ouvrir le scan versé (PDF)
        </a>
      )}
      {s.partie === "client" && devis.offre !== null && devis.offreSha256 !== null ? (
        <ChoixClientSigne
          resultat={choixImprimable(
            { offre: devis.offre, offreSha256: devis.offreSha256, numero: devis.numero },
            {
              hashVersion: s.hashVersion,
              choixOffre: s.choixOffre,
              choixOffreSha256: s.choixOffreSha256,
            },
          )}
          maintenanceFacultativeProposee={maintenanceFacultativeDe(devis.offre)}
        />
      ) : null}
      {/* L'empreinte EN ENTIER : une empreinte tronquée ne se
            vérifie pas, et une preuve invérifiable n'en est pas une. */}
      <p className="mt-[var(--space-admin-1)] text-[length:var(--text-admin-xs)] break-all text-[color:var(--color-admin-fg-muted)]">
        <code>{s.selfHash}</code>
      </p>
    </li>
  );

  return (
    <AdminPageShell width="wide">
      {/* Fil d&apos;Ariane */}
      <div className="mb-[var(--space-admin-4)] flex flex-wrap items-center gap-[var(--space-admin-4)]">
        {client ? (
          <Link
            href={`/${locale}/${adminPrefix}/qualiopi/clients/${client.id}`}
            className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-accent)] underline-offset-2 hover:underline"
          >
            ← {client.raisonSociale}
          </Link>
        ) : null}
        <Link
          href={devisBase}
          className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-accent)] underline-offset-2 hover:underline"
        >
          ← Devis
        </Link>
      </div>

      <AdminPageHeader
        title={`Devis ${devis.numero}`}
        description={client ? client.raisonSociale : "Client inconnu"}
        meta={
          <span className="inline-flex flex-wrap items-center gap-[var(--space-admin-2)]">
            <AdminBadge tone={STATUT_TONES[devis.statut] ?? "neutral"} dot>
              {STATUT_LABELS[devis.statut] ?? devis.statut}
            </AdminBadge>
            <BadgeEmailDevis
              statut={devis.statut}
              enAttente={emailEnAttentePourBadge}
              href={`/${locale}/${adminPrefix}/qualiopi/emails`}
            />
          </span>
        }
        actions={
          <>
            {devis.statut === "brouillon" && peutOuvrirPdf ? (
              <AdminButton
                variant="secondary"
                href={`/api/qualiopi/devis/${devis.id}/apercu`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Voir l&apos;aperçu PDF
              </AdminButton>
            ) : null}
            {urlPdfEmis !== null && peutOuvrirPdf ? (
              <AdminButton
                variant="secondary"
                href={urlPdfEmis}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ouvrir le devis (PDF)
              </AdminButton>
            ) : null}
            {peutModifierFormules ? (
              <AdminButton variant="secondary" href={`${devisBase}/${devis.id}/modifier`}>
                Modifier le brouillon
              </AdminButton>
            ) : null}
            {peutCorrigerClassique ? (
              <AdminButton
                variant="secondary"
                href={
                  rouvrirDansAssistant
                    ? `${devisBase}/new?devis=${devis.id}`
                    : `${devisBase}/${devis.id}/corriger`
                }
              >
                Modifier le brouillon
              </AdminButton>
            ) : null}
          </>
        }
      />

      {certifie ? <BandeauEtatFonds bandeau={bandeauFonds} /> : null}

      {/* Contrat d'apporteur 2.6 : l'établissement qui commande (attribution par SIRET). */}
      <section className="mb-[var(--space-admin-6)]">
        <SiretEtablissementDevis
          devisId={devis.id}
          siret={(await lireSiretsDevis([devis.id])).get(devis.id) ?? null}
        />
      </section>

      {/* ── Fiche de statut ─────────────────────────────────────────────── */}
      <section className="mb-[var(--space-admin-8)]">
        <h2 className={sectionHeadCls}>Informations</h2>
        <div className="grid grid-cols-2 gap-[var(--space-admin-4)] rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)] sm:grid-cols-4">
          {/* Statut */}
          <div>
            <p className={infoLabelCls}>Statut</p>
            <p
              className={
                devis.statut === "accepte"
                  ? `${infoValueCls} text-[color:var(--color-admin-success)]`
                  : devis.statut === "refuse" || devis.statut === "expire"
                    ? `${infoValueCls} text-[color:var(--color-admin-fg-muted)]`
                    : devis.statut === "envoye"
                      ? `${infoValueCls} text-[color:var(--color-admin-warning)]`
                      : infoValueCls
              }
            >
              {STATUT_LABELS[devis.statut] ?? devis.statut}
            </p>
            {(devis.statut === "envoye" || devis.statut === "expire") && signeParClient && (
              <p
                data-testid="mention-signe-par-client"
                className="mt-1 text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]"
              >
                {`Signé par le client${signatureClientPapier ? " sur papier" : ""}, à contresigner`}
              </p>
            )}
            {signeDesDeuxParties && (
              <p
                data-testid="mention-signe-des-deux-parties"
                className="mt-1 text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]"
              >
                Signé des deux parties, acceptation à finir
              </p>
            )}
          </div>

          {/* Montant HT */}
          <div>
            <p className={infoLabelCls}>Montant HT</p>
            <p className={infoValueCls}>
              {resumeFormules !== undefined ? (
                LIBELLE_MONTANT_AU_CHOIX
              ) : (
                <span className="tabular-nums">{formatEur(devis.montantTotalHtCents)}</span>
              )}
            </p>
          </div>

          {/* Financement */}
          <div>
            <p className={infoLabelCls}>{certifie ? "Financement suggéré" : "Mode de règlement"}</p>
            <p className={infoValueCls}>
              {devis.financementSuggere ? (
                libelleReglementDevis(devis.financementSuggere, certifie, "fiche")
              ) : (
                <span className="text-[color:var(--color-admin-fg-muted)]">—</span>
              )}
            </p>
          </div>

          {/* Validité */}
          <div>
            <p className={infoLabelCls}>Validité</p>
            <p
              className={
                validiteAfficheeExpiree
                  ? `${infoValueCls} text-[color:var(--color-admin-warning)]`
                  : infoValueCls
              }
            >
              {formatDate(devis.dateValidite)}
              {validiteAfficheeExpiree && (
                <span className="ml-[var(--space-admin-1)] text-[length:var(--text-admin-xs)]">
                  (expiré)
                </span>
              )}
            </p>
            {validiteProlongee && (
              <p
                data-testid="validite-prolongee"
                className="mt-0.5 text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]"
              >
                Prolongée (le PDF indique le {dateImprimeeSurPdf}).
              </p>
            )}
            {validiteBrouillonModifiable(devis) ? (
              <div className="mt-[var(--space-admin-3)]">
                <ValiditeBrouillon
                  devisId={devis.id}
                  statut={devis.statut}
                  dateValidite={devis.dateValidite.toISOString()}
                  majLe={devis.updatedAt.toISOString()}
                />
              </div>
            ) : null}
          </div>

          {/* OPCO estimé */}
          {devis.montantOpcoEstimeCents != null && (
            <div>
              <p className={infoLabelCls}>
                {certifie
                  ? "Prise en charge OPCO estimée"
                  : "Montant estimé réglé par un tiers (interne, non imprimé)"}
              </p>
              <p className={infoValueCls}>
                <span className="tabular-nums">{formatEur(devis.montantOpcoEstimeCents)}</span>
              </p>
              {/* 🔴 Sous-lot 8G — le chiffre reste VISIBLE ici : c'est un
                  écran interne, et l'effacer ferait croire que le chiffrage
                  n'a pas été fait. Ce qui doit être dit, c'est qu'il ne
                  s'imprime PAS sur la pièce remise au client, et pourquoi.
                  Un bouton absent sans explication produit un appel
                  téléphonique ; un chiffre affiché sans son régime produit
                  une promesse orale, ce qui est pire. */}
              {avertissementEstimation !== null && (
                <p className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-warning)]">
                  {certifie
                    ? avertissementEstimation
                    : "Estimation enregistrée, non imprimée sur le devis (interne)."}
                </p>
              )}
              {/* Lot A4 — d'où vient le chiffre (barème relevé ou non). */}
              {devis.opcoEstimationOrigine != null && (
                <p className="mt-[var(--space-admin-1)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                  Origine :{" "}
                  {certifie
                    ? ORIGINE_ESTIMATION_LABELS[devis.opcoEstimationOrigine]
                    : devis.opcoEstimationOrigine === "bareme"
                      ? "barème relevé"
                      : "estimation indicative"}
                </p>
              )}
              {devis.opcoEstimationAvertissement && (
                <p className="mt-[var(--space-admin-1)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-warning)]">
                  {certifie
                    ? devis.opcoEstimationAvertissement
                    : "Note d'estimation enregistrée (non affichée avant certification)"}
                </p>
              )}
            </div>
          )}

          {/* Reste à charge */}
          {devis.resteAChargeCents != null && (
            <div>
              <p className={infoLabelCls}>
                {certifie
                  ? "Reste à charge"
                  : "Part estimée restant au client (interne, non imprimée)"}
              </p>
              <p className={infoValueCls}>
                <span className="tabular-nums">{formatEur(devis.resteAChargeCents)}</span>
              </p>
            </div>
          )}

          {/* Envoyé le */}
          {devis.sentAt != null && (
            <div>
              <p className={infoLabelCls}>
                {remisEnMainPropre
                  ? "Remis en main propre le"
                  : canal === "email"
                    ? "Envoyé par e-mail le"
                    : "Envoyé le"}
              </p>
              <p className={infoValueCls}>{formatDate(devis.sentAt)}</p>
            </div>
          )}

          {/* Accepté / refusé le */}
          {devis.acceptedAt != null && (
            <div>
              <p className={infoLabelCls}>Accepté le</p>
              <p className={`${infoValueCls} text-[color:var(--color-admin-success)]`}>
                {formatDate(devis.acceptedAt)}
              </p>
            </div>
          )}
          {devis.declinedAt != null && (
            <div>
              <p className={infoLabelCls}>Refusé le</p>
              <p className={`${infoValueCls} text-[color:var(--color-admin-fg-muted)]`}>
                {formatDate(devis.declinedAt)}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* ── Mention TVA ─────────────────────────────────────────────────── */}
      <section className="mb-[var(--space-admin-8)]">
        <h2 className={sectionHeadCls}>Mention TVA</h2>
        <p className="rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)] p-[var(--space-admin-4)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
          {/*
            F25 — un devis sans mention n'est pas un devis sans régime : c'est
            le régime « assujetti », qui n'appelle aucune mention d'exonération.
            Laisser l'encart vide se lirait comme une donnée manquante, et
            pousserait à « corriger » en ajoutant une exonération non détenue.
          */}
          {devis.mentionTva !== null && devis.mentionTva !== ""
            ? devis.mentionTva
            : "Assujetti à la TVA au taux standard — aucune mention d'exonération applicable."}
        </p>
      </section>

      {/* ── Lignes ──────────────────────────────────────────────────────── */}
      <section className="mb-[var(--space-admin-8)]">
        <h2 className={sectionHeadCls}>Lignes</h2>
        {lignes.length === 0 && resumeFormules !== undefined ? (
          <ResumeFormulesDevis vue={resumeFormules} />
        ) : lignes.length === 0 ? (
          <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
            Aucune ligne.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)]">
            <table className="w-full border-collapse bg-[color:var(--color-admin-paper)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]">
              <thead className="border-b border-[color:var(--color-admin-border)]">
                <tr>
                  <th className={headCls}>Désignation</th>
                  <th className={`${headCls} text-right`}>Qté</th>
                  <th className={`${headCls} text-right`}>PU HT</th>
                  <th className={`${headCls} text-right`}>Total HT</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((ligne, idx) => (
                  <tr
                    key={idx}
                    className="border-b border-[color:var(--color-admin-border)] last:border-0"
                  >
                    <td className={cellCls}>
                      {ligne.designation}
                      {/* Le garde porte sur les DEUX formes, pas seulement le texte
                          affiché : le laisser sur `offreTierId` seul ferait DISPARAÎTRE
                          la référence d'offre pour tout le catalogue V2 dès que les
                          nouvelles lignes cessent de renseigner ce champ. */}
                      {refOffre(ligne) !== null && (
                        <div className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                          Offre : {refOffre(ligne)}
                        </div>
                      )}
                    </td>
                    <td className={`${cellCls} text-right tabular-nums`}>{ligne.quantite}</td>
                    <td className={`${cellCls} text-right tabular-nums`}>
                      {formatEur(ligne.prixUnitaireHtCents)}
                    </td>
                    <td className={`${cellCls} text-right font-medium tabular-nums`}>
                      {formatEur(Math.round(ligne.quantite * ligne.prixUnitaireHtCents))}
                    </td>
                  </tr>
                ))}
                {/* Ligne de total */}
                <tr className="border-t-2 border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)]">
                  <td colSpan={3} className={`${cellCls} font-semibold`}>
                    Total HT
                  </td>
                  <td className={`${cellCls} text-right font-semibold tabular-nums`}>
                    {formatEur(devis.montantTotalHtCents)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── Signature électronique ───────────────────────────────────────── */}
      {/*
        Cette section affichait l'ancienne soumission DocuSeal (n'émet plus rien
        depuis le 30/07/2026) et un champ « copier le lien du client ». La bascule du 2026-07-30 vers le canal maison la rend
        sans objet, et c'est un GAIN de sûreté : on ne stocke que le HASH du
        jeton, si bien que la console ne détient plus le lien personnel du
        client. Le composant `DevisSignatureLinkCopy` disait lui-même pourquoi ce
        lien était dangereux à exposer — « un admin qui l'ouvre peut signer à sa
        place, et l'audit trail enregistrerait l'IP d'Axion-IA sous la signature
        du client ». Le problème n'est plus atténué, il est supprimé.

        On affiche désormais les signatures RÉELLEMENT apposées, lues du registre
        de preuve, avec de quoi les vérifier.
      */}
      <section className="mb-[var(--space-admin-8)]">
        <h2 className={sectionHeadCls}>Signature électronique</h2>

        {signaturesElectroniques.length > 0 ? <PastilleHorodatage etat={etatHorodatage} /> : null}

        {/* Signatures RÉELLEMENT apposées, avec ce dont elles sont faites. */}
        {signaturesElectroniques.length > 0 && (
          <ul className="mb-[var(--space-admin-4)] space-y-[var(--space-admin-3)]">
            {signaturesElectroniques.map((s) => ligneSignature(s))}
          </ul>
        )}

        {/* L'organisme CONCLUT — il contresigne ce que le client a accepté.
            Le bouton n'apparaît donc qu'une fois le client signataire : c'est la
            même règle que celle que l'action refuse côté serveur, et l'écran ne
            doit pas proposer ce que le serveur refusera. */}
        {devis.documentGenereId !== null && clientASigne && !organismeASigne && (
          <DevisContresignature
            documentGenereId={devis.documentGenereId}
            organismeNom={identiteOrganisme.raisonSociale}
            contresignerAction={contresignerPieceAction}
          />
        )}

        {/* Signé des deux parties : deux alertes DISTINCTES, persistantes (lues en base) + reprise.
            « acceptation non enregistrée » (aucune formule retenue) ≠ « plans non proposés ». */}
        {devis.documentGenereId !== null &&
          clientASigne &&
          organismeASigne &&
          devis.offreSha256 !== null &&
          (devis.formuleRetenue === null &&
          (devis.statut === "envoye" || devis.statut === "expire") ? (
            <RelancerAcceptationDevis
              cas="acceptation"
              documentGenereId={devis.documentGenereId}
              relancerAction={relancerAcceptationDevisAction}
            />
          ) : plansAReproposer ? (
            <RelancerAcceptationDevis
              cas="plans"
              documentGenereId={devis.documentGenereId}
              relancerAction={relancerAcceptationDevisAction}
            />
          ) : null)}

        {confirmationClassiqueAPreparer && devis.documentGenereId !== null && (
          <RelancerAcceptationDevis
            cas="confirmation-classique"
            documentGenereId={devis.documentGenereId}
            relancerAction={relancerAcceptationDevisAction}
          />
        )}

        {confirmationClassiquePreparee && (
          <p
            role="status"
            className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]"
          >
            La confirmation de commande est préparée : elle attend votre validation dans les{" "}
            <Link href={`/${locale}/${adminPrefix}/qualiopi/emails`} className="admin-link">
              e-mails à valider
            </Link>
            .
          </p>
        )}

        {plansImpossibles && (
          <p
            role="alert"
            className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-soft)]"
          >
            Plans récurrents impossibles à proposer, à vérifier : la formule retenue n&apos;a pas pu
            être transformée en plan (offre ou choix illisible, ou règle de facturation non
            décidée). Créez le plan à la main si nécessaire.
          </p>
        )}

        {clientASigne && organismeASigne && (
          <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-soft)]">
            Devis intégralement signé. La chaîne de preuve est vérifiable dans{" "}
            {certifie ? "Qualiopi › " : ""}Mode auditeur › Signatures.
          </p>
        )}

        {/* L'exemplaire signé — sans lui, la preuve n'existait QU'en base.
            Le PDF remis au client et vu par l'auditeur continuait d'afficher des
            cadres vides, alors que la signature était enregistrée et chaînée.

            ⚠️ Rendu à la volée : ce n'est PAS la pièce du registre, dont
            l'empreinte est scellée et ne doit jamais être réécrite. */}
        {signaturesElectroniques.length > 0 && peutOuvrirPdf && (
          <p className="mt-[var(--space-admin-4)]">
            <a
              href={`/api/qualiopi/pieces/${devis.documentGenereId}/exemplaire-signe`}
              className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-accent)] underline underline-offset-4"
            >
              Ouvrir l&apos;exemplaire signé (PDF)
            </a>
            <span className="block text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
              Le devis avec les signatures apposées. La pièce d&apos;origine, scellée, reste
              inchangée.
            </span>
          </p>
        )}

        {/* ⚠️ L'alerte reste restreinte au statut « envoyé » : sur un brouillon
            aucun lien n'existe encore, et sur un devis accepté / refusé / expiré
            / transformé il n'y a plus rien à signer — l'afficher serait un faux
            positif permanent. */}
        {devis.statut === "envoye" &&
        !clientASigne &&
        remisEnMainPropre &&
        devis.documentGenereId !== null ? (
          <p
            role="status"
            data-testid="info-remis-main-propre"
            className="rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)] p-[var(--space-admin-4)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-soft)]"
          >
            Devis remis en main propre le {devis.sentAt != null ? formatDate(devis.sentAt) : "—"} :
            aucun e-mail n&apos;est parti et aucun lien de signature en ligne n&apos;existe. Une
            fois le devis papier signé, cliquez sur « Marquer accepté ». Pour l&apos;envoyer par
            e-mail, utilisez « Corriger et renvoyer » (nouvelle version).
          </p>
        ) : devis.statut === "envoye" && !clientASigne ? (
          <p
            role="alert"
            className="rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)] p-[var(--space-admin-4)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-warning)]"
          >
            {devis.documentGenereId === null
              ? "Aucune pièce n'a été générée pour ce devis : le client ne peut pas signer en ligne. Réviser le devis pour le réémettre."
              : "Le client n'a pas encore signé. Le lien de signature lui a été envoyé avec le devis ; renvoyer l'email émet un nouveau lien et invalide l'ancien IMMÉDIATEMENT, avant même la validation de l'e-mail en corbeille : si l'e-mail est refusé ou supprimé, le client n'a plus de lien valable (il faudra alors renvoyer à nouveau)."}
          </p>
        ) : null}
      </section>

      {/* ── Devis signé sur papier ───────────────────────────────────────── */}
      {/* Une signature manuscrite sur papier n'est pas une signature électronique :
          elle a sa propre section, jamais sous le titre « Signature électronique ». */}
      {signaturesPapier.length > 0 || peutVerserScanPapier(etatScan, acces.role) ? (
        <section data-testid="section-devis-papier" className="mb-[var(--space-admin-8)]">
          <h2 className={sectionHeadCls}>Devis signé sur papier</h2>
          {signaturesPapier.length > 0 && (
            <ul className="mb-[var(--space-admin-4)] space-y-[var(--space-admin-3)]">
              {signaturesPapier.map((s) => ligneSignature(s))}
            </ul>
          )}
          <DevisScanPapierEntree
            etat={etatScan}
            role={acces.role}
            devisId={devis.id}
            signataireNom={signataireNomFiche}
            organismeNom={identiteOrganisme.raisonSociale}
            validiteDepassee={validiteDepasseeScan ? formatDate(devis.dateValidite) : null}
            verserAction={verserScanDevisSigneAction}
          />
        </section>
      ) : null}

      {/* ── Actions de cycle de vie ──────────────────────────────────────── */}
      <section className="mb-[var(--space-admin-8)]">
        <h2 className={sectionHeadCls}>Actions</h2>
        <DevisLifecycleButtons
          devisId={devis.id}
          statut={devis.statut}
          estClassique={estClassique}
          numero={devis.numero}
          montantHtLabel={formatEur(devis.montantTotalHtCents)}
          destinataire={client?.contactEmail ?? null}
          clientASigne={clientASigne}
          emailEnAttente={emailEnAttente}
          emailsHref={`/${locale}/${adminPrefix}/qualiopi/emails`}
          signeParClient={signeParClient}
          signeDesDeuxParties={signeDesDeuxParties}
          repriseParRelance={repriseParRelance}
          remisEnMainPropre={remisEnMainPropre}
          peutConclure={peutEngager(acces.role, "conclure_devis")}
          peutEcrire={acces.peutEcrire}
          dateValiditeIso={devis.dateValidite.toISOString()}
          successeurEmis={successeurEmis}
          estimationTiersFigee={devisAEstimationTiersFigee(devis)}
        />
        {delaiProposable ? (
          <div className="mt-[var(--space-admin-3)]">
            <DevisDelaiClient
              devisId={devis.id}
              numero={devis.numero}
              delaiJusquAuLisible={
                finDelaiClient
                  ? new Intl.DateTimeFormat("fr-FR", {
                      timeZone: "Europe/Paris",
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                    }).format(finDelaiClient)
                  : null
              }
              bornes={bornesDelai}
            />
          </div>
        ) : null}
        {aideAdresse !== null ? (
          <p
            role="note"
            className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-soft)]"
          >
            {aideAdresse.texte}{" "}
            {aideAdresse.lienFiche && client ? (
              <Link
                href={`/${locale}/${adminPrefix}/qualiopi/clients/${client.id}`}
                className="admin-link"
              >
                Ouvrir la fiche du client
              </Link>
            ) : null}
          </p>
        ) : null}
        {devis.statut === "envoye" &&
        !clientASigne &&
        client &&
        acces.peutEcrire &&
        !remisEnMainPropre ? (
          <RelanceDevisDepuisLaPage
            clientId={client.id}
            devisId={devis.id}
            emailsHref={`/${locale}/${adminPrefix}/qualiopi/emails`}
            message={messageRelance}
            erreur={erreurRelance}
          />
        ) : null}
        <DevisSuiviLivraison
          devisId={devis.id}
          peutDemarrer={peutDemarrerLivraison({ ...devis, etapePaiement })}
          peutLivrer={peutMarquerLivre(devis)}
          demarrageBloqueMotif={
            devis.statut === "accepte" &&
            !devis.livraisonDebutAt &&
            !peutDemarrerLivraison({ ...devis, etapePaiement })
              ? "En attente du virement d'acompte"
              : null
          }
          peutDemanderAvis={
            acces.peutEcrire &&
            (devis.statut === "accepte" || devis.statut === "transforme_convention")
          }
        />
        {devis.livraisonDebutAt && (
          <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-soft)]">
            Livraison démarrée le{" "}
            {devis.livraisonDebutAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}
            {devis.livreAt
              ? ` · livré le ${devis.livreAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}`
              : ""}
            .
          </p>
        )}
      </section>

      {/* ── Facturation (acompte / solde) — devis accepté uniquement ─────── */}
      {(devis.statut === "accepte" || devis.statut === "transforme_convention") && (
        <section>
          <h2 className={sectionHeadCls}>Facturer ce devis</h2>
          {facturesLiees.length > 0 && (
            <ul className="mb-[var(--space-admin-3)] space-y-1 text-[length:var(--text-admin-sm)]">
              {facturesLiees.map((f) => (
                <li key={f.numero}>
                  {f.numero} — <span className="tabular-nums">{formatEur(f.montantHtCents)}</span>{" "}
                  HT · {f.statut === "payee" ? "payée" : "en attente"}
                </li>
              ))}
            </ul>
          )}
          <p className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-sm)]">
            Paiement : <strong>{LIBELLE_ETAPE_PAIEMENT[etapePaiement]}</strong>
          </p>
          {etapePaiement === "acompte_attendu" && factureAcompteAttendue && acces.peutEcrire && (
            <div className="mb-[var(--space-admin-3)]">
              <EncaisserRapideButton
                factureId={factureAcompteAttendue.id}
                resteDuCents={resteDuNetCents({
                  statut: factureAcompteAttendue.statut,
                  avoirDeId: null,
                  montantHtCents: factureAcompteAttendue.montantHtCents,
                  montantTtcCents: factureAcompteAttendue.montantTtcCents,
                  avoirs: [],
                  payments: factureAcompteAttendue.payments,
                })}
                libelleBouton="Virement de l'acompte reçu"
              />
            </div>
          )}
          <FacturerDevisButtons
            devisId={devis.id}
            dejaFactureHtCents={dejaFactureHtCents}
            totalDevisHtCents={devis.montantTotalHtCents}
            {...(lecturePalier?.ok === true && lecturePalier.palier !== null
              ? { palierSuivant: lecturePalier.palier }
              : {})}
            {...(lecturePalier?.ok === false ? { palierIndisponible: lecturePalier.motif } : {})}
          />
        </section>
      )}
    </AdminPageShell>
  );
}
