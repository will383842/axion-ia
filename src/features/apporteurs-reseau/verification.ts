/**
 * Réseau d'apporteurs (démarrage manuel) — la VÉRIFICATION d'un dossier signé, par Williams.
 *
 * Décision du 2026-10-05 :
 * - chaque pièce est jugée « conforme » ou « à retransmettre » avec un motif ; la pièce
 *   est GARDÉE après le verdict (décision du 2026-12-03) : seule la purge RGPD l'efface ;
 * - trois issues :
 *   · oui : contresignature, puis envoi du contrat signé des deux parties ;
 *   · à compléter : e-mail prérempli avec les pièces à retransmettre et la note ;
 *   · non, définitif : e-mail courtois, lien révoqué.
 * - le contrat n'est conclu qu'à la contresignature (contrat v2, « Formation du contrat »).
 *
 * La contresignature reconstruit le texte signé à partir des valeurs enregistrées à la
 * signature et refuse si son empreinte diffère : la Société signe EXACTEMENT ce que
 * l'apporteur a signé.
 */

import { departDepuisDossier } from "./depart-six-mois";
import { libelleStatutApporteur } from "./mots-reseau";
import { consoleV10Active } from "./design-v10/interrupteur-console-v10";
import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import { deleteFromR2, getObjectBufferR2, isR2Configured, uploadToR2 } from "@/lib/r2-storage";

import { empreinte, rendreContratPdf, texteDuContrat, type ValeursContrat } from "./contrat-pdf";
import { noterDocumentsRemis } from "./annexes-versions";
import { cleFicheDuDossier } from "./avenant/fiche-du-dossier";
import { annexesDeLEnvoiDuLien, bilanDesPieces, piecesDuContratSigne } from "./documents-joints";
import { lireChallengeDuMois } from "./challenge-donnees";
import { lireDossier } from "./donnees";
import { sortirCandidatDeLaCorbeille } from "./sortir-candidat-corbeille";
import { rattacherPresentation } from "./presentation-lien";
import { alerterContresignature } from "./alerte-telegram";
import { apercu } from "./apercu-envoi";
import { piecesApercuContresignature, piecesApercuRenvoiContrat } from "./pieces-apercu";
import { alerterContratAltere, empreinteConforme } from "./integrite-contrat";
import { libelleIssueEnvoi } from "./libelle-issue-envoi";
import {
  avecTexteLibre,
  envoyer,
  type EnvoiApporteur,
  type GabaritApporteur,
  type ResultatEnvoi,
} from "./envois";
import { auDixPourEmail } from "./echeance-contrat";
import { urlDossier } from "./jeton";
import { signalerErreurReseau } from "./signaler";
import { programmerInvitationPageApresContresignature } from "./page-equipe-invitation";
import { creerPageProvisoire, journaliserNonCreation } from "./page-provisoire";
import { demanderAvisApresContresignature } from "@/server/reviews/a-la-contresignature";
import { type ResultatRegistre } from "./annuaire";
import { lireRegistreUneFois } from "./registre-une-fois";
import { verdictNomRegistre } from "./nom-registre";
import {
  etatPieceKbis,
  LIBELLE_CASE_KBIS,
  libelleMotifKbis,
  verdictRegistreKbis,
  type EtatPieceKbis,
  type VerdictKbis,
} from "./regles-kbis";
import {
  CLE_KBIS_DEMANDE_AT,
  CLE_REGISTRE_INDISPONIBLE,
  CLE_REGISTRE_RAISON,
  kbisExige,
  piecesARenvoyer,
  sansRibMauvaisNom,
  type RaisonRegistre,
} from "./signature-regles";
import {
  jugerAdmission,
  LIBELLE_PIECE,
  messagePiecesManquantes,
  messagePiecesNonConformes,
  PIECES_OBLIGATOIRES,
  MOTIFS_A_RETRANSMETTRE,
  piecesObligatoiresManquantes,
  sirenValide,
  type TypePiece,
} from "./regles";
import {
  CONSEIL_JUSTIFICATIF,
  libelleRegistrePasAJour,
  NOM_A_CONFIRMER_SANS_REGISTRE,
  preuveRecenteDe,
  type PreuveImmatriculation,
} from "./preuve-immatriculation";
import { retraitDe } from "./retrait";
import { messageControle } from "@/server/securite/fichiers-a-controler";
import { verifierFichier } from "@/server/securite/reprise-fichiers-a-controler";
import { assurerCodeCarte } from "./carte-code";
import { invitationAutoActive } from "./page-equipe-invitation";
import { CLAUSE_PAGE_EQUIPE_EN_VIGUEUR } from "./page-equipe-regles";

const dossierUrlSi = (url: string | null): { dossierUrl?: string } =>
  url ? { dossierUrl: url } : {};

/**
 * E-mail « contrat signé » : la règle par rendez-vous n'est annoncée que si elle s'applique
 * vraiment à cet apporteur (`regleDe` : contrat 2.8 ET drapeau APPORTEURS_VALIDATION_RDV allumé).
 * Absent : le gabarit garde l'ancien texte (tolère la fenêtre app/worker dans les deux sens).
 */
// `regleAttribution` (donnees.ts) est calculée sans `reservationSuffit` : elle vaut « rendez_vous » ou null,
// jamais « reservation » ; l'e-mail annonce donc la même règle à un apporteur 2.8 et à un apporteur 2.11.
const regleRendezVousSi = (regle: string | null | undefined): { regleRendezVous?: true } =>
  regle === "rendez_vous" ? { regleRendezVous: true } : {};

export type Decision = "contresigner" | "a_completer" | "refuser";

const SIGNATAIRE_SOCIETE = "Williams Jullin";

/** « 5 octobre 2026 à 14 h 02 », heure de Paris. */
export function dateHeureParis(d: Date): string {
  const jour = d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
  const heure = d
    .toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })
    .replace(":", " h ");
  return `${jour} à ${heure}`;
}

// ── Pièces ───────────────────────────────────────────────────────────────

export async function jugerPiece(
  pieceId: string,
  verdict: "conforme" | "a_retransmettre",
  motif: string | null,
): Promise<
  { ok: true; signe?: boolean; envoi?: ResultatEnvoi | undefined } | { ok: false; message: string }
> {
  const p = await prisma.pieceApporteur.findUnique({
    where: { id: pieceId },
    select: { id: true, type: true, purgeeAt: true, apporteurId: true },
  });
  if (!p) return { ok: false, message: "Pièce introuvable." };
  // La photo n'est pas une pièce du dossier : elle ne se juge jamais.
  if (p.type === "photo") return { ok: false, message: "Une photo ne se vérifie pas." };
  if (verdict === "a_retransmettre" && !MOTIFS_A_RETRANSMETTRE.some((m) => m.valeur === motif)) {
    return { ok: false, message: "Choisissez un motif." };
  }
  // ARGENT : « Conforme » ouvre la contresignature et les commissions. Jamais sur un fichier
  // sans verdict « sain » de l'antivirus.
  if (verdict === "conforme") {
    const controle = await verifierFichier("PieceApporteur", p.id);
    if (controle !== "ok") {
      return { ok: false, message: messageControle(controle) };
    }
  }
  const maintenant = new Date();
  const data = {
    statut: verdict,
    motif: verdict === "a_retransmettre" ? motif : null,
    verifieeAt: maintenant,
  };
  // Vrai seulement si CE jugement fait passer une pièce courante à « à retransmettre » : un double clic,
  // un motif corrigé, une pièce déjà remplacée ou purgée n'annoncent rien une seconde fois.
  let changeVersARetransmettre = false;
  await prisma.$transaction(
    async (tx) => {
      if (verdict === "a_retransmettre") {
        const { count } = await tx.pieceApporteur.updateMany({
          where: {
            id: pieceId,
            statut: { not: "a_retransmettre" },
            remplaceeAt: null,
            purgeeAt: null,
          },
          data,
        });
        changeVersARetransmettre = count === 1;
        // Déjà « à retransmettre » (motif corrigé) : on met le verdict à jour, sans nouvel e-mail.
        if (!changeVersARetransmettre) {
          await tx.pieceApporteur.updateMany({
            where: { id: pieceId, statut: "a_retransmettre", remplaceeAt: null, purgeeAt: null },
            data,
          });
        }
        return;
      }
      await tx.pieceApporteur.update({ where: { id: pieceId }, data });
    },
    { timeout: 15_000 },
  );
  if (changeVersARetransmettre && motif) {
    const r = await prevenirPieceRefuseeApresSignature(
      p.apporteurId,
      p.id,
      p.type as TypePiece,
      motif,
    );
    if (r.signe) return { ok: true, signe: true, envoi: r.envoi };
  } else if (verdict === "a_retransmettre" && p.apporteurId) {
    // Déjà refusée : rien ne repart ; on dit seulement si le dossier est signé.
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: p.apporteurId },
      select: { statut: true },
    });
    if (a?.statut === "signe") return { ok: true, signe: true };
  }
  return { ok: true };
}

