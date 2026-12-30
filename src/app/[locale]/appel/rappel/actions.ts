"use server";

/**
 * Enregistre une demande « On vous rappelle ». POST, redirection, GET : la page n'envoie aucun JavaScript.
 *
 * La saisie refusée voyage dans un cookie de deux minutes, jamais dans l'adresse. Un refus est toujours DIT :
 * jamais un faux « c'est noté » à quelqu'un qui attendrait un appel qui ne viendra pas.
 */
import * as Sentry from "@sentry/nextjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import {
  CHAMPS_RAPPEL,
  COOKIE_RAPPEL,
  COOKIE_RAPPEL_SECONDES,
  GENERAL_RAPPEL,
  LEURRE_RAPPEL,
  LOCALE_RAPPEL,
  COOKIE_RAPPEL_ENVOYE,
  COOKIE_RAPPEL_ENVOYE_SECONDES,
  TYPE_RAPPEL,
  messageDuRappel,
  rappelActif,
  saisieDuRappel,
  validerRappel,
  type DemandeRappel,
  type Textes,
} from "@/lib/appel/rappel";
import { getClientIp } from "@/lib/client-ip";
import { cleDeComptage } from "@/lib/client-ip-core";
import { ORIGINE_RAPPEL } from "@/lib/contact/accuse-attendu";
import { encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { parseLocale } from "@/lib/schemas/locale";
import { signalerHoneypot } from "@/lib/security/honeypot-observable";
import { hashIp } from "@/lib/security/ip-hash";
import { readUtmCookie, UTM_COOKIE_NAME } from "@/lib/utm";
import { notifyApresReponse } from "@/server/notifications/apres-reponse";

/**
 * Quotas LARGES par connexion : un opérateur mobile ou un bureau partage une seule adresse entre beaucoup de
 * visiteurs, et ce formulaire existe pour les jours d'affluence. Le quota serré porte sur le NUMÉRO, et n'est
 * consommé que par une saisie valide.
 */
const ANTI_INONDATION = { limit: 60, windowSec: 600 } as const;
const QUOTA_NUMERO = { limit: 3, windowSec: 86_400 } as const;
/** Toutes connexions confondues : borne un envoi en masse depuis beaucoup d'adresses. */
const PLAFOND_GLOBAL = { limit: 500, windowSec: 3_600 } as const;

/** Un double envoi dans la même tranche ne crée qu'une demande. */
const TRANCHE_DOUBLON_MS = 600_000;

const SOURCE = "/appel";

/** Version de la phrase d'information affichée sous le bouton. */
const VERSION_INFORMATION = "rappel-v1-2026-12-29";

function empreinte(valeur: string): string | null {
  try {
    return hashIp(valeur);
  } catch (err) {
    console.error("[appel-rappel] empreinte impossible (IP_HASH_SALT ?) :", err);
    return null;
  }
}

async function refuser(locale: string, erreurs: Textes, fd: FormData): Promise<never> {
  const jar = await cookies();
  jar.set(COOKIE_RAPPEL, JSON.stringify({ erreurs, valeurs: saisieDuRappel(fd) }), {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/",
    maxAge: COOKIE_RAPPEL_SECONDES,
  });
  redirect(`/${locale}/appel/rappel`);
}

function cleAntiDoublon(d: DemandeRappel): string | null {
  const tranche = Math.floor(Date.now() / TRANCHE_DOUBLON_MS);
  const cle = empreinte(JSON.stringify([d.nom, d.entreprise, d.telephone, d.moment, tranche]));
  return cle ? `rappel:${cle}` : null;
}

function estDoublon(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: unknown }).code === "P2002";
}

/**
 * Écrit la demande. Rend son identifiant, `"doublon"` si la même vient d'être enregistrée, ou `null` si la base a
 * refusé (la personne en est prévenue).
 */
