import "server-only";
// Circuit « photo de l'apporteur » (A0-01, PLAN § 4). ÉTEINT par défaut (`equipe.photo_auto`) et SANS APPELANT
// dans cette PR : rien ne change en production tant qu'une action de l'espace ne l'appelle pas ET que l'interrupteur
// est allumé. Ce module ne lit aucune session : l'appelant a déjà prouvé qui est le dossier.
//
// Garanties : examen synchrone (20 s) ; au moindre doute, refus poli et RIEN de publié ; 3 changements par jour de
// Paris sous verrou de fiche ; `TeamMember` pointeur unique ; aucun fichier effacé (mise à l'écart seulement) ;
// aucun traitement de photo dans le worker ; journaux sans nom, chemin ni réponse de modèle.
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { alerterRetraitPhotoConsole } from "@/features/apporteurs-reseau/alerte-telegram";
import { prisma } from "@/lib/prisma";
import { photoAutoActive } from "@/server/equipe/interrupteurs";
import { estMotifRetraitPhotoConsole } from "@/features/apporteurs-reseau/page-equipe-regles";

import { nomDisque } from "../photo-variantes";
import { preparerCandidate, type Candidate } from "./candidate";
import {
  CHANGEMENTS_PAR_JOUR,
  EXAMENS_PAR_JOUR,
  EXAMEN_ABANDON_MS,
  estEligibleAuRetour,
  type EtatPhotoEspace,
  type LignePhoto,
  type MotifRefusAuto,
  type RaisonNonPublication,
} from "./etats";
import { examinerPhotoSeule, type ResultatExamen } from "./examen";
import {
  dossierEcarte,
  ecartees,
  ecrireOriginalPrive,
  ecrireVariantesPubliques,
  mettreALEcart,
  originalLisible,
  ramener,
} from "./fichiers";
import { debutJourParis } from "./jour-paris";
import {
  SELECT_FICHE,
  apresPublication,
  compterChangements,
  evenement,
  ficheBloquee,
  publierDansTransaction,
  purgerApresChangement,
  reprendreExistant,
  verrouillerFiche,
  type Fiche,
} from "./publier";
import { TEXTES_PHOTO, texteRefus } from "./textes";

export interface DossierPhoto {
  /** Identifiant du dossier apporteur : vient du lien d'espace, jamais du client. */
  id: string;
  prenom: string;
  nom: string;
}

export interface ResultatPhotoAuto {
  etat: EtatPhotoEspace;
  message: string;
  motif?: MotifRefusAuto;
  /** Où la photo apparaît (réponse « mise à jour partout »). */
  endroits?: string[];
}

const indisponible = (): ResultatPhotoAuto => ({
  etat: "verification_indisponible",
  message: TEXTES_PHOTO.indisponible,
});
const limite = (): ResultatPhotoAuto => ({ etat: "limite_du_jour", message: TEXTES_PHOTO.limite });
const refus = (motif: MotifRefusAuto): ResultatPhotoAuto => ({
  etat: "a_refaire",
  message: texteRefus(motif),
  motif,
});
const codeCourt = (e: unknown): string =>
  (e as { code?: string })?.code ?? (e as Error)?.name ?? "inconnue";

function lireFiche(dossierId: string): Promise<Fiche | null> {
  return prisma.teamMember.findUnique({
    where: { apporteurReseauId: dossierId },
    select: SELECT_FICHE,
  });
}

/** Une ligne « en examen » de plus de 10 minutes est une requête morte : abandon. */
async function abandonnerAnciennes(memberId: string, maintenant: Date): Promise<void> {
  await prisma.teamMemberPhoto.updateMany({
    where: {
      memberId,
      etat: "en_examen",
      creeAt: { lt: new Date(maintenant.getTime() - EXAMEN_ABANDON_MS) },
    },
    data: { etat: "non_publiee", raisonNonPublication: "abandon" },
  });
}

async function limiteAtteinte(memberId: string, maintenant: Date): Promise<boolean> {
  if ((await compterChangements(prisma, memberId, maintenant)) >= CHANGEMENTS_PAR_JOUR) return true;
  const examens = await prisma.teamMemberPhoto.count({
    where: { memberId, examenAt: { gte: debutJourParis(maintenant) } },
  });
  return examens >= EXAMENS_PAR_JOUR;
}