/**
 * Pièce refusée APRÈS la signature (dossier contresigné) : l'apporteur reçoit le motif et le lien de
 * dépôt. Avant la contresignature, la demande part par « Demander les pièces » (un seul e-mail groupé),
 * donc rien ici. Même gabarit que cette demande, avec une introduction qui ne parle pas de contresigner.
 * Un apporteur retiré ne reçoit rien (`envoyer` l'arrête). Le jugement est déjà écrit : une panne d'envoi
 * ne l'annule pas. Une clé par pièce : un nouveau dépôt crée une nouvelle ligne (nouvelle clé), donc un second refus repart.
 */
async function prevenirPieceRefuseeApresSignature(
  apporteurId: string | null | undefined,
  pieceId: string,
  type: TypePiece,
  motif: string,
): Promise<{ signe: boolean; envoi?: ResultatEnvoi }> {
  if (!apporteurId) return { signe: false };
  let signe = false;
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { statut: true, versionLien: true, prenom: true, email: true },
    });
    if (!a || a.statut !== "signe") return { signe: false };
    signe = true;
    const email = decryptPii(a.email);
    if (!email) return { signe, envoi: "indisponible" };
    const ligne = `${LIBELLE_PIECE[type]} : ${
      MOTIFS_A_RETRANSMETTRE.find((m) => m.valeur === motif)?.libelle ?? "à remplacer"
    }`;
    const envoi = await envoyer({
      gabarit: GABARIT_PIECES,
      destinataire: email,
      entityType: "ApporteurReseau",
      entityId: apporteurId,
      jobId: `apporteur-piece-refusee-${pieceId}`,
      payload: {
        contactName: decryptPii(a.prenom) ?? "",
        piecesARenvoyer: [ligne],
        piecesARetransmettre: [ligne],
        gabaritRepli: GABARIT_REPLI_PIECES,
        dossierUrl: urlDossier(apporteurId, a.versionLien) ?? "",
        ...(type === "rib" ? { compteBancaire: true } : {}),
        preview: "Une pièce de votre dossier est à remplacer : déposez la nouvelle version.",
        texteLibre:
          type === "rib"
            ? "Nous avons examiné votre RIB : il ne peut pas être retenu en l'état.\n\nLe bouton ci-dessous ouvre votre espace : mettez à jour « Mon compte bancaire », sans rien resigner."
            : "Nous avons examiné une pièce de votre dossier : elle ne peut pas être retenue en l'état. Voici ce qu'il faut remplacer.\n\nLe bouton ci-dessous ouvre votre espace : déposez simplement la nouvelle pièce, sans rien resigner.",
      },
    });
    return { signe, envoi };
  } catch (err) {
    signalerErreurReseau("pièce refusée après la signature : e-mail non parti", err);
    return { signe, envoi: "indisponible" };
  }
}

/** « RIB : illisible » pour chaque pièce courante à retransmettre. */
export async function piecesARetransmettre(apporteurId: string): Promise<string[]> {
  const pieces = await prisma.pieceApporteur.findMany({
    where: { apporteurId, remplaceeAt: null, statut: "a_retransmettre" },
    select: { type: true, motif: true },
  });
  // Filtrée après la requête (la valeur « photo » n'est pas envoyée à une base pas encore migrée).
  return pieces
    .filter((p) => p.type !== "photo")
    .map((p) => {
      const motif =
        MOTIFS_A_RETRANSMETTRE.find((m) => m.valeur === p.motif)?.libelle ?? "à remplacer";
      return `${LIBELLE_PIECE[p.type as TypePiece]} : ${motif}`;
    });
}

// ── Décisions ────────────────────────────────────────────────────────────

interface SignatureLue {
  /** Version du contrat signé ; « 2 » pour les signatures d'avant son enregistrement. */
  version: string;
  nomTape: string;
  signeAt: string;
  ipHash: string | null;
  navigateur: string | null;
  acceptations: string[];
  declarations: string[];
  texteSha256: string;
  valeurs: ValeursContrat;
  /** Texte exact signé, archivé à la signature (absent des anciens dossiers). */
  texte: string | null;
}

function lireSignature(json: unknown): SignatureLue | null {
  if (!json || typeof json !== "object") return null;
  const j = json as Record<string, unknown>;
  const v = j.valeurs as Record<string, unknown> | undefined;
  const chaine = (x: unknown) => (typeof x === "string" ? x : null);
  if (!v || !chaine(j.nomTape) || !chaine(j.signeAt) || !chaine(j.texteSha256)) return null;
  const valeurs: ValeursContrat = {
    identite: chaine(v.identite) ?? "",
    statutJuridique: chaine(v.statutJuridique) ?? "",
    siren: chaine(v.siren) ?? "",
    siege: chaine(v.siege) ?? "",
    qualite: chaine(v.qualite) ?? "",
    grilleDate: chaine(v.grilleDate) ?? "",
  };
  const liste = (x: unknown) =>
    Array.isArray(x) ? x.filter((y): y is string => typeof y === "string") : [];
  return {
    version: chaine(j.version) ?? "2",
    nomTape: j.nomTape as string,
    signeAt: j.signeAt as string,
    ipHash: chaine(j.ipHash),
    navigateur: chaine(j.navigateur),
    acceptations: liste(j.acceptations),
    declarations: liste(j.declarations),
    texteSha256: j.texteSha256 as string,
    valeurs,
    texte: typeof j.texte === "string" && j.texte.length > 0 ? j.texte : null,
  };
}

/**
 * La preuve d'immatriculation récente de l'apporteur (décision de Will, 04/12) : sa pièce
 * « immatriculation » courante, jugée « Conforme » par un humain il y a 90 jours au plus.
 * Toute erreur de lecture rend `null` : sans preuve, le refus du registre s'applique.
 */
export async function preuveImmatriculationRecente(
  apporteurId: string,
): Promise<PreuveImmatriculation | null> {
  try {
    const pieces = await prisma.pieceApporteur.findMany({
      where: {
        apporteurId,
        type: "immatriculation",
        statut: "conforme",
        remplaceeAt: null,
        purgeeAt: null,
        verifieeAt: { not: null },
      },
      select: { id: true, type: true, statut: true, verifieeAt: true },
    });
    return preuveRecenteDe(pieces, new Date());
  } catch (err) {
    signalerErreurReseau("contresignature : lecture du justificatif d'immatriculation", err);
    return null;
  }
}

/** Durée d'une réservation de contresignature : au-delà, un nouveau clic la reprend. */
const RESERVATION_CONTRESIGNATURE_MS = 10 * 60 * 1000;

/**
 * Ordre de Will (07/10) : aucun contrat contresigné sans SIREN valide et ACTIF au registre
 * (travail dissimulé, vigilance, solidarité financière, autofacture). Revérifié au moment de
 * contresigner ; registre muet, entreprise cessée ou introuvable → refus, sans contournement :
 * il suffit de recliquer quand le registre répond. Rend le message pour Williams, ou `null`.
 */
export async function sirenAContresigner(
  siren: string | null,
  siret: string | null = null,
): Promise<string | null> {
  return (await controleRegistre(siren, siret)).blocage;
}

/**
 * Le contrôle ci-dessus, avec la réponse du registre (relue pour comparer le nom, 10/10) et le
 * verdict Kbis (lot 39) : registre muet → seule une contresignature SUR Kbis conforme + case
 * cochée passe, jamais devant une société cessée, un SIREN invalide ou d'Axion, un NAF exclu.
 */