async function enregistrer(
  locale: "fr" | "en",
  demande: DemandeRappel,
  ip: string,
): Promise<{ readonly id: string } | "doublon" | null> {
  const idempotencyKey = cleAntiDoublon(demande);
  const utm = readUtmCookie((await cookies()).get(UTM_COOKIE_NAME)?.value);
  const userAgent = (await headers()).get("user-agent");
  try {
    return await prisma.submission.create({
      data: {
        type: "contact",
        idempotencyKey,
        locale,
        companyName: demande.entreprise,
        contactName: encryptPii(demande.nom),
        // Aucune adresse demandée : vide, jamais inventée.
        contactEmail: "",
        contactEmailHash: null,
        contactPhone: encryptPii(demande.telephone),
        details: {
          unifiedType: TYPE_RAPPEL,
          origine: ORIGINE_RAPPEL,
          rappelSouhaite: true,
          rappelMoment: demande.moment,
          message: messageDuRappel(demande.moment),
          source: SOURCE,
          consentVersion: VERSION_INFORMATION,
          ...(Object.keys(utm).length > 0 ? { funnel: { utm } } : {}),
        } as object,
        ipAddress: ip,
        ipHash: empreinte(ip),
        userAgent,
      },
      select: { id: true },
    });
  } catch (err) {
    if (idempotencyKey && estDoublon(err)) return "doublon";
    Sentry.captureException(err, { tags: { action: "demanderUnRappel" } });
    return null;
  }
}

export async function demanderUnRappel(fd: FormData): Promise<void> {
  const locale = parseLocale(fd.get(LOCALE_RAPPEL));
  // L'interrupteur peut s'éteindre entre l'affichage et l'envoi.
  if (!rappelActif()) redirect(`/${locale}/contact`);

  const ip = await getClientIp();
  if (!(await checkRateLimit(`rappel-flot:${cleDeComptage(ip)}`, ANTI_INONDATION)).allowed) {
    await refuser(
      locale,
      {
        [GENERAL_RAPPEL]:
          "Trop d’envois depuis cette connexion. Réessayez dans quelques minutes, votre saisie est conservée.",
      },
      fd,
    );
  }

  const leurre = fd.get(LEURRE_RAPPEL);
  if (leurre) {
    await signalerHoneypot("appel-rappel", leurre);
    await refuser(
      locale,
      { [GENERAL_RAPPEL]: "Votre demande n’a pas été enregistrée. Envoyez-la de nouveau." },
      fd,
    );
  }

  const lecture = validerRappel(fd);
  if (!lecture.ok) return refuser(locale, lecture.erreurs, fd);
  const { demande } = lecture;

  const cle = empreinte(demande.telephone);
  if (cle && !(await checkRateLimit(`rappel-numero:${cle}`, QUOTA_NUMERO)).allowed) {
    await refuser(
      locale,
      {
        [CHAMPS_RAPPEL.telephone]: "Plusieurs demandes ont déjà été envoyées avec ce numéro.",
      },
      fd,
    );
  }

  if (!(await checkRateLimit("rappel-total", PLAFOND_GLOBAL)).allowed) {
    await refuser(
      locale,
      {
        [GENERAL_RAPPEL]:
          "Nous recevons beaucoup de demandes en ce moment. Réessayez dans une heure, ou choisissez un créneau.",
      },
      fd,
    );
  }

  const resultat = await enregistrer(locale, demande, ip);
  if (resultat === null) {
    return refuser(
      locale,
      {
        [GENERAL_RAPPEL]:
          "Votre demande n’a pas pu être enregistrée. Réessayez dans un instant, votre saisie est conservée.",
      },
      fd,
    );
  }

  // Doublon : la première demande a déjà alerté.
  if (resultat !== "doublon") {
    notifyApresReponse(
      {
        category: "CONTACT_FORM_SUBMITTED",
        payload: {
          submissionId: resultat.id,
          contactName: demande.nom,
          contactEmail: "",
          contactPhone: demande.telephone,
          formType: TYPE_RAPPEL,
          companyName: demande.entreprise,
          message: messageDuRappel(demande.moment),
          source: SOURCE,
          locale,
          rappelSouhaite: true,
        },
        dedupKey: resultat.id,
      },
      "appel-rappel",
    );
  }

  const jar = await cookies();
  jar.delete({ name: COOKIE_RAPPEL, path: "/", secure: true });
  jar.set(COOKIE_RAPPEL_ENVOYE, "1", {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/",
    maxAge: COOKIE_RAPPEL_ENVOYE_SECONDES,
  });
  redirect(`/${locale}/appel/rappel?envoye=1`);
}
