/**
 * Galerie /fr/videos (lot W3, plan PLAN-W1-W4 §7). Sections par THÈME (une section dès
 * 1 vidéo, mais un lien vers la page de thème seulement à partir de 3), liste des séries.
 * Zéro JS client. ISR 1 h, jamais statique ; 404 sans vidéo publiée ou interrupteur éteint.
 */
import { filVideos } from "@/lib/videos/fil-ariane";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/marketing/JsonLd";
import {
  EnteteListe,
  EntreesClassement,
  FilAriane,
  SectionSeries,
  SectionsTheme,
} from "@/components/videos/ListesVideos";
import { routing } from "@/i18n/routing";
import { buildProductMetadata, SITE_URL } from "@/lib/seo";
import { buildListeVideosJsonLd } from "@/lib/seo/video-jsonld";
import { groupesParSerie, groupesParTheme } from "@/server/videos/groupes";
import { groupesParBesoin } from "@/server/videos/liees";
import { videosPubliees } from "@/server/videos/lecture";

interface Props {
  params: Promise<{ locale: string }>;
}

export const revalidate = 3600;

/** H1 et nom de la liste. */
const TITRE = "Vidéos : l’IA en entreprise expliquée simplement";
/** Titre d'onglet : plus court, pour tenir en 60 caractères avec la marque ajoutée par le gabarit. */
const TITRE_META = "Vidéos : l’IA en entreprise, simplement";
const DESCRIPTION =
  "Des vidéos courtes pour comprendre l’IA en entreprise. Formation, audit, automatisation, site web : chaque vidéo est résumée par écrit. Par thème ou besoin.";
const INTRO =
  "Ces vidéos courtes expliquent simplement ce que l’IA peut faire dans une entreprise : formation, audit, automatisation, site web. Elles se regardent par thème ou par besoin (gagner du temps, ne rien oublier, répondre plus vite), et chacune est résumée par écrit pour qu’on puisse aussi la lire vite.";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale) || locale !== "fr") return {};
  if ((await videosPubliees()).length === 0) return {};
  return buildProductMetadata({
    locale,
    path: "/videos",
    title: TITRE_META,
    description: DESCRIPTION,
    alternates: { fr: "/videos", en: "/videos" },
  });
}

export default async function GalerieVideos({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale) || locale !== "fr") notFound();
  setRequestLocale(locale);
  const videos = await videosPubliees();
  if (videos.length === 0) notFound();

  return (
    <>
      <JsonLd
        data={buildListeVideosJsonLd({
          siteUrl: SITE_URL,
          chemin: "/fr/videos",
          titre: TITRE,
          description: DESCRIPTION,
          videos,
          fil: filVideos({ niveau: "galerie" }),
        })}
      />
      <div className="mx-auto w-full max-w-5xl px-4 py-8 md:py-12">
        <FilAriane fil={filVideos({ niveau: "galerie" })} />
        <EnteteListe titre={TITRE} intro={INTRO} />
        <EntreesClassement themes={groupesParTheme(videos)} besoins={groupesParBesoin(videos)} />
        <SectionsTheme groupes={groupesParTheme(videos)} />
        <SectionSeries groupes={groupesParSerie(videos)} />
      </div>
    </>
  );
}
