/**
 * Les actions du DOSSIER EN LIGNE de l'apporteur (démarrage manuel, 2026-10-05).
 *
 * Chaque action :
 *   1. passe la limite de débit par IP HACHÉE (`hashIp`, jamais l'IP en clair) ;
 *   2. relit le dossier PAR SON LIEN (`lireDossierParLien`) : un jeton faux ou révoqué
 *      rend la même réponse neutre qu'un dossier inconnu ;
 *   3. vérifie que l'état du dossier permet ce qu'on demande (modifiable, ou signé pour
 *      les pièces de vigilance) — le navigateur ne décide jamais.
 *
 * Les actions rendent un résultat au composant client (pas de redirection) : la page se
 * rafraîchit ensuite (`router.refresh()`), et une erreur s'affiche sans perdre la saisie.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones.
 */

"use server";

import * as Sentry from "@sentry/nextjs";

import { getClientIp, getClientUserAgent } from "@/lib/client-ip";
import { checkRateLimit, type RateLimitConfig } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { MESSAGES_DEPOT, TAILLE_MAX_PIECE_MOBILE } from "@/server/pieces/depot-controle";
import { lireRegistre } from "@/features/apporteurs-reseau/annuaire";
import { checkSiretFormat, sirenDuSiret } from "@/lib/siret";
import {
  deposerPiece,
  enregistrerActivite,
  enregistrerCoordonnees,
  lireDossierParLien,
  type DossierVue,
} from "@/features/apporteurs-reseau/donnees";
import {
  LIBELLE_REFUS_ADMISSION,
  ajouterMois,
  estStatutJuridique,
  ibanValide,
  jugerAdmission,
  sirenValide,
  PIECES_VIGILANCE,
  VIGILANCE_VALIDITE_MOIS,
  type StatutJuridique,
  type TypePiece,
} from "@/features/apporteurs-reseau/regles";
import {
  etatDeLaPage,
  nomAjoutable,
  piecesDemandees,
  registreIndisponibleMarque,
  piecesDeposables,
  signerContrat,
} from "@/features/apporteurs-reseau/signature";

import { depotAutorise, MESSAGE_DOSSIER_FERME } from "@/features/apporteurs-reseau/dossier-ferme";
import { SIREN_SOCIETE } from "@/features/apporteurs-reseau/dossier-essai";
import { refusActeEnEmprunt } from "@/features/apporteurs-reseau/emprunt/garde-acte";
import { TEXTES } from "./textes";

export type Resultat = { ok: true } | { ok: false; message: string };

export type ResultatRecherche =
  | {
      ok: true;
      entreprise: {
        siren: string;
        /** Recherche par SIRET (2026-10-08) : l'établissement trouvé. */
        siret?: string;
        denomination: string | null;
        adresse: string | null;
        naf: string | null;
        statutSuggere: StatutJuridique | null;
        diffusionPartielle: boolean;
      };
      refus: string | null;
    }
  | {
      ok: false;
      raison: "siren_invalide" | "introuvable" | "indisponible" | "erreur";
      message: string;
    };

/**
 * Limites par IP et par quart d'heure. Panne du limiteur :
 * - `recherche` (lecture seule) : LAISSER PASSER ;
 * - `activite` ÉCRIT (coordonnées, activité) et laisse passer EXPRÈS, pour ne pas perdre la saisie
 *   de la personne ; le lien personnel reste vérifié ;
 * - `piece` et `signature` : REFUSER, avec un message de panne (jamais « trop d'essais »).
 */
const LIMITES = {
  recherche: { limit: 30, windowSec: 900, surPanne: "laisser-passer" },
  activite: { limit: 30, windowSec: 900, surPanne: "laisser-passer" },
  piece: { limit: 30, windowSec: 900, surPanne: "refuser" },
  signature: { limit: 6, windowSec: 900, surPanne: "refuser" },
} as const satisfies Record<string, RateLimitConfig>;

let selAbsentSignale = false;

