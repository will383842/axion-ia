import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { messagesClient } from "@/i18n/messages-client";
import { routing } from "@/i18n/routing";

/**
 * Fournit `podcast.form` au formulaire de cette page seulement. Un fournisseur imbriqué remplace
 * les messages du parent : on reprend donc aussi les messages communs.
 */
export default async function PodcastLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const messages = (await getMessages()) as Record<string, unknown>;
  const podcast = messages["podcast"] as { form: unknown };

  return (
    <NextIntlClientProvider
      locale={locale}
      messages={{ ...messagesClient(messages), podcast: { form: podcast.form } }}
    >
      {children}
    </NextIntlClientProvider>
  );
}
