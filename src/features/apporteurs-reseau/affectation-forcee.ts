/**
 * [E10a] Affectation forcée : l'administrateur attribue une entreprise à un collaborateur, même si
 * elle était déjà connue d'Axion-IA.com (prise en charge, devis, facture) ou hors fenêtre.
 *
 * Règles (contrat v2, art. 3.1 et 3.5 : une attribution en cours prime, la plus ancienne) :
 *   · le geste n'est possible QUE si aucun AUTRE collaborateur n'a de réservation ou d'attribution en
 *     cours sur l'établissement ; sinon refus, aucune écriture, et la commande revient à celui qui le
 *     suit ;
 *   · jamais retirer ni réduire l'attribution d'un autre ; jamais sans motif écrit ;
 *   · le nom de l'autre occupant ne sort que dans le message à l'administrateur (console), jamais
 *     dans un journal ni dans la table des affectations.
 *
 * `creerPresentation` n'est PAS appelé : ce chemin ouvre sa propre transaction Serializable et prend
 * le MÊME verrou par SIREN (`apporteurs-siren:<siren>`) en première requête. La règle de la fenêtre
 * de 10 jours ne s'applique pas ici (aucune demande écrite par le collaborateur).
 *
 * Règle « même entreprise que l'apporteur » (même SIREN que sa fiche, `recouperApporteur`) : le premier
 * envoi est refusé (code `confirmation_meme_entreprise`, aucune écriture) ; avec la confirmation
 * explicite de l'administrateur, le geste passe. Deux SIREN vides ne sont jamais égaux. La confirmation
 * est tracée (code seul). Le refus « déjà suivie par un autre » ne se confirme JAMAIS. L'attribution
 * n'ouvre aucune commission automatique : aucun calcul de commission n'est touché ici.
 *
 * Le collaborateur est relu et contrôlé DANS la transaction (statut, retrait, résiliation, avenant),
 * sous les verrous par SIREN pris dans l'ordre trié.
 *
 * La protection court à partir de la date du geste (`finDeProtectionRendezVous(maintenant)`).
 */

import "server-only";

import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { recouperApporteur, sirenNormalise } from "@/server/equipe/demandes/recoupement-apporteur";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import { lireEtablissementParSiret } from "./annuaire";
import { annoncerAttribution } from "./attribution-annonce";
import { lireAvenantEnregistre } from "./avenant/depot";
import {
  enregistrerEtablissement,
  lireEtablissements,
  memePerimetre,
  siretValide,
  type Etablissement,
} from "./etablissement-presentation";
import { validationParRendezVousActive } from "./interrupteur-rendez-vous";
import { ordreDeFile } from "./file-attente-regles";
import { lireAutresOccupants } from "./occupation";
import {
  finDeProtectionRendezVous,
  finReservation,
  presentationOccupe,
  regleDe,
  versReservationProvisoire,
} from "./regle-attribution";
import { lireReservations } from "./reservation-presentation";
import {
  ConflitSerialisationError,
  MESSAGE_CONFLIT_SERIALISATION,
  OPTIONS_SERIALIZABLE,
  avecRelanceSerialisation,
} from "./serialisation";

export const MOTIF_AFFECTATION_MIN = 15;
export const NOTE_AFFECTATION = "Affectation par l'administrateur";
export const MESSAGE_DEJA_SUIVIE_PAR_LUI = "Ce collaborateur suit déjà cette entreprise.";
export const MESSAGE_SIRET_INCONNU = "Indiquez le SIRET d'un établissement connu du registre.";
export const MESSAGE_PERSONNE_MANQUANTE = "Indiquez la personne et l'entreprise";
export const MESSAGE_COLLABORATEUR_NON_AFFECTABLE =
  "Choisissez un collaborateur dont le contrat est signé.";
export const MESSAGE_MEME_ENTREPRISE =
  "Cette entreprise est celle de l'apporteur lui-même. Cochez la confirmation pour l'attribuer malgré cela.";
export const MESSAGE_SIRET_DIFFERENT =
  "Ce SIRET est celui d'une autre entreprise que celle de la demande : vérifiez le numéro.";
export const AVERTISSEMENT_AUTRE_ETABLISSEMENT =
  "Ce SIRET n'est pas celui de la demande, mais c'est la même entreprise.";