async function ipHachee(): Promise<string | null> {
  try {
    return hashIp(await getClientIp());
  } catch (e) {
    // Sel absent en production (`hashIp` lève) : aucune IP en clair, jamais. La clé de limite
    // devient alors commune à tous : on alerte une fois par processus, avec le nom de l'erreur seul.
    if (!selAbsentSignale) {
      selAbsentSignale = true;
      const alerte = `apporteur-dossier : IP non hachée (${e instanceof Error ? e.name : "inconnue"})`;
      console.error(`${alerte}, la limite de débit est commune à tous`);
      Sentry.captureException(new Error(alerte), {
        tags: { service: "apporteur-dossier", etape: "ip-hachee" },
      });
    }
    return null;
  }
}

async function debitDe(famille: keyof typeof LIMITES) {
  const cle = `apporteur-dossier:${famille}:${(await ipHachee()) ?? "sans-ip"}`;
  return checkRateLimit(cle, LIMITES[famille]);
}

async function debitAutorise(famille: "recherche" | "activite"): Promise<boolean> {
  return (await debitDe(famille)).allowed;
}

/** Le refus à rendre pour une famille qui refuse sur panne, ou `null` si l'action peut continuer. */
async function refusDeDebit(famille: "piece" | "signature"): Promise<Resultat | null> {
  const debit = await debitDe(famille);
  if (debit.allowed) return null;
  return debit.panne ? PANNE : TROP;
}

const lien = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.slice(0, 100) : "");
const champ = (fd: FormData, nom: string, max = 300) => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

const NEUTRE: Resultat = { ok: false, message: TEXTES.invalideTitre };
const TROP: Resultat = { ok: false, message: TEXTES.trop };
const PANNE: Resultat = { ok: false, message: TEXTES.panne };

async function dossierModifiableParLien(id: string, jeton: string): Promise<DossierVue | null> {
  const d = await lireDossierParLien(id, jeton);
  // Mode restreint (retiré du réseau) : rien n'est modifiable.
  return d && !d.restreint && etatDeLaPage(d.statut) === "modifiable" ? d : null;
}

// ── Étape 2 : recherche du SIREN ─────────────────────────────────────────

export async function rechercherSirenAction(
  id: string,
  jeton: string,
  siren: string,
): Promise<ResultatRecherche> {
  if (!(await debitAutorise("recherche")))
    return { ok: false, raison: "erreur", message: TEXTES.trop };
  if (!(await dossierModifiableParLien(lien(id), lien(jeton)))) {
    return { ok: false, raison: "erreur", message: TEXTES.invalideTitre };
  }
  // Un SIREN (9 chiffres) ou le SIRET de l'établissement (14 chiffres, plusieurs activités).
  const r = await lireRegistre(String(siren).slice(0, 20));
  if (!r.ok) {
    const message =
      r.raison === "siren_invalide"
        ? TEXTES.sirenInvalide
        : r.raison === "introuvable"
          ? TEXTES.introuvable
          : TEXTES.indisponible;
    return { ok: false, raison: r.raison, message };
  }
  const e = r.entreprise;
  const admission = jugerAdmission(e);
  return {
    ok: true,
    entreprise: {
      siren: e.siren,
      ...(e.siret ? { siret: e.siret } : {}),
      denomination: e.denomination,
      adresse: e.adresse,
      naf: e.naf,
      statutSuggere: e.statutSuggere,
      diffusionPartielle: e.diffusionPartielle,
    },
    refus: admission.ok ? null : LIBELLE_REFUS_ADMISSION[admission.motif],
  };
}

// ── Étapes 1 et 2 : téléphone et activité ────────────────────────────────

