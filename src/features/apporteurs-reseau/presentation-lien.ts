/**
 * Réseau d'apporteurs — « Présenter un contact » : lien personnel, « présenté par », liste des présentés.
 *
 * Le lien réutilise le code de la carte de visite (`carte-code.ts`) : 50 bits tirés au hasard, un par apporteur,
 * révocable par la désactivation posée en console (`desactive_le`). L'adresse ne porte que ce code, sans nom, et
 * l'enregistrement ne rend RIEN, quel que soit le résultat. Le code étant celui de la carte, qui le reçoit peut aussi
 * ouvrir l'adresse de la carte, donc la page que l'apporteur a lui-même mise en ligne.
 *
 * « Présenté par » ne crée aucun droit : la part de parrainage du contrat reste portée par
 * `ApporteurReseau.parrainId`, que ce module ne lit ni n'écrit.
 */

// ⚠️ Atteint par le WORKER (passage quotidien, tsx hors Next) : aucun `server-only` ici.

import type { Prisma } from "../../../prisma/generated/client";

import { ipDepuisEntetes } from "@/lib/client-ip";
import { FILTRE_APPORTEUR_PRISMA } from "@/lib/commercial-application/est-apporteur";
import { capturerException } from "@/lib/observability/sentry-capture";
import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { ERASED_PLACEHOLDER } from "@/lib/rgpd-erase";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { hashIp } from "@/lib/security/ip-hash";
import { SITE_URL } from "@/lib/site-url";

import { assurerCodeCarte, normaliserCode } from "./carte-code";
import { challengesCooptationActifs } from "./interrupteur-challenges-cooptation";
import { coordonneesCommunes, type IdentiteParrainage } from "./parrainage";

/** Paramètre d'adresse que la page de candidature transmet à `enregistrerPresentation`. */
export const PARAMETRE_PRESENTATION = "presente-par";
/** La page qui PORTE le formulaire : le code est dans son adresse, il arrive avec la candidature. */
const PAGE_CANDIDATURE = "/fr/devenir-commercial-ia/candidature";
export const MOTIF_AUTO_PRESENTATION = "auto-présentation";
/** Au-delà, l'appelant n'attend plus : le rattachement continue seul, le retard est signalé. */
export const DELAI_RATTACHEMENT_MS = 2_000;

/** Les DEUX seuls états que l'article 4.6 du contrat permet de montrer à celui qui présente. */
export type EtatPresente = "en_signature" | "signe";

export interface ContactPresente {
  readonly prenom: string;
  /** Première lettre du nom de famille suivie d'un point, ou chaîne vide. */
  readonly initiale: string;
  readonly etat: EtatPresente;
}

export function urlPresentation(code: string): string {
  return `${SITE_URL.replace(/\/+$/, "")}${PAGE_CANDIDATURE}?${PARAMETRE_PRESENTATION}=${code}`;
}

/** Ce que la personne a saisi ou suivi : le code seul, ou le lien entier. Autre chose : `null`. */
export function codeSaisi(texte: string | null | undefined): string | null {
  const t = (texte ?? "").trim();
  if (t === "") return null;
  const duLien = new RegExp(`[?&]${PARAMETRE_PRESENTATION}=([^&#]*)`, "i").exec(t)?.[1];
  return normaliserCode(duLien ?? t);
}

interface Presentateur extends IdentiteParrainage {
  id: string;
}

const clair = (v: string | null) => (v ? (decryptPii(v) ?? null) : null);

/** Le présentateur, seulement s'il a un contrat en vigueur et n'a pas demandé l'effacement de ses données. */
async function presentateurEnVigueur(apporteurId: string): Promise<Presentateur | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: {
      id: true,
      statut: true,
      effaceLe: true,
      resilieAt: true,
      emailHash: true,
      siren: true,
      email: true,
      telephone: true,
      iban: true,
    },
  });
  if (!a || a.statut !== "signe" || a.effaceLe || a.resilieAt) return null;
  const opposition = await prisma.emailOpposition.findUnique({
    where: { emailHash: a.emailHash },
    select: { effacementDemandeLe: true },
  });
  if (opposition?.effacementDemandeLe) return null;
  return {
    id: a.id,
    siren: a.siren,
    email: clair(a.email),
    telephone: clair(a.telephone),
    iban: clair(a.iban),
  };
}

