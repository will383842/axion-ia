/**
 * Réseau d'apporteurs (démarrage manuel) — lecture et écriture en base.
 *
 * Nom, e-mail, téléphone, IBAN de l'apporteur et coordonnées des personnes présentées
 * sont CHIFFRÉS (`encryptPii`) ; l'e-mail porte en plus son empreinte de recherche
 * (`hashEmailForLookup`), qui sert à l'export et à l'effacement RGPD.
 *
 * Node runtime (Prisma). Stub-aware : au build, le client Prisma factice rend des listes vides.
 */

import "server-only";
import { cache } from "react";

import { prisma } from "@/lib/prisma";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import {
  TAILLE_MAX_PIECE,
  alerteAntivirusLimitee,
  controlerPiece,
} from "@/server/pieces/depot-controle";
import {
  marquerAControler,
  prevenirFichierAControler,
} from "@/server/securite/fichiers-a-controler";
import { detecterType } from "@/server/pieces/photo-mobile";
import type {
  ApporteurReseauStatut,
  RegimeTvaApporteur,
  StatutPieceApporteur,
  TypePieceApporteur,
} from "../../../prisma/generated/client";

import { alerteInterne } from "./alerte-interne";
import { separerNom } from "./separer-nom";
import { sortirCandidatDeLaCorbeille } from "./sortir-candidat-corbeille";
import { rattacherPresentation } from "./presentation-lien";
import { alerterPieceVigilance } from "./alerte-vigilance";
import { chiffrerContenuPiece } from "./pieces-chiffrement";
import { jetonDossierValide, lienDossierBienForme } from "./jeton";
import { JETON_EMPRUNT } from "./emprunt/jeton-emprunt";
import { lienConcerne, lienExpire, origineEnBase } from "./expiration-lien";
import {
  estStatutJuridique,
  ibanValide,
  LIBELLE_PIECE,
  PIECES_VIGILANCE,
  type TypePiece,
} from "./regles";
import { CLE_KBIS_DEMANDE_AT } from "./marqueur-registre";
import { numeroTvaValide } from "./regles-dossier";
import { signalerErreurReseau } from "./signaler";
import { enregistrerSiret, siretDe } from "./siret-apporteur";
import {
  CLE_REGISTRE_INDISPONIBLE,
  CLE_REGISTRE_RAISON,
  etatDeLaPage,
  registreIndisponibleMarque,
  vigilanceDemandee,
  type RaisonRegistre,
} from "./signature-regles";
import { facturesAGarder } from "./espace-solde";
import { argentEnJeu, retraitDe } from "./retrait";
import { validationParRendezVousActive } from "./interrupteur-rendez-vous";
import { articleProduitsNouveaux } from "./article-produits-nouveaux";
import { lireAvenantEnregistre } from "./avenant/depot";
import {
  regleDe,
  versionAuMoins,
  type RegleAttribution,
  avenantEnVigueur,
} from "./regle-attribution";
import { lireIbanClair } from "./iban-purge";
import { depotAutorise, MESSAGE_DOSSIER_FERME } from "./dossier-ferme";

// Antivirus muet : une alerte Sentry par 15 minutes au plus (garde en mémoire), sans donnée
// personnelle — la garde est celle du dépôt commun (FAC-6), le canal celui du réseau.
const alerteAntivirus = alerteAntivirusLimitee(() =>
  signalerErreurReseau("antivirus indisponible", new Error("pièce reçue : antivirus muet")),
);

/** Antivirus muet : une alerte Sentry par 15 minutes au plus (garde en mémoire), sans donnée personnelle. */
export function alerterAntivirusIndisponible(maintenant: number = Date.now()): boolean {
  return alerteAntivirus.alerter(maintenant);
}

/** Réservé aux tests : remet la garde à zéro. */
export function reinitialiserAlerteAntivirus(): void {
  alerteAntivirus.reinitialiser();
}

/** Taille maximale d'une pièce déposée (10 Mo : une photo de téléphone y tient). */
export { TAILLE_MAX_PIECE };

// ── Création ─────────────────────────────────────────────────────────────

/**
 * Ouvre (ou retrouve) le dossier d'un apporteur à partir de sa candidature.
 * Idempotent : une même adresse e-mail n'ouvre qu'un dossier.
 */
export async function ouvrirDossierDepuisCandidature(
  submissionId: string,
  options: { creer?: boolean } = {},
): Promise<
  | {
      ok: true;
      apporteurId: string;
      versionLien: number;
      email: string;
      prenom: string;
      /** Où en est le dossier (un dossier déjà signé ne reçoit plus « complétez… »). */
      statut: string;
    }
  | { ok: false; message: string; ferme?: true; refuseLe?: Date | null }
