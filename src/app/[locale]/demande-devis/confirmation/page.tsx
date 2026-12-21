// Page de confirmation parcours B (Sprint X.5bis — Booking V1).

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { routing } from "@/i18n/routing";
import { Container } from "@/components/layout/Container";
import { Cta } from "@/components/marketing/Cta";
import { buildProductMetadata } from "@/lib/seo";
import { JsonLd } from "@/components/marketing/JsonLd";
import type { PageRefonte } from "@/lib/refonte/pages";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

/**
 * Interrupteur de la refonte 2027. Clé ABSENTE de `pages.ts` : page éteinte pour le public, visible en aperçu admin.
 * À l'allumage (PR à part) : ajouter `"demande-devis-confirmation": "ancienne"` dans `REFONTE.pages` de `src/lib/refonte/pages.ts`.
 */
const CLE = "demande-devis-confirmation" as unknown as PageRefonte;

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  if (await pageNouvelle(CLE, locale)) {
    const { metaDemandeDevisConfirmation2027 } = await import("./_v2027/meta-2027");
    return avecApercu(CLE, await metaDemandeDevisConfirmation2027());
  }
  const isFr = locale === "fr";
  const base = await buildProductMetadata({
    locale,
    path: isFr ? "/demande-devis/confirmation" : "/request-quote/confirmation",
    title: isFr ? "Demande envoyée · Axion-IA.com" : "Request sent · Axion-IA.com",
    description: isFr
      ? "Votre demande de devis a bien été reçue. Williams vous recontactera."
      : "Your quote request has been received. Williams will get back to you.",
    alternates: {
      fr: "/demande-devis/confirmation",
      en: "/request-quote/confirmation",
    },
  });
  // Page de confirmation = ne pas indexer (pas de valeur SEO, contenu post-action).
  // buildProductMetadata hardcode index:true; on override ici.
  return { ...base, robots: { index: false, follow: true } };
}

export default async function ConfirmationPage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  if (await pageNouvelle(CLE, locale)) {
    const { CorpsDemandeDevisConfirmation2027 } = await import("./_v2027/Corps");
    return <CorpsDemandeDevisConfirmation2027 />;
  }
  const isFr = locale === "fr";

  return (
    <>
      <section className="bg-halo-warm relative overflow-hidden py-16 sm:py-20 lg:py-24">
        <Container className="relative">
          <div className="bg-paper shadow-card border-sage/40 mx-auto max-w-2xl rounded-3xl border-2 p-8 text-center sm:p-10 lg:p-12">
            <CheckCircle2 aria-hidden="true" className="text-sage mx-auto h-14 w-14" />
            <h1 className="display-editorial text-fg mt-6">
              {isFr ? "Demande bien reçue" : "Request received"}
            </h1>
            <p className="text-fg-soft mt-5 text-lg leading-relaxed">
              {isFr
                ? "Merci, votre demande de devis qualifiée est entre nos mains. Williams vous recontactera pour échanger sur votre besoin."
                : "Thank you, your qualified quote request is in our hands. Williams will get back to you to discuss your need."}
            </p>
            <p className="text-fg-muted mt-4 text-sm">
              {isFr
                ? "Vous recevrez un email de confirmation à l'adresse fournie dans les prochaines minutes."
                : "You will receive a confirmation email at the address provided in the next few minutes."}
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Cta href="/formations" size="lg">
                {isFr ? "Voir les formats standards" : "See standard formats"}
              </Cta>
              <Cta href="/" variant="outline" size="lg">
                {isFr ? "Retour à l'accueil" : "Back to home"}
              </Cta>
            </div>
          </div>
        </Container>
      </section>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Order",
          orderStatus: "http://schema.org/OrderProcessing",
          name: isFr
            ? "Demande de devis reçue · Axion-IA.com"
            : "Quote request received · Axion-IA.com",
        }}
        scriptId="jsonld-order-confirm"
      />
    </>
  );
}
