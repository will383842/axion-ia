/**
 * Page /avis/deposer — formulaire public de dépôt d'un avis client.
 *
 * L'avis est créé en `status = "pending"` et n'apparaît nulle part tant qu'un
 * admin ne l'a pas validé en console. Full server component ; seul le formulaire
 * (`ReviewSubmissionForm`) est un client component (note, upload, Turnstile).
 *
 * JSON-LD : WebPage (publisher Organization + speakable). Lien retour vers /avis
 * seulement s'il existe au moins un avis publié. Page TOUJOURS ouverte (200).
 */

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { ShieldCheck, Star, MessageSquareReply } from "lucide-react";
import { routing } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { Section } from "@/components/layout/Section";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { avisPublies } from "@/server/reviews/presence";
import { Link } from "@/i18n/navigation";
import { ReviewSubmissionForm } from "@/components/forms/ReviewSubmissionForm";
import { ReviewQrCta } from "@/components/reviews/ReviewQrCta";
import { buildProductMetadata, buildWebPageJsonLd } from "@/lib/seo";

interface Props {
  params: Promise<{ locale: string }>;
}

// 1 h (et non 24 h) : les liens vers /avis suivent la présence d'avis publiés.
export const revalidate = 3600;

// Famille d'avis éteinte (bouton éteint ou moins de 3 avis) : page ouverte mais hors de Google.
async function horsGoogleSiEteint(meta: Metadata): Promise<Metadata> {
  if (!(await avisPublies())) return { ...meta, robots: { index: false, follow: true } };
  return meta;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  if (await pageNouvelle("avis-deposer", locale)) {
    const { metaStatique2027, DESCRIPTION_DEPOSER, TITRE_DEPOSER } =
      await import("../_v2027/meta-2027");
    return horsGoogleSiEteint(
      avecApercu(
        "avis-deposer",
        await metaStatique2027("/avis/deposer", TITRE_DEPOSER, DESCRIPTION_DEPOSER),
      ),
    );
  }
  const meta = await buildProductMetadata({
    locale,
    path: "/avis/deposer",
    title: "Déposer un avis client · Axion-IA.com",
    description:
      "Partagez votre retour d'expérience sur Axion-IA.com. Chaque avis est vérifié par notre équipe avant publication (authenticité contrôlée, conforme RGPD).",
    alternates: { fr: "/avis/deposer", en: "/avis/deposer" },
  });
  return horsGoogleSiEteint(meta);
}

export default async function DeposerAvisPage({ params }: Props) {
  // ⛔ Toujours ouvert, même avec 0 avis publié : c'est par ce formulaire
  // qu'arrivent les nouveaux avis (src/content/preuves-sociales.ts).
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Les liens vers le hub /avis ne s'affichent que s'il existe (≥ 1 avis publié).
  const hubAvisOuvert = await avisPublies();
  if (await pageNouvelle("avis-deposer", locale)) {
    const { CorpsDeposer2027 } = await import("./_v2027/CorpsDeposer");
    return <CorpsDeposer2027 hubOuvert={hubAvisOuvert} />;
  }

  const webPageJsonLd = buildWebPageJsonLd({
    locale,
    path: "/avis/deposer",
    name: "Déposer un avis client · Axion-IA.com",
    description:
      "Formulaire de dépôt d'un avis client Axion-IA.com, vérifié avant publication (RGPD).",
    speakable: true,
  });

  const steps = [
    {
      icon: Star,
      title: "1. Votre note & votre avis",
      body: "Attribuez une note sur 5 et décrivez votre expérience (contexte, résultats).",
    },
    {
      icon: ShieldCheck,
      title: "2. Vérification",
      body: "Notre équipe contrôle l'authenticité de chaque avis avant toute mise en ligne.",
    },
    {
      icon: MessageSquareReply,
      title: "3. Publication & réponse",
      body: "Une fois validé, votre avis est publié — et nous pouvons y répondre publiquement.",
    },
  ];

  return (
    <>
      <JsonLd data={webPageJsonLd} />
      <Section
        eyebrow="Avis clients"
        title="Déposer un"
        titleEm="avis"
        titleAs="h1"
        tone="halo-warm"
        description="Votre retour compte. Partagez votre expérience avec Axion-IA.com — chaque avis est vérifié avant publication."
      >
        <Breadcrumbs
          items={[
            ...(hubAvisOuvert ? [{ href: "/avis", label: "Avis clients" }] : []),
            { href: "/avis/deposer", label: "Déposer un avis" },
          ]}
        />
      </Section>

      <Section tone="canvas">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-14">
          <aside className="space-y-6">
            <h2 className="font-serif text-2xl font-semibold">Comment ça marche</h2>
            <ol className="space-y-5">
              {steps.map((s) => (
                <li key={s.title} className="flex gap-3">
                  <s.icon
                    aria-hidden="true"
                    className="text-terracotta mt-0.5 h-6 w-6 flex-shrink-0"
                    strokeWidth={1.75}
                  />
                  <div>
                    <p className="text-fg font-medium">{s.title}</p>
                    <p className="text-fg-soft text-sm">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="text-fg-muted text-sm">
              Nous publions les avis positifs comme négatifs.{" "}
              <Link href="/avis/charte" className="text-primary underline">
                Comment nous contrôlons les avis
              </Link>
              .
              {hubAvisOuvert ? (
                <>
                  {" "}
                  Voir{" "}
                  <Link href="/avis" className="text-primary underline">
                    tous les avis clients
                  </Link>
                  .
                </>
              ) : null}
            </p>
            <ReviewQrCta context="form" />
          </aside>
          <div>
            <ReviewSubmissionForm />
          </div>
        </div>
      </Section>
    </>
  );
}