> {
  const s = await prisma.submission.findUnique({
    where: { id: submissionId },
    select: { id: true, contactName: true, contactEmail: true, contactPhone: true },
  });
  if (!s) return { ok: false, message: "Candidature introuvable." };
  const email = decryptPii(s.contactEmail)?.trim() ?? "";
  const emailHash = hashEmailForLookup(email);
  if (!email || !emailHash)
    return { ok: false, message: "Cette candidature n'a pas d'adresse e-mail utilisable." };
  // Le dossier se retrouve d'abord par la candidature (`submissionId`), puis par l'empreinte de
  // l'adresse : après un changement d'e-mail, l'empreinte de la fiche n'est plus celle de la
  // candidature, et chercher par l'empreinte seule ouvrirait un doublon (P2002 sur `submissionId`).
  const existants = await prisma.apporteurReseau.findMany({
    where: { OR: [{ submissionId: s.id }, { emailHash }] },
    select: {
      id: true,
      versionLien: true,
      prenom: true,
      statut: true,
      refuseAt: true,
      submissionId: true,
      email: true,
    },
    take: 2,
  });
  // submissionId d'abord, puis empreinte (comportement changé le 12/12/2026).
  const existant = existants.find((e) => e.submissionId === s.id) ?? existants[0] ?? null;
  if (existant && existant.statut === "refuse" && options.creer !== false) {
    // Dossier refusé puis « Retenu » plus tard : on le rouvre PROPREMENT. Le lien envoyé au
    // refus est mort (`versionLien` incrémentée) ; on en ouvre un nouveau, et les pièces
    // purgées au refus doivent être redéposées.
    const maintenant = new Date();
    const rouvert = await prisma.$transaction(
      async (tx) => {
        await tx.pieceApporteur.updateMany({
          where: { apporteurId: existant.id, type: { in: ["identite", "rib"] }, remplaceeAt: null },
          data: { remplaceeAt: maintenant },
        });
        return tx.apporteurReseau.update({
          where: { id: existant.id },
          data: {
            statut: "dossier_en_cours",
            refuseAt: null,
            dernierMessage: null,
            versionLien: { increment: 1 },
          },
          select: { versionLien: true },
        });
      },
      { timeout: 15_000 },
    );
    return {
      ok: true,
      apporteurId: existant.id,
      versionLien: rouvert.versionLien,
      statut: "dossier_en_cours",
      email: decryptPii(existant.email) ?? email,
      prenom: decryptPii(existant.prenom) ?? "",
    };
  }
  // 🔴 Un lien vers un dossier que la page refuse (résilié : `etatDeLaPage` → neutre →
  // 404) ne doit JAMAIS partir (2026-10-07). Le rouvrir demanderait de défaire la
  // signature d'un contrat terminé : c'est une décision humaine, pas un effet de bord
  // de « Retenu ». L'e-mail part donc sans bouton, et la console le dit.
  // Refusé, en APERÇU (`creer: false`) : son ancien lien est mort, il ne sera rouvert
  // qu'à l'envoi — l'aperçu montre le lien d'exemple, pas l'ancien lien (404).
  if (existant && existant.statut === "refuse") {
    return {
      ok: false,
      message: "Dossier refusé : il sera rouvert à l'envoi.",
      refuseLe: existant.refuseAt ?? null,
    };
  }
  if (existant && etatDeLaPage(existant.statut) === "neutre") {
    return {
      ok: false,
      ferme: true,
      message:
        "Le dossier d'apporteur de cette personne est fermé (contrat résilié) : l'e-mail part sans lien de dossier. Un contrat résilié ne se rouvre pas depuis la console ; pour reprendre cette personne, écrivez-lui directement.",
    };
  }
  if (existant) {
    return {
      ok: true,
      apporteurId: existant.id,
      versionLien: existant.versionLien,
      statut: existant.statut,
      email: decryptPii(existant.email) ?? email,
      prenom: decryptPii(existant.prenom) ?? "",
    };
  }
  // `creer: false` (aperçu de la console) : on lit, on n'écrit rien.
  if (options.creer === false) return { ok: false, message: "Dossier pas encore ouvert." };
  const { prenom, nom } = separerNom(decryptPii(s.contactName) ?? "");
  // Même verrou de ligne que la corbeille et l'effacement : une fiche qu'on met à la corbeille ou
  // qu'on efface au même instant attend la fin de cette transaction (et inversement). La fiche est
  // relue sous verrou : à la corbeille ou disparue, aucun dossier n'est créé.
  const resultat = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM submissions WHERE id = ${s.id}::uuid FOR UPDATE`;
      const fiche = await tx.submission.findUnique({
        where: { id: s.id },
        select: { deletedAt: true },
      });
      if (!fiche) return { refus: "Candidature introuvable." };
      if (fiche.deletedAt) {
        return { refus: "Candidature à la corbeille : restaurez-la avant d'ouvrir un dossier." };
      }
      const c = await tx.apporteurReseau.create({
        data: {
          submissionId: s.id,
          prenom: encryptPii(prenom),
          nom: encryptPii(nom),
          email: encryptPii(email),
          emailHash,
          telephone: s.contactPhone ? encryptPii(decryptPii(s.contactPhone) ?? null) : null,
        },
        select: { id: true, versionLien: true },
      });
      // Une autre candidature de la même personne, restée à la corbeille, en sort.
      await sortirCandidatDeLaCorbeille(tx, c.id);
      return { cree: c };
    },
    { timeout: 15_000 },
  );
  if ("refus" in resultat) return { ok: false, message: resultat.refus as string };
  const cree = resultat.cree;
  // Après la transaction : ne lève jamais, et ne fait rien si le réglage est éteint.
  await rattacherPresentation(cree.id);
  return {
    ok: true,
    apporteurId: cree.id,
    versionLien: cree.versionLien,
    email,
    prenom,
    statut: "dossier_en_cours",
  };
}

// ── Lecture du dossier par l'apporteur (lien personnel) ──────────────────

export interface PieceVue {
  id: string;
  type: TypePiece;
  libelle?: string | null;
  statut: StatutPieceApporteur;
  motif: string | null;
  nomFichier: string;
  deposeeAt: Date;
  /** Fin de validité d'une attestation de vigilance acceptée. */
  expireAt?: Date | null;
}

export interface DossierVue {
  /**
   * Apporteur RETIRÉ du réseau avec de l'argent encore en jeu (2026-10-07) : la page ne
   * propose que le dépôt des attestations de vigilance ; signature, déclarations et
   * dossier sont refusés (page ET actions).
   */
  restreint?: true;
  /** Nouvel espace : contrat terminé et tout versé, la page ne garde que les factures et le contrat. */
  solde?: true;
  id: string;
  statut: ApporteurReseauStatut;
  versionLien: number;
  prenom: string;
  nom: string;
  email: string;
  telephone: string | null;
  siren: string | null;
  /** SIRET de l'établissement (plusieurs activités), sinon `null` (absent : pas encore lu). */
  siret?: string | null;
  denomination: string | null;
  adresse: string | null;
  codeNaf: string | null;
  statutJuridique: string | null;
  regimeTva: RegimeTvaApporteur | null;
  numeroTva: string | null;
  ibanMasque: string | null;
  ibanSaisi: boolean;
  declarations: Record<string, string>;
  /** Le registre public n'a pas répondu à l'admission (marqueur) : un Kbis peut être demandé. */
  registreIndisponible?: boolean;
  dernierMessage: string | null;
  signeParApporteurAt: Date | null;
  signeParSocieteAt: Date | null;
  /** SHA-256 du contrat contresigné (empreinte du texte signé, citée par l'avenant). */
  contratSigneSha256: string | null;
  /** Le contrat signé des deux parties existe (téléchargeable par l'apporteur). */
  aContratSigne: boolean;
  /** L'article du contrat sur les produits créés après la signature (« annexe 1, A1.8 »…). */
  articleProduitsNouveaux?: string;
  /** `regleDe(signature, interrupteur)` : « rendez_vous » ou `null` (contrat 2.6, inchangé). */
  regleAttribution?: RegleAttribution;
  /** Contrat signé en 2.8 ou après : la commission ne dépend plus de la réalisation (art. 4.2), interrupteur ou non. */
  contratDepuis2_8?: boolean;
  /** Contrat EN VIGUEUR en 2.11 ou après (la validation à la réservation du rendez-vous) : signature ou avenant pris d'effet. */
  contratSigne2_11?: boolean;
  pieces: PieceVue[];
}

function masquerIban(iban: string | null): string | null {
  if (!iban) return null;
  const s = iban.replace(/\s+/g, "");
  return `${s.slice(0, 4)} •••• •••• ${s.slice(-4)}`;
}

export async function lireDossier(apporteurId: string): Promise<DossierVue | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    include: {
      pieces: {
        // La photo n'est pas une pièce du dossier : elle n'entre dans aucune règle (complétude,
        // décision, relances, e-mails). Elle se lit à part (`lirePhotoCourante`) et se retire APRÈS
        // la requête : la valeur « photo » n'est jamais envoyée à Postgres (base pas encore migrée).
        where: { remplaceeAt: null },
        orderBy: { deposeeAt: "asc" },
        select: {
          id: true,
          type: true,
          libelle: true,
          statut: true,
          motif: true,
          nomFichier: true,
          deposeeAt: true,
          expireAt: true,
        },
      },
    },
  });
  if (!a) return null;
  const iban = lireIbanClair(a.iban);
  // Le DERNIER avenant enregistré compte (n° 2 prépare la suite) ; lu à l'instant présent.
  const avenant = await lireAvenantEnregistre(a.id);
  const maintenant = new Date();
  return {
    id: a.id,
    statut: a.statut,
    versionLien: a.versionLien,
    prenom: decryptPii(a.prenom) ?? "",
    nom: decryptPii(a.nom) ?? "",
    email: decryptPii(a.email) ?? "",
    telephone: decryptPii(a.telephone),
    siren: a.siren,
    siret: await siretDe(a.id),
    denomination: a.denomination,
    adresse: a.adresse,
    codeNaf: a.codeNaf,
    statutJuridique: a.statutJuridique,
    regimeTva: a.regimeTva,
    numeroTva: a.numeroTva,
    ibanMasque: masquerIban(iban),
    ibanSaisi: !!iban,
    declarations: (a.declarations as Record<string, string> | null) ?? {},
    registreIndisponible: registreIndisponibleMarque(
      a.declarations as Record<string, unknown> | null,
    ),
    dernierMessage: a.dernierMessage,
    signeParApporteurAt: a.signeParApporteurAt,
    signeParSocieteAt: a.signeParSocieteAt,
    contratSigneSha256: a.contratSigneSha256,
    aContratSigne: !!a.contratSigneCle,
    regleAttribution: regleDe(
      a.signatureApporteur,
      validationParRendezVousActive(),
      avenant,
      maintenant,
    ),
    contratDepuis2_8: versionAuMoins(a.signatureApporteur, "2.8"),
    articleProduitsNouveaux: articleProduitsNouveaux(
      a.signatureApporteur,
      avenantEnVigueur(avenant, maintenant),
    ),
    // La version EN VIGUEUR aujourd'hui : la signature, ou un avenant enregistré qui a pris effet (jamais un effet
    // à venir).
    contratSigne2_11: versionAuMoins(
      a.signatureApporteur,
      "2.11",
      avenantEnVigueur(avenant, maintenant),
    ),
    pieces: a.pieces
      .filter((p) => p.type !== "photo")
      .map((p) => ({ ...p, type: p.type as TypePiece })),
  };
}

/** Le dossier tel que l'apporteur le voit : les pièces « autre » (déposées par l'admin, D5) en sont exclues. */
async function lireDossierPourApporteur(id: string): Promise<DossierVue | null> {
  const vue = await lireDossier(id);
  return vue ? { ...vue, pieces: vue.pieces.filter((p) => p.type !== "autre") } : null;
}

/**
 * Ce que l'espace montre selon le statut : dossier complet, dossier RESTREINT (retiré ou
 * résilié avec de l'argent en jeu), ou `null` (page neutre). Partagé par `lireDossierParLien`
 * (après contrôle du jeton) et `lireEspacePourConsole` (sans jeton) : une seule règle.
 */
async function dossierSelonStatut(
  id: string,
  statut: ApporteurReseauStatut,
): Promise<DossierVue | null> {
  // Retiré du réseau (2026-10-07) : page neutre, QUEL QUE SOIT le lien — même un lien
  // recalculé sur la version courante n'ouvre pas un dossier retiré… sauf s'il reste de
  // l'ARGENT en jeu : la page s'ouvre alors en MODE RESTREINT (dépôt des attestations de
  // vigilance seulement), pour qu'aucune commission ne soit confisquée de fait.
  // Contrôlé AVANT le résilié : un résilié classé sans argent reste neutre.
  const retire = await retraitDe(id);
  if (retire) {
    if (!(await argentEnJeu(id))) return null;
    const vue = await lireDossierPourApporteur(id);
    return vue ? { ...vue, restreint: true } : null;
  }
  // Résilié (lot L1b, B1 bis) : toujours restreint (aucune écriture). Le lien de l'espace est
  // révoqué à la prise d'effet (décision écrite du dirigeant, 27/11) : l'ancien jeton ne valide
  // déjà plus — cette branche n'est qu'une garde. Sans argent en jeu, page neutre. Rien n'est
  // effacé : tout reste en base, lisible en console.
  if (statut === "resilie") {
    const solde = !(await argentEnJeu(id));
    if (solde && !(await facturesAGarder(id))) return null;
    const vue = await lireDossierPourApporteur(id);
    return vue ? { ...vue, restreint: true, ...(solde ? { solde: true as const } : {}) } : null;
  }
  return lireDossierPourApporteur(id);
}

export type EtatLienDossier =
  | "invalide"
  // `versionLien` : la version contre laquelle le jeton vient d'être validé (garde du renouvellement).
  | { expire: true; versionLien: number }
  | { ok: true; statut: string; versionLien: number };

/**
 * État du lien : « invalide » (faux, mal formé, ancienne version, inconnu), « expiré » (jeton
 * VALIDE mais plus de 30 jours après le dernier lien envoyé, contrat non signé) ou ouvert.
 * L'expiration n'est regardée QU'APRÈS la vérification du jeton : un jeton faux ne révèle rien.
 */
async function etatLienDossierBrut(
  apporteurId: string,
  jeton: string,
  maintenant: Date = new Date(),
): Promise<EtatLienDossier> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return "invalide";
  // « Voir en tant que » (2026-12-11) : le segment `voir-en-tant-que` n'est jamais un jeton ; il
  // n'ouvre l'espace qu'avec la session d'emprunt d'un administrateur (cookie signé + session
  // admin, vérifiés à CHAQUE requête). Une écriture sur un apporteur réel sans « Agir comme lui »
  // est refusée ici, comme un lien invalide. Import paresseux : rien n'est chargé sinon.
  if (jeton === JETON_EMPRUNT) {
    const { etatEmprunt } = await import("./emprunt/verification");
    const e = await etatEmprunt(apporteurId);
    return typeof e === "object" && "ok" in e ? e : "invalide";
  }
  // Lien tronqué ou mal formé : page neutre, SANS requête (un id non UUID ferait lever
  // Prisma sur la colonne `@db.Uuid`).
  if (!lienDossierBienForme(apporteurId, jeton)) return "invalide";
  const id = apporteurId.toLowerCase();
  const a = await prisma.apporteurReseau.findUnique({
    where: { id },
    select: {
      versionLien: true,
      statut: true,
      signeParApporteurAt: true,
      submissionId: true,
      creeAt: true,
    },
  });
  if (!a || !jetonDossierValide(id, a.versionLien, jeton)) return "invalide";
  if (lienConcerne(a)) {
    // Fiche retirée du réseau : 404 neutre, jamais d'écran « expiré » ni de bouton.
    if (await retraitDe(id)) return "invalide";
    const origine = await origineEnBase(id, a.submissionId);
    if (lienExpire(origine, a.creeAt, maintenant))
      return { expire: true, versionLien: a.versionLien };
  }
  return { ok: true, statut: a.statut, versionLien: a.versionLien };
}

/** Mémoïsée PAR REQUÊTE : la page, le layout du journal et l'action partagent la lecture. */
export const etatLienDossier = cache(etatLienDossierBrut);

/** Le dossier, si le lien est valide. `null` pour tout lien faux, révoqué, expiré ou inconnu. */
async function lireDossierParLienBrut(
  apporteurId: string,
  jeton: string,
): Promise<DossierVue | null> {
  const etat = await etatLienDossier(apporteurId, jeton);
  if (typeof etat === "string" || "expire" in etat) return null;
  return dossierSelonStatut(apporteurId.toLowerCase(), etat.statut as ApporteurReseauStatut);
}

/** Mémoïsée PAR REQUÊTE (`cache` de React) : le layout du journal et la page partagent la lecture. */
export const lireDossierParLien = cache(lireDossierParLienBrut);

export type EspaceConsole =
  | { etat: "absent" }
  | { etat: "ferme"; prenom: string } // le lien de l'apporteur mène à une page neutre
  | { etat: "ouvert"; dossier: DossierVue }; // `dossier.restreint` possible

const UUID_CONSOLE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * L'espace tel que l'apporteur le voit, lu PAR IDENTIFIANT, sans jeton (vue console, lecture
 * seule : plan ACCES-ESPACE-APPORTEUR §2.1). Aucun jeton n'est fabriqué ni lu ici, et rien
 * n'est écrit. L'appelant DOIT avoir contrôlé le rôle (`peutVoirEspaceApporteur`) avant.
 * Même logique que `lireDossierParLien` : `dossierSelonStatut`.
 */
export async function lireEspacePourConsole(apporteurId: string): Promise<EspaceConsole> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) return { etat: "absent" };
  const id = apporteurId.toLowerCase();
  if (!UUID_CONSOLE.test(id)) return { etat: "absent" };
  const a = await prisma.apporteurReseau.findUnique({ where: { id }, select: { statut: true } });
  if (!a) return { etat: "absent" };
  const vue = await dossierSelonStatut(id, a.statut);
  if (vue && (vue.restreint || etatDeLaPage(a.statut) !== "neutre")) {
    return { etat: "ouvert", dossier: vue };
  }
  const complet = vue ?? (await lireDossier(id));
  if (!complet) return { etat: "absent" };
  return { etat: "ferme", prenom: complet.prenom };
}

/** Faut-il demander les pièces de vigilance à cet apporteur (page « signé ») ? */
export async function vigilanceDemandeeA(apporteurId: string): Promise<boolean> {
  const [cumul, enAttente] = await Promise.all([
    prisma.commissionApporteur.aggregate({
      where: { apporteurId, statut: { in: ["due", "versee", "en_attente_vigilance"] } },
      _sum: { montantCents: true },
    }),
    prisma.commissionApporteur.count({ where: { apporteurId, statut: "en_attente_vigilance" } }),
  ]);
  const deposees = await prisma.pieceApporteur.count({
    where: { apporteurId, remplaceeAt: null, type: { in: ["vigilance", "immatriculation"] } },
  });
  return vigilanceDemandee({
    cumulCents: cumul._sum.montantCents ?? 0,
    enAttente: enAttente > 0,
    piecesDeposees: deposees,
  });
}

/** Le dossier peut-il encore être modifié par l'apporteur ? */
export function dossierModifiable(statut: ApporteurReseauStatut): boolean {
  return statut === "dossier_en_cours" || statut === "a_completer";
}

// ── Écriture par l'apporteur ─────────────────────────────────────────────

export interface SaisieActivite {
  telephone?: string | null;
  /** Nom de famille, accepté SEULEMENT si le dossier n'en a pas (nom d'un seul mot). */
  nom?: string | null;
  /** Le registre n'a pas répondu : l'admission n'a pas été jugée (à contrôler en console). */
  registreIndisponible?: boolean;
  /** Pourquoi le registre est muet (écrit à côté du marqueur ; défaut « indisponible »). */
  registreRaison?: RaisonRegistre;
  siren: string;
  /** SIRET de l'établissement (plusieurs activités), ou `null` : seul le SIREN est connu. */
  siret?: string | null;
  denomination: string;
  adresse: string;
  codeNaf: string | null;
  statutJuridique: string;
  regimeTva: RegimeTvaApporteur;
  numeroTva: string | null;
  iban: string | null;
}

/**
 * Étape 1 (07/10) : nom (complété seulement s'il manquait) et téléphone enregistrés dès
 * « Continuer » — la page promet que le dossier reste enregistré.
 */
export async function enregistrerCoordonnees(
  apporteurId: string,
  s: { nom?: string; telephone: string | null },
): Promise<{ ok: true }> {
  await prisma.apporteurReseau.update({
    where: { id: apporteurId },
    data: {
      ...(s.nom ? { nom: encryptPii(s.nom) } : {}),
      telephone: s.telephone ? encryptPii(s.telephone) : null,
    },
  });
  return { ok: true };
}

export async function enregistrerActivite(
  apporteurId: string,
  s: SaisieActivite,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!estStatutJuridique(s.statutJuridique))
    return { ok: false, message: "Choisissez votre statut." };
  if (s.regimeTva === "assujetti" && !numeroTvaValide(s.numeroTva)) {
    return { ok: false, message: "Indiquez votre numéro de TVA (FR suivi de 11 caractères)." };
  }
  if (s.iban !== null && s.iban !== "" && !ibanValide(s.iban)) {
    return { ok: false, message: "Cet IBAN n'est pas valide : vérifiez-le." };
  }
  let declarations: Record<string, string> | undefined;
  // SIREN actuel, lu avant l'écriture : s'il CHANGE, le justificatif jugé Conforme ne vaut plus.
  const avant = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { declarations: true, siren: true },
  });
  const sirenChange = typeof avant?.siren === "string" && avant.siren !== s.siren;
  if (s.registreIndisponible !== undefined) {
    // Sans migration : le marqueur vit dans le JSON `declarations`, à côté des cases cochées.
    const lu = avant;
    declarations = { ...((lu?.declarations as Record<string, string> | null) ?? {}) };
    // Une ancienne date de demande Kbis ne doit pas bloquer une nouvelle demande, mais elle
    // survit quand le registre reste muet (marqueur déjà présent et reposé).
    if (!s.registreIndisponible || !(CLE_REGISTRE_INDISPONIBLE in declarations)) {
      delete declarations[CLE_KBIS_DEMANDE_AT];
    }
    if (s.registreIndisponible) {
      declarations[CLE_REGISTRE_INDISPONIBLE] = new Date().toISOString();
      declarations[CLE_REGISTRE_RAISON] = s.registreRaison ?? "indisponible";
    } else {
      delete declarations[CLE_REGISTRE_INDISPONIBLE];
      delete declarations[CLE_REGISTRE_RAISON];
    }
  }
  // SIREN et SIRET dans UNE transaction : un nouveau SIREN ne reste jamais à côté d'un ancien
  // SIRET (2026-10-08).
  await prisma.$transaction(async (tx) => {
    await tx.apporteurReseau.update({
      where: { id: apporteurId },
      data: {
        ...(declarations ? { declarations } : {}),
        ...(s.nom ? { nom: encryptPii(s.nom) } : {}),
        ...(s.telephone !== undefined
          ? { telephone: s.telephone ? encryptPii(s.telephone) : null }
          : {}),
        siren: s.siren,
        denomination: s.denomination.slice(0, 250),
        adresse: s.adresse,
        codeNaf: s.codeNaf,
        statutJuridique: s.statutJuridique,
        regimeTva: s.regimeTva,
        numeroTva:
          s.regimeTva === "assujetti"
            ? (s.numeroTva ?? "").replace(/\s+/g, "").toUpperCase()
            : null,
        ...(s.iban ? { iban: encryptPii(s.iban.replace(/\s+/g, "").toUpperCase()) } : {}),
      },
    });
    // SIRET de l'établissement : posé, remplacé, ou retiré si l'apporteur revient au seul SIREN.
    // `undefined` (ancien appelant) : rien n'y touche.
    if (s.siret !== undefined) await enregistrerSiret(apporteurId, s.siret, tx);
    // Le SIREN a changé : la pièce « immatriculation » jugée Conforme portait l'ANCIEN numéro.
    // Elle redevient « déposée » (à rejuger), sans date de jugement : elle ne peut plus servir de
    // preuve d'immatriculation récente. Rien n'est supprimé ni remplacé.
    if (sirenChange) {
      await tx.pieceApporteur.updateMany({
        where: {
          apporteurId,
          type: "immatriculation",
          statut: "conforme",
          remplaceeAt: null,
          purgeeAt: null,
        },
        data: { statut: "deposee", verifieeAt: null },
      });
    }
  });
  return { ok: true };
}

export const MESSAGES_PHOTO = {
  format: "La photo doit être au format JPEG, PNG ou WebP.",
  taille: "La photo doit faire moins de 10 Mo.",
} as const;

/**
 * Dépôt fait par un administrateur depuis la console (chantier 39, B3). Même pipeline que le dépôt de
 * l'apporteur (contrôle, antivirus, chiffrement) ; la pièce reste « à vérifier », l'ancienne version
 * est gardée, et aucune alerte n'est envoyée (l'admin s'alerterait lui-même).
 * `remplaceId` : pour une pièce « autre » (plusieurs coexistent), la pièce précise remplacée.
 */
export interface OrigineDepotAdmin {
  adminId: string;
  libelle?: string | null;
  remplaceId?: string | null;
}

/**
 * Dépose une pièce. Contrôles : format (PDF, JPG, PNG, WebP, HEIC iPhone ; photos converties en JPEG,
 * EXIF/GPS retirés) par les premiers octets, taille (25 Mo), antivirus (un fichier infecté est
 * refusé). Antivirus muet : la pièce de l'APPORTEUR est acceptée, marquée « à contrôler » (ni
 * ouverte ni jugée conforme avant un verdict sain) ; le dépôt en console reste refusé. Un nouveau dépôt remplace la pièce courante du même type ; une
 * ancienne version est gardée (marquée remplacée).
 */
export async function deposerPiece(
  apporteurId: string,
  type: TypePieceApporteur,
  nomFichier: string,
  octets: Uint8Array,
  expireAt: Date | null = null,
  origine?: OrigineDepotAdmin,
): Promise<{ ok: true; pieceId?: string; remplacees?: number } | { ok: false; message: string }> {
  // Photo (console seulement) : JPEG, PNG ou WebP reconnus par les octets, 10 Mo au plus. Ni PDF
  // ni HEIC ; un faux .jpg (octets d'un autre type) est refusé ici, avant tout traitement.
  if (type === "photo") {
    const reel = detecterType(octets);
    if (reel !== "jpeg" && reel !== "png" && reel !== "webp")
      return { ok: false, message: MESSAGES_PHOTO.format };
    if (octets.length > TAILLE_MAX_PIECE) return { ok: false, message: MESSAGES_PHOTO.taille };
  }
  // Format, taille, antivirus, empreinte : le dépôt contrôlé commun (FAC-6). Le chiffrement
  // au repos reste ici, dans la transaction.
  const controle = await controlerPiece(nomFichier, octets, {
    alerterAntivirusIndisponible,
    photosMobile: true,
    // L'apporteur, personne extérieure, n'est jamais refusé pour une panne. La console, si.
    accepterSiMuet: !origine && type !== "photo",
  });
  if (!controle.ok) return controle;
  const maintenant = new Date();
  let pieceId = "";
  let remplacees = 0;
  let introuvable = false;
  let dossierFermeRefuse = false;
  await prisma.$transaction(
    async (tx) => {
      // Garde « dossier fermé » au plus près de l'écriture : le statut est relu ICI, dans la
      // transaction, avant toute écriture (les appelants ne sont qu'un pré-contrôle).
      const dossier = await tx.apporteurReseau.findUnique({
        where: { id: apporteurId },
        select: { statut: true },
      });
      if (dossier && !depotAutorise(dossier.statut, type)) {
        dossierFermeRefuse = true;
        return;
      }
      if (type === "autre") {
        // Plusieurs pièces « autre » coexistent : seule la pièce visée est remplacée.
        if (origine?.remplaceId) {
          const r = await tx.pieceApporteur.updateMany({
            where: { id: origine.remplaceId, apporteurId, type: "autre", remplaceeAt: null },
            data: { remplaceeAt: maintenant },
          });
          if (r.count === 0) {
            // Rien n'a été écrit : on sort sans rien créer, la réponse propre est rendue plus bas.
            introuvable = true;
            return;
          }
          remplacees = r.count;
        }
      } else {
        const r = await tx.pieceApporteur.updateMany({
          where: { apporteurId, type, remplaceeAt: null },
          data: { remplaceeAt: maintenant },
        });
        remplacees = r.count;
      }
      const p = await tx.pieceApporteur.create({
        data: {
          apporteurId,
          type,
          ...(origine
            ? {
                deposeeParAdminId: origine.adminId,
                libelle: type === "autre" ? (origine.libelle ?? null) : null,
              }
            : {}),
          nomFichier: controle.nomFichier.slice(0, 200),
          typeMime: controle.typeMime,
          taille: controle.taille,
          sha256: controle.sha256,
          expireAt,
        },
        select: { id: true },
      });
      pieceId = p.id;
      await tx.pieceApporteurContenu.create({
        // Chiffrées au repos (07/10), comme l'IBAN : l'empreinte `sha256` reste celle du clair.
        data: { pieceId: p.id, octets: chiffrerContenuPiece(controle.octets) },
      });
      if (controle.aControler) await marquerAControler(tx, "PieceApporteur", p.id);
    },
    { timeout: 15_000 },
  );
  if (dossierFermeRefuse) return { ok: false, message: MESSAGE_DOSSIER_FERME };
  if (introuvable) return { ok: false, message: "Pièce à remplacer introuvable." };
  if (controle.aControler) await prevenirFichierAControler("PieceApporteur");
  // Attestation URSSAF ou immatriculation : Williams est alerté tout de suite (une seule fois par
  // pièce). Une panne d'envoi ne doit jamais faire échouer le dépôt de l'apporteur.
  if (origine) return { ok: true, pieceId, remplacees };
  if (pieceId && (PIECES_VIGILANCE as readonly string[]).includes(type)) {
    try {
      await alerterPieceVigilance(pieceId);
    } catch {
      // le passage quotidien rattrape l'alerte
    }
  }
  // Redépôt à l'état « à vérifier » (pièce demandée par la console) : Williams est prévenu, une
  // fois par pièce. Le Kbis passe déjà par `alerterPieceVigilance`. Jamais bloquant.
  if (pieceId && (type === "identite" || type === "rib" || type === "rc_pro")) {
    try {
      const a = await prisma.apporteurReseau.findUnique({
        where: { id: apporteurId },
        select: { statut: true, prenom: true, nom: true },
      });
      if (a?.statut === "a_verifier" || a?.statut === "signe") {
        // Ni nom ni prénom en clair dans le titre de l'alerte : prénom + initiale du nom.
        const prenom = decryptPii(a.prenom)?.trim() ?? "";
        const initiale = (decryptPii(a.nom)?.trim() ?? "").charAt(0).toUpperCase();
        const nom = prenom ? (initiale ? `${prenom} ${initiale}.` : prenom) : "";
        await alerteInterne({
          jobId: `apporteur-piece-redeposee-${pieceId}`,
          code: "apporteur_piece_redeposee",
          titre: `Pièce redéposée${nom ? ` : ${nom}` : ""}`,
          message: `${nom || "Un apporteur"} a redéposé : ${LIBELLE_PIECE[type].toLowerCase()}. À juger depuis sa fiche${a.statut === "a_verifier" ? ", puis contresigner si le dossier est complet" : ""}.`,
          cibleType: "ApporteurReseau",
          cibleId: apporteurId,
          chemin: `apporteurs/${apporteurId}`,
          maintenant,
        });
      }
    } catch {
      // le dépôt est acquis : l'alerte n'est jamais bloquante
    }
  }
  return { ok: true };
}

export async function enregistrerDeclarations(
  apporteurId: string,
  cles: readonly string[],
  options: { registreConfirme?: boolean } = {},
): Promise<void> {
  const maintenant = new Date().toISOString();
  // Les clés techniques `_…` (marqueur « registre indisponible » D10, sa raison) survivent à la
  // signature — sauf si le registre vient de répondre : il n'y a plus rien à contrôler à la main.
  const lu = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { declarations: true },
  });
  const techniques = Object.fromEntries(
    Object.entries((lu?.declarations as Record<string, string> | null) ?? {}).filter(([k]) =>
      k.startsWith("_"),
    ),
  );
  if (options.registreConfirme) {
    delete techniques[CLE_KBIS_DEMANDE_AT];
    delete techniques[CLE_REGISTRE_INDISPONIBLE];
    delete techniques[CLE_REGISTRE_RAISON];
  }
  await prisma.apporteurReseau.update({
    where: { id: apporteurId },
    data: {
      declarations: {
        ...Object.fromEntries(cles.map((c) => [c, maintenant])),
        ...techniques,
      },
    },
  });
}

/** IBAN en clair, pour le relevé et le virement (console seulement). */
export async function lireIban(apporteurId: string): Promise<string | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { iban: true },
  });
  return lireIbanClair(a?.iban ?? null);
}