function endroits(f: Fiche): string[] {
  return ["espace", ...(f.status === "publie" ? ["page_publique"] : []), "images_reseaux"];
}

function reponseSucces(f: Fiche, message?: string): ResultatPhotoAuto {
  return {
    etat: "mise_a_jour_partout",
    message:
      message ??
      `${TEXTES_PHOTO.succes} ${f.status === "publie" ? TEXTES_PHOTO.succesEndroits : TEXTES_PHOTO.succesSansPage}`,
    endroits: endroits(f),
  };
}

function champsExamen(ex: ResultatExamen, maintenant: Date) {
  const mesure = ex.mesure;
  return {
    examenVerdict: ex.verdict,
    examenCodes: ex.verdict === "refus" ? ex.codes : [],
    ...(mesure
      ? {
          examenModele: mesure.modele,
          examenVersion: mesure.version,
          examenDureeMs: mesure.dureeMs,
          examenAt: maintenant,
        }
      : {}),
  };
}

// ───────────────────────────── changer ─────────────────────────────

export async function changerPhotoApporteur(e: {
  dossier: DossierPhoto;
  octets: Buffer;
  origine: "espace" | "ma_page";
}): Promise<ResultatPhotoAuto> {
  const maintenant = new Date();
  if (!(await photoAutoActive())) return indisponible();
  const fiche = await lireFiche(e.dossier.id);
  if (!fiche) return { etat: "verification_indisponible", message: TEXTES_PHOTO.sansFiche };
  if (ficheBloquee(fiche)) return indisponible();
  await abandonnerAnciennes(fiche.id, maintenant);
  if (await limiteAtteinte(fiche.id, maintenant)) return limite();

  const cand = await preparerCandidate(e.octets);
  if (!cand.ok) return { etat: "a_refaire", message: cand.erreur };

  let ligneId: string | null = null;
  let jetonEcrit: string | null = null;
  try {
    const originalPath = await ecrireOriginalPrive(cand.original, cand.format);
    const ligne = await prisma.teamMemberPhoto.create({
      data: {
        memberId: fiche.id,
        apporteurId: e.dossier.id,
        etat: "en_examen",
        origine: e.origine,
        originalPath,
        format: cand.format,
        largeur: cand.largeur,
        hauteur: cand.hauteur,
        octets: cand.octets,
        nettete: cand.nettete,
        empreinte: cand.empreinte,
      },
    });
    ligneId = ligne.id;
    await evenement(prisma, fiche.id, "photo_candidate_deposee", "personne", { photoId: ligne.id });

    // Netteté insuffisante : refus local, sans appel au modèle ni coût.
    if (cand.flou) {
      await prisma.teamMemberPhoto.update({
        where: { id: ligne.id },
        data: {
          etat: "refusee",
          refusMotif: "floue",
          examenVerdict: "refus",
          examenCodes: ["floue"],
        },
      });
      await evenement(prisma, fiche.id, "photo_refusee_auto", "personne", {
        photoId: ligne.id,
        motif: "floue",
      });
      return refus("floue");
    }

    const ex = await examinerPhotoSeule({ image: cand.p640, memberId: fiche.id });
    if (ex.verdict === "refus") {
      await prisma.teamMemberPhoto.update({
        where: { id: ligne.id },
        data: { etat: "refusee", refusMotif: ex.motif, ...champsExamen(ex, new Date()) },
      });
      await evenement(prisma, fiche.id, "photo_refusee_auto", "personne", {
        photoId: ligne.id,
        motif: ex.motif,
      });
      return refus(ex.motif);
    }
    if (ex.verdict === "indisponible") {
      return await nonPubliee(fiche.id, ligne.id, ex.raison, champsExamen(ex, new Date()));
    }

    // « ok » explicite : on écrit les variantes publiques (non servies tant que rien ne pointe dessus), puis on publie.
    const jeton = randomBytes(16).toString("hex");
    jetonEcrit = jeton;
    await ecrireVariantesPubliques(jeton, cand.traitee);
    await prisma.teamMemberPhoto.update({
      where: { id: ligne.id },
      data: champsExamen(ex, new Date()),
    });
    const publie = await prisma.$transaction((tx) =>
      publierDansTransaction(tx, {
        fiche,
        ligneId: ligne.id,
        jeton,
        action: "photo_publiee_auto",
        maintenant: new Date(),
      }),
    );
    if (!publie.ok) {
      await mettreALEcart(jeton);
      return await nonPubliee(
        fiche.id,
        ligne.id,
        publie.raison === "limite" ? "limite" : "erreur",
        {},
      );
    }
    await apresPublication({
      fiche,
      ancienJeton: publie.ancienJeton,
      photoId: ligne.id,
      dossier: e.dossier,
      evenement: "publiee",
    });
    return reponseSucces(fiche);
  } catch (err) {
    console.error("[photo-auto] changement impossible", codeCourt(err));
    try {
      if (jetonEcrit) await mettreALEcart(jetonEcrit);
      if (ligneId) await nonPubliee(fiche.id, ligneId, "erreur", {});
    } catch {
      // Journal en échec : la photo actuelle reste en place, c'est l'essentiel.
    }
    return indisponible();
  }
}