/** Étape 1 : nom (s'il manquait) et téléphone, enregistrés dès « Continuer ». */
export async function enregistrerCoordonneesAction(fd: FormData): Promise<Resultat> {
  if (!(await debitAutorise("activite"))) return TROP;
  const dossier = await dossierModifiableParLien(lien(fd.get("id")), lien(fd.get("jeton")));
  if (!dossier) return NEUTRE;
  const telephone = champ(fd, "telephone", 30);
  // Obligatoire : un dossier sans téléphone ne doit jamais être enregistré (lecture en console, relance).
  if (!telephone) return { ok: false, message: "Indiquez votre numéro de téléphone." };
  if (!/^[0-9+().\s-]{6,30}$/.test(telephone)) {
    return { ok: false, message: "Ce numéro de téléphone n'est pas valide." };
  }
  const nom = nomAjoutable(dossier.nom, champ(fd, "nom", 80));
  if (!dossier.nom.trim() && !nom) return { ok: false, message: "Indiquez votre nom." };
  return enregistrerCoordonnees(dossier.id, {
    telephone,
    ...(nom ? { nom } : {}),
  });
}

export async function enregistrerActiviteAction(fd: FormData): Promise<Resultat> {
  if (!(await debitAutorise("activite"))) return TROP;
  const dossier = await dossierModifiableParLien(lien(fd.get("id")), lien(fd.get("jeton")));
  if (!dossier) return NEUTRE;

  // « Voir en tant que » sur un apporteur RÉEL : l'IBAN (argent) n'est jamais saisi par l'administrateur,
  // ni le SIREN de la Société (un dossier réel qui le porterait passerait pour un essai). Rien n'est écrit.
  const jetonLu = lien(fd.get("jeton"));
  if (champ(fd, "iban", 50) !== "") {
    const refus = await refusActeEnEmprunt(dossier.id, jetonLu, "iban_saisie");
    if (refus) return { ok: false, message: refus };
  }
  if (champ(fd, "siren", 20).replace(/\s+/g, "").startsWith(SIREN_SOCIETE)) {
    const refus = await refusActeEnEmprunt(dossier.id, jetonLu, "siren_societe");
    if (refus) return { ok: false, message: refus };
  }

  // Un SIREN (9 chiffres) OU le SIRET de l'établissement (14 chiffres) : plusieurs activités =
  // un SIREN, plusieurs SIRET (2026-10-08). Le SIREN se déduit du SIRET. Sans SIRET, rien ne change.
  const saisie = champ(fd, "siren", 20).replace(/\s+/g, "");
  let siret: string | null = null;
  if (saisie.length === 14) {
    const c = checkSiretFormat(saisie);
    if (!c.ok) return { ok: false, message: TEXTES.siretInvalide };
    siret = c.value;
  }
  // Contrat 2.4 : on ne demande plus que le SIRET. Un SIREN seul n'est admis que s'il est DÉJÀ
  // celui du dossier (saisi avant ce changement) : aucune régression pour ces dossiers.
  if (!siret && !(dossier.siren && !dossier.siret && saisie === dossier.siren))
    return { ok: false, message: TEXTES.siretAttendu };
  const siren = siret ? sirenDuSiret(siret) : saisie;
  if (!sirenValide(siren)) return { ok: false, message: TEXTES.sirenInvalide };

  // Le registre est relu ICI : la dénomination, l'adresse et le code NAF publics
  // l'emportent sur ce qu'envoie le navigateur, et le refus d'admission est rejugé.
  let denomination = champ(fd, "denomination", 250);
  let adresse = champ(fd, "adresse", 400);
  let codeNaf: string | null = null;
  // Registre muet (panne, 429 persistant, entreprise introuvable) : on garde la saisie
  // manuelle, mais le dossier est MARQUÉ « à contrôler » dans la console (jamais en silence).
  let registreIndisponible = false;
  let registreRaison: "indisponible" | "introuvable" = "indisponible";
  // Avec un SIRET : l'ÉTABLISSEMENT doit être actif, et son adresse et son NAF sont retenus.
  const registre = await lireRegistre(siret ?? siren);
  if (registre.ok) {
    const admission = jugerAdmission(registre.entreprise);
    if (!admission.ok) return { ok: false, message: LIBELLE_REFUS_ADMISSION[admission.motif] };
    denomination = registre.entreprise.denomination ?? denomination;
    adresse = registre.entreprise.adresse ?? adresse;
    codeNaf = registre.entreprise.naf?.slice(0, 8) ?? null;
  } else if (registre.raison === "siren_invalide") {
    return { ok: false, message: TEXTES.sirenInvalide };
  } else {
    registreIndisponible = true;
    registreRaison = registre.raison === "introuvable" ? "introuvable" : "indisponible";
  }
  if (!denomination || !adresse)
    return { ok: false, message: "Indiquez le nom et l'adresse de votre entreprise." };

  const statutJuridique = champ(fd, "statutJuridique", 40);
  if (!estStatutJuridique(statutJuridique))
    return { ok: false, message: "Choisissez votre statut." };
  const tva = champ(fd, "regimeTva", 20);
  if (tva !== "assujetti" && tva !== "franchise_293b")
    return { ok: false, message: "Dites-nous si vous facturez la TVA." };

  const iban = champ(fd, "iban", 50).replace(/\s+/g, "").toUpperCase();
  if (!iban && !dossier.ibanSaisi) return { ok: false, message: "Indiquez votre IBAN." };
  if (iban && !ibanValide(iban)) return { ok: false, message: TEXTES.ibanInvalide };

  const telephone = champ(fd, "telephone", 30);
  // Obligatoire : un dossier sans téléphone ne doit jamais être enregistré (lecture en console, relance).
  if (!telephone) return { ok: false, message: "Indiquez votre numéro de téléphone." };
  if (!/^[0-9+().\s-]{6,30}$/.test(telephone)) {
    return { ok: false, message: "Ce numéro de téléphone n'est pas valide." };
  }

  // Nom d'un seul mot : l'étape 1 laisse compléter le nom, mais jamais réécrire un nom connu.
  const nom = nomAjoutable(dossier.nom, champ(fd, "nom", 80));

  return enregistrerActivite(dossier.id, {
    telephone,
    ...(nom ? { nom } : {}),
    registreIndisponible,
    registreRaison,
    siren,
    siret,
    denomination,
    adresse,
    codeNaf,
    statutJuridique,
    regimeTva: tva,
    numeroTva: tva === "assujetti" ? champ(fd, "numeroTva", 30) : null,
    iban: iban || null,
  });
}

