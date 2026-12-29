/** `/fr/appel/rappel` : suite du formulaire « On vous rappelle » (saisie à corriger, ou demande enregistrée). */
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { routing } from "@/i18n/routing";
import { COOKIE_RAPPEL, lireRepriseRappel, rappelActif } from "@/lib/appel/rappel";

import { metaRappel2027 } from "../_v2027/meta-2027";
import { CorpsRappel2027 } from "../_v2027/Rappel";
import { demanderUnRappel } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = metaRappel2027;

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function PageRappel({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  if (!rappelActif()) redirect(`/${locale}/appel`);

  const envoye = (await searchParams)["envoye"] === "1";
  const reprise = envoye ? null : lireRepriseRappel((await cookies()).get(COOKIE_RAPPEL)?.value);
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