/** Ligne gardée à l'écart, `TeamMember` intact, réponse neutre. Le « limite » ne compte pas dans les 3 changements. */
async function nonPubliee(
  memberId: string,
  ligneId: string,
  raison: RaisonNonPublication,
  champs: Record<string, unknown>,
): Promise<ResultatPhotoAuto> {
  await prisma.teamMemberPhoto.update({
    where: { id: ligneId },
    data: { etat: "non_publiee", raisonNonPublication: raison, ...champs },
  });
  await evenement(prisma, memberId, "photo_non_examinee", "personne", { photoId: ligneId, raison });
  return raison === "limite" ? limite() : indisponible();
}

// ───────────────────────────── revenir ─────────────────────────────

/** Trie les lignes éligibles de la plus récente à la plus ancienne ; garde la première dont les fichiers existent. */
async function precedenteUtilisable(
  memberId: string,
): Promise<(LignePhoto & { jeton: string | null; originalPath: string | null }) | null> {
  const lignes = (await prisma.teamMemberPhoto.findMany({
    where: { memberId },
  })) as unknown as Array<LignePhoto & { jeton: string | null; originalPath: string | null }>;
  const candidates = lignes
    .filter(estEligibleAuRetour)
    .sort(
      (a, b) =>
        (b.retireeAt ?? b.remplaceeAt)!.getTime() - (a.retireeAt ?? a.remplaceeAt)!.getTime(),
    );
  for (const l of candidates) {
    if ((l.jeton && (await ecartees(l.jeton))) || (await originalLisible(l.originalPath))) return l;
  }
  // Rien de lisible (fichiers perdus) : pas de précédente utilisable.
  return null;
}

