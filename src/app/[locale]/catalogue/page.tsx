// Page d'atterrissage du catalogue imprimé (2026-08-15).
//
// Elle existe pour UNE raison : le QR code imprimé en page 03 du catalogue
// papier, et l'URL courte `axion-ia.com/catalogue` imprimée juste en dessous.
// Les deux sont sur du papier distribué en main propre — l'URL et le chemin des
// deux fichiers statiques ne doivent JAMAIS changer.
//
// Server Component pur, aucun JS client : la page est ouverte au téléphone, en
// clientèle, souvent sur un réseau médiocre. Une sortie — feuilleter (HTML
// autonome, 4 Mo) — servie en statique depuis `public/catalogue/`, donc par le
// CDN et non par le serveur Next.
//
// ⚠️ 2026-10-14 : le bouton « Télécharger le PDF » est RETIRÉ. Le PDF figé
// affirmait la certification Qualiopi, non encore délivrée (audit initial le
// 16/10). Le fichier est rangé dans `docs/pdf-hors-ligne-certification/` : le
// remettre sous `public/catalogue/` et rétablir le bouton une fois le
// certificat délivré.
//
// ⚠️ AUCUNE mention Qualiopi ici : son affichage public est gaté par
// `OF_PUBLIC_DISCLOSURE_ENABLED` (cf. server/qualiopi/config/flag.ts) et cette
// page n'a pas à porter ce risque. AUCUNE mention CPF (verrou doctrinal).
//
// ⛔ 2026-10-14 : tant que `isQualiopiCertificationObtenue()` est faux, la page
// REDIRIGE vers /fr/formations. Les images du feuilletoir (pages-web/*.jpg)
// reproduisent le catalogue papier : logo Qualiopi et « Jusqu'à 100 % financé ».
// Le QR imprimé mène ainsi à une page utile, et la page revient d'elle-même
// quand l'interrupteur repasse à true. Aucune image n'est supprimée.
//
// ⛔ R7 (08/11/2026, ordre de Williams : plus aucun prix public hors Journée IA) : le
// feuilletoir affiche un prix par offre (« 3 600 € HT / groupe ») et une page « Tous nos
// tarifs ». Tant que `PRIX_PUBLICS_AFFICHES` (`pricing.ts`) est faux, la page redirige
// elle aussi, et `next.config.ts` redirige les fichiers de `public/catalogue/` (servis
// hors des pages). Rien n'est supprimé. Garde : `fichiers-publics-a-prix-masques.spec.ts`.
//
// RENDU DYNAMIQUE, et c'est voulu : `QUALIOPI_CERTIFICATION_OBTENUE` est une
// variable d'EXÉCUTION, absente du build GitHub Actions. Une page statique (ou
// ISR) figerait la redirection dans l'image. `force-dynamic` la lit à chaque
// requête ; la page est minuscule et sans appel à la base.
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound, redirect } from "next/navigation";
import { BookOpen } from "lucide-react";
import { routing } from "@/i18n/routing";
import { Container } from "@/components/layout/Container";
import { Cta } from "@/components/marketing/Cta";
import { Breadcrumbs } from "@/components/nav/Breadcrumbs";
import { buildProductMetadata } from "@/lib/seo";
import { isQualiopiCertificationObtenue } from "@/server/qualiopi/config/flag";
import { PRIX_PUBLICS_AFFICHES } from "@/content/pricing";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

interface Props {
  params: Promise<{ locale: string }>;
}

const PATH = "/catalogue";

const HTML_FEUILLETER = "/catalogue/index.html";

/** Destination tant que la certification n'est pas délivrée. */
const REDIRECTION_SANS_CERTIFICATION = "/fr/formations";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  // Catalogue 2027 (REFONTE-526), éteint : visible en aperçu seulement.
  if (await pageNouvelle("catalogue", locale)) {
    const { metaCatalogue2027 } = await import("./_v2027/meta-2027");
    return avecApercu("catalogue", await metaCatalogue2027());
  }
  if (!isQualiopiCertificationObtenue() || !PRIX_PUBLICS_AFFICHES) return {};
  const isFr = locale === "fr";
  const title = isFr ? "Catalogue des offres Axion-IA.com" : "Axion-IA.com offering catalogue";
  const description = isFr
    ? "Feuilletez le catalogue complet des offres Axion-IA.com : formations IA, coaching individuel, audits et implémentations. Une double page par offre — le programme réel, les acquis, la durée et le prix. À consulter en ligne."
    : "Browse the complete Axion-IA.com catalogue: AI training, one-to-one coaching, audits and implementations. One double page per offering — the real programme, the learning outcomes, the duration and the price. Read it online.";
  return {
    ...(await buildProductMetadata({ locale, path: PATH, title, description })),
    title: { absolute: `${title} · Axion-IA.com` },
  };
}

export default async function CataloguePage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  if (await pageNouvelle("catalogue", locale)) {
    const { CorpsCatalogue2027 } = await import("./_v2027/Corps");
    setRequestLocale(locale);
    return <CorpsCatalogue2027 />;
  }
  if (!isQualiopiCertificationObtenue() || !PRIX_PUBLICS_AFFICHES) {
    redirect(REDIRECTION_SANS_CERTIFICATION);
  }
  setRequestLocale(locale);
  const isFr = locale === "fr";

  return (
    // GEO-123 (audit GEO/AEO 2026-08-14) — conteneur de mise en page, pas un
    // `<main>` : le layout `[locale]` en porte deja un, et deux `<main>`
    // imbriques rendent le contenu principal non identifiable.
    <div className="py-10 sm:py-14">
      <Container>
        <Breadcrumbs items={[{ label: isFr ? "Catalogue" : "Catalogue", href: PATH }]} />

        <p className="text-terracotta mt-8 text-xs font-semibold tracking-[0.14em] uppercase">
          {isFr ? "Le catalogue en ligne" : "The online catalogue"}
        </p>
        <h1 className="mt-3 max-w-3xl text-3xl leading-tight font-black text-balance sm:text-4xl">
          {isFr
            ? "Toutes nos offres, une double page chacune."
            : "Every offering, one double page each."}
        </h1>
        <p className="text-fg-soft mt-4 max-w-2xl text-base leading-relaxed">
          {isFr
            ? "Formations IA, coaching individuel, audits et implémentations : pour chaque offre, le programme réel, ce que vous en repartez avec, la durée et le prix. Vous pouvez le consulter ici ou le transmettre à qui de droit d'un simple lien."
            : "AI training, one-to-one coaching, audits and implementations: for each offering, the real programme, what you walk away with, the duration and the price. Read it here or pass it on with a single link."}
        </p>

        <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Cta href={HTML_FEUILLETER} external size="xl" track="catalogue-feuilleter">
            <BookOpen aria-hidden className="h-5 w-5" />
            {isFr ? "Feuilleter le catalogue" : "Browse the catalogue"}
          </Cta>
        </div>
      </Container>
    </div>
  );
}