async function carteDesactivee(code: string): Promise<boolean> {
  const l = await prisma.apporteurCarteCode.findUnique({
    where: { code },
    select: { desactiveLe: true },
  });
  return l?.desactiveLe != null;
}

/** Le lien personnel de l'apporteur ; `null` si éteint, sans contrat en vigueur ou lien désactivé. */
export async function lienPresentation(apporteurId: string): Promise<string | null> {
  if (!challengesCooptationActifs()) return null;
  if (!(await presentateurEnVigueur(apporteurId))) return null;
  const code = await assurerCodeCarte(apporteurId);
  if (!code || (await carteDesactivee(code))) return null;
  return urlPresentation(code);
}

export interface CandidaturePresentee {
  readonly submissionId: string;
  /** Code ou lien porté par l'adresse de la page. */
  readonly codeDuLien?: string | null;
  /** Ce que la personne a saisi dans le champ « présenté par ». */
  readonly codeDuChamp?: string | null;
  readonly candidat: { readonly email: string; readonly telephone: string | null };
  readonly entetes: Pick<Headers, "get">;
}

/**
 * Déjà connue d'Axion-IA.com AVANT ce lien : une fiche d'apporteur (quel que soit son état), ou une candidature
 * d'apporteur plus ancienne. Une ancienne demande de client ne compte pas. C'est aussi ce qui fait gagner le premier
 * lien. À date égale, l'identifiant départage. Une présentation déjà enregistrée pour une de ses candidatures reste
 * la seule, même si une candidature plus ancienne n'est devenue visible qu'après.
 */