export async function revenirPhotoPrecedente(e: {
  dossier: DossierPhoto;
}): Promise<ResultatPhotoAuto> {
  const maintenant = new Date();
  if (!(await photoAutoActive())) return indisponible();
  const fiche = await lireFiche(e.dossier.id);
  if (!fiche) return { etat: "verification_indisponible", message: TEXTES_PHOTO.sansFiche };
  if (ficheBloquee(fiche)) return indisponible();
  await abandonnerAnciennes(fiche.id, maintenant);
  if (await limiteAtteinte(fiche.id, maintenant)) return limite();

  const cible = await precedenteUtilisable(fiche.id);
  if (!cible) return { etat: "photo_en_place", message: TEXTES_PHOTO.aucunePrecedente };

  let jeton: string | null = null;
  let neuf = false;
  try {
    // Arbitrage 0e du 10/12 : le retour est examiné, comme un dépôt. Image : la variante 640 gardée à l'écart,
    // sinon recalculée depuis l'original privé.
    let image: Buffer;
    let regeneree: Extract<Candidate, { ok: true }> | null = null;
    if (cible.jeton && (await ecartees(cible.jeton))) {
      image = await readFile(
        join(dossierEcarte(cible.jeton), nomDisque(cible.jeton, 640, "webp", false)),
      );
    } else {
      const c = await preparerCandidate(await readFile(cible.originalPath!));
      if (!c.ok) return indisponible();
      regeneree = c;
      image = c.p640;
    }
    const ex = await examinerPhotoSeule({ image, memberId: fiche.id });
    if (ex.verdict === "refus") {
      await evenement(prisma, fiche.id, "photo_refusee_auto", "personne", {
        photoId: cible.id,
        motif: ex.motif,
        retour: true,
      });
      return refus(ex.motif);
    }
    if (ex.verdict === "indisponible") {
      await evenement(prisma, fiche.id, "photo_non_examinee", "personne", {
        photoId: cible.id,
        raison: ex.raison,
        retour: true,
      });
      return indisponible();
    }

    if (regeneree === null) {
      jeton = cible.jeton!;
      await ramener(jeton);
    } else {
      // Plus de fichiers à l'écart : variantes régénérées depuis l'original, sous un jeton NEUF.
      jeton = randomBytes(16).toString("hex");
      neuf = true;
      await ecrireVariantesPubliques(jeton, regeneree.traitee);
    }
    const jetonFinal = jeton;
    const publie = await prisma.$transaction((tx) =>
      publierDansTransaction(tx, {
        fiche,
        ligneId: cible.id,
        jeton: jetonFinal,
        action: "photo_revenue",
        maintenant: new Date(),
      }),
    );
    if (!publie.ok) {
      await mettreALEcart(jetonFinal);
      return publie.raison === "limite" ? limite() : indisponible();
    }
    await apresPublication({
      fiche,
      ancienJeton: publie.ancienJeton,
      photoId: cible.id,
      dossier: e.dossier,
      evenement: "revenue",
    });
    return reponseSucces(fiche, TEXTES_PHOTO.retour);
  } catch (err) {
    console.error("[photo-auto] retour impossible", codeCourt(err));
    try {
      if (jeton && neuf) await mettreALEcart(jeton);
    } catch {
      // sans effet public
    }
    return indisponible();
  }
}

// ───────────────────────────── retraits ─────────────────────────────

/** Pointeur remis aux initiales. Le retrait par la personne retire aussi son accord ; celui de la console le garde. */
function pointeurRetire(parLaPersonne: boolean) {
  return {
    photoKind: "avatar",
    photoStoragePath: null,
    photoUrl256: null,
    photoUrl1024: null,
    photoEtat: "aucune",
    photoValideeAt: null,
    photoValideeParAdminId: null,
    ...(parLaPersonne ? { photoConsentAt: null, photoConsentVersion: null } : {}),
  };
}

export async function retirerPhotoParLaPersonne(e: {
  dossier: DossierPhoto;
}): Promise<ResultatPhotoAuto> {
  const maintenant = new Date();
  if (!(await photoAutoActive())) return indisponible();
  const fiche = await lireFiche(e.dossier.id);
  if (!fiche) return { etat: "verification_indisponible", message: TEXTES_PHOTO.sansFiche };
  if (ficheBloquee(fiche)) return indisponible();
  try {
    const res = await prisma.$transaction(async (tx) => {
      await verrouillerFiche(tx, fiche.id);
      await reprendreExistant(tx, fiche, maintenant);
      const actuelle = await tx.teamMemberPhoto.findFirst({
        where: { memberId: fiche.id, etat: "publiee" },
      });
      if (!actuelle) return null;
      const maj = await tx.teamMember.updateMany({
        where: { id: fiche.id, updatedAt: fiche.updatedAt, erasureRequestedAt: null },
        data: pointeurRetire(true),
      });
      if (maj.count !== 1) return null;
      await tx.teamMemberPhoto.update({
        where: { id: actuelle.id },
        data: {
          etat: "retiree",
          retireeAt: maintenant,
          retraitOrigine: "personne",
          retireePar: "personne",
        },
      });
      await evenement(tx, fiche.id, "photo_retiree_personne", "personne", { photoId: actuelle.id });
      return actuelle.jeton ?? null;
    });
    if (res === null) return { etat: "sans_photo", message: TEXTES_PHOTO.retrait };
    await purgerApresChangement(fiche, res);
    return { etat: "retiree_par_moi", message: TEXTES_PHOTO.retrait };
  } catch (err) {
    console.error("[photo-auto] retrait impossible", codeCourt(err));
    return indisponible();
  }
}