async function controleRegistre(
  siren: string | null,
  siret: string | null,
  kbis: { etat: EtatPieceKbis; verifie: boolean; demandeLe?: Date | null; exige?: boolean } = {
    etat: "aucune",
    verifie: false,
  },
  lirePreuve?: () => Promise<PreuveImmatriculation | null>,
): Promise<{
  blocage: string | null;
  registre: ResultatRegistre | null;
  verdict: VerdictKbis;
  raison: RaisonRegistre | null;
  preuve?: PreuveImmatriculation;
}> {
  const base = {
    siren,
    siret,
    kbis: kbis.etat,
    kbisVerifie: kbis.verifie,
    demandeLe: kbis.demandeLe,
    kbisExige: kbis.exige === true,
  };
  // SIREN absent, invalide ou d'Axion : refus sans appel réseau.
  const avant = verdictRegistreKbis({ ...base, registre: null });
  if (!siren || !sirenValide(siren) || siren === IDENTITE_LEGALE.siren)
    return { blocage: avant.blocage, registre: null, verdict: avant, raison: null };
  // Avec un SIRET (plusieurs activités) : c'est l'ÉTABLISSEMENT qui doit être actif.
  const r = await lireRegistreUneFois(siren, siret);
  const verdict = verdictRegistreKbis({ ...base, registre: r });
  // Refus « registre muet » historiques (aucun Kbis exigé jusqu'ici) : message d'origine si le
  // dossier n'a aucun Kbis en jeu ; sinon le motif Kbis.
  const raison: RaisonRegistre | null =
    !r.ok && (r.raison === "introuvable" || r.raison === "indisponible") ? r.raison : null;
  // Registre introuvable, indisponible ou entreprise cessée/fermée : un justificatif
  // d'immatriculation récent, jugé Conforme, tient lieu de registre (décision de Will, 04/12).
  // Un refus d'admission (étranger, NAF exclu) reste bloquant ; SIREN absent/invalide/Axion
  // sont déjà refusés plus haut.
  const registreSansReponse = !r.ok && (r.raison === "introuvable" || r.raison === "indisponible");
  const cesse = r.ok && !r.entreprise.active;
  if (lirePreuve && (registreSansReponse || cesse)) {
    if (cesse && r.ok && !jugerAdmission({ ...r.entreprise, active: true }).ok)
      return { blocage: verdict.blocage, registre: r, verdict, raison };
    const preuve = await lirePreuve();
    if (preuve) {
      return {
        blocage: null,
        registre: null,
        verdict: {
          blocage: null,
          leverMarqueur: false,
          registreMuet: false,
          // La pièce n'est pas liée au SIREN : la case Kbis (même SIREN, dénomination, activité,
          // < 3 mois, signataire) reste exigée, comme sur le chemin Kbis.
          motifKbis: kbis.verifie ? null : ("case_a_cocher" as const),
          surKbis: false,
        },
        raison,
        preuve,
      };
    }
    if (verdict.blocage && (cesse || (!r.ok && r.raison === "introuvable")))
      return {
        blocage: verdict.blocage + CONSEIL_JUSTIFICATIF,
        registre: r.ok ? r : null,
        verdict,
        raison,
      };
  }
  return { blocage: verdict.blocage, registre: r.ok ? r : null, verdict, raison };
}

/** Message de refus quand l'écart de nom n'a pas été confirmé (case non cochée). */
export const NOM_A_CONFIRMER =
  "Le nom du contrat ne correspond à personne dans le registre : cochez « J'ai vérifié : cette personne a bien le droit d'engager cette entreprise » avant de contresigner.";

/** L'e-mail que la décision fera partir, prêt pour l'aperçu puis l'envoi. */
export async function preparerDecision(
  apporteurId: string,
  decision: Decision,
  note: string | null,
  texte?: string,
  confirmation: { kbisVerifie?: boolean } = {},
): Promise<
  | {
      ok: true;
      envoi: EnvoiApporteur;
      /** Contresignature : le nom du contrat ne correspond à personne au registre (10/10). */
      alerteNom?: string;
      /** Contresignature : registre muet et Kbis conforme, la case n'est pas (encore) cochée. */
      kbisACocher?: string;
      /** Contresignature autorisée SUR Kbis (registre muet) : raison du registre, pour la trace. */
      surKbis?: RaisonRegistre | "inconnue";
      /** Registre redevenu OK : le marqueur « registre muet » et sa raison sont à retirer. */
      marqueurALever?: true;
      /** Contresignature sur le justificatif d'immatriculation récent (registre pas à jour). */
      preuve?: PreuveImmatriculation;
    }
  | { ok: false; message: string }
> {
  const d = await lireDossier(apporteurId);
  if (!d) return { ok: false, message: "Apporteur introuvable." };
  if (d.statut !== "a_verifier")
    return { ok: false, message: "Ce dossier n'attend pas de vérification." };
  const base = { destinataire: d.email, entityType: "ApporteurReseau" as const, entityId: d.id };
  const mot = note?.trim() || null;
  if (decision === "contresigner") {
    // Pièce OBLIGATOIRE absente (décision du 04/12/2026) : refus AVANT tout appel réseau et toute
    // écriture. Seule la liste `PIECES_OBLIGATOIRES` décide ; l'interface ne fait que l'afficher.
    const manque = messagePiecesManquantes(
      piecesObligatoiresManquantes(d.pieces, PIECES_OBLIGATOIRES),
    );
    if (manque) return { ok: false, message: manque };
    // Déposée n'est pas conforme : on nomme les pièces à marquer, avant le registre. Le justificatif
    // d'immatriculation garde ses motifs propres (contrôle du registre, puis contrôle final).
    const nonConformes = () =>
      d.pieces.filter((p) => p.statut !== "conforme" && p.type !== "rc_pro");
    const aMarquer = (liste: ReturnType<typeof nonConformes>) =>
      messagePiecesNonConformes(liste.map((p) => p.type as TypePiece));
    const avantRegistre = aMarquer(nonConformes().filter((p) => p.type !== "immatriculation"));
    if (avantRegistre) return { ok: false, message: avantRegistre };
    const { blocage, registre, verdict, raison, preuve } = await controleRegistre(
      d.siren,
      d.siret ?? null,
      {
        etat: etatPieceKbis(d.pieces),
        verifie: confirmation.kbisVerifie === true,
        exige: kbisExige(d.declarations),
      },
      () => preuveImmatriculationRecente(apporteurId),
    );
    // La case seule ne bloque pas l'aperçu : elle se coche dans l'aperçu, puis le serveur revérifie.
    const caseACocher = verdict.motifKbis === "case_a_cocher";
    if (blocage && !caseACocher) return { ok: false, message: blocage };
    // Le nom appartient-il à l'entreprise ? Une ALERTE, jamais un blocage (décision de Will, 10/10).
    const nom = verdictNomRegistre({ prenom: d.prenom, nom: d.nom }, registre);
    // Registre absent : aucune comparaison de nom possible, la case est exigée (comme NOM_A_CONFIRMER).
    const alerteSansRegistre = preuve ? NOM_A_CONFIRMER_SANS_REGISTRE : null;
    const apresRegistre = aMarquer(nonConformes());
    if (apresRegistre) return { ok: false, message: apresRegistre };
    const gabarit: GabaritApporteur = "apporteur-contrat-signe";
    return {
      ok: true,
      ...(preuve ? { preuve } : {}),
      ...(alerteSansRegistre
        ? { alerteNom: alerteSansRegistre }
        : nom.niveau === "alerte"
          ? { alerteNom: nom.message }
          : {}),
      ...(caseACocher ? { kbisACocher: LIBELLE_CASE_KBIS } : {}),
      ...(verdict.surKbis ? { surKbis: raison ?? ("inconnue" as const) } : {}),
      ...(verdict.leverMarqueur && kbisExige(d.declarations)
        ? { marqueurALever: true as const }
        : {}),
      envoi: {
        ...base,
        gabarit,
        // Le lien du dossier porte le formulaire « Déclarer une entreprise » (bouton de l'e-mail).
        payload: avecTexteLibre(
          {
            contactName: d.prenom,
            ...dossierUrlSi(urlDossier(d.id, d.versionLien)),
            ...regleRendezVousSi(d.regleAttribution),
            departSixMois: departDepuisDossier(d),
            ...(await auDixPourEmail(d.id)),
            // Un seul chemin : plus d'invitation au questionnaire, une phrase vers l'espace (drapeau allumé seulement).
            ...(CLAUSE_PAGE_EQUIPE_EN_VIGUEUR && !(await invitationAutoActive())
              ? { pageEquipeProposee: true }
              : {}),
          },
          texte,
        ),
      },
    };
  }
  if (decision === "a_completer") {
    const pieces = await piecesARetransmettre(apporteurId);
    if (pieces.length === 0 && !mot) {
      return {
        ok: false,
        message: "Indiquez ce qui manque : une pièce à retransmettre ou une note.",
      };
    }
    const nouvelleVersion = d.versionLien;
    return {
      ok: true,
      envoi: {
        ...base,
        gabarit: "apporteur-dossier-a-completer",
        payload: avecTexteLibre(
          {
            contactName: d.prenom,
            piecesARetransmettre: pieces,
            ...(mot ? { motPersonnel: mot } : {}),
            dossierUrl: urlDossier(d.id, nouvelleVersion) ?? "",
          },
          texte,
        ),
      },
    };
  }
  return {
    ok: true,
    envoi: {
      ...base,
      gabarit: "apporteur-dossier-refuse",
      payload: avecTexteLibre(
        { contactName: d.prenom, ...(mot ? { motPersonnel: mot } : {}) },
        texte,
      ),
    },
  };
}

