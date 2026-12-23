// G4 — Bloc discret : trois liens internes vers les pages commerciales (La Journée IA, une
// page d'offre, le rendez-vous), en fin d'article, de guide et de page ville.
//
// Composant serveur, sans JavaScript client, sans image, une seule phrase : rien qui pèse
// sur le First Load JS, le LCP ni le CLS. Le lien de rendez-vous vise `/appel` : il passe
// par `prefetchPourHref` (H2), donc jamais préchargé.

import { Container } from "@/components/layout/Container";
import { Link } from "@/i18n/navigation";
import { CHEMIN_JOURNEE_IA, lienDiagnostic } from "@/content/journee-ia-commun";
import { tournurePour, type ContexteLiens } from "@/content/liens-commerciaux";
import { prefetchPourHref } from "@/lib/prefetch-appel";

interface Props {
  readonly contexte: ContexteLiens;
  /** Slug de la page : choisit la tournure (ancres variées d'une page à l'autre). */
  readonly slug: string;
  /** Emplacement mesuré du rendez-vous (`?depuis=`). */
  readonly depuis: string;
}

const LIEN = "text-terracotta-deep underline underline-offset-2 hover:no-underline";

export function LiensCommerciaux({ contexte, slug, depuis }: Props) {
  const t = tournurePour(contexte, slug);
  const rdv = lienDiagnostic(`liens-${depuis}`);
  return (
    <aside
      aria-label="Pour aller plus loin"
      className="border-border border-t py-6"
      data-bloc="liens-commerciaux"
    >
      <Container>
        <p className="text-fg-soft max-w-3xl text-sm leading-relaxed">
          {t.intro}
          <Link href={CHEMIN_JOURNEE_IA as never} className={LIEN}>
            {t.journee.ancre}
          </Link>
          {t.liaisons[0]}
          <Link href={t.offre.chemin as never} className={LIEN}>
            {t.offre.ancre}
          </Link>
          {t.liaisons[1]}
          <Link href={rdv as never} prefetch={prefetchPourHref(rdv)} className={LIEN}>
            {t.rdv.ancre}
          </Link>
          {t.liaisons[2]}
        </p>
      </Container>
    </aside>
  );
}