export type ResultatRetraitConsole =
  | {
      ok: true;
      photoId: string;
      /** La photo précédente a été remise à la place (sinon : initiales). */
      remise: boolean;
    }
  | { ok: false; erreur: string; code?: "deja_retiree" };

/**
 * Retrait depuis la console (acte `retirer_photo_apporteur`, vérifié par l'appelant AVANT toute lecture).
 * Jamais d'effacement : la photo est mise à l'écart, l'original reste. Initiales à la place, accord gardé,
 * `photoEffaceeAt` NON posé (c'est le champ de la fin de contrat).
 *
 * DS-25 (bloc EXEC-DESIGN, qui l'emporte sur l'arbitrage C-1 de 0e : il n'est pas une décision de Will) : si la photo
 * retirée était celle en place et qu'une photo PRÉCÉDENTE déjà examinée est disponible, elle est REMISE à sa place,
 * partout, sans nouvel examen et sans compter dans les 3 changements du jour de la personne. Sinon : initiales.
 * Une alerte « Message apporteur » (Telegram existant) dit ce qui a été fait, avec prénom + initiale seulement.
 */
/**
 * Après un retrait console de la photo en place : remet la plus récente photo « précédente » dont l'examen est acquis
 * et dont les fichiers existent. Jamais une photo retirée par la personne (elle a voulu ses initiales). Sans examen
 * neuf (déjà examinée), hors limite du jour. Jamais bloquant : au moindre souci, les initiales restent.
 */
async function remettrePrecedenteApresRetraitConsole(
  memberId: string,
  apporteurId: string,
  adminUserId: string,
): Promise<boolean> {
  let jeton: string | null = null;
  let neuf = false;
  try {
    const lignes = (await prisma.teamMemberPhoto.findMany({
      where: { memberId, etat: "precedente" },
    })) as unknown as Array<LignePhoto & { jeton: string | null; originalPath: string | null }>;
    const candidates = lignes
      .filter((l) => l.examenVerdict === "ok" || l.examenVerdict === "humain")
      .sort((a, b) => (b.remplaceeAt?.getTime() ?? 0) - (a.remplaceeAt?.getTime() ?? 0));
    let cible: (typeof candidates)[number] | null = null;
    for (const l of candidates) {
      if ((l.jeton && (await ecartees(l.jeton))) || (await originalLisible(l.originalPath))) {
        cible = l;
        break;
      }
    }
    if (!cible) return false;
    const fiche = await lireFiche(apporteurId);
    if (!fiche || ficheBloquee(fiche)) return false;
    if (cible.jeton && (await ecartees(cible.jeton))) {
      jeton = cible.jeton;
      await ramener(jeton);
    } else {
      const c = await preparerCandidate(await readFile(cible.originalPath!));
      if (!c.ok) return false;
      jeton = randomBytes(16).toString("hex");
      neuf = true;
      await ecrireVariantesPubliques(jeton, c.traitee);
    }
    const jetonFinal = jeton;
    const cibleId = cible.id;
    const publie = await prisma.$transaction((tx) =>
      publierDansTransaction(tx, {
        fiche,
        ligneId: cibleId,
        jeton: jetonFinal,
        action: "photo_remise_console",
        maintenant: new Date(),
        acteur: adminUserId,
      }),
    );
    if (!publie.ok) {
      await mettreALEcart(jetonFinal);
      return false;
    }
    await purgerApresChangement(fiche, publie.ancienJeton);
    return true;
  } catch (err) {
    console.error("[photo-auto] remise impossible", codeCourt(err));
    try {
      if (jeton && neuf) await mettreALEcart(jeton);
    } catch {
      // sans effet public
    }
    return false;
  }
}

