/**
 * Configurateur du widget « Offres d'emploi » v2027, corps SERVEUR. Rendu seulement si
 * `pageNouvelle(CLE_WIDGET_BUILDER, locale)`. Le configurateur lui-même (`WidgetBuilder`, client) est celui de
 * l'ancienne page, reçu en enfant avec les mêmes props : réglages, aperçu et code généré inchangés.
 * Idée visuelle : la fenêtre du site d'accueil. Une fenêtre de navigateur dessinée où le bloc d'offres vient se loger.
 * Vouvoiement (charte § 2 : l'ancien titre tutoyait). Page `noindex` (inchangé). CSS : `carrieres-widget-builder.css`.
 */
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { Link } from "@/i18n/navigation";
import { buildBreadcrumbJsonLd } from "@/lib/seo";

import { CLE_WIDGET_BUILDER } from "../../_v2027/cles";
import { Picto, type NomPicto } from "../../_v2027/pictos";

const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Carrières", href: "/carrieres" },
  { nom: "Intégrer nos offres", href: "/carrieres/widget-builder" },
] as const;

const ETAPES: ReadonlyArray<{ picto: NomPicto; titre: string; texte: string }> = [
  {
    picto: "reglages",
    titre: "Réglez l’affichage",
    texte: "Cartes ou liste, thème clair ou sombre, nombre d’offres.",
  },
  {
    picto: "copie",
    titre: "Copiez le code",
    texte: "Format iframe (simple) ou script (hauteur ajustée toute seule).",
  },
  {
    picto: "code",
    titre: "Collez-le sur votre site",
    texte: "Les offres se mettent à jour automatiquement.",
  },
];

/** La fenêtre du site d'accueil, et le bloc d'offres qui vient s'y loger. */
function FenetreHote() {
  return (
    <svg
      className="cwb-fenetre"
      viewBox="0 0 460 380"
      width="460"
      height="380"
      role="img"
      aria-label="Illustration : le bloc d’offres d’emploi Axion-IA.com vient se loger dans la page d’un autre site"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="372" cy="92" r="84" className="cfo-s-safran" />
      <rect x="20" y="40" width="380" height="300" rx="24" className="cfo-s-mocha" />
      <circle cx="48" cy="66" r="7" className="cfo-s-brique" />
      <circle cx="70" cy="66" r="7" className="cfo-s-safran" />
      <circle cx="92" cy="66" r="7" className="cfo-s-peche" />
      <rect x="124" y="56" width="180" height="20" rx="10" className="cfo-s-ivoire" />
      <text x="214" y="71" textAnchor="middle" fontSize="12" className="cfo-s-mot cfo-s-mot--encre">
        votre-site.fr
      </text>
      <rect x="36" y="90" width="348" height="234" rx="12" className="cfo-s-ivoire" />
      <rect x="54" y="108" width="120" height="12" rx="6" className="cfo-s-trait" />
      <rect x="54" y="130" width="84" height="8" rx="4" className="cfo-s-trait" />
      <rect x="54" y="158" width="150" height="148" rx="14" className="cfo-s-pointille" />
      <g className="cwb-bloc">
        <rect x="222" y="150" width="212" height="196" rx="20" className="cfo-s-brique" />
        <rect x="212" y="140" width="212" height="196" rx="20" className="cfo-s-blanc" />
        <rect x="228" y="158" width="92" height="12" rx="6" className="cfo-s-brique" />
        <rect x="364" y="154" width="46" height="20" rx="10" className="cfo-s-safran" />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect
              x="228"
              y={186 + i * 44}
              width="180"
              height="34"
              rx="10"
              className="cfo-s-ivoire"
            />
            <rect x="236" y={193 + i * 44} width="20" height="20" rx="6" className="cfo-s-peche" />
            <rect
              x="266"
              y={196 + i * 44}
              width={[110, 86, 124][i]}
              height="6"
              rx="3"
              className="cfo-s-mocha"
            />
            <rect
              x="266"
              y={207 + i * 44}
              width={[70, 96, 60][i]}
              height="5"
              rx="2.5"
              className="cfo-s-trait"
            />
          </g>
        ))}
      </g>
      <path
        d="M206 250c-22 6-34-4-44-22m0 0 1 16m-1-16 15 5"
        className="cfo-s-ligne cfo-s-ligne--brique"
      />
    </svg>
  );
}