export async function apercuDecision(
  apporteurId: string,
  decision: Decision,
  note: string | null,
  texte?: string,
  confirmation: { kbisVerifie?: boolean } = {},
) {
  const prep = await preparerDecision(apporteurId, decision, note, texte, confirmation);
  if (!prep.ok) return prep;
  return {
    ok: true as const,
    // Contresignature : « Ce qui part » = le contrat + les annexes, par la règle de l'envoi réel.
    email: await apercu(
      prep.envoi,
      decision === "contresigner"
        ? await piecesApercuContresignature(await cleFichePour(apporteurId))
        : undefined,
    ),
    ...(prep.alerteNom ? { alerteNom: prep.alerteNom } : {}),
    ...(prep.kbisACocher ? { kbisACocher: prep.kbisACocher } : {}),
    ...(prep.preuve ? { registrePasAJour: libelleRegistrePasAJour(prep.preuve.valideeLe) } : {}),
  };
}

/**
 * Applique la décision : écrit, puis envoie. La contresignature rend et stocke le
 * contrat signé des deux parties avant d'écrire quoi que ce soit.
 *
 * Nom qui ne correspond pas au registre (10/10) : la contresignature exige `nomVerifie`
 * (la case cochée par Williams, revérifiée ici sur une relecture du registre) et la trace
 * au journal d'activité.
 */