export async function retirerPhotoParLaConsole(e: {
  apporteurId: string;
  photoId?: string;
  motif: string;
  adminUserId: string;
}): Promise<ResultatRetraitConsole> {
  if (!estMotifRetraitPhotoConsole(e.motif))
    return { ok: false, erreur: "Motif de retrait inconnu." };
  const maintenant = new Date();
  const fiche = await lireFiche(e.apporteurId);
  if (!fiche) return { ok: false, erreur: "Aucune fiche équipe pour cet apporteur." };
  if (ficheBloquee(fiche)) return { ok: false, erreur: "Fiche retirée ou en cours d'effacement." };
  try {
    const res = await prisma.$transaction(async (tx) => {
      await verrouillerFiche(tx, fiche.id);
      await reprendreExistant(tx, fiche, maintenant);
      const cible = e.photoId
        ? await tx.teamMemberPhoto.findUnique({ where: { id: e.photoId } })
        : await tx.teamMemberPhoto.findFirst({ where: { memberId: fiche.id, etat: "publiee" } });
      // Une photo d'une autre fiche, ou dans un autre état, n'existe pas pour cette action.
      if (
        !cible ||
        cible.memberId !== fiche.id ||
        (cible.etat !== "publiee" && cible.etat !== "precedente")
      )
        return null;
      const etaitPubliee = cible.etat === "publiee";
      if (etaitPubliee) {
        const maj = await tx.teamMember.updateMany({
          where: { id: fiche.id, updatedAt: fiche.updatedAt, erasureRequestedAt: null },
          data: pointeurRetire(false),
        });
        if (maj.count !== 1) return null;
      }
      await tx.teamMemberPhoto.update({
        where: { id: cible.id },
        data: {
          etat: "retiree",
          retireeAt: maintenant,
          retraitOrigine: "console",
          retireePar: e.adminUserId,
          retraitMotif: e.motif,
        },
      });
      await evenement(tx, fiche.id, "photo_retiree_console", e.adminUserId, {
        photoId: cible.id,
        motif: e.motif,
      });
      await tx.activityLog.create({
        data: {
          adminUserId: e.adminUserId,
          action: "apporteur_reseau.photo_retiree_console",
          targetType: "apporteur_reseau",
          targetId: e.apporteurId,
          changes: { membreId: fiche.id, photoId: cible.id, motif: e.motif, supprime: false },
        },
      });
      return {
        photoId: cible.id,
        jeton: etaitPubliee ? (cible.jeton ?? null) : null,
        etaitPubliee,
      };
    });
    if (res === null)
      return { ok: false, erreur: "Photo introuvable ou déjà retirée.", code: "deja_retiree" };
    if (res.etaitPubliee) await purgerApresChangement(fiche, res.jeton);
    const remise = res.etaitPubliee
      ? await remettrePrecedenteApresRetraitConsole(fiche.id, e.apporteurId, e.adminUserId)
      : false;
    try {
      // Ne lève jamais. Prénom et début du numéro de dossier seulement (jamais le nom, ni la photo).
      await alerterRetraitPhotoConsole({
        photoId: res.photoId,
        apporteurId: e.apporteurId,
        prenom: fiche.firstName,
        remise,
      });
    } catch {
      // Telegram muet : le retrait reste fait.
    }
    return { ok: true, photoId: res.photoId, remise };
  } catch (err) {
    console.error("[photo-auto] retrait console impossible", codeCourt(err));
    return { ok: false, erreur: "Retrait impossible pour le moment." };
  }
}

// ───────────────────────────── lecture ─────────────────────────────

export interface PhotoHistorique {
  id: string;
  etat: string;
  origine: string;
  examenVerdict: string | null;
  refusMotif: string | null;
  raisonNonPublication: string | null;
  retraitOrigine: string | null;
  retraitMotif: string | null;
  creeAt: Date;
  publieeAt: Date | null;
  retireeAt: Date | null;
}

/** Métadonnées seulement (jamais le jeton, le chemin ni les octets), pour l'espace et l'écran C-08. */
export async function lireHistoriquePhotos(memberId: string): Promise<PhotoHistorique[]> {
  const lignes = await prisma.teamMemberPhoto.findMany({
    where: { memberId },
    orderBy: { creeAt: "desc" },
    select: {
      id: true,
      etat: true,
      origine: true,
      examenVerdict: true,
      refusMotif: true,
      raisonNonPublication: true,
      retraitOrigine: true,
      retraitMotif: true,
      creeAt: true,
      publieeAt: true,
      retireeAt: true,
    },
  });
  return lignes;
}