async function dejaConnue(
  tx: Prisma.TransactionClient,
  submissionId: string,
  empreinte: string,
): Promise<boolean> {
  const fiche = await tx.apporteurReseau.findUnique({
    where: { emailHash: empreinte },
    select: { id: true },
  });
  if (fiche) return true;
  const candidatures = await tx.submission.findMany({
    where: { contactEmailHash: empreinte, ...FILTRE_APPORTEUR_PRISMA },
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  if (candidatures[0]?.id !== submissionId) return true;
  const deja = await tx.presentationContact.findFirst({
    where: { submissionId: { in: candidatures.map((c) => c.id) } },
    select: { id: true },
  });
  return deja !== null;
}

/**
 * Enregistre « présenté par » à la candidature. Le lien de l'adresse passe avant le champ. Le PREMIER lien
 * gagne ; une personne déjà connue avant ce lien n'est pas présentée (règlement « Présenter un contact »).
 * Ne rend rien et ne lève jamais : la candidature ne dépend pas de ce résultat et le visiteur n'apprend rien
 * sur l'apporteur.
 */
export async function enregistrerPresentation(c: CandidaturePresentee): Promise<void> {
  if (!challengesCooptationActifs()) return;
  try {
    const codes = [
      { code: codeSaisi(c.codeDuLien), source: "lien" },
      { code: codeSaisi(c.codeDuChamp), source: "champ" },
    ].flatMap((x) => (x.code ? [{ code: x.code, source: x.source }] : []));
    if (codes.length === 0) return;

    const ip = hashIp(ipDepuisEntetes(c.entetes));
    const limite = await checkRateLimit(`presentation:${ip ?? "inconnue"}`, {
      limit: 20,
      windowSec: 3600,
      surPanne: "laisser-passer",
    });
    if (!limite.allowed) {
      // Présentation perdue : signalée sans aucune donnée personnelle.
      capturerException(new Error("présentation : limite de débit atteinte"), {
        tags: { action: "apporteurs", step: "presentation-limite" },
      });
      return;
    }
    const empreinte = hashEmailForLookup(c.candidat.email);
    if (!empreinte) return;

    // Le lien d'abord ; s'il ne sert plus (désactivé, contrat fini), le code saisi.
    const candidat = { ...c.candidat, siren: null, iban: null };
    for (const { code, source } of codes) {
      const carte = await prisma.apporteurCarteCode.findUnique({
        where: { code },
        select: { apporteurId: true, desactiveLe: true },
      });
      if (!carte || carte.desactiveLe) continue;
      const presentateur = await presentateurEnVigueur(carte.apporteurId);
      if (!presentateur) continue;
      if (coordonneesCommunes(candidat, presentateur).length > 0) return;
      await prisma.$transaction(async (tx) => {
        // Une personne à la fois : deux envois simultanés ne donnent jamais deux présentateurs.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`presentation:${empreinte}`}, 0))`;
        if (await dejaConnue(tx, c.submissionId, empreinte)) return;
        await tx.presentationContact.create({
          data: {
            presentateurId: presentateur.id,
            submissionId: c.submissionId,
            codeLien: code,
            source,
          },
        });
      });
      return;
    }
  } catch (err) {
    // P2002 : un autre envoi de la même candidature est passé avant, le premier gagne.
    if ((err as { code?: unknown } | null)?.code === "P2002") return;
    capturerException(err, { tags: { action: "apporteurs", step: "presentation-enregistrer" } });
  }
}

/** La présentation de cette fiche : déjà rattachée, sinon par TOUTES les candidatures de la même adresse. */
async function presentationDe(apporteurId: string) {
  const select = { id: true, presentateurId: true, presenteId: true, coupeLe: true } as const;
  const rattachee = await prisma.presentationContact.findUnique({
    where: { presenteId: apporteurId },
    select,
  });
  if (rattachee) return rattachee;
  const cible = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { submissionId: true, emailHash: true },
  });
  if (!cible) return null;
  const candidatures = await prisma.submission.findMany({
    where: { contactEmailHash: cible.emailHash },
    select: { id: true },
  });
  const ids = candidatures.map((s) => s.id);
  if (cible.submissionId) ids.push(cible.submissionId);
  return prisma.presentationContact.findFirst({
    where: { submissionId: { in: ids } },
    orderBy: { presenteLe: "asc" },
    select,
  });
}

/**
 * À appeler DEUX fois : quand la fiche de la personne présentée est créée (pose `presente_id`), puis quand son
 * contrat est contresigné (le SIREN et l'IBAN ne sont saisis qu'entre les deux). La fiche peut être ouverte depuis
 * une autre candidature que celle du lien (premier contact, dossier complet, rendez-vous). Si la fiche porte une
 * coordonnée du présentateur (SIREN, e-mail, téléphone ou IBAN), le lien est coupé. Rejouable sans effet.
 * Ne lève jamais et ne fait jamais attendre plus de `DELAI_RATTACHEMENT_MS` : l'ouverture et la signature d'un
 * dossier ne dépendent pas de ce résultat.
 */
export async function rattacherPresentation(apporteurId: string): Promise<void> {
  if (!challengesCooptationActifs()) return;
  const signaler = (err: unknown) =>
    capturerException(err, { tags: { action: "apporteurs", step: "presentation-rattacher" } });
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  const delai = new Promise<void>((finir) => {
    minuterie = setTimeout(() => {
      signaler(new Error("présentation : rattachement trop long"));
      finir();
    }, DELAI_RATTACHEMENT_MS);
  });
  await Promise.race([rattacher(apporteurId).catch(signaler), delai]);
  clearTimeout(minuterie);
}