export async function appliquerDecision(
  apporteurId: string,
  decision: Decision,
  note: string | null,
  texte?: string,
  confirmation: { nomVerifie?: boolean; kbisVerifie?: boolean; acteurId?: string | null } = {},
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const prep = await preparerDecision(apporteurId, decision, note, texte, {
    kbisVerifie: confirmation.kbisVerifie === true,
  });
  if (!prep.ok) return prep;
  const maintenant = new Date();

  if (decision === "contresigner") {
    // Registre muet + Kbis conforme : la case est exigée, revérifiée ICI (jamais l'UI seule).
    if (prep.kbisACocher) return { ok: false, message: libelleMotifKbis("case_a_cocher") };
    if (prep.alerteNom && confirmation.nomVerifie !== true)
      return {
        ok: false,
        message: prep.preuve ? NOM_A_CONFIRMER_SANS_REGISTRE : NOM_A_CONFIRMER,
      };
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { signatureApporteur: true, contratSha256: true },
    });
    const sig = lireSignature(a?.signatureApporteur);
    if (!sig)
      return {
        ok: false,
        message: "La signature de l'apporteur est illisible : demandez-lui de signer à nouveau.",
      };
    // Texte archivé à la signature (empreinte revérifiée) ; sinon, ancien dossier : on
    // reconstruit depuis le contrat courant et on compare.
    const texte = sig.texte ?? texteDuContrat(sig.valeurs, sig.version);
    if (empreinte(texte) !== sig.texteSha256) {
      return {
        ok: false,
        message: "Le texte signé ne correspond plus : demande à l'apporteur de signer à nouveau.",
      };
    }
    if (!isR2Configured())
      return { ok: false, message: "Le stockage des documents n'est pas configuré." };
    // Double clic, deux onglets : une seule contresignature. Le dossier est RÉSERVÉ par un champ
    // DÉDIÉ, qui expire (un conteneur redémarré pendant le PDF ne bloque rien au-delà) ;
    // `signeParSocieteAt` n'est posé qu'à la toute fin, avec le PDF référencé.
    const jusqua = new Date(maintenant.getTime() + RESERVATION_CONTRESIGNATURE_MS);
    const reserve = await prisma.apporteurReseau.updateMany({
      where: {
        id: apporteurId,
        statut: "a_verifier",
        signeParSocieteAt: null,
        OR: [
          { contresignatureReserveeJusqua: null },
          { contresignatureReserveeJusqua: { lt: maintenant } },
        ],
      },
      data: { contresignatureReserveeJusqua: jusqua },
    });
    if (reserve.count === 0) {
      return {
        ok: false,
        message: "Ce contrat est déjà contresigné, ou sa contresignature est en cours.",
      };
    }
    const liberer = async () => {
      try {
        await prisma.apporteurReseau.updateMany({
          where: { id: apporteurId, contresignatureReserveeJusqua: jusqua },
          data: { contresignatureReserveeJusqua: null },
        });
      } catch (err) {
        // La réservation expire d'elle-même : jamais de blocage définitif.
        signalerErreurReseau("contresignature : réservation non levée", err);
      }
    };
    let pdf: Buffer;
    try {
      pdf = await rendreContratPdf({
        version: sig.version,
        texte,
        apporteur: {
          nomTape: sig.nomTape,
          signeAt: dateHeureParis(new Date(sig.signeAt)),
          ipHash: sig.ipHash,
          navigateur: sig.navigateur,
          acceptations: sig.acceptations,
          declarations: sig.declarations,
        },
        societe: { nom: SIGNATAIRE_SOCIETE, signeAt: dateHeureParis(maintenant) },
      });
    } catch (err) {
      await liberer();
      throw err;
    }
    const sha = createHash("sha256").update(pdf).digest("hex");
    // Clé PROPRE à cette tentative (suffixée par sa réservation) : une tentative n'efface
    // jamais le PDF d'une autre.
    const cle = `${PREFIXE_CONTRATS_SIGNES}/${apporteurId}/contrat-v2-signe-${sig.texteSha256.slice(0, 8)}-${jusqua.getTime()}-${randomBytes(4).toString("hex")}.pdf`;
    try {
      await uploadToR2(cle, pdf, "application/pdf");
    } catch (err) {
      await liberer();
      throw err;
    }
    // Écriture finale CONDITIONNÉE à NOTRE réservation, et vérifiée : sans elle, le PDF déposé
    // serait un orphelin jamais effacé (RGPD) — on le retire, et aucun e-mail ne part.
    let ecrit = 0;
    try {
      const r = await prisma.apporteurReseau.updateMany({
        where: { id: apporteurId, statut: "a_verifier", contresignatureReserveeJusqua: jusqua },
        data: {
          statut: "signe",
          contratSigneCle: cle,
          contratSigneSha256: sha,
          signeParSocieteAt: maintenant,
          contresignatureReserveeJusqua: null,
          dernierMessage: null,
        },
      });
      ecrit = r.count;
    } catch (err) {
      signalerErreurReseau("contresignature : écriture finale", err);
    }
    if (ecrit !== 1) {
      // L'écriture a pu réussir sans que la réponse arrive (connexion coupée) : on RELIT la base,
      // et l'on n'efface que si elle ne référence pas ce PDF.
      let reference: string | null | undefined;
      try {
        const relu = await prisma.apporteurReseau.findUnique({
          where: { id: apporteurId },
          select: { contratSigneCle: true },
        });
        reference = relu?.contratSigneCle ?? null;
      } catch (err) {
        signalerErreurReseau("contresignature : relecture après écriture", err);
        reference = undefined;
      }
      if (reference === cle) {
        // Contresigné pour de bon : on poursuit comme si la réponse était arrivée.
        ecrit = 1;
      } else if (reference !== undefined) {
        try {
          await deleteFromR2(cle);
        } catch (err) {
          signalerErreurReseau("contresignature : PDF orphelin non retiré de R2", err);
        }
      }
    }
    if (ecrit !== 1) {
      await liberer();
      return {
        ok: false,
        message:
          "La contresignature n'a pas pu être enregistrée : rien n'est parti. Réessayez dans un instant.",
      };
    }
    // La mention « depuis <mois année> » de la fiche publique naît ici : on la revalide (fail-soft, jamais bloquant).
    try {
      const membre = await prisma.teamMember.findUnique({
        where: { apporteurReseauId: apporteurId },
        select: { slug: true },
      });
      if (membre?.slug) {
        const { revalidatePath } = await import("next/cache");
        revalidatePath(`/fr/equipe/${membre.slug}`);
      }
    } catch (err) {
      signalerErreurReseau("contresignature : revalidation de la fiche", err);
    }
    // Voie preuve : aucune comparaison de nom n'a eu lieu, pas de trace « ne_correspond_pas »
    // (la trace contresignature_preuve ci-dessous porte la voie).
    if (prep.alerteNom && !prep.preuve) {
      try {
        await prisma.activityLog.create({
          data: {
            adminUserId: confirmation.acteurId ?? null,
            action: "apporteur_reseau.nom_registre_confirme",
            targetType: "apporteur_reseau",
            targetId: apporteurId,
            // Aucun nom ici : le verdict et la confirmation suffisent à la trace.
            changes: { resultat: "ne_correspond_pas", confirme: true },
          },
        });
      } catch (err) {
        // La trace ne fait jamais échouer une contresignature déjà enregistrée.
        signalerErreurReseau("contresignature : trace de la vérification du nom", err);
      }
    }
    try {
      await prisma.activityLog.create({
        data: {
          adminUserId: confirmation.acteurId ?? null,
          action: "apporteur_reseau.contresignature_preuve",
          targetType: "apporteur_reseau",
          targetId: apporteurId,
          // Ni SIREN ni nom : la nature de la preuve et l'identifiant de la pièce suffisent.
          changes: prep.preuve
            ? { preuveActivite: "justificatif", pieceId: prep.preuve.pieceId.toLowerCase() }
            : { preuveActivite: "registre" },
        },
      });
    } catch (err) {
      signalerErreurReseau("contresignature : trace de la preuve d'activité", err);
    }
    if (prep.surKbis && !prep.preuve) {
      try {
        await prisma.activityLog.create({
          data: {
            adminUserId: confirmation.acteurId ?? null,
            action: "apporteur_reseau.contresignature_sur_kbis",
            targetType: "apporteur_reseau",
            targetId: apporteurId,
            // Ni SIREN ni nom ni fichier : la raison du registre et la case cochée suffisent.
            changes: { registre: prep.surKbis, kbisVerifie: true },
          },
        });
      } catch (err) {
        signalerErreurReseau("contresignature : trace de la contresignature sur Kbis", err);
      }
    }
    if (prep.marqueurALever) {
      // Le registre répond de nouveau et admet : plus de Kbis exigé, le marqueur et sa raison partent.
      try {
        const lu = await prisma.apporteurReseau.findUnique({
          where: { id: apporteurId },
          select: { declarations: true },
        });
        const declarations = { ...((lu?.declarations as Record<string, string> | null) ?? {}) };
        delete declarations[CLE_KBIS_DEMANDE_AT];
        delete declarations[CLE_REGISTRE_INDISPONIBLE];
        delete declarations[CLE_REGISTRE_RAISON];
        await prisma.apporteurReseau.update({ where: { id: apporteurId }, data: { declarations } });
      } catch (err) {
        signalerErreurReseau("contresignature : marqueur du registre non retiré", err);
      }
    }
    // Le contrat, toujours ; la fiche des commissions, le livret et le guide de démarrage s'ils sont sur R2 (le guide y est déposé tout seul s'il manque).
    const pieces = await piecesDuContratSigne(cle, await cleFichePour(apporteurId));
    const jobIdContrat = `apporteur-contrat-signe-${apporteurId}`;
    const r = await envoyer({
      ...prep.envoi,
      jobId: jobIdContrat,
      attachments: pieces,
    });
    if (r === "envoye") await tracerRemise(apporteurId, pieces, "contrat_signe", jobIdContrat);
    // Salon Telegram « Apporteurs » : jamais bloquant, la contresignature est actée.
    try {
      const qui = await lireDossier(apporteurId);
      await alerterContresignature({
        apporteurId,
        prenom: qui?.prenom ?? "",
        nom: qui?.nom ?? "",
        envoi: r,
      });
    } catch (err) {
      signalerErreurReseau("contresignature : alerte Telegram", err);
    }
    // Demande d'avis (lots L8/L9) : après la contresignature actée, jamais bloquante. Interrupteur
    // éteint ou date antérieure à l'allumage → rien. Le service attrape déjà ses erreurs ; le
    // try/catch couvre aussi un rejet inattendu.
    try {
      await demanderAvisApresContresignature(apporteurId, maintenant);
    } catch (err) {
      signalerErreurReseau("contresignature : demande d'avis", err);
    }
    // Code de la carte de visite : créé tout de suite, sans condition de l'interrupteur (le passage quotidien
    // ne le fait que s'il est allumé). Résultat ignoré, jamais bloquant : le passage quotidien rattrape.
    try {
      await assurerCodeCarte(apporteurId);
    } catch (err) {
      signalerErreurReseau("contresignature : code de carte", err);
    }
    // Page générique (interrupteur `equipe.page_provisoire` éteint par défaut) : mise en ligne dès la
    // contresignature, sans accord préalable. Jamais bloquante ; un échec est journalisé (sans donnée personnelle)
    // et le filet quotidien réessaie.
    try {
      const creation = await creerPageProvisoire(apporteurId, maintenant);
      journaliserNonCreation(creation, "contresignature");
    } catch (err) {
      signalerErreurReseau("contresignature : page provisoire", err);
    }
    // Fiche locale du département (interrupteur `equipe.fiches_departement`, éteint par défaut) : une tâche de fond,
    // jamais bloquante ni attendue. La page générique est déjà en ligne ; un échec est rattrapé par le filet quotidien.
    try {
      const { demanderFicheDeLApporteur } =
        await import("@/server/equipe/fiche-departement/demander");
      await demanderFicheDeLApporteur(apporteurId);
    } catch (err) {
      signalerErreurReseau("contresignature : fiche du département", err);
    }
    // Invitation à créer sa page : différée de 15 minutes, même interrupteur que le filet quotidien
    // (`equipe.invitation_auto`). Jamais bloquante ; un échec est rattrapé par le passage quotidien.
    try {
      await programmerInvitationPageApresContresignature(apporteurId, maintenant);
    } catch (err) {
      signalerErreurReseau("contresignature : invitation à créer sa page", err);
    }
    // Le SIREN et l'IBAN sont saisis : second contrôle de « présenté par ». En dernier :
    // le contrat signé est déjà parti. Ne lève jamais, attente bornée.
    await rattacherPresentation(apporteurId);
    return {
      ok: true,
      message:
        r === "envoye"
          ? `Contrat contresigné et envoyé. ${bilanDesPieces(pieces)}`
          : `Contrat contresigné. ${libelleIssueEnvoi(r)}`,
    };
  }

  if (decision === "a_completer") {
    await prisma.apporteurReseau.update({
      where: { id: apporteurId },
      data: { statut: "a_completer", dernierMessage: note?.trim() || null },
    });
    const r = await envoyer({
      ...prep.envoi,
      jobId: `apporteur-dossier-a-completer-${apporteurId}-${maintenant.getTime()}`,
    });
    return {
      ok: true,
      message:
        r === "envoye"
          ? "Demande de complément envoyée."
          : `Dossier rouvert. ${libelleIssueEnvoi(r)}`,
    };
  }

  await prisma.$transaction(
    async (tx) => {
      await tx.apporteurReseau.update({
        where: { id: apporteurId },
        data: {
          statut: "refuse",
          refuseAt: maintenant,
          dernierMessage: note?.trim() || null,
          versionLien: { increment: 1 },
        },
      });
      // Refus : aucune pièce ni IBAN n'est effacé ici. La durée de 6 mois après refus
      // s'applique par la purge RGPD (purge-rgpd.ts), quand elle est allumée.
    },
    { timeout: 15_000 },
  );
  const r = await envoyer({ ...prep.envoi, jobId: `apporteur-dossier-refuse-${apporteurId}` });
  return {
    ok: true,
    message: r === "envoye" ? "Refus envoyé." : `Dossier refusé. ${libelleIssueEnvoi(r)}`,
  };
}

