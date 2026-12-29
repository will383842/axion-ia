/**
 * Widget embarquable des offres d'emploi v2027 (route d'embed `/carrieres/widget`, rendue dans un <iframe> tiers).
 * Corps SERVEUR, mêmes paramètres que l'ancien (`variant`, `count`, `theme`, `city`), mêmes filtres
 * (`filterOffersByCity`, `clampOffersCount`), mêmes adresses ABSOLUES ouvertes dans un nouvel onglet, même classe
 * racine `axion-offers-embed-shell` (c'est elle que `layout.tsx` repère pour masquer l'en-tête et le pied).
 * Idée visuelle : la liasse de billets d'offres, chacun avec son talon de couleur et le pictogramme du métier.
 * Aucune photo de banque d'images (charte § 10) ; le nom s'écrit « Axion-IA.com » (charte § 0).
 * CSS : `public/refonte/pages/carrieres-widget.css` (+ `carrieres.css` pour les vignettes et pictogrammes).
 */
import type { ReactNode } from "react";

import { clampOffersCount } from "@/components/careers/OffersWidget";
import type { OffersWidgetTheme, OffersWidgetVariant } from "@/components/careers/OffersWidget";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { filterOffersByCity } from "@/lib/careers/city-widget";
import { estOffreVivier } from "@/lib/careers/offre-ouverte";
import { isNew, salaryLabel, workModeLabel } from "@/lib/careers/format";

import type { JobOffer } from "../../../../../../prisma/generated/client";
import { CLE_WIDGET, marqueComplete } from "../../_v2027/cles";
import { Picto, VignetteMetier } from "../../_v2027/pictos";

/** Logo officiel rectangle de la charte (§ 3), le même fichier que l'en-tête du site (`HeaderV2027`). */
const SRC_LOGO = "/images/axion-ia-logo-vectoriel-couleur.svg";

/** Même ligne de repères que l'ancien widget : lieu, mode, contrat, rémunération. */
function reperes(o: JobOffer): string {
  const parts: string[] = [o.city ?? workModeLabel(o.workMode, true)];
  if (o.city && o.workMode !== "on_site") parts.push(workModeLabel(o.workMode, true));
  if (o.contractLabel) parts.push(o.contractLabel);
  const sal = salaryLabel(o, true);
  if (sal) parts.push(sal);
  return parts.join(" · ");
}

export function CorpsWidgetOffres2027({
  offres,
  variante,
  nombre,
  theme,
  ville,
  baseUrl,
  apres,
}: {
  offres: JobOffer[];
  variante: OffersWidgetVariant;
  nombre: number;
  theme: OffersWidgetTheme;
  ville: string | null;
  baseUrl: string;
  /** Script d'ajustement de hauteur de l'iframe (`EmbedAutoResize`), inchangé. */
  apres?: ReactNode;
}) {
  const filtrees = filterOffersByCity(offres, ville);
  const montrees = filtrees.slice(0, clampOffersCount(nombre));
  const total = filtrees.length;
  const hub = `${baseUrl}/fr/carrieres`;

  return (
    <CadrePage2027 cle={CLE_WIDGET}>
      <FeuillePage2027 cle="carrieres" />
      <FeuillePage2027 cle="carrieres-widget" />
      <div className="axion-offers-embed-shell cwi-coque relative">
        {/* H1 lu par les lecteurs d'écran, sans place prise dans le cadre du site hôte. */}
        <h1 className="sr-only">{`Offres d’emploi Axion-IA.com${ville ? ` à ${ville}` : ""}`}</h1>
        <div className="axion-offers-embed cwi" data-variant={variante} data-theme={theme}>
          <header className="cwi-tete">
            <a href={hub} target="_blank" rel="noopener" aria-label="Axion-IA.com, carrières">
              {/* eslint-disable-next-line @next/next/no-img-element -- embed autonome, SVG statique à dimensions fixes */}
              <img src={SRC_LOGO} alt="" width={104} height={44} decoding="async" />
              <span>{ville ? `Recrute à ${ville}` : "Nous recrutons"}</span>
            </a>
            {total > 0 ? (
              <span className="cwi-cachet">
                <b>{total}</b> {total > 1 ? "métiers" : "métier"}
              </span>
            ) : null}
          </header>

          {montrees.length === 0 ? (
            <p className="cwi-vide">
              {ville
                ? `Pas d’offre à ${ville} ni en télétravail pour l’instant. Revenez bientôt.`
                : "Pas d’offre ouverte en ce moment. Revenez bientôt."}
            </p>
          ) : (
            <ul className="cwi-liste">
              {montrees.map((o) => (
                <li key={o.id}>
                  <a href={`${baseUrl}/fr/carrieres/${o.slug}`} target="_blank" rel="noopener">
                    <VignetteMetier categorie={o.category} />
                    <span className="cwi-c">
                      <b>{marqueComplete(o.titleFr)}</b>
                      {variante === "large" ? (
                        <span className="cwi-r">{marqueComplete(o.summaryFr)}</span>
                      ) : null}
                      <span className="cwi-m">
                        {estOffreVivier(o) ? "Vivier · " : ""}
                        {reperes(o)}
                      </span>
                    </span>
                    {isNew(o.datePosted) ? <span className="cwi-neuf">Nouveau</span> : null}
                    <Picto nom="fleche" classe="car-pic cwi-fl" />
                  </a>
                </li>
              ))}
            </ul>
          )}

          <footer className="cwi-pied">
            <a className="cwi-btn" href={hub} target="_blank" rel="noopener">
              Voir toutes les offres
              <Picto nom="fleche" />
            </a>
            <a className="cwi-par" href={hub} target="_blank" rel="noopener">
              Propulsé par Axion-IA.com
            </a>
          </footer>
        </div>
        {apres}
      </div>
    </CadrePage2027>
  );
}
