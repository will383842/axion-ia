/**
 * Admin — Image bank library (list + filter).
 */

import type { Metadata } from "next";

import { prisma } from "@/lib/prisma";
import { resolveAdminThumbSrc } from "@/server/image-bank/utils/paths";
import {
  IMAGES_PAR_PAGE,
  ORDRE_BIBLIOTHEQUE,
  lireFiltres,
  lirePageDemandee,
  trancheDePage,
} from "@/server/image-bank/utils/pagination-bibliotheque";
import { LibraryV2 } from "./_v2/LibraryV2";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Banque d'images — bibliothèque | Axion-IA Admin",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
  searchParams?: Promise<Partial<Record<"status" | "module" | "page", string | string[]>>>;
}

export default async function LibraryPage({ params, searchParams }: PageProps) {
  const { locale, adminPrefix } = await params;
  const sp = (await searchParams) ?? {};
  const acces = await gardePage("consultation", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }
  const base = `/${locale}/${adminPrefix}/image-bank`;

  const { status, module } = lireFiltres(sp);
  const where = {
    deletedAt: null,
    ...(status === "published" ? { publishedAt: { not: null } } : {}),
    ...(status === "draft" ? { publishedAt: null } : {}),
    ...(module ? { module } : {}),
  };

  const total = await prisma.imageAsset.count({ where });
  const tranche = trancheDePage(lirePageDemandee(sp.page), total);

  const images = await prisma.imageAsset.findMany({
    where,
    orderBy: ORDRE_BIBLIOTHEQUE,
    skip: tranche.skip,
    take: IMAGES_PAR_PAGE,
    include: { translations: { where: { languageCode: locale } } },
  });

  return (
    <LibraryV2
      base={base}
      status={status}
      module={module}
      total={total}
      tranche={tranche}
      images={images.map((img) => ({
        id: img.id,
        slug: img.slug,
        module: img.module,
        seoScore: img.seoScore,
        publishedAt: img.publishedAt,
        width: img.width,
        height: img.height,
        thumbSrc: resolveAdminThumbSrc(img),
        lqipDataUri: img.lqipDataUri,
        translations: img.translations.map((t) => ({ title: t.title })),
      }))}
    />
  );
}