/**
 * Rejoue l'e-mail « contrat signé » (avec le contrat des deux parties en pièce jointe, et les
 * documents annexes présents sur R2 : `documents-joints.ts`),
 * SANS refaire la signature : pour le cas où le premier envoi n'est jamais arrivé
 * (file en panne, adresse retenue, pièce introuvable). La clé d'idempotence est distincte
 * à chaque renvoi.
 */
export async function renvoyerContratSigne(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const d = await lireDossier(apporteurId);
  if (!d) return { ok: false, message: "Apporteur introuvable." };
  if (d.statut !== "signe")
    return { ok: false, message: "Ce contrat n'est pas encore contresigné." };
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { contratSigneCle: true },
  });
  if (!a?.contratSigneCle) return { ok: false, message: "Le contrat signé est introuvable." };
  const pieces = await piecesDuContratSigne(a.contratSigneCle, await cleFichePour(apporteurId));
  const jobIdRenvoi = `apporteur-contrat-signe-${apporteurId}-renvoi-${maintenant.getTime()}`;
  const r = await envoyer({
    destinataire: d.email,
    entityType: "ApporteurReseau",
    entityId: d.id,
    gabarit: "apporteur-contrat-signe",
    payload: {
      contactName: d.prenom,
      ...dossierUrlSi(urlDossier(d.id, d.versionLien)),
      ...regleRendezVousSi(d.regleAttribution),
      departSixMois: departDepuisDossier(d),
      ...(await auDixPourEmail(d.id, maintenant)),
      ...(CLAUSE_PAGE_EQUIPE_EN_VIGUEUR && !(await invitationAutoActive())
        ? { pageEquipeProposee: true }
        : {}),
    },
    jobId: jobIdRenvoi,
    attachments: pieces,
  });
  if (r === "envoye") await tracerRemise(apporteurId, pieces, "renvoi_contrat", jobIdRenvoi);
  return {
    ok: true,
    message:
      r === "envoye"
        ? `Contrat signé renvoyé. ${bilanDesPieces(pieces)}`
        : `Renvoi non parti. ${libelleIssueEnvoi(r)}`,
  };
}

/**
 * Aperçu du renvoi du contrat signé : rien n'est envoyé ni écrit. Même contrôle d'état que
 * `renvoyerContratSigne`, puis la liste des pièces calculée par les mêmes fonctions que l'envoi.
 */
export async function apercuRenvoiContratSigne(
  apporteurId: string,
): Promise<
  | { ok: true; pieces: Awaited<ReturnType<typeof piecesApercuRenvoiContrat>> }
  | { ok: false; message: string }
> {
  const d = await lireDossier(apporteurId);
  if (!d) return { ok: false, message: "Apporteur introuvable." };
  if (d.statut !== "signe")
    return { ok: false, message: "Ce contrat n'est pas encore contresigné." };
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { contratSigneCle: true },
  });
  if (!a?.contratSigneCle) return { ok: false, message: "Le contrat signé est introuvable." };
  return {
    ok: true,
    pieces: await piecesApercuRenvoiContrat(a.contratSigneCle, await cleFichePour(apporteurId)),
  };
}

// ── Demande de pièces (dossier signé, à vérifier) ────────────────────────

const GABARIT_PIECES = "apporteur-pieces-a-renvoyer" as const;
/** Gabarit ancien et sûr (déjà en ligne sur tous les workers) rendu si le worker ne connaît pas le nouveau. */
export const GABARIT_REPLI_PIECES = "apporteur-dossier-a-completer" as const;

/** Ligne du Kbis demandé quand le registre public n'a pas répondu. */
export const LIGNE_KBIS_DEMANDE =
  "Justificatif d'immatriculation de moins de 3 mois : extrait Kbis, extrait du Registre national des entreprises (RNE) ou avis de situation SIRENE, téléchargeable en ligne en quelques minutes. Pour une société, envoyez un Kbis ou un extrait RNE (ils listent les dirigeants) ; l'avis SIRENE suffit pour une entreprise individuelle.";

/**
 * L'e-mail UNIQUE qui redemande ensemble les pièces à retransmettre et, si le registre n'a pas
 * répondu, le Kbis. Un RIB « pas au bon nom » n'est pas redemandé ici : le nom du titulaire se
 * corrige par « À compléter » (IBAN, SIREN et nom ne se redéposent pas). Rien n'est écrit.
 */
export async function preparerDemandePieces(
  apporteurId: string,
  mot?: string | null,
  texte?: string,
): Promise<
  | {
      ok: true;
      envoi: EnvoiApporteur;
      jobIdBase: string;
      dejaEnvoyeLe: string | null;
      avecKbis: boolean;
    }
  | { ok: false; message: string }