// ── Étape 3 et dossier signé : dépôt d'une pièce ─────────────────────────

/** « 2026-10-05 » → minuit UTC de ce jour, ou `null`. */
function dateDuJour(v: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : d;
}

export async function deposerPieceAction(fd: FormData): Promise<Resultat> {
  const refus = await refusDeDebit("piece");
  if (refus) return refus;
  const dossier = await lireDossierParLien(lien(fd.get("id")), lien(fd.get("jeton")));
  if (!dossier) return NEUTRE;
  const type = champ(fd, "type", 30) as TypePiece;
  // Mode restreint (retiré du réseau ou contrat résilié, argent en jeu) : SEULES les
  // attestations de vigilance.
  // À l'état « à vérifier », seules les pièces DEMANDÉES par la console se redéposent : la liste
  // est recalculée ICI, côté serveur, jamais lue dans le formulaire.
  const deposables = dossier.restreint
    ? PIECES_VIGILANCE
    : piecesDeposables(etatDeLaPage(dossier.statut), {
        kbisExige: registreIndisponibleMarque(dossier.declarations),
        demandees: piecesDemandees(dossier),
      });
  if (!(deposables as readonly string[]).includes(type)) return NEUTRE;
  // Même règle que la console et que `deposerPiece` (qui fait foi, dans la transaction).
  if (!depotAutorise(dossier.statut, type)) return { ok: false, message: MESSAGE_DOSSIER_FERME };

  const fichier = fd.get("fichier");
  if (!(fichier instanceof File) || fichier.size === 0)
    return { ok: false, message: "Choisissez un fichier." };
  if (fichier.size > TAILLE_MAX_PIECE_MOBILE)
    return { ok: false, message: MESSAGES_DEPOT.tailleMobile };

  let expireAt: Date | null = null;
  if (type === "vigilance") {
    const delivree = dateDuJour(champ(fd, "dateDelivrance", 10));
    if (!delivree || delivree.getTime() > Date.now()) {
      return { ok: false, message: "Indiquez la date de délivrance de l'attestation." };
    }
    expireAt = ajouterMois(delivree, VIGILANCE_VALIDITE_MOIS);
    if (expireAt.getTime() <= Date.now()) {
      return {
        ok: false,
        message: "Cette attestation a plus de 6 mois : téléchargez-en une nouvelle.",
      };
    }
  }

  const octets = new Uint8Array(await fichier.arrayBuffer());
  // 07/10 : une panne côté serveur n'est plus présentée comme une coupure de connexion.
  try {
    return await deposerPiece(dossier.id, type, fichier.name || "piece", octets, expireAt);
  } catch (err) {
    // Contexte MINIMAL (comme la signature) : l'erreur brute peut citer une clé de stockage, le
    // jeton ou le nom du fichier. Seul le nom de l'erreur part à Sentry.
    const nom = err instanceof Error ? err.name : "inconnue";
    Sentry.captureException(new Error(`apporteur-dossier : dépôt de pièce échoué (${nom})`), {
      tags: { service: "apporteur-dossier", etape: "depot-piece" },
    });
    return {
      ok: false,
      message:
        "Votre document n'a pas pu être enregistré de notre côté. Réessayez dans quelques minutes ; s'il bloque encore, répondez à notre e-mail.",
    };
  }
}

