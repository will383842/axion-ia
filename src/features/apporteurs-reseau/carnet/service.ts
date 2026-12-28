/**
 * Carnet privé de l'apporteur (lot 10-D2) : ses entreprises (les mêmes que « Ma liste ») et les
 * personnes qu'il y note. Service seulement : aucun écran ici.
 *
 * - Jamais lu par la console, par le CRM ni par une tâche de fond (garde dans `tests/unit/ci`).
 * - Chaque fonction prend l'identifiant de l'apporteur DÉJÀ authentifié par son lien, et chaque lecture
 *   comme chaque écriture filtre dessus.
 * - Champs en liste fermée, aucun texte libre. La note de « Ma liste » n'est ni lue ni écrite ici.
 * - Nom, fonction et coordonnées chiffrés ; empreintes pour les oppositions.
 * - Rien ne s'efface tout seul. Les seuls effacements sont les gestes de l'apporteur ci-dessous (et la
 *   demande d'une personne, `lib/rgpd-erase`) : champs vidés, ligne datée, geste journalisé.
 * - Interrupteur éteint : rien n'est lu ni écrit. L'export et l'effacement de droit (`lib/rgpd-*`) ne
 *   dépendent pas de l'interrupteur.
 */

import { z } from "zod";

import { decryptPii, encryptPii, isEncryptedPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { viderListeEtCarnet } from "@/lib/rgpd-erase";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import { checkSiretFormat, luhnValid, normalizeSiret } from "@/lib/siret";
import { journaliser } from "@/server/journal/journaliser";

import { carnetActif } from "../interrupteur-carnet";
import {
  empreinteTelephone,
  LONGUEUR_NOM,
  LONGUEUR_VILLE,
  propre,
  retirerDeLaListe,
} from "../ma-liste";

export const LONGUEUR_PRENOM = 100;
export const LONGUEUR_NOM_PERSONNE = 100;
export const LONGUEUR_FONCTION = 120;
export const LONGUEUR_EMAIL = 320;
export const LONGUEUR_TELEPHONE = 40;

export interface PersonneCarnet {
  readonly id: string;
  readonly prenom: string | null;
  readonly nom: string;
  readonly fonction: string | null;
  readonly email: string | null;
  readonly telephone: string | null;
}

export interface EntrepriseCarnet {
  readonly id: string;
  readonly entreprise: string;
  readonly ville: string | null;
  readonly siren: string | null;
  readonly siret: string | null;
  readonly personnes: readonly PersonneCarnet[];
}

/** `indisponible` couvre aussi la ligne d'un autre : on ne dit jamais qu'elle existe. */
export type RefusCarnet =
  "indisponible" | "champ" | "nom" | "numero" | "email" | "telephone" | "deja";

export type EcritureCarnet =
  { readonly ok: true; readonly id: string } | { readonly ok: false; readonly refus: RefusCarnet };

const refus = (r: RefusCarnet): EcritureCarnet => ({ ok: false, refus: r });

const FORME_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Liste FERMÉE : un champ de plus est refusé, pas ignoré. */
const SAISIE_ENTREPRISE = z
  .object({
    entreprise: z.string(),
    ville: z.string().optional(),
    /** SIREN (9 chiffres) ou SIRET (14 chiffres), facultatif. */
    numero: z.string().optional(),
  })
  .strict();

const SAISIE_PERSONNE = z
  .object({
    nom: z.string(),
    prenom: z.string().optional(),
    fonction: z.string().optional(),
    email: z.string().optional(),
    telephone: z.string().optional(),
  })
  .strict();

export type SaisieEntreprise = z.infer<typeof SAISIE_ENTREPRISE>;
export type SaisiePersonne = z.infer<typeof SAISIE_PERSONNE>;

function colonnesEntreprise(saisie: unknown) {
  const lue = SAISIE_ENTREPRISE.safeParse(saisie);
  if (!lue.success) return { refus: "champ" as const };
  const denomination = propre(lue.data.entreprise, LONGUEUR_NOM);
  if (!denomination) return { refus: "nom" as const };
  const numero = normalizeSiret(lue.data.numero ?? "");
  let siren: string | null = null;
  let siret: string | null = null;
  if (numero) {
    if (/^\d{9}$/.test(numero) && !/^(\d)\1{8}$/.test(numero) && luhnValid(numero)) siren = numero;
    else if (checkSiretFormat(numero).ok) {
      siret = numero;
      siren = numero.slice(0, 9);
    } else return { refus: "numero" as const };
  }
  return {
    colonnes: { denomination, ville: propre(lue.data.ville ?? "", LONGUEUR_VILLE), siren, siret },
  };
}

function colonnesPersonne(saisie: unknown) {
  const lue = SAISIE_PERSONNE.safeParse(saisie);
  if (!lue.success) return { refus: "champ" as const };
  const nom = propre(lue.data.nom, LONGUEUR_NOM_PERSONNE);
  if (!nom) return { refus: "nom" as const };
  const prenom = propre(lue.data.prenom ?? "", LONGUEUR_PRENOM);
  const fonction = propre(lue.data.fonction ?? "", LONGUEUR_FONCTION);
  // `encryptPii` laisse tel quel un texte qui commence comme un chiffré : il serait gardé en clair, puis
  // illisible. Vérifié sur la valeur nettoyée, celle qui est écrite.
  if ([nom, prenom, fonction].some(isEncryptedPii)) return { refus: "champ" as const };
  const email = normalizeEmail(lue.data.email ?? "") || null;
  if (email && (email.length > LONGUEUR_EMAIL || !z.string().email().safeParse(email).success))
    return { refus: "email" as const };
  const telephone = (lue.data.telephone ?? "").trim() || null;
  const phoneHash = telephone ? empreinteTelephone(telephone) : null;
  if (telephone && (telephone.length > LONGUEUR_TELEPHONE || !phoneHash))
    return { refus: "telephone" as const };
  return {
    colonnes: {
      prenom: prenom && encryptPii(prenom),
      nom: encryptPii(nom),
      fonction: fonction && encryptPii(fonction),
      emailChiffre: email && encryptPii(email),
      telephoneChiffre: telephone && encryptPii(telephone),
      emailHash: hashEmailForLookup(email),
      phoneHash,
    },
  };
}

/** Une ligne active de CET apporteur. */
const ligneActive = (apporteurId: string, listeId: string) =>
  FORME_UUID.test(listeId)
    ? prisma.apporteurListe.findFirst({
        where: { id: listeId, apporteurId, retireeLe: null, effaceLe: null },
        select: { id: true },
      })
    : null;

/** Au-delà, un ajout identique est un nouveau geste, plus un double clic. */
const DOUBLE_CLIC_MS = 10_000;
const depuisDoubleClic = () => ({ gte: new Date(Date.now() - DOUBLE_CLIC_MS) });

const dejaDansLeCarnet = (err: unknown) => (err as { code?: unknown } | null)?.code === "P2002";

/** Ses entreprises actives et leurs personnes, dans l'ordre d'ajout. Lève si la lecture échoue. */
export async function lireCarnet(apporteurId: string): Promise<EntrepriseCarnet[]> {
  if (!carnetActif()) return [];
  return lireCarnetEntier(apporteurId);
}

/**
 * La même lecture sans l'interrupteur : la copie due à l'apporteur en fin de contrat (article 7.9.6)
 * ne dépend pas d'un réglage. Seul appelant hors de ce fichier : `./console`.
 */
export async function lireCarnetEntier(apporteurId: string): Promise<EntrepriseCarnet[]> {
  const lignes = await prisma.apporteurListe.findMany({
    where: { apporteurId, retireeLe: null, effaceLe: null },
    orderBy: [{ creeLe: "asc" }, { id: "asc" }],
    select: { id: true, denomination: true, ville: true, siren: true, siret: true },
  });
  if (lignes.length === 0) return [];
  const fiches = await prisma.apporteurListeInterlocuteur.findMany({
    where: { apporteurId, listeId: { in: lignes.map((l) => l.id) }, effaceLe: null },
    orderBy: [{ creeLe: "asc" }, { id: "asc" }],
    select: {
      id: true,
      listeId: true,
      prenom: true,
      nom: true,
      fonction: true,
      emailChiffre: true,
      telephoneChiffre: true,
    },
  });
  return lignes.map((l) => ({
    id: l.id,
    entreprise: l.denomination ?? "",
    ville: l.ville,
    siren: l.siren,
    siret: l.siret,
    personnes: fiches
      .filter((f) => f.listeId === l.id)
      .map((f) => ({
        id: f.id,
        prenom: decryptPii(f.prenom),
        nom: decryptPii(f.nom) ?? "",
        fonction: decryptPii(f.fonction),
        email: decryptPii(f.emailChiffre),
        telephone: decryptPii(f.telephoneChiffre),
      })),
  }));
}

export async function ajouterEntreprise(
  apporteurId: string,
  saisie: SaisieEntreprise,
): Promise<EcritureCarnet> {
  if (!carnetActif()) return refus("indisponible");
  const lu = colonnesEntreprise(saisie);
  if (lu.refus) return refus(lu.refus);
  try {
    return await prisma.$transaction(async (tx) => {
      // Un ajout à la fois par apporteur : le second clic voit la ligne du premier et la rend.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`carnet:${apporteurId}`}, 0))`;
      const jumelle = await tx.apporteurListe.findFirst({
        where: {
          apporteurId,
          ...lu.colonnes,
          retireeLe: null,
          effaceLe: null,
          creeLe: depuisDoubleClic(),
        },
        select: { id: true },
      });
      if (jumelle) return { ok: true as const, id: jumelle.id };
      const { id } = await tx.apporteurListe.create({
        data: { apporteurId, ...lu.colonnes },
        select: { id: true },
      });
      return { ok: true as const, id };
    });
  } catch (err) {
    if (dejaDansLeCarnet(err)) return refus("deja");
    throw err;
  }
}

export async function modifierEntreprise(
  apporteurId: string,
  listeId: string,
  saisie: SaisieEntreprise,
): Promise<EcritureCarnet> {
  if (!carnetActif() || !FORME_UUID.test(listeId)) return refus("indisponible");
  const lu = colonnesEntreprise(saisie);
  if (lu.refus) return refus(lu.refus);
  try {
    const r = await prisma.apporteurListe.updateMany({
      where: { id: listeId, apporteurId, retireeLe: null, effaceLe: null },
      data: lu.colonnes,
    });
    return r.count === 1 ? { ok: true, id: listeId } : refus("indisponible");
  } catch (err) {
    if (dejaDansLeCarnet(err)) return refus("deja");
    throw err;
  }
}

export async function ajouterPersonne(
  apporteurId: string,
  listeId: string,
  saisie: SaisiePersonne,
): Promise<EcritureCarnet> {
  if (!carnetActif()) return refus("indisponible");
  const lu = colonnesPersonne(saisie);
  if (lu.refus) return refus(lu.refus);
  if (!FORME_UUID.test(listeId)) return refus("indisponible");
  return prisma.$transaction(async (tx) => {
    // Verrouille la ligne : un retrait en même temps attend, puis efface aussi cette personne.
    const active = await tx.apporteurListe.updateMany({
      where: { id: listeId, apporteurId, retireeLe: null, effaceLe: null },
      data: { modifieLe: new Date() },
    });
    if (active.count !== 1) return refus("indisponible");
    // Double clic : la même personne, notée à l'instant, n'est pas écrite deux fois. Le chiffré
    // change à chaque écriture : la comparaison se fait en clair.
    const recentes = await tx.apporteurListeInterlocuteur.findMany({
      where: { apporteurId, listeId, effaceLe: null, creeLe: depuisDoubleClic() },
      select: {
        id: true,
        prenom: true,
        nom: true,
        fonction: true,
        emailChiffre: true,
        telephoneChiffre: true,
      },
    });
    const clair = (p: Omit<(typeof recentes)[number], "id">) =>
      JSON.stringify(
        [p.prenom, p.nom, p.fonction, p.emailChiffre, p.telephoneChiffre].map((v) => decryptPii(v)),
      );
    const voulue = clair(lu.colonnes);
    const jumelle = recentes.find((p) => clair(p) === voulue);
    if (jumelle) return { ok: true, id: jumelle.id };
    const { id } = await tx.apporteurListeInterlocuteur.create({
      data: { apporteurId, listeId, ...lu.colonnes },
      select: { id: true },
    });
    return { ok: true, id };
  });
}

export async function modifierPersonne(
  apporteurId: string,
  personneId: string,
  saisie: SaisiePersonne,
): Promise<EcritureCarnet> {
  if (!carnetActif() || !FORME_UUID.test(personneId)) return refus("indisponible");
  const lu = colonnesPersonne(saisie);
  if (lu.refus) return refus(lu.refus);
  const r = await prisma.apporteurListeInterlocuteur.updateMany({
    where: { id: personneId, apporteurId, effaceLe: null },
    data: lu.colonnes,
  });
  return r.count === 1 ? { ok: true, id: personneId } : refus("indisponible");
}

/**
 * Trace d'un effacement demandé par l'apporteur : des identifiants, jamais une saisie. Écrite AVANT
 * d'effacer, et exigée : sans trace, rien n'est effacé.
 */
async function tracer(apporteurId: string, action: string, changes: Record<string, string>) {
  await journaliser(
    prisma,
    {
      action: `apporteur.carnet.${action}`,
      targetType: "ApporteurReseau",
      targetId: apporteurId,
      changes,
      session: null,
    },
    { exiger: true },
  );
}

/** Une personne : chaque champ et ses copies à transmettre sont vidés. Sans retour. */
export async function effacerPersonne(apporteurId: string, personneId: string): Promise<boolean> {
  if (!carnetActif() || !FORME_UUID.test(personneId)) return false;
  const sienne = await prisma.apporteurListeInterlocuteur.findFirst({
    where: { id: personneId, apporteurId, effaceLe: null },
    select: { id: true },
  });
  if (!sienne) return false;
  await tracer(apporteurId, "personne_effacee", { personneId });
  await viderListeEtCarnet({ apporteurId, id: personneId });
  return true;
}

/**
 * Retire une entreprise : la ligne est datée comme dans « Ma liste », et les personnes notées dessous
 * sont effacées (sinon elles resteraient gardées sans que l'apporteur puisse encore les voir).
 * ⚠️ L'écran doit le dire AVANT de confirmer.
 */
export async function retirerEntreprise(apporteurId: string, listeId: string): Promise<boolean> {
  if (!carnetActif() || !(await ligneActive(apporteurId, listeId))) return false;
  await tracer(apporteurId, "entreprise_retiree", { listeId });
  // Les personnes d'abord : si la suite échoue, la ligne reste visible et le geste se rejoue.
  await viderListeEtCarnet({ apporteurId, listeId });
  const retiree = await retirerDeLaListe(apporteurId, listeId);
  // Une seconde fois : une personne ajoutée pendant le retrait est effacée aussi.
  await viderListeEtCarnet({ apporteurId, listeId });
  return retiree;
}

/** « Tout effacer » : tout son carnet, lignes retirées comprises. Aucune ligne supprimée. */
export async function effacerCarnet(apporteurId: string): Promise<boolean> {
  if (!carnetActif() || !FORME_UUID.test(apporteurId)) return false;
  await tracer(apporteurId, "tout_efface", {});
  await viderListeEtCarnet({ apporteurId });
  // Une seconde fois : une personne ajoutée pendant l'effacement est effacée aussi.
  await viderListeEtCarnet({ apporteurId });
  return true;
}
