/**
 * Réseau d'apporteurs — « Présenter un contact » : lien personnel, « présenté par », liste des présentés.
 *
 * Le lien réutilise le code de la carte de visite (`carte-code.ts`) : 50 bits tirés au hasard, un par apporteur,
 * révocable par la désactivation posée en console (`desactive_le`). L'adresse ne porte que ce code : rien de
 * l'apporteur n'est montré au visiteur, et l'enregistrement ne rend RIEN, quel que soit le résultat.
 *
 * « Présenté par » ne crée aucun droit : la part de parrainage du contrat reste portée par
 * `ApporteurReseau.parrainId`, que ce module ne lit ni n'écrit.
 */

import "server-only";
import { ipDepuisEntetes } from "@/lib/client-ip";
import { capturerException } from "@/lib/observability/sentry-capture";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { hashIp } from "@/lib/security/ip-hash";
import { SITE_URL } from "@/lib/site-url";

import { assurerCodeCarte, normaliserCode } from "./carte-code";
import { challengesCooptationActifs } from "./interrupteur-challenges-cooptation";
import { coordonneesCommunes, type IdentiteParrainage } from "./parrainage";

/** Paramètre d'adresse que la page de candidature transmet à `enregistrerPresentation`. */
export const PARAMETRE_PRESENTATION = "presente-par";
const PAGE_CANDIDATURE = "/fr/apporteur-affaires";
const MOTIF_AUTO_PRESENTATION = "auto-présentation";

export type EtatPresente =
  "candidature_recue" | "dossier_en_cours" | "contrat_signe" | "sans_suite";

export interface ContactPresente {
  readonly prenom: string;
  /** Première lettre du nom de famille suivie d'un point, ou chaîne vide. */
  readonly initiale: string;
  readonly etat: EtatPresente;
  readonly presenteLe: Date;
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

/** Le présentateur, seulement s'il a un contrat en vigueur. */
async function presentateurEnVigueur(apporteurId: string): Promise<Presentateur | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: {
      id: true,
      statut: true,
      effaceLe: true,
      resilieAt: true,
      siren: true,
      email: true,
      telephone: true,
      iban: true,
    },
  });
  if (!a || a.statut !== "signe" || a.effaceLe || a.resilieAt) return null;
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
 * Enregistre « présenté par » à la candidature. Le lien de l'adresse passe avant le champ. Le PREMIER lien
 * gagne : une personne déjà présentée (même adresse, autre candidature) le reste. Ne rend rien et ne lève
 * jamais : la candidature ne dépend pas de ce résultat et le visiteur n'apprend rien sur l'apporteur.
 */
export async function enregistrerPresentation(c: CandidaturePresentee): Promise<void> {
  if (!challengesCooptationActifs()) return;
  try {
    const duLien = codeSaisi(c.codeDuLien);
    const code = duLien ?? codeSaisi(c.codeDuChamp);
    if (!code) return;

    const ip = hashIp(ipDepuisEntetes(c.entetes));
    const limite = await checkRateLimit(`presentation:${ip ?? "inconnue"}`, {
      limit: 10,
      windowSec: 3600,
      surPanne: "laisser-passer",
    });
    if (!limite.allowed) return;

    const carte = await prisma.apporteurCarteCode.findUnique({
      where: { code },
      select: { apporteurId: true, desactiveLe: true },
    });
    if (!carte || carte.desactiveLe) return;
    const presentateur = await presentateurEnVigueur(carte.apporteurId);
    if (!presentateur) return;
    const candidat = { ...c.candidat, siren: null, iban: null };
    if (coordonneesCommunes(candidat, presentateur).length > 0) return;

    const empreinte = hashEmailForLookup(c.candidat.email);
    if (empreinte) {
      // Une personne au contrat déjà signé n'est pas « présentée » : elle est déjà dans le réseau.
      const fiche = await prisma.apporteurReseau.findUnique({
        where: { emailHash: empreinte },
        select: { statut: true },
      });
      if (fiche?.statut === "signe") return;
    }
    const autres = empreinte
      ? await prisma.submission.findMany({
          where: { contactEmailHash: empreinte },
          select: { id: true },
        })
      : [];
    const deja = await prisma.presentationContact.findFirst({
      where: { submissionId: { in: [c.submissionId, ...autres.map((s) => s.id)] } },
      select: { id: true },
    });
    if (deja) return;

    await prisma.presentationContact.create({
      data: {
        presentateurId: presentateur.id,
        submissionId: c.submissionId,
        codeLien: code,
        source: duLien ? "lien" : "champ",
      },
    });
  } catch (err) {
    // P2002 : un autre envoi de la même candidature est passé avant, le premier gagne.
    if ((err as { code?: unknown } | null)?.code === "P2002") return;
    capturerException(err, { tags: { action: "apporteurs", step: "presentation-enregistrer" } });
  }
}

