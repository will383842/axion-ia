/**
 * Aperçu signé d'une fiche collaborateur : `/fr/equipe/<slug>?apercu=<jeton>` (réécrit ici par `next.config.ts`
 * quand le paramètre `apercu` est présent ; la page publique, elle, reste en ISR).
 *
 * Sert le contrôle du rendu AVANT la première publication (`rendu-page.ts`). Servie même non publiée, mais
 * UNIQUEMENT si le jeton est valide (HMAC de l'id de la fiche + échéance de 10 min) : sinon 404, comme une fiche
 * non publiée. Toujours `noindex, nofollow`, `no-store`, hors plan du site, hors llms.txt, aucun lien vers elle.
 */
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { CIBLE_REPLI, slugBienForme } from "@/lib/equipe/repli-fiche-regles";
import { cache } from "react";

import { FicheAvecPalette } from "@/components/equipe/FicheAvecPalette";
import { ProfilCollaborateur } from "@/components/equipe/ProfilCollaborateur";
import { JsonLdGraph } from "@/components/marketing/JsonLdGraph";
import { ficheApercuDepuisMembre } from "@/features/apporteurs-reseau/page-equipe-apercu";
import { routing, type Locale } from "@/i18n/routing";
import { jetonApercuValide } from "@/lib/equipe/apercu-signe";
import type { MembrePublic } from "@/lib/equipe/depuis-membre";
import { paletteDe } from "@/lib/equipe/palette";
import { buildGrapheCollaborateur } from "@/lib/seo/collaborateur-jsonld";
import { prisma } from "@/lib/prisma";
import { buildProductMetadata } from "@/lib/seo";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { lireTextesEnVigueur } from "@/server/equipe/textes/lecture";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ apercu?: string | string[] }>;
}

const CHAMPS = {
  id: true,
  slug: true,
  category: true,
  firstName: true,
  organizationName: true,
  jobTitle: true,
  headline: true,
  bioMd: true,
  skills: true,
  languages: true,
  categoryAnswers: true,
  questionnaireVersion: true,
  linkedinUrl: true,
  websiteUrl: true,
  citySlug: true,
  afficherVille: true,
  departmentCode: true,
  locationLabel: true,
  latitude: true,
  longitude: true,
  showOnMap: true,
  photoKind: true,
  photoUrl256: true,
  photoUrl1024: true,
  photoAlt: true,
  photoConsentAt: true,
  linkedinConsentAt: true,
  publishedAt: true,
  updatedAt: true,
} as const;

/** La fiche (publiée ou non) si le jeton est valide pour elle ; `null` sinon. Une lecture par rendu. */
const lireApercu = cache(async (slug: string, jeton: string | undefined) => {
  if (!jeton) return null;
  try {
    const m = await prisma.teamMember.findFirst({
      where: { slug, erasureRequestedAt: null },
      select: CHAMPS,
    });
    if (!m || !jetonApercuValide(m.id, jeton)) return null;
    const enVigueur = await lireTextesEnVigueur(m.id).catch(() => ({}));
    const textes = Object.fromEntries(Object.entries(enVigueur).map(([q, t]) => [q, t.texte]));
    const apercu = ficheApercuDepuisMembre(
      m as unknown as MembrePublic,
      textes,
      `/api/admin/equipe/photo/${m.id}`,
    );
    return apercu ? { apercu, categoryAnswers: m.categoryAnswers } : null;
  } catch {
    return null;
  }
});

const unSeul = (v: string | string[] | undefined): string | undefined =>
  typeof v === "string" ? v : undefined;

const NOINDEX = { index: false, follow: false } as const;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (locale !== "fr") return { robots: NOINDEX };
  const r = await lireApercu(slug, unSeul((await searchParams).apercu));
  if (!r) return { robots: NOINDEX };
  const { fiche, contenu } = r.apercu;
  const meta = await buildProductMetadata({
    locale: "fr",
    path: `/equipe/${fiche.slug}`,
    title: contenu.titreSeo,
    description: contenu.metaDescription,
    alternates: { fr: `/equipe/${fiche.slug}` },
    ogType: "profile" as const,
    profil: { prenom: fiche.nom },
    seulementFr: true,
  });
  return { ...meta, title: { absolute: contenu.titreSeo }, robots: NOINDEX };
}

export default async function ApercuSigneEquipePage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale) || locale !== "fr") notFound();
  setRequestLocale(locale as Locale);
  const r = await lireApercu(slug, unSeul((await searchParams).apercu));
  if (!r) redirect(slugBienForme(slug) ? `/fr/equipe/${slug}` : CIBLE_REPLI);
  const { fiche, contenu } = r.apercu;
  // Même réglage que la fiche publique : sans lui, la section « Écrire à … » n'a aucun bouton dans l'aperçu.
  const contactPage = await interrupteurEquipeActif(CLES_EQUIPE.contactPage);
  return (
    <>
      <JsonLdGraph schemas={buildGrapheCollaborateur(fiche, contenu)} />
      <FicheAvecPalette palette={paletteDe(r.categoryAnswers)}>
        <ProfilCollaborateur
          filAriane
          contactPage={contactPage}
          fiche={fiche}
          contenu={contenu}
          indexable={false}
        />
      </FicheAvecPalette>
    </>
  );
}
