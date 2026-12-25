/**
 * Page /avis/charte — « Comment nous contrôlons les avis ».
 *
 * Page STATIQUE : aucune lecture de la base, toujours en ligne (200), même quand le
 * bouton d'affichage des avis est éteint ou qu'aucun avis n'est publié. Elle dit, en
 * français simple, qui peut déposer un avis, comment il est contrôlé, ce qui est publié,
 * dans quel ordre, pendant combien de temps, et comment demander un retrait.
 * (Code de la consommation, art. L111-7-2 et D111-17.)
 */

import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { Section } from "@/components/layout/Section";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { Link } from "@/i18n/navigation";
import { avisPublies } from "@/server/reviews/presence";
import { buildProductMetadata, buildWebPageJsonLd } from "@/lib/seo";
import { RUBRIQUES } from "@/lib/reviews/charte-rubriques";

interface Props {
  params: Promise<{ locale: string }>;
}

// 1 h (et non 24 h) : le noindex suit la présence d'avis publiés.
export const revalidate = 3600;

const TITRE = "Comment nous contrôlons les avis";

// Famille d'avis éteinte (bouton éteint ou moins de 3 avis) : page ouverte mais hors de Google.
async function horsGoogleSiEteint(meta: Metadata): Promise<Metadata> {
  if (!(await avisPublies())) return { ...meta, robots: { index: false, follow: true } };
  return meta;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  if (await pageNouvelle("avis-charte", locale)) {
    const { metaStatique2027, DESCRIPTION_CHARTE, TITRE_CHARTE } =
      await import("../_v2027/meta-2027");
    return horsGoogleSiEteint(
      avecApercu(
        "avis-charte",
        await metaStatique2027("/avis/charte", TITRE_CHARTE, DESCRIPTION_CHARTE),
      ),
    );
  }
  const meta = await buildProductMetadata({
    locale,
    path: "/avis/charte",
    title: `${TITRE} · Axion-IA.com`,
    description:
      "Qui peut déposer un avis, comment chaque avis est relu, ce qui est publié, dans quel ordre et pendant combien de temps. Les règles d'Axion-IA.com, en clair.",
    alternates: { fr: "/avis/charte", en: "/avis/charte" },
  });
  return horsGoogleSiEteint(meta);
}

export default async function CharteAvisPage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  if (await pageNouvelle("avis-charte", locale)) {
    const { CorpsCharte2027 } = await import("../_v2027/CorpsCharte");
    return <CorpsCharte2027 />;
  }

  return (
    <>
      <JsonLd
        data={buildWebPageJsonLd({
          locale,
          path: "/avis/charte",
          name: `${TITRE} · Axion-IA.com`,
          description:
            "Les règles de dépôt, de contrôle et de publication des avis sur Axion-IA.com.",
        })}
      />
      <Section
        eyebrow="Avis"
        title={TITRE}
        titleAs="h1"
        tone="halo-warm"
        description="Nos règles, en clair : qui peut déposer un avis, comment il est relu, ce qui est publié et pendant combien de temps."
      >
        <Breadcrumbs items={[{ href: "/avis/charte", label: TITRE }]} />
      </Section>

      <Section tone="canvas">
        <div className="mx-auto max-w-3xl space-y-10">
          {RUBRIQUES.map((r) => (
            <section key={r.titre}>
              <h2 className="font-serif text-2xl font-semibold">{r.titre}</h2>
              {r.corps.map((p) => (
                <p key={p} className="text-fg-soft mt-3 leading-relaxed">
                  {p}
                </p>
              ))}
            </section>
          ))}
          <p className="text-fg-muted border-border border-t pt-6 text-sm">
            Vous avez vécu une prestation avec Axion-IA.com ?{" "}
            <Link href="/avis/deposer" className="text-primary font-medium underline">
              Déposer un avis
            </Link>
            .
          </p>
        </div>
      </Section>
    </>
  );
}