async function rattacher(apporteurId: string): Promise<void> {
  const lien = await presentationDe(apporteurId);
  if (!lien?.presentateurId || lien.coupeLe) return;
  if (lien.presenteId && lien.presenteId !== apporteurId) return;
  const select = { siren: true, email: true, telephone: true, iban: true } as const;
  const [fiche, presentateur] = await Promise.all([
    prisma.apporteurReseau.findUnique({ where: { id: apporteurId }, select }),
    prisma.apporteurReseau.findUnique({ where: { id: lien.presentateurId }, select }),
  ]);
  if (!fiche || !presentateur) return;
  const identite = (i: IdentiteParrainage): IdentiteParrainage => ({
    siren: i.siren,
    email: clair(i.email),
    telephone: clair(i.telephone),
    iban: clair(i.iban),
  });
  const soiMeme =
    lien.presentateurId === apporteurId ||
    coordonneesCommunes(identite(fiche), identite(presentateur)).length > 0;
  if (!soiMeme && lien.presenteId) return;
  // Conditionné à ce qui a été lu : une demande d'effacement passée entre-temps n'est jamais défaite.
  await prisma.presentationContact.updateMany({
    where: {
      id: lien.id,
      coupeLe: null,
      presentateurId: lien.presentateurId,
      // Deux fiches en même temps : la première reliée reste.
      presenteId: lien.presenteId,
    },
    data: {
      // La base refuse « présenté par soi-même » : la ligne est alors coupée sans être reliée.
      ...(lien.presentateurId === apporteurId ? {} : { presenteId: apporteurId }),
      ...(soiMeme ? { coupeLe: new Date(), coupeMotif: MOTIF_AUTO_PRESENTATION } : {}),
    },
  });
}

/** Un nom, rien d'autre : ni adresse, ni numéro, ni marqueur d'effacement ou de déchiffrement. */
function lisible(valeur: string): string {
  const v = valeur.trim();
  if (v === ERASED_PLACEHOLDER || v === PII_DECRYPT_PLACEHOLDER) return "";
  return /^\p{L}[\p{L}\p{M}' ’.-]*$/u.test(v) ? v : "";
}

/** « Jeanne Martin » → prénom « Jeanne », initiale « M. ». Rien d'autre ne sort. */
function prenomEtInitiale(prenom: string, nom: string): { prenom: string; initiale: string } {
  const p = lisible(prenom);
  const n = lisible(nom);
  return {
    prenom: p === "" ? "Contact" : p,
    initiale: n === "" ? "" : `${n.charAt(0).toLocaleUpperCase("fr-FR")}.`,
  };
}

const EN_SIGNATURE: ReadonlySet<string> = new Set([
  "dossier_en_cours",
  "a_verifier",
  "a_completer",
]);

/**
 * Les contacts présentés par cet apporteur : prénom, initiale, « en signature » ou « signé » (article 4.6).
 * Ni date, ni refus, ni fin de contrat : une personne refusée ou dont le contrat a pris fin SORT de la liste. Une
 * simple candidature n'y est pas encore.
 */
export async function listerContactsPresentes(apporteurId: string): Promise<ContactPresente[]> {
  if (!challengesCooptationActifs()) return [];
  const liens = await prisma.presentationContact.findMany({
    where: { presentateurId: apporteurId, coupeLe: null },
    orderBy: { presenteLe: "desc" },
    select: { presenteId: true },
  });
  const ids = liens.flatMap((l) => (l.presenteId ? [l.presenteId] : []));
  if (ids.length === 0) return [];
  const fiches = await prisma.apporteurReseau.findMany({
    where: { id: { in: ids } },
    select: { id: true, prenom: true, nom: true, statut: true, effaceLe: true, resilieAt: true },
  });
  return ids.flatMap((id): ContactPresente[] => {
    const f = fiches.find((x) => x.id === id);
    if (!f || f.effaceLe || f.resilieAt) return [];
    const etat: EtatPresente | null =
      f.statut === "signe" ? "signe" : EN_SIGNATURE.has(f.statut) ? "en_signature" : null;
    if (!etat) return [];
    return [{ ...prenomEtInitiale(clair(f.prenom) ?? "", clair(f.nom) ?? ""), etat }];
  });
}