export const CODE_CONFIRMATION_MEME_ENTREPRISE = "confirmation_meme_entreprise";
export const CODE_SIRET_DIFFERENT = "siret_different";
/** Console seulement : ne nomme jamais le collaborateur en attente. */
export const MESSAGE_PREMIER_RANG_EN_ATTENTE =
  "Un autre collaborateur est en attente au premier rang sur cet établissement et dispose de son délai de quinze jours (contrat, art. 3.5) : l'affectation n'est pas possible tant que ce délai court.";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface EntreeAffectation {
  apporteurId: string;
  siret: string;
  /** La demande venue d'une page, si le geste part d'elle (personne et entreprise lues dans la demande). */
  demandeId?: string;
  /** Visio réservée directement depuis une page (trace seulement, dans le journal d'activité). */
  evenementId?: string;
  /** Au moins 15 caractères ; jamais un nom ni une coordonnée. */
  motif: string;
  /** Identifiant de l'administrateur, jamais un nom. */
  parId: string;
  /** Sans demande liée : obligatoires. */
  personneNom?: string;
  personneEmail?: string;
  personneTelephone?: string;
  /** Confirmation explicite : l'entreprise est celle de l'apporteur (même SIREN). */
  confirmeMemeEntreprise?: boolean;
  maintenant?: Date;
}

export type CodeRefusAffectation =
  typeof CODE_CONFIRMATION_MEME_ENTREPRISE | typeof CODE_SIRET_DIFFERENT;

export type ResultatAffectation =
  | {
      ok: true;
      presentationId: string;
      /** Même attribution déjà faite pour cette demande : succès, rien n'a été écrit. */
      dejaFait?: true;
      /** Prénom du collaborateur, pour le message de la console seulement. */
      prenom?: string;
      avertissement?: string;
    }
  | { ok: false; message: string; code?: CodeRefusAffectation };

function refus(
  message: string,
  code?: CodeRefusAffectation,
): { ok: false; message: string; code?: CodeRefusAffectation } {
  return code ? { ok: false, message, code } : { ok: false, message };
}

function tableAbsente(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

type DbCollaborateur = Pick<
  typeof prisma,
  "apporteurReseau" | "apporteurReseauRetrait" | "apporteurResiliation" | "apporteurAvenant"
>;

/**
 * Le collaborateur peut-il recevoir une affectation ? Signé, non retiré, contrat non terminé.
 * Lu par la transaction qui décide (jamais avant elle).
 */
async function collaborateurAffectable(
  db: DbCollaborateur,
  apporteurId: string,
  maintenant: Date,
): Promise<{ signature: unknown; avenant: unknown; siren: string | null; prenom: string } | null> {
  const a = await db.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { statut: true, signatureApporteur: true, siren: true, prenom: true },
  });
  if (!a || a.statut !== "signe") return null;
  try {
    const retrait = await db.apporteurReseauRetrait.findUnique({
      where: { apporteurId },
      select: { retireAt: true, remisLe: true },
    });
    if (retrait && !retrait.remisLe) return null;
  } catch (e) {
    if (!tableAbsente(e)) throw e;
  }
  try {
    // Résiliation notifiée (préavis) : permis (art. 11.1 bis). Prise d'effet passée : refus.
    const r = await db.apporteurResiliation.findUnique({
      where: { apporteurId },
      select: { effetLe: true, executeeAt: true },
    });
    if (r && (r.executeeAt || r.effetLe.getTime() <= maintenant.getTime())) return null;
  } catch (e) {
    if (!tableAbsente(e)) throw e;
  }
  let avenant: unknown = null;
  try {
    avenant = await lireAvenantEnregistre(apporteurId, db);
  } catch (e) {
    if (!tableAbsente(e)) throw e;
  }
  return {
    signature: a.signatureApporteur,
    avenant,
    siren: a.siren,
    prenom: (a.prenom ? decryptPii(a.prenom) : "").trim(),
  };
}

interface Personne {
  denomination: string;
  nom: string;
  email: string;
  telephone: string | null;
}

type DbFile = { declarationEnAttente: Pick<typeof prisma.declarationEnAttente, "findMany"> };

/**
 * Art. 3.5 : le premier rang de la file d'attente d'un AUTRE collaborateur garde son droit. Bloque si
 * une ligne `informee` d'un autre court encore (ses quinze jours), ou si le premier rang `en_attente`
 * du périmètre est un autre (l'occupation a pris fin : il sera informé au prochain passage). Même
 * lecture du périmètre que `fenetreOuverteParUnAutre` et `premierRangEnAttenteQuiSeraitInforme`.
 * Table absente (fenêtre app/worker) : aucune file, aucun blocage.
 */