// ── Étape 4 : signature ──────────────────────────────────────────────────

/** L'empreinte du texte affiché : 64 caractères hexadécimaux au plus, sinon chaîne vide. */
function empreinteLueDe(v: FormDataEntryValue | null): string {
  return typeof v === "string" && /^[0-9a-f]{1,64}$/i.test(v) ? v.toLowerCase() : "";
}

export async function signerAction(fd: FormData): Promise<Resultat> {
  const refus = await refusDeDebit("signature");
  if (refus) return refus;
  const cases = (nom: string) =>
    fd
      .getAll(nom)
      .filter((v): v is string => typeof v === "string")
      .slice(0, 20);
  try {
    // Case facultative « page provisoire » : ignorée si l'interrupteur est éteint (même si le navigateur l'envoie).
    const pageProvisoire =
      fd.get("pageProvisoire") === "1" &&
      (await interrupteurEquipeActif(CLES_EQUIPE.accordProvisoireSignature))
        ? {
            accepte: true,
            departementCode: champ(fd, "provisoireDepartement", 3),
            commune: champ(fd, "provisoireCommune", 120),
            afficherVille: fd.get("provisoireVille") === "1",
          }
        : null;
    const r = await signerContrat({
      pageProvisoire,
      apporteurId: lien(fd.get("id")),
      jeton: lien(fd.get("jeton")),
      nomTape: champ(fd, "nomTape", 200),
      declarations: cases("declarations"),
      acceptations: cases("acceptations"),
      ipHash: await ipHachee(),
      userAgent: await getClientUserAgent(),
      empreinteLue: empreinteLueDe(fd.get("empreinteLue")),
    });
    return r.ok ? { ok: true } : { ok: false, message: r.message };
  } catch (e) {
    // Contexte MINIMAL : ni jeton, ni nom, ni valeur saisie — le nom de l'erreur seul.
    const nom = e instanceof Error ? e.name : "inconnue";
    Sentry.captureException(new Error(`apporteur-dossier : signature échouée (${nom})`), {
      tags: { service: "apporteur-dossier", etape: "signature" },
    });
    return { ok: false, message: "La signature n'a pas abouti. Réessayez dans quelques minutes." };
  }
}
