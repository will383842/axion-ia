// KB-10 — Bloc auteur E-E-A-T (server component SSR pur).
//
// Affiche avatar + nom + bio courte + date publication + date lastReviewedAt
// jamais cachée. Schema Person JSON-LD intégré.

import Image from "next/image";

import { JsonLd } from "@/components/marketing/JsonLd";
import { dateLisible } from "@/lib/date-lisible";
import { SITE_URL } from "@/lib/seo";
import { LIBELLE_PLUME_IA, SLUG_PLUME_IA, idNoeudPlumeIa } from "@/lib/seo/plume-ia";

/**
 * Une URL d'avatar servie depuis `public/` (donc optimisable par `next/image`)
 * commence par une seule barre oblique. `//cdn…` est protocol-relative : c'est
 * une ressource DISTANTE, que l'optimiseur refuserait (`remotePatterns`).
 */
export function isLocalAvatarUrl(url: string): boolean {
  return url.startsWith("/") && !url.startsWith("//");
}

export interface AuthorBylineProps {
  readonly authorName: string;
  readonly authorSlug?: string | null;
  readonly authorAvatarUrl?: string | null;
  readonly authorBio?: string | null;
  readonly authorLinkedinUrl?: string | null;
  readonly publishedAt: Date | null;
  readonly lastReviewedAt?: Date | null;
  readonly factChecked?: boolean;
  readonly locale: "fr" | "en";
  /**
   * Émet le nœud Person JSON-LD de la byline. Défaut `true` (rétro-compat).
   * Passer `false` sur les pages qui co-émettent DÉJÀ un Person riche
   * (`getManonPersonJsonLd`) pour éviter un nœud Person en double.
   */
  readonly emitJsonLd?: boolean;
}

export function AuthorByline(props: AuthorBylineProps) {
  const {
    authorName,
    authorSlug,
    authorAvatarUrl,
    authorBio,
    authorLinkedinUrl,
    publishedAt,
    lastReviewedAt,
    factChecked,
    locale,
    emitJsonLd = true,
  } = props;
  const isFr = locale === "fr";
  // F148 (D2) : « Mis à jour » seulement si le jour diffère de la publication (sinon deux dates
  // identiques côte à côte). Sans date de publication, la mise à jour s'affiche seule.
  const jourMaj = lastReviewedAt?.toISOString().slice(0, 10) ?? null;
  const afficherMaj =
    jourMaj !== null && jourMaj !== (publishedAt?.toISOString().slice(0, 10) ?? null);

  // V1-18 : la plume IA (slug manon) est une Organization, jamais une Person.
  const estPlumeIa = authorSlug === SLUG_PLUME_IA;
  const personJsonLd = {
    "@context": "https://schema.org",
    "@type": estPlumeIa ? "Organization" : "Person",
    ...(estPlumeIa ? { "@id": idNoeudPlumeIa(SITE_URL) } : {}),
    name: estPlumeIa ? LIBELLE_PLUME_IA : authorName,
    ...(authorAvatarUrl ? { image: authorAvatarUrl } : {}),
    ...(authorBio ? { description: authorBio } : {}),
    ...(authorLinkedinUrl ? { sameAs: [authorLinkedinUrl] } : {}),
    ...(authorSlug
      ? {
          // La plume IA n'a qu'une page canonique (FR) : même @id et même URL quelle que soit la langue.
          url: `${SITE_URL}/${estPlumeIa ? "fr" : locale}/equipe/${authorSlug}`,
        }
      : {}),
  };

  return (
    <aside className="border-border bg-paper shadow-subtle my-6 flex flex-wrap items-start gap-4 rounded-2xl border p-5 md:p-6">
      {authorAvatarUrl ? (
        // 🔴 GEO-028 (audit GEO/AEO 2026-08-15) — le raisonnement de 2026-05-22
        // (« `authorAvatarUrl` est une URL remote arbitraire, donc `<img>` brut »)
        // était vrai pour le cas DISTANT et faux pour le cas réel : le SSOT
        // `AuthorProfile.photoUrl256` pointe sur `/auteurs/manon.png`, un fichier
        // LOCAL de 1 513 427 octets, servi tel quel et affiché en 64 × 64 sur
        // toutes les pages éditoriales (blog, actualités, guides, cas concrets).
        // 1,5 Mo pour 64 px : une taxe directe sur le budget de crawl.
        //
        // Correctif : quand l'URL est locale, `next/image` la sert en AVIF/WebP
        // dimensionné (64 px + 128 px pour les écrans à haute densité). Le cas
        // distant garde le `<img>` brut — `images.remotePatterns` n'autorise que
        // `images.unsplash.com`, l'optimiseur refuserait toute autre origine.
        // Dans les deux cas : `loading="lazy"` (bloc en bas d'article) et
        // dimensions fixées (CLS = 0).
        isLocalAvatarUrl(authorAvatarUrl) ? (
          <Image
            src={authorAvatarUrl}
            alt={isFr ? `Portrait de ${authorName}` : `Portrait of ${authorName}`}
            width={64}
            height={64}
            loading="lazy"
            className="ring-border h-16 w-16 shrink-0 rounded-full object-cover ring-1"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- origine distante non autorisée par `images.remotePatterns` : l'optimiseur renverrait 400.
          <img
            src={authorAvatarUrl}
            alt={isFr ? `Portrait de ${authorName}` : `Portrait of ${authorName}`}
            width={64}
            height={64}
            loading="lazy"
            decoding="async"
            className="ring-border h-16 w-16 shrink-0 rounded-full object-cover ring-1"
          />
        )
      ) : null}
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-fg-muted text-[11px] font-semibold tracking-[0.16em] uppercase">
          {isFr ? "Auteur" : "Author"}
        </p>
        <p
          className="text-fg mt-1 text-lg leading-tight font-semibold"
          style={{ fontFamily: "var(--font-serif)" }}
        >
          {authorName}
        </p>
        {authorBio ? (
          <p className="text-fg-soft mt-1.5 text-sm leading-relaxed">{authorBio}</p>
        ) : null}
        <p className="text-fg-muted mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          {publishedAt ? (
            <span>
              {isFr ? "Publié le " : "Published "}
              <time dateTime={publishedAt.toISOString()} className="tabular-nums">
                {dateLisible(publishedAt.toISOString(), locale)}
              </time>
            </span>
          ) : null}
          {lastReviewedAt && afficherMaj ? (
            <>
              {publishedAt ? <span aria-hidden="true">·</span> : null}
              <span>
                {isFr ? "Mis à jour le " : "Updated "}
                <time dateTime={lastReviewedAt.toISOString()} className="tabular-nums">
                  {dateLisible(lastReviewedAt.toISOString(), locale)}
                </time>
              </span>
            </>
          ) : null}
          {factChecked ? (
            <span className="bg-primary/10 text-primary inline-flex items-center rounded-full px-2 py-0.5 font-medium">
              ✓ {isFr ? "Vérifié" : "Fact-checked"}
            </span>
          ) : null}
        </p>
        {authorLinkedinUrl ? (
          <a
            href={authorLinkedinUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:text-terracotta-deep mt-1 inline-flex min-h-6 items-center gap-1 text-xs font-medium transition-colors"
          >
            LinkedIn <span aria-hidden="true">↗</span>
          </a>
        ) : null}
      </div>
      {emitJsonLd ? <JsonLd data={personJsonLd} /> : null}
    </aside>
  );
}