async function premierRangDUnAutre(
  db: DbFile,
  siren: string,
  apporteurId: string,
  perimetre: Etablissement,
  maintenant: Date,
): Promise<boolean> {
  const recoupe = (x: { siret: string | null }) =>
    perimetre.siret === null ||
    perimetre.entreprise ||
    x.siret === null ||
    x.siret === perimetre.siret;
  try {
    const informees = await db.declarationEnAttente.findMany({
      where: {
        siren,
        statut: "informee",
        apporteurId: { not: apporteurId },
        fenetreFinAt: { gte: maintenant },
      },
      select: { siret: true },
      take: 20,
    });
    if (informees.some(recoupe)) return true;
    const enAttente = await db.declarationEnAttente.findMany({
      where: { siren, statut: "en_attente" },
      select: { id: true, apporteurId: true, siret: true, recueAt: true },
      orderBy: [{ recueAt: "asc" }, { id: "asc" }],
      take: 50,
    });
    const premier = ordreDeFile(enAttente.filter(recoupe))[0];
    return !!premier && premier.apporteurId !== apporteurId;
  } catch (err) {
    if (tableAbsente(err)) return false;
    throw err;
  }
}

export async function affecterDeForce(e: EntreeAffectation): Promise<ResultatAffectation> {
  const maintenant = e.maintenant ?? new Date();
  const motif = e.motif.trim();
  if (motif.length < MOTIF_AFFECTATION_MIN)
    return refus(`Le motif est obligatoire (${MOTIF_AFFECTATION_MIN} caractères au moins).`);
  const siret = e.siret.replace(/\s+/g, "");
  if (!siretValide(siret)) return refus("Numéro SIRET invalide : vérifiez les 14 chiffres.");
  const siren = siret.slice(0, 9);

  let allume = false;
  try {
    allume = await interrupteurEquipeActif(CLES_EQUIPE.affectationForcee);
  } catch {
    allume = false;
  }
  if (!allume) return refus("Cette fonction n'est pas disponible.");

  // Lecture d'orientation seulement (quels SIREN verrouiller) : tout ce qui décide est relu dans la
  // transaction, sous les verrous.
  const orientation = await prisma.apporteurReseau.findUnique({
    where: { id: e.apporteurId },
    select: { siren: true },
  });
  const sirenApporteurLu = sirenNormalise(orientation?.siren);

  // Le registre est lu AVANT la transaction (appel réseau) quand aucune demande ne donne le nom.
  let denominationRegistre = "";
  if (!e.demandeId) {
    const personneNom = (e.personneNom ?? "").trim();
    const personneEmail = (e.personneEmail ?? "").trim();
    if (!personneNom || !EMAIL.test(personneEmail)) return refus(MESSAGE_PERSONNE_MANQUANTE);
    const r = await lireEtablissementParSiret(siret);
    if (!r.ok || !r.entreprise.denomination) return refus(MESSAGE_SIRET_INCONNU);
    denominationRegistre = r.entreprise.denomination;
  }

  const moi: Etablissement = { siret, entreprise: false, exclus: [] };

  const fait = await avecRelanceSerialisation(() =>
    prisma.$transaction(async (tx) => {
      // MÊME verrou que `creerPresentation` et `prendreEnCharge`, en première requête ; un verrou par
      // SIREN (celui de l'entreprise, puis celui de la fiche du collaborateur), toujours dans l'ordre trié.
      const aVerrouiller = [...new Set([siren, sirenApporteurLu].filter((x) => x !== ""))].sort();
      for (const v of aVerrouiller)
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${v}`}))`;

      // Le collaborateur est relu et contrôlé ICI, sous les verrous.
      const collaborateur = await collaborateurAffectable(tx, e.apporteurId, maintenant);
      if (!collaborateur) return refus(MESSAGE_COLLABORATEUR_NON_AFFECTABLE);
      const sirenApporteur = sirenNormalise(collaborateur.siren);
      if (sirenApporteur !== sirenApporteurLu)
        return refus("La fiche de ce collaborateur vient de changer : réessayez.");
      const regle = regleDe(
        collaborateur.signature,
        validationParRendezVousActive(),
        collaborateur.avenant,
        maintenant,
      );
      const prenomCollaborateur = collaborateur.prenom;

      // Double envoi : la même attribution existe déjà pour cette demande.
      if (e.demandeId) {
        const deja = await tx.apporteurAffectationForcee.findFirst({
          where: { apporteurId: e.apporteurId, siren, demandeId: e.demandeId },
          select: { presentationId: true },
        });
        if (deja)
          return {
            ok: true as const,
            presentationId: deja.presentationId,
            dejaFait: true as const,
            prenom: prenomCollaborateur,
          };
      }

      // Ce collaborateur suit déjà l'établissement : refus (protège aussi du double clic).
      const siennes = await tx.presentationEntreprise.findMany({
        where: { apporteurId: e.apporteurId, siren, statut: { in: ["reservee", "confirmee"] } },
        select: { id: true },
      });
      if (siennes.length > 0) {
        const etabs = await lireEtablissements(
          siennes.map((p) => p.id),
          tx,
        );
        if (siennes.some((p) => memePerimetre(moi, etabs.get(p.id)!)))
          return refus(MESSAGE_DEJA_SUIVIE_PAR_LUI);
      }

      // Aucun AUTRE collaborateur ne doit avoir de réservation ou d'attribution en cours (art. 3.1, 3.5).
      const { autres, reservations } = await lireAutresOccupants(tx, {
        siren,
        saufApporteurId: e.apporteurId,
        perimetre: moi,
      });
      const manquantes = autres.filter((a) => a.statut === "reservee" && !reservations.has(a.id));
      if (manquantes.length > 0)
        for (const [k, v] of await lireReservations(manquantes.map((a) => a.id)))
          reservations.set(k, v);
      const occupant = autres
        .filter((a) =>
          presentationOccupe(
            { statut: a.statut, protegeeJusquAt: a.protegeeJusquAt },
            maintenant,
            versReservationProvisoire(a.recueAt, reservations.get(a.id)),
          ),
        )
        .sort((a, b) => a.recueAt.getTime() - b.recueAt.getTime())[0];
      if (occupant) {
        const o = await tx.apporteurReseau.findUnique({
          where: { id: occupant.apporteurId },
          select: { prenom: true },
        });
        const prenom = (o?.prenom ? decryptPii(o.prenom) : "").trim() || "un autre collaborateur";
        return refus(`Entreprise déjà suivie par ${prenom} : la commande lui revient`);
      }
      if (await premierRangDUnAutre(tx, siren, e.apporteurId, moi, maintenant))
        return refus(MESSAGE_PREMIER_RANG_EN_ATTENTE);

      // La personne et l'entreprise : celles de la demande, sinon celles du formulaire.
      let personne: Personne;
      let demandeALier: string | null = null;
      let avertissement: string | undefined;
      if (e.demandeId) {
        const d = await tx.teamMemberDemande.findFirst({
          where: { id: e.demandeId },
          select: {
            id: true,
            apporteurId: true,
            submissionId: true,
            presentationId: true,
            siret: true,
            siren: true,
          },
        });
        const s = d
          ? await tx.submission.findUnique({
              where: { id: d.submissionId },
              select: {
                companyName: true,
                contactName: true,
                contactEmail: true,
                contactPhone: true,
              },
            })
          : null;
        const nom = s?.contactName ? decryptPii(s.contactName).trim() : "";
        const email = s?.contactEmail ? decryptPii(s.contactEmail).trim() : "";
        if (!d || !s || !nom || !EMAIL.test(email)) return refus(MESSAGE_PERSONNE_MANQUANTE);
        // SIRET saisi différent de celui de la demande : même SIREN = permis (avertissement),
        // autre SIREN = refus.
        const sirenDemande = sirenNormalise(d.siren ?? d.siret);
        if (sirenDemande && sirenDemande !== siren)
          return refus(MESSAGE_SIRET_DIFFERENT, CODE_SIRET_DIFFERENT);
        if (sirenDemande && d.siret && d.siret !== siret)
          avertissement = AVERTISSEMENT_AUTRE_ETABLISSEMENT;
        personne = {
          denomination: (s.companyName ?? "").trim(),
          nom,
          email,
          telephone: s.contactPhone ? decryptPii(s.contactPhone).trim() || null : null,
        };
        if (!personne.denomination) {
          const r = await lireEtablissementParSiret(siret);
          if (!r.ok || !r.entreprise.denomination) return refus(MESSAGE_SIRET_INCONNU);
          personne.denomination = r.entreprise.denomination;
        }
        // Le lien ne vaut que pour la page de CE collaborateur : sinon la fenêtre d'une autre page
        // serait lue pour cette présentation.
        if (d.apporteurId === e.apporteurId && d.presentationId === null) demandeALier = d.id;
      } else {
        personne = {
          denomination: denominationRegistre,
          nom: (e.personneNom ?? "").trim(),
          email: (e.personneEmail ?? "").trim(),
          telephone: e.personneTelephone?.trim() || null,
        };
      }

      // Même entreprise que l'apporteur (SIREN de sa fiche) : confirmation explicite exigée, AVANT toute
      // écriture. Deux SIREN vides ne sont jamais égaux (`recouperApporteur`).
      const memeEntreprise = recouperApporteur({
        apporteur: { emailHash: null, telephone: null, siren: sirenApporteur },
        presentee: { emailHash: null, telephone: null, siren },
      }).certain.includes("meme-siren");
      if (memeEntreprise && e.confirmeMemeEntreprise !== true)
        return refus(MESSAGE_MEME_ENTREPRISE, CODE_CONFIRMATION_MEME_ENTREPRISE);

      const c = await tx.presentationEntreprise.create({
        data: {
          apporteurId: e.apporteurId,
          siren,
          statut: "confirmee",
          denomination: personne.denomination.slice(0, 250),
          personneNom: encryptPii(personne.nom),
          personneEmail: encryptPii(personne.email),
          personneEmailHash: hashEmailForLookup(personne.email) || null,
          personneTelephone: personne.telephone ? encryptPii(personne.telephone) : null,
          recueAt: maintenant,
          confirmeeAt: maintenant,
          protegeeJusquAt: finDeProtectionRendezVous(maintenant),
          note: NOTE_AFFECTATION,
        },
        select: { id: true },
      });
      await enregistrerEtablissement(c.id, siret, false, tx);
      if (regle === "rendez_vous") {
        // Réservation déjà validée : la présentation confirmée est couverte, aucune commande ne la revalide.
        await tx.presentationReservation.create({
          data: {
            presentationId: c.id,
            regle: "rendez_vous",
            reserveeJusquAt: finReservation(maintenant),
            valideeAt: maintenant,
            validationSource: "affectation",
            valideeParId: e.parId,
            validationMotif: motif.slice(0, 200),
          },
        });
      }
      await tx.apporteurAffectationForcee.create({
        data: {
          apporteurId: e.apporteurId,
          siren,
          siret,
          presentationId: c.id,
          demandeId: e.demandeId ?? null,
          motif,
          parId: e.parId,
          autreOccupant: false,
          autreOccupantConfirmeAt: null,
        },
      });
      if (demandeALier)
        await tx.teamMemberDemande.updateMany({
          where: { id: demandeALier, apporteurId: e.apporteurId, presentationId: null },
          data: { presentationId: c.id },
        });
      // Point d'extension : fin de la prise en charge du nouveau régime, à poser ici (autre lot).
      return {
        ok: true as const,
        presentationId: c.id,
        prenom: prenomCollaborateur,
        ...(avertissement ? { avertissement } : {}),
        confirmeMeme: memeEntreprise,
      };
    }, OPTIONS_SERIALIZABLE),
  ).catch((err: unknown) => {
    if (err instanceof ConflitSerialisationError) return refus(MESSAGE_CONFLIT_SERIALISATION);
    throw err;
  });
  if (!fait.ok) return fait;
  if ("dejaFait" in fait && fait.dejaFait) return fait;
  const { confirmeMeme, ...resultat } = fait as typeof fait & { confirmeMeme?: boolean };

  // Hors transaction : l'écriture est faite, rien de ce qui suit ne la défait.
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: e.parId,
        action: "presentation.affectation_forcee",
        targetType: "presentation_entreprise",
        targetId: fait.presentationId,
        // Jamais le motif ni un nom.
        changes: {
          apporteurId: e.apporteurId,
          siren,
          ...(e.evenementId ? { evenementId: e.evenementId } : {}),
          // Code seul : la confirmation « même entreprise que l'apporteur » est tracée.
          ...(confirmeMeme ? { confirmation: CODE_CONFIRMATION_MEME_ENTREPRISE } : {}),
        },
      },
    });
  } catch {
    // La trace d'activité manque ; la table des affectations porte déjà le geste.
  }
  try {
    await annoncerAttribution(fait.presentationId, "confirmee");
  } catch {
    // Fail-soft : `annoncerAttribution` ne lève pas, cette garde couvre une panne inattendue.
  }
  return resultat;
}
