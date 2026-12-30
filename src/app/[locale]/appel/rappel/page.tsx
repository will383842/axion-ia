/** `/fr/appel/rappel` : suite du formulaire « On vous rappelle » (saisie à corriger, ou demande enregistrée). */
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { routing } from "@/i18n/routing";
import {
  COOKIE_RAPPEL,
  COOKIE_RAPPEL_ENVOYE,
  lireRepriseRappel,
  rappelActif,
} from "@/lib/appel/rappel";

import { demanderUnRappel } from "./actions";

export const dynamic = "force-dynamic";
interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** « Envoyée » exige le cookie posé par l'action : un simple lien `?envoye=1` ne doit rien confirmer. */
async function lireEtat(searchParams: Props["searchParams"]) {
  const jar = await cookies();
  const demandee = (await searchParams)["envoye"] === "1";
  const envoye = demandee && jar.get(COOKIE_RAPPEL_ENVOYE)?.value === "1";
  const reprise = envoye ? null : lireRepriseRappel(jar.get(COOKIE_RAPPEL)?.value);
  return { envoye, sansPreuve: demandee && !envoye, reprise };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { envoye, reprise } = await lireEtat(searchParams);
  const enErreur = Object.keys(reprise?.erreurs ?? {}).length > 0;
  const titre = envoye
    ? "Demande enregistrée"
    : enErreur
      ? "À corriger : on vous rappelle"
      : "On vous rappelle";
  return {
    title: { absolute: `${titre} | Axion-IA.com` },
    robots: { index: false, follow: true },
  };
}

export default async function PageRappel({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  if (!rappelActif()) redirect(`/${locale}/appel`);

  const { envoye, sansPreuve, reprise } = await lireEtat(searchParams);
  if (sansPreuve) redirect(`/${locale}/appel`);
  const { CorpsRappel2027 } = await import("../_v2027/Rappel");
  return (
    <CorpsRappel2027
      action={demanderUnRappel}
      locale={locale}
      envoye={envoye}
      erreurs={reprise?.erreurs ?? {}}
      valeurs={reprise?.valeurs ?? {}}
    />
  );
}
