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
import { Section } from "@/components/layout/Section";
import { JsonLd } from "@/components/marketing/JsonLd";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { Link } from "@/i18n/navigation";
import { avisPublies } from "@/server/reviews/presence";
import { buildProductMetadata, buildWebPageJsonLd } from "@/lib/seo";
import { COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";

interface Props {
  params: Promise<{ locale: string }>;
}

export const revalidate = 86400;

const TITRE = "Comment nous contrôlons les avis";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const meta = await buildProductMetadata({
    locale,
    path: "/avis/charte",
    title: `${TITRE} · Axion-IA.com`,
    description:
      "Qui peut déposer un avis, comment chaque avis est relu, ce qui est publié, dans quel ordre et pendant combien de temps. Les règles d'Axion-IA.com, en clair.",
    alternates: { fr: "/avis/charte", en: "/avis/charte" },
  });
  // Famille d'avis éteinte (bouton éteint ou moins de 3 avis) : page ouverte mais hors de Google.
  if (!(await avisPublies())) return { ...meta, robots: { index: false, follow: true } };
  return meta;
}

const RUBRIQUES: ReadonlyArray<{ titre: string; corps: ReadonlyArray<string> }> = [
  {
    titre: "Qui peut déposer un avis",
    corps: [
      "Les clients d'Axion-IA.com peuvent déposer un avis sur la prestation qu'ils ont vécue : Journée IA, formation, audit, mise en place de l'IA, accompagnement 1-à-1, site web augmenté par l'IA.",
      "Certains clients reçoivent d'abord une invitation par e-mail après leur prestation. Les collaborateurs d'Axion-IA.com peuvent aussi donner leur avis, sur invitation seulement. Leurs avis sont séparés de ceux des clients et portent une mention claire.",
    ],
  },
  {
    titre: "Comment chaque avis est contrôlé",
    corps: [
      "Chaque avis est relu à la main par le fondateur avant publication. Nous vérifions que l'avis vient bien d'une personne réelle, qu'il parle d'une expérience réelle avec Axion-IA.com, et qu'il ne contient ni propos illégaux ni données personnelles d'un tiers.",
      "Le badge « Expérience vérifiée » signifie que l'avis a été reçu grâce à une invitation envoyée après une prestation réelle. Un avis déposé sans invitation est publié sans ce badge.",
    ],
  },
  {
    titre: "Ce qui est publié",
    corps: [
      "Nous publions les avis positifs comme les avis négatifs. Une note basse n'est jamais une raison de refuser un avis.",
      "Chaque avis est affiché avec le prénom et l'initiale de son auteur, sa note, la prestation concernée, la date de l'expérience (mois et année) et la date de publication. L'entreprise de l'auteur n'apparaît que s'il l'a choisi.",
    ],
  },
  {
    titre: "Dans quel ordre les avis sont affichés",
    corps: [
      "Dans l'ordre chronologique : du plus récent au plus ancien, par date de publication. Nous ne trions jamais les avis par note et nous ne mettons aucun avis en avant.",
    ],
  },
  {
    titre: "Combien de temps nous mettons à publier",
    corps: [
      "Nous publions ou refusons un avis dans un délai de 15 jours ouvrés après sa réception.",
      "Un avis publié reste affiché 5 ans après la date de l'expérience, puis il est archivé. Un avis qui n'a pas été publié est supprimé au bout de 12 mois.",
    ],
  },
  {
    titre: "Pourquoi un avis peut être refusé",
    corps: [
      "Un avis est refusé s'il semble faux ou écrit par quelqu'un qui n'a pas vécu la prestation, s'il contient des propos illégaux, injurieux ou des données personnelles d'un tiers, s'il n'a aucun lien avec Axion-IA.com, ou s'il est en double.",
      "Quand un avis est refusé, nous écrivons à son auteur pour lui en donner la raison.",
    ],
  },
  {
    titre: "Aucune contrepartie",
    corps: [
      "Nous ne donnons ni remise, ni cadeau, ni avantage en échange d'un avis, et nous n'en demandons pas un en particulier : un client est libre de dire ce qu'il pense. Quand nous invitons un client à donner son avis, l'invitation est la même quelle que soit la satisfaction attendue.",
    ],
  },
  {
    titre: "Notre réponse",
    corps: [
      "Axion-IA.com peut répondre publiquement à un avis. Sa réponse est affichée sous l'avis, clairement identifiée. L'auteur ne peut pas être contraint à modifier son avis.",
    ],
  },
  {
    titre: "Modifier ou retirer son avis",
    corps: [
      `Vous pouvez demander à tout moment de modifier ou de retirer votre avis en écrivant à ${COORDONNEES_PUBLIQUES.contactEmail}. Nous répondons rapidement et nous traitons votre demande sans condition.`,
    ],
  },
  {
    titre: "Les avis de nos collaborateurs",
    corps: [
      "Les collaborateurs d'Axion-IA.com travaillent à leur compte et sont rémunérés à la commission. Leurs avis sont publiés séparément de ceux des clients, avec cette mention, sans note moyenne.",
    ],
  },
];

export default async function CharteAvisPage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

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