export function CorpsWidgetBuilder2027({ children }: { children: ReactNode }) {
  return (
    <CadrePage2027 cle={CLE_WIDGET_BUILDER}>
      <FeuillePage2027 cle="candidature-formulaire" />
      <FeuillePage2027 cle="carrieres-widget-builder" />

      {/* 1. Premier écran (B1) */}
      <section className="cwb-hero" aria-labelledby="cwb-h1">
        <div className="p27-in">
          {/* Fil d'Ariane avec le `Link` de next-intl, déjà embarqué par l'ancienne page : `next/link` (socle `FilAriane`)
              ajoutait 1,6 kB au JavaScript de cette page (cliquet du bundle public). */}
          <nav className="p27-fil" aria-label="Fil d'Ariane">
            <ol>
              {FIL.map((it, i) => (
                <li key={it.href} aria-current={i === FIL.length - 1 ? "page" : undefined}>
                  {i === FIL.length - 1 ? it.nom : <Link href={it.href}>{it.nom}</Link>}
                </li>
              ))}
            </ol>
          </nav>
          {/* BreadcrumbList en balise simple : le composant JSON-LD du socle passe par `next/script`, que cette page
              n'embarquait pas (1,5 kB de plus sur le cliquet du bundle public). Contenu statique, sans donnée saisie. */}
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(
                buildBreadcrumbJsonLd({
                  locale: "fr",
                  items: FIL.map((i) => ({ name: i.nom, href: i.href })),
                }),
              ).replace(/</g, "\\u003c"),
            }}
          />
          <div className="cwb-hero-g">
            <div className="cwb-hero-t">
              <p className="cfo-kick">Widget à intégrer · gratuit</p>
              <Titre
                niveau={1}
                id="cwb-h1"
                texte={{ avant: "Intégrez nos offres ", accent: "où vous voulez" }}
              />
              <p className="cwb-lead">
                <span className="cwb-m">Nos offres d’emploi sur votre site, toujours à jour.</span>
                <span className="cwb-d">
                  Affichez les offres d’emploi Axion-IA.com sur votre site, votre intranet ou un
                  site d’emploi partenaire. Elles se mettent à jour toutes seules.
                </span>
              </p>
              <div className="cwb-actions">
                <a className="p27-btn" href="#builder" data-cta="widget-builder-start">
                  Générer mon code
                </a>
                <Link className="cwb-lien" href="/carrieres" data-cta="widget-builder-see-careers">
                  Voir la page carrières
                </Link>
              </div>
            </div>
            <figure className="cwb-fig">
              <FenetreHote />
            </figure>
          </div>
        </div>
      </section>

      {/* 2. Comment ça marche (B4, trois étapes numérotées) */}
      <Section fond="mocha" id="comment" etiquette="cwb-t-comment">
        <Titre
          niveau={2}
          id="cwb-t-comment"
          texte={{ avant: "Trois gestes, ", accent: "c’est en ligne" }}
          large
        />
        <ol className="cwb-etapes">
          {ETAPES.map((e, i) => (
            <li key={e.titre}>
              <span className="cwb-num" aria-hidden="true">
                {i + 1}
              </span>
              <span className="cwb-p">
                <Picto nom={e.picto} />
              </span>
              <h3>{e.titre}</h3>
              <p>{e.texte}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* 3. Le configurateur (composant existant, inchangé) */}
      <section
        className="p27-sec p27-sec--sable cwb-atelier"
        id="builder"
        aria-labelledby="cwb-t-atelier"
      >
        <div className="p27-in">
          <Titre niveau={2} id="cwb-t-atelier" texte={{ avant: "Votre ", accent: "code" }} />
          <div className="cwb-etabli">{children}</div>
        </div>
      </section>
    </CadrePage2027>
  );
}