> {
  const d = await lireDossier(apporteurId);
  if (!d) return { ok: false, message: "Apporteur introuvable." };
  if (d.statut !== "a_verifier")
    return { ok: false, message: "Ce dossier n'attend pas de vérification." };
  if (await retraitDe(d.id))
    return {
      ok: false,
      message: "Cette fiche est retirée du réseau : remettez-la dans le réseau d'abord.",
    };
  // Une pièce déjà redemandée sous un autre motif est lue telle qu'elle est jugée aujourd'hui.
  const utiles = sansRibMauvaisNom(d.pieces);
  // Le Kbis n'est redemandé QUE si le marqueur est posé ET que le registre est TOUJOURS muet
  // (« indisponible »). Introuvable, SIREN invalide, cessée, SIREN d'Axion, panne de lecture :
  // jamais de ligne Kbis (règle de fer de `regles-kbis.ts`).
  const marqueur = kbisExige(d.declarations);
  const registreMuet = marqueur
    ? await controleRegistre(d.siren, d.siret ?? null)
        .then((c) => c.raison === "indisponible")
        .catch(() => false)
    : false;
  const types = piecesARenvoyer({
    pieces: utiles.map((p) => ({ type: p.type, statut: p.statut })),
    registreIndisponible: registreMuet,
  });
  const lignes: string[] = [];
  const cles: string[] = [];
  let kbisAjoute = false;
  for (const type of types) {
    // Registre redevenu lisible (ou introuvable) : aucune ligne Kbis, même « à retransmettre ».
    if (type === "immatriculation" && !registreMuet) continue;
    const piece = utiles.find((p) => p.type === type && p.statut === "a_retransmettre");
    if (!piece) {
      kbisAjoute = true;
      lignes.push(LIGNE_KBIS_DEMANDE);
      continue;
    }
    const motif =
      MOTIFS_A_RETRANSMETTRE.find((m) => m.valeur === piece.motif)?.libelle ?? "à remplacer";
    lignes.push(`${LIBELLE_PIECE[type]} : ${motif}`);
    cles.push(`${piece.id}:${piece.motif ?? ""}`);
  }
  if (lignes.length === 0)
    return { ok: false, message: "Aucune pièce à demander : jugez d'abord une pièce." };
  cles.sort();
  if (kbisAjoute) cles.push("kbis");
  const empreinteListe = createHash("sha256").update(cles.join("|")).digest("hex").slice(0, 16);
  const jobIdBase = `${GABARIT_PIECES}-${d.id}-${empreinteListe}`;
  const url = urlDossier(d.id, d.versionLien);
  const dejaEnvoye = await prisma.emailLog.findFirst({
    where: {
      template: GABARIT_PIECES,
      entityType: "ApporteurReseau",
      entityId: d.id,
      jobId: jobIdBase,
      status: { in: ["pending", "sent"] },
    },
    select: { createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  return {
    ok: true,
    jobIdBase,
    avecKbis: kbisAjoute,
    dejaEnvoyeLe: dejaEnvoye ? dateHeureParis(dejaEnvoye.createdAt) : null,
    envoi: {
      destinataire: d.email,
      entityType: "ApporteurReseau",
      entityId: d.id,
      gabarit: GABARIT_PIECES,
      payload: avecTexteLibre(
        {
          contactName: d.prenom,
          piecesARenvoyer: lignes,
          // Un worker encore ancien (mise en ligne en deux temps) ne connaît pas ce gabarit : il
          // rend alors « dossier à compléter », qui liste les mêmes lignes. Ces lignes ne portent
          // que des libellés de pièces et de motifs : aucune donnée personnelle hors le prénom.
          piecesARetransmettre: lignes,
          gabaritRepli: GABARIT_REPLI_PIECES,
          // Jamais le lien dans les journaux : il ne vit que dans la charge de l'e-mail.
          dossierUrl: url ?? "",
          ...(mot?.trim() ? { motPersonnel: mot.trim() } : {}),
        },
        texte,
      ),
    },
  };
}

export async function apercuDemandePieces(
  apporteurId: string,
  mot?: string | null,
  texte?: string,
) {
  const prep = await preparerDemandePieces(apporteurId, mot, texte);
  if (!prep.ok) return prep;
  return {
    ok: true as const,
    email: await apercu(prep.envoi),
    dejaEnvoyeLe: prep.dejaEnvoyeLe,
    pieces: (prep.envoi.payload.piecesARenvoyer as string[]) ?? [],
  };
}

/** Pose la date de demande de Kbis dans la fiche (sans migration : clé `_` de `declarations`). */
async function marquerKbisDemande(apporteurId: string): Promise<void> {
  try {
    const lu = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { declarations: true },
    });
    const declarations = { ...((lu?.declarations as Record<string, string> | null) ?? {}) };
    declarations[CLE_KBIS_DEMANDE_AT] = new Date().toISOString();
    await prisma.apporteurReseau.update({ where: { id: apporteurId }, data: { declarations } });
  } catch (err) {
    // L'e-mail est parti : une date non posée n'est pas bloquante (au pire une relance auto).
    signalerErreurReseau("demande de pièces : date de demande de Kbis non posée", err);
  }
}

/**
 * Envoie la demande, après aperçu. Même liste déjà partie : « Déjà envoyé le … », rien ne
 * repart sauf renvoi confirmé (clé suffixée). Un envoi en échec n'est pas « parti » : la même
 * clé peut repartir.
 */
export async function envoyerDemandePieces(
  apporteurId: string,
  confirmerRenvoi: boolean,
  mot?: string | null,
  texte?: string,
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  const prep = await preparerDemandePieces(apporteurId, mot, texte);
  if (!prep.ok) return prep;
  if (prep.dejaEnvoyeLe && !confirmerRenvoi) {
    return {
      ok: false,
      message: `Déjà envoyé le ${prep.dejaEnvoyeLe} : ouvrez l'aperçu et confirmez pour le renvoyer.`,
    };
  }
  const jobId = prep.dejaEnvoyeLe ? `${prep.jobIdBase}-renvoi-${Date.now()}` : prep.jobIdBase;
  const r = await envoyer({ ...prep.envoi, jobId });
  // Cet e-mail porte la ligne Kbis : il vaut demande, la routine automatique ne redemande rien.
  if (prep.avecKbis && (r === "envoye" || r === "en-validation" || r === "retenu"))
    await marquerKbisDemande(apporteurId);
  if (r === "envoye") return { ok: true, message: "Demande de pièces envoyée." };
  if (r === "en-validation" || r === "retenu")
    return {
      ok: true,
      message: "Demande enregistrée : en attente de validation dans la file des e-mails.",
    };
  return {
    ok: false,
    message: "L'e-mail n'a pas pu être mis en file : rien n'est parti, réessayez.",
  };
}

// ── Lien du dossier ──────────────────────────────────────────────────────

export async function preparerLien(apporteurId: string, mot: string | null, texte?: string) {
  const d = await lireDossier(apporteurId);
  if (!d) return { ok: false as const, message: "Apporteur introuvable." };
  if (d.statut === "refuse" || d.statut === "resilie")
    return { ok: false as const, message: "Ce dossier est fermé." };
  // Retiré du réseau (2026-10-07) : pas de lien de dossier (aperçu comme envoi).
  if (await retraitDe(d.id))
    return {
      ok: false as const,
      message:
        "Cette fiche est retirée du réseau : son lien de dossier est désactivé. Remettez-la dans le réseau d'abord.",
    };
  const url = urlDossier(d.id, d.versionLien);
  if (!url)
    return { ok: false as const, message: "Impossible de fabriquer le lien (secret absent)." };
  // Dossier signé (à vérifier ou contresigné) : il n'y a plus rien à compléter, mais l'apporteur
  // peut avoir perdu le lien de son ESPACE (25/11). On envoie le gabarit de « Retrouver mon
  // espace » : prénom et lien, ni mot personnel ni texte réécrit (il n'en a pas). `origine`
  // (champ FACULTATIF, relecture de la PR #2255, I1) dit que l'envoi vient de la console : le
  // gabarit n'écrit alors ni « comme vous l'avez demandé » ni « si vous n'êtes pas à l'origine ».
  // Un worker plus ancien ignore ce champ et rend le texte d'avant.
  if (d.statut === "a_verifier" || d.statut === "signe") {
    const envoi: EnvoiApporteur = {
      gabarit: "apporteur-lien-espace",
      destinataire: d.email,
      payload: { prenom: d.prenom, lien: url, origine: "console" },
      entityType: "ApporteurReseau",
      entityId: d.id,
    };
    const dejaEnvoyeLe = await dernierLienEnvoyeLe(d.id, "apporteur-lien-espace");
    return { ok: true as const, envoi, url, dejaEnvoyeLe };
  }
  // Fiche des commissions, livret, guide : joints dès ce premier e-mail (pas de contrat signé
  // ici, il n'existe pas encore). Facultatifs : une panne de R2 ne retient pas le lien.
  const annexes = await annexesDeLEnvoiDuLien();
  // Challenge du mois (2026-11-29) : lu en base au moment de l'envoi. Aucun challenge publié en
  // cours, ou texte refusé par le filtre des formules de pression : l'e-mail part sans le bloc.
  const challenge = await lireChallengeDuMois();
  const envoi: EnvoiApporteur = {
    gabarit: "apporteur-dossier-lien",
    destinataire: d.email,
    payload: avecTexteLibre(
      {
        contactName: d.prenom,
        dossierUrl: url,
        ...(mot?.trim() ? { motPersonnel: mot.trim() } : {}),
        ...annexes.payload,
        ...(challenge ? { challengeDuMois: challenge } : {}),
      },
      texte,
    ),
    entityType: "ApporteurReseau",
    entityId: d.id,
    ...(annexes.attachments.length > 0 ? { attachments: annexes.attachments } : {}),
  };
  const dejaEnvoyeLe = await dernierLienEnvoyeLe(d.id);
  return { ok: true as const, envoi, url, dejaEnvoyeLe };
}

/** « Nouvel apporteur » sur une adresse déjà connue : statut du dossier et dernier lien envoyé. */
export async function etatDuDossier(
  apporteurId: string,
): Promise<{ statut: string; dernierLienLe: string | null }> {
  const { LIBELLE_STATUT_APPORTEUR } = await import("./requetes-console");
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { statut: true },
  });
  return {
    statut: a
      ? libelleStatutApporteur(LIBELLE_STATUT_APPORTEUR[a.statut], a.statut, consoleV10Active())
      : "inconnu",
    dernierLienLe: await dernierLienEnvoyeLe(apporteurId),
  };
}

/**
 * Date du dernier lien envoyé (lien, rappel, ou « Retenu » qui porte le lien), « 6 octobre »,
 * ou `null`. Sert à « déjà envoyé le … » (fiche) et à « Nouvel apporteur ».
 */
export async function dernierLienEnvoyeLe(
  apporteurId: string,
  gabarit: "apporteur-dossier-lien" | "apporteur-lien-espace" = "apporteur-dossier-lien",
): Promise<string | null> {
  // Le lien de l'ESPACE (dossier signé) ne se compare qu'aux liens d'espace déjà partis : le
  // lien du dossier ou le « Retenu » d'avant la signature ne sont pas le même e-mail.
  const lie =
    gabarit === "apporteur-dossier-lien"
      ? await prisma.apporteurReseau.findUnique({
          where: { id: apporteurId },
          select: { submissionId: true },
        })
      : null;
  const dernier = await prisma.emailLog.findFirst({
    where: {
      status: { in: ["pending", "sent"] },
      OR: [
        {
          template: gabarit,
          entityType: "ApporteurReseau",
          entityId: apporteurId,
        },
        ...(lie?.submissionId
          ? [
              {
                template: "apporteur-issue-retenu",
                entityType: "Submission",
                entityId: lie.submissionId,
              },
            ]
          : []),
      ],
    },
    select: { createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  return dernier
    ? dernier.createdAt.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        timeZone: "Europe/Paris",
      })
    : null;
}

/** La fiche des commissions de CETTE personne : celle qu'elle a signée, jamais celle déposée depuis. */
async function cleFichePour(apporteurId: string): Promise<string | null | undefined> {
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { statut: true, signeParApporteurAt: true },
    });
    return a ? cleFicheDuDossier({ id: apporteurId, ...a }, { proposee: false }) : undefined;
  } catch (err) {
    // Le contrat part quand même (la contresignature est déjà enregistrée), sans fiche plutôt qu'avec la mauvaise.
    signalerErreurReseau("contrat signé : choix de la fiche des commissions", err);
    return null;
  }
}