/**
 * À appeler quand la fiche de la personne présentée est créée : pose `presente_id`. Si la fiche porte une
 * coordonnée du présentateur (SIREN, e-mail, téléphone ou IBAN), le lien est coupé. Un lien coupé garde sa
 * place : aucun autre présentateur ne le remplace.
 */
export async function rattacherPresentation(
  submissionId: string,
  apporteurId: string,
): Promise<void> {
  if (!challengesCooptationActifs()) return;
  const lien = await prisma.presentationContact.findUnique({
    where: { submissionId },
    select: { id: true, presentateurId: true, presenteId: true, coupeLe: true },
  });
  if (!lien?.presentateurId || lien.presenteId || lien.coupeLe) return;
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
  await prisma.presentationContact.update({
    where: { id: lien.id },
    data: soiMeme
      ? { coupeLe: new Date(), coupeMotif: MOTIF_AUTO_PRESENTATION }
      : { presenteId: apporteurId },
  });
}

/** « Jeanne Martin » → prénom « Jeanne », initiale « M. ». Rien d'autre ne sort. */
function prenomEtInitiale(prenom: string, nom: string): { prenom: string; initiale: string } {
  const p = prenom.trim();
  const n = nom.trim();
  return {
    // Jamais une adresse e-mail à la place d'un prénom.
    prenom: p === "" || p.includes("@") ? "Contact" : p,
    initiale: n === "" || n.includes("@") ? "" : `${n.charAt(0).toLocaleUpperCase("fr-FR")}.`,
  };
}

/** Les contacts présentés par cet apporteur, liens non coupés : prénom, initiale, état, date. */
export async function listerContactsPresentes(apporteurId: string): Promise<ContactPresente[]> {
  if (!challengesCooptationActifs()) return [];
  const liens = await prisma.presentationContact.findMany({
    where: { presentateurId: apporteurId, coupeLe: null },
    orderBy: { presenteLe: "desc" },
    select: { submissionId: true, presenteId: true, presenteLe: true },
  });
  if (liens.length === 0) return [];
  const idsCandidatures = liens.flatMap((l) => (l.submissionId ? [l.submissionId] : []));
  const idsFiches = liens.flatMap((l) => (l.presenteId ? [l.presenteId] : []));
  const fiches = await prisma.apporteurReseau.findMany({
    where: { OR: [{ id: { in: idsFiches } }, { submissionId: { in: idsCandidatures } }] },
    select: {
      id: true,
      submissionId: true,
      prenom: true,
      nom: true,
      statut: true,
      effaceLe: true,
      resilieAt: true,
    },
  });
  const candidatures = await prisma.submission.findMany({
    where: { id: { in: idsCandidatures } },
    select: { id: true, contactName: true },
  });

  return liens.flatMap((l): ContactPresente[] => {
    const fiche = fiches.find(
      (f) => f.id === l.presenteId || (l.submissionId && f.submissionId === l.submissionId),
    );
    if (fiche) {
      if (fiche.effaceLe) return [];
      const etat: EtatPresente =
        fiche.resilieAt || fiche.statut === "refuse" || fiche.statut === "resilie"
          ? "sans_suite"
          : fiche.statut === "signe"
            ? "contrat_signe"
            : "dossier_en_cours";
      return [
        {
          ...prenomEtInitiale(clair(fiche.prenom) ?? "", clair(fiche.nom) ?? ""),
          etat,
          presenteLe: l.presenteLe,
        },
      ];
    }
    const candidature = candidatures.find((s) => s.id === l.submissionId);
    if (!candidature) return [];
    const [prenom = "", ...reste] = (clair(candidature.contactName) ?? "").trim().split(/\s+/);
    return [
      {
        ...prenomEtInitiale(prenom, reste.at(-1) ?? ""),
        etat: "candidature_recue",
        presenteLe: l.presenteLe,
      },
    ];
  });
}