/** Note les annexes remises (point 11). Jamais bloquant : l'e-mail est déjà en file. */
async function tracerRemise<P extends { r2Key: string }>(
  apporteurId: string,
  pieces: readonly P[],
  contexte: "contrat_signe" | "renvoi_contrat" | "lien_dossier",
  jobId: string,
): Promise<void> {
  try {
    await noterDocumentsRemis(apporteurId, pieces, contexte, jobId);
  } catch (err) {
    signalerErreurReseau("annexes remises : trace", err);
  }
}

export async function envoyerLien(
  apporteurId: string,
  mot: string | null,
  texte?: string,
  confirmerRenvoi = false,
  /** Identifiant de job FIXE (anti-doublon) ; par défaut horodaté, comportement historique. */
  jobId?: string,
) {
  const prep = await preparerLien(apporteurId, mot, texte);
  if (!prep.ok) return prep;
  if (prep.dejaEnvoyeLe && !confirmerRenvoi) {
    return {
      ok: false as const,
      message: `Lien déjà envoyé le ${prep.dejaEnvoyeLe} : ouvrez l'aperçu et confirmez pour le renvoyer.`,
    };
  }
  const jobIdLien = jobId ?? `${prep.envoi.gabarit}-${apporteurId}-${Date.now()}`;
  const r = await envoyer({ ...prep.envoi, jobId: jobIdLien });
  if (r === "envoye" && prep.envoi.attachments)
    await tracerRemise(apporteurId, prep.envoi.attachments, "lien_dossier", jobIdLien);
  return {
    ok: true as const,
    message:
      r === "envoye" ? "Contrat et documents envoyés." : `Lien préparé. ${libelleIssueEnvoi(r)}`,
  };
}

/** Préfixe R2 des contrats contresignés à venir : permet une règle de verrou par préfixe (10 ans). */
export const PREFIXE_CONTRATS_SIGNES = "contrats-signes/apporteurs";

// ── Documents pour la console ────────────────────────────────────────────

export async function lireContratPdf(
  apporteurId: string,
  quel: "apporteur" | "signe",
): Promise<Buffer | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: {
      contratCle: true,
      contratSigneCle: true,
      contratSigneSha256: true,
    },
  });
  const cle = quel === "signe" ? a?.contratSigneCle : a?.contratCle;
  if (!cle) return null;
  const octets = await getObjectBufferR2(cle);
  if (octets === null) return null;
  // Point 12 : l'empreinte du PDF contresigné est REVÉRIFIÉE ; un fichier altéré n'est jamais servi.
  // ⚠️ `contratSha256` est l'empreinte du TEXTE du contrat (signature.ts), pas celle du PDF : le
  // PDF signé par l'apporteur n'a aucune empreinte d'octets en base, il est servi tel quel.
  if (quel === "signe") {
    const etat = empreinteConforme(octets, a?.contratSigneSha256 ?? null);
    if (etat === "alteree") {
      await alerterContratAltere(apporteurId, quel, new Date());
      return null;
    }
    if (etat === "sans_reference")
      console.warn("[apporteurs] contrat servi sans empreinte de référence");
  }
  return octets;
}

/** Nom affiché d'un apporteur (console). */
export async function nomApporteur(apporteurId: string): Promise<string> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { prenom: true, nom: true },
  });
  return a ? `${decryptPii(a.prenom) ?? ""} ${decryptPii(a.nom) ?? ""}`.trim() : "";
}

// ── Dossier ouvert à la main (une personne rencontrée hors du tunnel) ────

export async function ouvrirDossierManuel(e: {
  prenom: string;
  nom: string;
  email: string;
  telephone: string | null;
  /** Fiche candidat choisie dans la recherche de « Nouvel apporteur » (07/10). */
  submissionId?: string | null;
}): Promise<
  | { ok: true; apporteurId: string; existait?: true }
  | { ok: false; message: string; dejaRelieA?: string }
> {
  const { encryptPii } = await import("@/lib/pii-crypto");
  const { hashEmailForLookup } = await import("@/lib/security/email-hash");
  const email = e.email.trim();
  const hash = hashEmailForLookup(email);
  if (!e.prenom.trim() || !e.nom.trim() || !hash)
    return { ok: false, message: "Prénom, nom et e-mail sont nécessaires." };
  const existant = await prisma.apporteurReseau.findUnique({
    where: { emailHash: hash },
    select: { id: true },
  });
  if (existant) return { ok: true, apporteurId: existant.id, existait: true };
  // La fiche candidat choisie dans la recherche, sinon celle de la même adresse, s'il y en a une : le dossier y est relié
  // (07/10), comme quand il naît de « Retenu ».
  const { estApporteur, FILTRE_APPORTEUR_PRISMA } =
    await import("@/lib/commercial-application/est-apporteur");
  const candidatures = await prisma.submission.findMany({
    where: {
      // Fiche choisie : reliée SEULEMENT si son adresse est celle saisie (07/10, a1).
      ...(e.submissionId ? { id: e.submissionId } : {}),
      contactEmailHash: hash,
      deletedAt: null,
      ...FILTRE_APPORTEUR_PRISMA,
    },
    orderBy: { submittedAt: "desc" },
    take: 5,
    select: { id: true, details: true },
  });
  const trouvee = candidatures.find((c) => estApporteur(c.details));
  // Lien unique : une fiche déjà reliée à un autre dossier ne l'est pas une seconde fois.
  const relie = trouvee
    ? await prisma.apporteurReseau.findUnique({
        where: { submissionId: trouvee.id },
        select: { id: true, prenom: true, nom: true },
      })
    : null;
  if (relie && e.submissionId) {
    const qui = [decryptPii(relie.prenom), decryptPii(relie.nom)].filter(Boolean).join(" ");
    return {
      ok: false,
      message: `Cette fiche est déjà reliée au dossier de ${qui || "un autre apporteur"}.`,
      dejaRelieA: relie.id,
    };
  }
  const candidature = trouvee && !relie ? trouvee : null;
  let a: { id: string };
  try {
    // Même transaction et même verrou de ligne que l'ouverture depuis la candidature : la fiche
    // liée ne part pas à la corbeille ou à l'effacement pendant la création, et une fiche (liée ou
    // de même empreinte) restée à la corbeille en sort.
    a = await prisma.$transaction(
      async (tx) => {
        if (candidature) {
          await tx.$queryRaw`SELECT id FROM submissions WHERE id = ${candidature.id}::uuid FOR UPDATE`;
        }
        const cree = await tx.apporteurReseau.create({
          data: {
            ...(candidature ? { submissionId: candidature.id } : {}),
            prenom: encryptPii(e.prenom.trim()),
            nom: encryptPii(e.nom.trim()),
            email: encryptPii(email),
            emailHash: hash,
            telephone: e.telephone?.trim() ? encryptPii(e.telephone.trim()) : null,
          },
          select: { id: true },
        });
        await sortirCandidatDeLaCorbeille(tx, cree.id);
        return cree;
      },
      { timeout: 15_000 },
    );
  } catch (err) {
    // Deux clics, deux onglets : l'adresse vient d'être prise (unicité de `emailHash`).
    const doublon = await prisma.apporteurReseau.findUnique({
      where: { emailHash: hash },
      select: { id: true },
    });
    if (doublon) return { ok: true, apporteurId: doublon.id, existait: true };
    throw err;
  }
  // Après la transaction : ne lève jamais, et ne fait rien si le réglage est éteint.
  await rattacherPresentation(a.id);
  return { ok: true, apporteurId: a.id };
}
