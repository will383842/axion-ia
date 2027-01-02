/**
 * Corps de l'accueil v2027, SERVEUR seulement (aucun JavaScript client : D1). Rendu seulement par l'aperçu admin ou
 * quand `REFONTE.pages.accueil` vaut « nouvelle ». Issu de la maquette `14-accueil/v4/maquette-accueil.html`
 * (corps converti en JSX, puis tenu à la main). Style : `public/refonte/pages/accueil.css`, tout sous `.p27`.
 * Images : fichiers statiques `public/refonte/pages/accueil/`. Prix, seuil et délai : jetons de `contenu-2027.ts`.
 * Une seule carte de France : la carte partagée `CarteFranceUnique` (style apporteurs).
 */
/* eslint-disable @next/next/no-img-element -- images SVG statiques de dimensions fixes (CLS = 0), servies telles quelles */
import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { preload } from "react-dom";
import { BlocBrasDroit } from "@/components/pages-2027/socle/BlocBrasDroit";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { CarteFranceUnique } from "@/components/carte-france/CarteFranceUnique";
import { DATE_MISE_A_JOUR_JOURNEE_IA } from "@/content/journee-ia-commun";
import { lireEquipeAccueil } from "@/lib/equipe/carte-source";
import { lireMiniFichesCarte } from "@/lib/equipe/mini-fiche-carte";
import { CHEMIN_APPEL, classeEvenementAppel } from "@/lib/appel/evenement-appel";
import { DerniersArticlesBlog } from "@/components/home/DerniersArticlesBlog";
import { ACCROCHE_H1, BLOG_ACCUEIL, FAQ, resoudre } from "./contenu-2027";
import { jsonLdAccueil2027 } from "./jsonld-2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { SpriteAccueil } from "./visuels/Sprite";

const PRIX = resoudre("{{PRIX}}");
const SEUIL = resoudre("{{SEUIL}}");
const CHEMIN_APPEL_FR = `/fr${CHEMIN_APPEL}`;
const DATE_LONGUE = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
}).format(new Date(`${DATE_MISE_A_JOUR_JOURNEE_IA}T12:00:00Z`));

/** Rend `[texte](/fr/chemin)` en lien ; le reste en texte. */
function avecLiens(r: string): ReactNode[] {
  return r.split(/(\[[^\]]+\]\([^)]+\))/g).map((p, i) => {
    const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(p);
    return m?.[1] && m[2] ? (
      <Link key={i} href={m[2]} prefetch={false}>
        {m[1]}
      </Link>
    ) : (
      p
    );
  });
}

/** Les quatre gains du premier écran : mots de dirigeant, aucun chiffre. `baisse` retourne la flèche vers le bas. */
const GAINS_HERO: ReadonlyArray<{ titre: string; texte: string; baisse?: boolean }> = [
  { titre: "Rentabilité", texte: "Moins de ressaisies, moins d’oublis." },
  { titre: "Productivité", texte: "L’objectif : plus de dossiers traités dans la semaine." },
  { titre: "Charges", texte: "Moins d’heures payées à recopier.", baisse: true },
  { titre: "Chiffre d’affaires", texte: "Des demandes qui ne restent plus sans réponse." },
];

/**
 * Les cinq offres de la grille bento, dans l'ordre décidé par le dirigeant : La Journée IA, Audit IA approfondi,
 * Formations IA, Automatisations, Mise en place de l'IA. Le coaching et les sites web ne sont jamais présentés comme
 * une offre (leurs pages restent en ligne). `cle` = classe de la carte et, par défaut, fichier de l'image
 * (`carte-<cle>.svg`) ; `image` = nom du fichier quand il diffère de la clé (la mise en place : `carte-mise-en-place-ia.svg`).
 * Chaque carte a son propre visuel, dessiné pour elle : la chaîne qui trie seule le courrier et les factures pour les
 * automatisations ; l'IA branchée sur la messagerie, l'agenda, le tableur et les dossiers, avec l'équipe au bureau,
 * pour la mise en place. Chaque carte se lit seule : son gain, son lien. `devis` = la ligne de prix d'une offre chiffrée sur devis.
 * L'audit IA approfondi est une offre à part : ni montant, ni durée, ni délai ; la Journée IA n'est pas cet audit.
 */
const CARTES_OFFRE: ReadonlyArray<{
  cle: string;
  href: string;
  titre: string;
  texte: string;
  devis?: string;
  image?: string;
}> = [
  {
    cle: "journee-ia",
    href: "/fr/journee-ia",
    titre: "La Journée IA",
    texte: "Audit le matin, formation l’après-midi.",
  },
  {
    cle: "audit",
    href: "/fr/audit",
    titre: "Audit IA approfondi",
    texte: "Savoir où votre entreprise gagne de la marge et du temps.",
    devis: "Sur devis, après un échange",
  },
  {
    cle: "formations",
    href: "/fr/formations",
    titre: "Formations IA pour vos équipes",
    texte: "Plus d’activité avec la même équipe, formée à bien utiliser l’IA.",
  },
  {
    cle: "automatisations",
    href: "/fr/implementation/par-fonction",
    titre: "Automatisations",
    texte: "Vos tâches répétitives faites par l’IA, fonction par fonction.",
  },
  {
    cle: "mise-en-place",
    href: "/fr/implementation",
    titre: "Mise en place de l’IA",
    texte: "L’IA branchée sur vos outils, vos équipes accompagnées.",
    image: "mise-en-place-ia",
  },
];

const HERO_TELEPHONE = "/refonte/pages/accueil/visuels/dir-a/hero-m.svg";
const HERO_ORDINATEUR = "/refonte/pages/accueil/visuels/dir-a/hero-d.svg";

export async function CorpsAccueil2027() {
  // Image du héros (LCP) : annoncée dans <head>, la bonne seulement selon la largeur (comme la maquette).
  preload(HERO_TELEPHONE, { as: "image", fetchPriority: "high", media: "(max-width:767px)" });
  preload(HERO_ORDINATEUR, { as: "image", fetchPriority: "high", media: "(min-width:768px)" });
  // Équipe publiée, même lecture que l'ancienne page. Base absente ou aucune fiche : liste vide.
  const fiches = await lireEquipeAccueil();
  const miniFiches = await lireMiniFichesCarte();
  // Une carte s'affiche TOUJOURS : la carte de référence (`CarteFranceUnique`), avec les personnes publiées, ou,
  // sans fiche, avec les villes et régions où Axion-IA.com intervient. Jamais un bloc vide.
  const carte =
    fiches.length > 0 ? (
      <CarteFranceUnique
        usage="collaborateurs"
        fiches={fiches}
        miniFiches={miniFiches}
        sansListes
        hrefListe="/fr/equipe"
      />
    ) : (
      <CarteFranceUnique usage="reference" sansListes />
    );
  return (
    <CadrePage2027 cle="accueil">
      <FeuillePage2027 cle="accueil" />
      <SpriteAccueil />
      {/* 1. Premier écran : le public en surtitre, le gain en gros, l'entreprise en coupe, un bouton. L'étiquette « offre phare » chevauche le visuel. */}
      <section className="hx" aria-labelledby="hero-heading">
        <div className="in hx-g">
          <div className="hx-tx">
            {/* Surtitre du héros (Williams, 22/12) : le public, mot pour mot. Deux groupes insécables, un par ligne
                (jamais un mot seul) ; le point qui les joint reste dans le texte, hors écran. */}
            <p className="hx-sur">
              <span className="hx-sur-t">
                <span className="hx-sur-l">
                  Entreprises <i>·</i> associations
                </span>{" "}
                <i className="hx-sur-j">·</i>{" "}
                <span className="hx-sur-l">
                  collectivités <i>·</i> administrations
                </span>
              </span>
            </p>
            <h1 className="h1 hx-h1" id="hero-heading">
              <span className="hx-gain">
                <span className="gp">
                  Plus de{" "}
                  <span className="nw">
                    <span className="soul">
                      <em className="acc">rentabilité</em>
                      <svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true">
                        <path
                          d="M3 9C30 3 60 12 100 6S170 4 197 8"
                          fill="none"
                          stroke="var(--color-pep-braise)"
                          strokeWidth="3"
                          strokeLinecap="round"
                          vectorEffect="non-scaling-stroke"
                        />
                      </svg>
                    </span>
                    ,
                  </span>
                </span>{" "}
                <span className="gp">moins de charges.</span>
              </span>{" "}
              <span className="hx-moyen">{ACCROCHE_H1}</span>
            </h1>
            <div className="hx-act">
              <Link
                className={`btn-p ${classeEvenementAppel("accueil-hero")}`}
                href={CHEMIN_APPEL_FR}
                prefetch={false}
              >
                Réserver un appel{" "}
                <svg aria-hidden="true" focusable="false">
                  <use href="#i-arrow" />
                </svg>
              </Link>
              <p className="micro">
                Un échange, en visio ou par téléphone, gratuit et sans engagement.
              </p>
            </div>
          </div>
          <div className="hx-vis">
            <i className="hx-aplat" aria-hidden="true"></i>
            <picture>
              <source media="(max-width:767px)" srcSet={HERO_TELEPHONE} width="390" height="400" />
              <img
                src={HERO_ORDINATEUR}
                alt=""
                width="960"
                height="640"
                fetchPriority="high"
                decoding="sync"
              />
            </picture>
            <Link className="hx-prix" href="/fr/journee-ia" prefetch={false}>
              <span className="hx-prix-s">Notre offre phare</span>
              <b>La Journée IA</b>
              <svg aria-hidden="true" focusable="false">
                <use href="#i-arrow" />
              </svg>
            </Link>
          </div>
        </div>
        <ul className="in hx-gains" role="list" aria-label="Ce que vous y gagnez">
          {GAINS_HERO.map((g, k) => (
            <li
              key={g.titre}
              className={g.baisse ? "hg hg-bas" : "hg"}
              style={{ "--k": k } as CSSProperties}
            >
              <svg className="hg-f" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
                <circle cx="24" cy="24" r="24" />
                <path d="M15 33L33 15M19 15h14v14" />
              </svg>
              <b>{g.titre}</b>
              <span>{g.texte}</span>
            </li>
          ))}
        </ul>
        <i className="hx-arc" aria-hidden="true"></i>
      </section>
      {/* 2. Les cinq offres en grille bento : la Journée IA en grande tuile, les autres de tailles inégales. */}
      <section className="band faisons" id="offre" aria-labelledby="t-offre">
        <div className="in">
          <h2 className="h2 petit" id="t-offre">
            Ce que nous faisons <em className="acc">pour vous</em>
          </h2>
          <p className="f-seul">
            Chaque offre se prend seule, ou avec les autres. Vous pouvez aussi commencer directement
            par un audit, une formation ou une automatisation.
          </p>
          <ul className="bento" role="list" aria-label="Nos 5 offres">
            {CARTES_OFFRE.map((c, k) => (
              <li
                key={c.href}
                className={k === 0 ? "pc ved" : `pc pc-${c.cle}`}
                style={{ "--k": k } as CSSProperties}
              >
                {k === 0 ? <span className="pc-tag">Notre offre phare</span> : null}
                <img
                  className="pc-img"
                  src={`/refonte/pages/accueil/visuels/dir-a/carte-${c.image ?? c.cle}.svg`}
                  alt=""
                  width="480"
                  height="320"
                  loading={k < 2 ? "eager" : "lazy"}
                  decoding="async"
                />
                <div className="pc-b">
                  <h3 className="pc-t">
                    <Link href={c.href} prefetch={false}>
                      {c.titre}
                    </Link>
                  </h3>
                  <p>{c.texte}</p>
                  {c.devis ? <p className="pc-devis">{c.devis}</p> : null}
                  <span className="pc-va" aria-hidden="true">
                    <svg aria-hidden="true" focusable="false">
                      <use href="#i-arrow" />
                    </svg>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <BlocBrasDroit />
      <section className="band peche" id="journee" aria-labelledby="t-journee">
        <div className="in">
          <div className="tete">
            <p className="surtitre clair">La Journée IA · dans vos locaux</p>
            <h2 className="h2 large" id="t-journee">
              Une journée avec vous, du matin au <em className="acc">soir</em>
            </h2>
          </div>
          <div className="frise">
            <svg
              className="arc-s"
              viewBox="0 0 1240 90"
              preserveAspectRatio="none"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M0 70Q620 -30 1240 70"
                fill="none"
                stroke="var(--color-terracotta)"
                strokeWidth="2"
                strokeDasharray="1 7"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <i className="sol l" aria-hidden="true"></i>
            <i className="sol z" aria-hidden="true"></i>
            <i className="sol c" aria-hidden="true"></i>
            <article className="mom">
              <span className="geant" aria-hidden="true" data-m="matin"></span>
              <div className="ill">
                <img
                  className="ill-a"
                  src="/refonte/pages/accueil/visuels/dir-a/carte-audit.svg"
                  alt=""
                  width="480"
                  height="320"
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <h3>L’audit</h3>
              <p>
                Nous faisons le point avec vous et vos responsables de service, puis nous allons
                voir là où il y a le plus à gagner.
              </p>
            </article>
            <article className="mom">
              <span className="geant" aria-hidden="true" data-m="après-midi"></span>
              <div className="ill">
                <img
                  className="ill-a"
                  src="/refonte/pages/accueil/visuels/dir-a/carte-formations.svg"
                  alt=""
                  width="480"
                  height="320"
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <h3>La formation</h3>
              <p>Jusqu’à 15&nbsp;personnes, une attestation chacune.</p>
            </article>
            <article className="mom">
              <span className="geant" aria-hidden="true" data-m="soir"></span>
              <div className="ill">
                <img
                  className="ill-a"
                  src="/refonte/pages/accueil/visuels/dir-a/carte-journee-ia.svg"
                  alt=""
                  width="480"
                  height="320"
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <h3>Vos priorités</h3>
              <p>Un rapport chiffré, en heures et en euros.</p>
            </article>
          </div>
          <div className="remb-b rembourse">
            <div className="cachet-j">
              <div className="disque-c">
                <img
                  src="/refonte/pages/accueil/visuels/cachet.svg"
                  alt=""
                  width="240"
                  height="240"
                  loading="lazy"
                  decoding="async"
                />
                <p className="soleil">
                  <span className="a">Au moins</span>
                  <span className="b">
                    {SEUIL} <small>HT</small>
                  </span>
                  <span className="c">de gains identifiés par an</span>
                </p>
              </div>
            </div>
            <div className="g-tx">
              <p className="sinon">
                Sinon, la journée est remboursée{" "}
                <span className="nw">
                  <b>intégralement</b>.
                  {/* Lien ordinaire, pas `Link` : seule une navigation du navigateur ouvre le bloc replié visé. */}
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- voulu, cf. ci-dessus */}
                  <a className="ast" href="/fr/journee-ia#conditions">
                    *<span className="sr"> : conditions de remboursement</span>
                  </a>
                </span>
              </p>
              <details className="plie pl-cond">
                <summary className="s-bt">Conditions</summary>
                <p className="renvoi">
                  * Gains chiffrés dans votre rapport, non encaissés. Conditions{"\u202f"}:{" "}
                  <Link href="/fr/conditions-generales#article-47" prefetch={false}>
                    CGV, art. 47.10
                  </Link>
                  .
                </p>
              </details>
            </div>
          </div>
        </div>
      </section>
      <section className="band safran" id="gains" aria-labelledby="t-gains">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-gains">
              Ce que vous <em className="acc">gagnez</em>, chiffré
            </h2>
          </div>
          <div className="tuiles-g">
            <article className="gt" style={{ "--k": 0 } as CSSProperties} data-gain="g-equipe">
              <span className="coche" aria-hidden="true">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path
                    d="M6 12.5l4 4 8-9"
                    fill="none"
                    stroke="var(--color-paper)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <div className="gt-tx">
                <details className="plie gt-d">
                  <summary className="s-t">
                    <h3>Vos équipes formées</h3>
                  </summary>
                  <p>Une attestation par personne formée.</p>
                </details>
              </div>
              <div className="gain-val" aria-hidden="true">
                <small>jusqu’à</small>
                <b>15 pers.</b>
              </div>
            </article>
            <article className="gt" style={{ "--k": 1 } as CSSProperties} data-gain="g-rapport">
              <span className="coche" aria-hidden="true">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path
                    d="M6 12.5l4 4 8-9"
                    fill="none"
                    stroke="var(--color-paper)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <div className="gt-tx">
                <details className="plie gt-d">
                  <summary className="s-t">
                    <h3>Votre rapport de gains</h3>
                  </summary>
                  <p>En heures et en euros, avec le plan sur 90&nbsp;jours.</p>
                </details>
              </div>
              <div className="gain-val" aria-hidden="true">
                <small>le plan sur</small>
                <b>90&nbsp;jours</b>
              </div>
            </article>
            <article className="gt" style={{ "--k": 2 } as CSSProperties} data-gain="g-web">
              <span className="coche" aria-hidden="true">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path
                    d="M6 12.5l4 4 8-9"
                    fill="none"
                    stroke="var(--color-paper)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <div className="gt-tx">
                <details className="plie gt-d">
                  <summary className="s-t">
                    <h3>Votre entreprise présentée</h3>
                  </summary>
                  <p>Sur Axion-IA.com, avec un lien vers votre site, avec votre accord écrit.</p>
                </details>
              </div>
              <div className="gain-val" aria-hidden="true">
                <small>avec votre</small>
                <b>accord écrit</b>
              </div>
            </article>
            <article className="gt" style={{ "--k": 3 } as CSSProperties} data-gain="g-kit">
              <span className="coche" aria-hidden="true">
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path
                    d="M6 12.5l4 4 8-9"
                    fill="none"
                    stroke="var(--color-paper)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <div className="gt-tx">
                <details className="plie gt-d">
                  <summary className="s-t">
                    <h3>Le kit règles d’usage de l’IA</h3>
                  </summary>
                  <p>Des règles écrites, communes à toute l’équipe.</p>
                </details>
              </div>
              <div className="gain-val long" aria-hidden="true">
                <small>inclus</small>
                <b>pour toute l’équipe</b>
              </div>
            </article>
          </div>
          <div className="bloc-prix">
            <p className="st">
              <span className="lbl">
                La Journée IA, dans vos locaux, partout en France{"\u202f"}:
              </span>{" "}
              <b className="prix-f">{PRIX}</b>
            </p>
            <Link className="lien-fl clair" href="/fr/journee-ia" prefetch={false}>
              Voir la Journée IA{" "}
              <svg aria-hidden="true" focusable="false">
                <use href="#i-arrow" />
              </svg>
            </Link>
          </div>
        </div>
      </section>
      <section className="band" id="apres" aria-labelledby="t-apres">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-apres">
              Après La Journée IA{"\u202f"}: <em className="acc">seul</em> ou avec nous
            </h2>
          </div>
          <div className="parcours">
            <div className="depart">
              <span className="disque">
                <svg className="" aria-hidden="true" focusable="false">
                  <use href="#t-doc" />
                </svg>
              </span>
              <b>Votre rapport</b>
            </div>
            <svg
              className="fourche"
              viewBox="0 0 100 10"
              preserveAspectRatio="none"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M45 0V4M19.7 10V6a2 2 0 0 1 2-2H68.5a2 2 0 0 1 2 2V10"
                fill="none"
                stroke="var(--color-fg-soft)"
                strokeWidth="2"
                strokeDasharray="1 6"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <div className="branches">
              <div className="bch seul">
                <span className="etq">Seul</span>
                <div className="vis">
                  <svg viewBox="0 0 240 130" aria-hidden="true" focusable="false">
                    <rect width="240" height="130" rx="14" fill="var(--color-terracotta-soft)" />
                    <circle
                      cx="190"
                      cy="32"
                      r="30"
                      fill="var(--color-pep-jaune-clair)"
                      opacity=".55"
                    />
                    <circle cx="190" cy="32" r="17" fill="var(--color-pep-safran)" />
                    <path
                      d="M0 84Q40 62 86 78T170 66T240 74V130H0z"
                      fill="var(--color-pep-vert-soft)"
                    />
                    <path d="M0 98Q54 76 112 94T240 88V130H0z" fill="var(--color-pep-vert-light)" />
                    <path d="M0 114Q70 96 134 110T240 104V130H0z" fill="var(--color-pep-vert)" />
                    <path
                      d="M16 112C56 90 92 116 128 96S190 64 204 46"
                      fill="none"
                      stroke="var(--color-paper)"
                      strokeWidth="7"
                      strokeLinecap="round"
                      opacity=".85"
                    />
                    <path
                      d="M16 112C56 90 92 116 128 96S190 64 204 46"
                      fill="none"
                      stroke="var(--color-terracotta)"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray="1 7"
                    />
                    <path
                      d="M204 46V18"
                      stroke="var(--color-terracotta-deep)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M204 18h24l-6 8 6 8h-24z"
                      fill="var(--color-terracotta)"
                      stroke="var(--color-terracotta-deep)"
                      strokeWidth="1.6"
                      strokeLinejoin="round"
                    />
                    <g transform="translate(96 82)">
                      <ellipse
                        cx="6"
                        cy="31"
                        rx="9"
                        ry="2.4"
                        fill="var(--color-mocha)"
                        opacity=".18"
                      />
                      <path
                        d="M6 12v16M6 28l-4 5M6 28l4 5"
                        stroke="var(--color-mocha-soft)"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                      <path d="M1 12q5-8 10 0v9h-10z" fill="var(--color-terracotta)" />
                      <circle cx="6" cy="6" r="4.6" fill="var(--color-hm-peche-claire)" />
                      <path d="M1.4 5.4q4-6.4 9.2 0q-4.5-2-9.2 0z" fill="var(--color-mocha)" />
                    </g>
                    <g fill="var(--color-pep-vert)">
                      <circle cx="30" cy="92" r="7" />
                      <rect x="29" y="96" width="2" height="9" fill="var(--color-ochre-deep)" />
                      <circle cx="214" cy="100" r="6" />
                      <rect x="213" y="103" width="2" height="8" fill="var(--color-ochre-deep)" />
                    </g>
                    <circle
                      cx="20"
                      cy="112"
                      r="5.5"
                      fill="var(--color-paper)"
                      stroke="var(--color-terracotta-deep)"
                      strokeWidth="2"
                    />
                  </svg>
                </div>
                <p>avec votre plan, à votre rythme</p>
              </div>
              <div className="bch nous">
                <span className="etq">Avec nous</span>
                <p>sur devis{"\u202f"}; chaque offre se prend aussi seule</p>
                <ul className="prest pastilles">
                  <li>Audit IA approfondi</li>
                  <li>Formations IA</li>
                  <li>Automatisations</li>
                  <li>Mise en place de l’IA</li>
                </ul>
                <a className="lien-fl" href="#offre">
                  Voir tout ce que nous faisons{" "}
                  <svg aria-hidden="true" focusable="false">
                    <use href="#i-arrow" />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="band" id="taches" aria-labelledby="t-taches">
        <div className="in">
          <input type="radio" name="onglet-taches" id="r-tab-0" className="r-tab" defaultChecked />
          <input type="radio" name="onglet-taches" id="r-tab-1" className="r-tab" />
          <input type="radio" name="onglet-taches" id="r-tab-2" className="r-tab" />
          <input type="radio" name="onglet-taches" id="r-tab-3" className="r-tab" />
          <input type="radio" name="onglet-taches" id="r-tab-4" className="r-tab" />
          <input type="radio" name="onglet-taches" id="r-tab-5" className="r-tab" />
          <input type="radio" name="onglet-taches" id="r-tab-6" className="r-tab" />
          <input type="radio" name="onglet-taches" id="r-tab-7" className="r-tab" />
          <div className="tete">
            <h2 className="h2" id="t-taches">
              40 exemples de tâches que l’IA prépare pour <em className="acc">vous</em>
            </h2>
            <p className="st">Et tout ce que vous voulez automatiser ou confier à l’IA.</p>
          </div>
          <div className="onglets" role="group" aria-label="Services" tabIndex={0}>
            <label htmlFor="r-tab-0">Direction</label>
            <label htmlFor="r-tab-1">Commercial et communication</label>
            <label htmlFor="r-tab-2">Comptabilité et finance</label>
            <label htmlFor="r-tab-3">Accueil et relation client</label>
            <label htmlFor="r-tab-4">Ressources humaines</label>
            <label htmlFor="r-tab-5">Terrain, atelier, chantier</label>
            <label htmlFor="r-tab-6">Achats, stocks et énergie</label>
            <label htmlFor="r-tab-7">Appels d’offres et administratif</label>
          </div>
          <div className="pans">
            <div className="panneau" id="pan-0">
              <h3 className="sr-or">Direction</h3>
              <article className="carte-t grande" style={{ "--k": 0 } as CSSProperties}>
                <div className="scene">
                  <img
                    src="/refonte/pages/accueil/visuels/scene-1.svg"
                    width="456"
                    height="136"
                    loading="lazy"
                    decoding="async"
                    alt="Avant puis après : un tableur quadrillé devient un tableau de bord à jour."
                  />
                </div>
                <div className="corp">
                  <span className="pic hors">
                    <svg className="" aria-hidden="true" focusable="false">
                      <use href="#t-chart" />
                    </svg>
                  </span>
                  <h4>Excel remplacé par un tableau de bord</h4>
                  <span className="but">Piloter</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 1 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-doc" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Synthèse du mois, prête le lundi</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 2 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-mail" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>E-mails délicats, rédigés avec vous</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 3 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-clip" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Réunions préparées, points à aborder</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 4 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-search" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Veille marché, chaque semaine</h4>
                  <span className="but">Croissance</span>
                </div>
              </article>
            </div>
            <div className="panneau" id="pan-1">
              <h3 className="sr-or">Commercial et communication</h3>
              <article className="carte-t grande" style={{ "--k": 0 } as CSSProperties}>
                <div className="scene">
                  <img
                    src="/refonte/pages/accueil/visuels/scene-2.svg"
                    width="456"
                    height="136"
                    loading="lazy"
                    decoding="async"
                    alt="Avant puis après : des notes de visite griffonnées deviennent un devis propre."
                  />
                </div>
                <div className="corp">
                  <span className="pic hors">
                    <svg className="" aria-hidden="true" focusable="false">
                      <use href="#t-cal" />
                    </svg>
                  </span>
                  <h4>Rendez-vous de prospection préparés</h4>
                  <span className="but">Croissance</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 1 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-doc" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Fiches produits rédigées</h4>
                  <span className="but">Croissance</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 2 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-globe" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Documents traduits pour l’international</h4>
                  <span className="but">Croissance</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 3 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-cam" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Publication depuis une photo</h4>
                  <span className="but">Croissance</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 4 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-chat" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Réponses aux avis clients</h4>
                  <span className="but">Clients</span>
                </div>
              </article>
            </div>
            <div className="panneau" id="pan-2">
              <h3 className="sr-or">Comptabilité et finance</h3>
              <article className="carte-t grande" style={{ "--k": 0 } as CSSProperties}>
                <div className="scene">
                  <img
                    src="/refonte/pages/accueil/visuels/scene-3.svg"
                    width="456"
                    height="136"
                    loading="lazy"
                    decoding="async"
                    alt="Avant puis après : une dictée à la voix devient une écriture comptable."
                  />
                </div>
                <div className="corp">
                  <span className="pic hors">
                    <svg className="" aria-hidden="true" focusable="false">
                      <use href="#t-mic" />
                    </svg>
                  </span>
                  <h4>Saisie comptable à la voix</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 1 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-bill" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Factures fournisseurs pré-saisies</h4>
                  <span className="but">Charges</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 2 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-cam" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Notes de frais triées</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 3 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-bill" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Rapprochements bancaires préparés</h4>
                  <span className="but">Rentabilité</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 4 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-chart" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Commentaire de gestion du mois</h4>
                  <span className="but">Piloter</span>
                </div>
              </article>
            </div>
            <div className="panneau" id="pan-3">
              <h3 className="sr-or">Accueil et relation client</h3>
              <article className="carte-t grande" style={{ "--k": 0 } as CSSProperties}>
                <div className="scene">
                  <img
                    src="/refonte/pages/accueil/visuels/scene-4.svg"
                    width="456"
                    height="136"
                    loading="lazy"
                    decoding="async"
                    alt="Avant puis après : une boîte aux lettres qui déborde devient trois bacs triés."
                  />
                </div>
                <div className="corp">
                  <span className="pic hors">
                    <svg className="" aria-hidden="true" focusable="false">
                      <use href="#t-mail" />
                    </svg>
                  </span>
                  <h4>Courriers et e-mails triés</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 1 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-chat" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Réponses aux questions courantes</h4>
                  <span className="but">Clients</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 2 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-pen" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Brouillon pour chaque réclamation</h4>
                  <span className="but">Clients</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 3 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-globe" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Assistant sur votre site, le soir aussi</h4>
                  <span className="but">Clients</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 4 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-cal" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Demandes de rendez-vous préparées</h4>
                  <span className="but">Clients</span>
                </div>
              </article>
            </div>
            <div className="panneau" id="pan-4">
              <h3 className="sr-or">Ressources humaines</h3>
              <article className="carte-t grande" style={{ "--k": 0 } as CSSProperties}>
                <div className="scene">
                  <img
                    src="/refonte/pages/accueil/visuels/scene-5.svg"
                    width="456"
                    height="136"
                    loading="lazy"
                    decoding="async"
                    alt="Avant puis après : une fiche de poste raturée devient une offre d’emploi propre."
                  />
                </div>
                <div className="corp">
                  <span className="pic hors">
                    <svg className="" aria-hidden="true" focusable="false">
                      <use href="#t-pen" />
                    </svg>
                  </span>
                  <h4>Offre d’emploi depuis le poste réel</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 1 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-chat" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Réponses aux questions des salariés</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 2 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-doc" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Livret d’accueil prêt</h4>
                  <span className="but">Équipes</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 3 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-cal" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Formations internes planifiées</h4>
                  <span className="but">Équipes</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 4 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-clip" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Réponses aux candidats préparées, le tri reste humain</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
            </div>
            <div className="panneau" id="pan-5">
              <h3 className="sr-or">Terrain, atelier, chantier</h3>
              <article className="carte-t grande" style={{ "--k": 0 } as CSSProperties}>
                <div className="scene">
                  <img
                    src="/refonte/pages/accueil/visuels/scene-6.svg"
                    width="456"
                    height="136"
                    loading="lazy"
                    decoding="async"
                    alt="Avant puis après : une dictée sur le chantier devient un compte rendu avec photo."
                  />
                </div>
                <div className="corp">
                  <span className="pic hors">
                    <svg className="" aria-hidden="true" focusable="false">
                      <use href="#t-mic" />
                    </svg>
                  </span>
                  <h4>Compte rendu de chantier dicté</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 1 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-cam" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Photos de réserves classées</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 2 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-clip" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Fiches d’intervention à la voix</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 3 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-doc" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Modes opératoires depuis vos notes</h4>
                  <span className="but">Équipes</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 4 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-cal" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Planning des équipes proposé</h4>
                  <span className="but">Productivité</span>
                </div>
              </article>
            </div>
            <div className="panneau" id="pan-6">
              <h3 className="sr-or">Achats, stocks et énergie</h3>
              <article className="carte-t grande" style={{ "--k": 0 } as CSSProperties}>
                <div className="scene">
                  <img
                    src="/refonte/pages/accueil/visuels/scene-7.svg"
                    width="456"
                    height="136"
                    loading="lazy"
                    decoding="async"
                    alt="Avant puis après : trois devis en éventail deviennent un tableau comparatif."
                  />
                </div>
                <div className="corp">
                  <span className="pic hors">
                    <svg className="" aria-hidden="true" focusable="false">
                      <use href="#t-cart" />
                    </svg>
                  </span>
                  <h4>Trois devis comparés ligne à ligne</h4>
                  <span className="but">Charges</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 1 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-box" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Commandes selon vos stocks</h4>
                  <span className="but">Charges</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 2 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-bolt" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Dérives de facture d’énergie signalées</h4>
                  <span className="but">Énergie</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 3 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-contract" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Échéances de contrats surveillées</h4>
                  <span className="but">Charges</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 4 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-truck" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Bons de livraison rapprochés</h4>
                  <span className="but">Charges</span>
                </div>
              </article>
            </div>
            <div className="panneau" id="pan-7">
              <h3 className="sr-or">Appels d’offres et administratif</h3>
              <article className="carte-t grande" style={{ "--k": 0 } as CSSProperties}>
                <div className="scene">
                  <img
                    src="/refonte/pages/accueil/visuels/scene-8.svg"
                    width="456"
                    height="136"
                    loading="lazy"
                    decoding="async"
                    alt="Avant puis après : une liste d’avis passée à la loupe devient un dossier de réponse relié."
                  />
                </div>
                <div className="corp">
                  <span className="pic hors">
                    <svg className="" aria-hidden="true" focusable="false">
                      <use href="#t-search" />
                    </svg>
                  </span>
                  <h4>Veille des appels d’offres</h4>
                  <span className="but">Croissance</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 1 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-folder-check" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Dossiers de réponse préparés</h4>
                  <span className="but">Croissance</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 2 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-shield" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Pièces administratives à jour</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 3 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-contract" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Contrat résumé, points à vérifier</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
              <article className="carte-t" style={{ "--k": 4 } as CSSProperties}>
                <span className="pic">
                  <svg className="" aria-hidden="true" focusable="false">
                    <use href="#t-mail" />
                  </svg>
                </span>
                <div className="corp">
                  <h4>Courriers administratifs préparés</h4>
                  <span className="but">Temps</span>
                </div>
              </article>
            </div>
          </div>
          <div className="fin">
            <div className="dossiers">
              <img
                src="/refonte/pages/accueil/visuels/dossiers.svg"
                alt=""
                width="360"
                height="150"
                loading="lazy"
                decoding="async"
              />
            </div>
            <div>
              <p className="st">
                On part de vos <em className="acc">dossiers</em>, de votre bilan, de vos priorités.
              </p>
            </div>
          </div>
          <details className="metiers-d">
            <summary>Par métier</summary>
            <div className="metiers">
              <Link href="/fr/secteurs/btp_immobilier" prefetch={false}>
                BTP et immobilier
              </Link>
              <Link href="/fr/secteurs/artisanat_services" prefetch={false}>
                Artisanat et services
              </Link>
              <Link href="/fr/secteurs/industrie_logistique" prefetch={false}>
                Industrie et logistique
              </Link>
              <Link href="/fr/secteurs/commerce_retail" prefetch={false}>
                Commerce
              </Link>
              <Link href="/fr/secteurs/sante_medecine" prefetch={false}>
                Santé
              </Link>
              <Link href="/fr/secteurs/comptabilite_finance" prefetch={false}>
                Comptabilité et finance
              </Link>
              <Link href="/fr/secteurs/juridique" prefetch={false}>
                Juridique
              </Link>
              <Link href="/fr/secteurs/restauration_hotellerie" prefetch={false}>
                Hôtellerie et restauration
              </Link>
              <Link href="/fr/secteurs/rh_recrutement" prefetch={false}>
                Ressources humaines
              </Link>
              <Link href="/fr/secteurs/collectivites_public" prefetch={false}>
                Collectivités
              </Link>
              <Link className="tous" href="/fr/secteurs" prefetch={false}>
                Tous les secteurs →
              </Link>
            </div>
          </details>
        </div>
      </section>
      <section className="band encre equipe" id="equipe" aria-labelledby="t-equipe">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-equipe">
              Chaque poste a ses tâches à <em className="acc">alléger</em>
            </h2>
          </div>
          <div className="org">
            <div className="org-top">
              <span className="noeud">Votre structure</span>
            </div>
            <div className="org-poles">
              <details className="plie pole">
                <summary className="pole-t s-t">
                  <h3 className="pole-n">Direction</h3>
                </summary>
                <ul>
                  <li style={{ "--col": 0, "--row": 0 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary className="badge" aria-label="Dirigeant : voir un exemple de tâche">
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-star" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Dirigeant</h4>
                        <p>Exemple de tâche{"\u202f"}: La marge par activité, analysée.</p>
                      </div>
                    </details>
                    <span className="nom-a">Dirigeant</span>
                  </li>
                  <li style={{ "--col": 0, "--row": 1 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Assistante de direction : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-headset" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Assistante de direction</h4>
                        <p>Exemple de tâche{"\u202f"}: Les agendas et déplacements organisés.</p>
                      </div>
                    </details>
                    <span className="nom-a">Assistante de direction</span>
                  </li>
                  <li style={{ "--col": 0, "--row": 2 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Contrôle de gestion : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-chart" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Contrôle de gestion</h4>
                        <p>Exemple de tâche{"\u202f"}: Les écarts au budget, expliqués.</p>
                      </div>
                    </details>
                    <span className="nom-a">Contrôle de gestion</span>
                  </li>
                  <li style={{ "--col": 0, "--row": 3 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Juridique et qualité : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-contract" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Juridique et qualité</h4>
                        <p>Exemple de tâche{"\u202f"}: Le registre RGPD et AI Act tenu à jour.</p>
                      </div>
                    </details>
                    <span className="nom-a">Juridique et qualité</span>
                  </li>
                </ul>
              </details>
              <details className="plie pole">
                <summary className="pole-t s-t">
                  <h3 className="pole-n">Ventes et clients</h3>
                </summary>
                <ul>
                  <li style={{ "--col": 1, "--row": 0 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary className="badge" aria-label="Commercial : voir un exemple de tâche">
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-handshake" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Commercial</h4>
                        <p>
                          Exemple de tâche{"\u202f"}: La fiche client mise à jour après chaque
                          visite.
                        </p>
                      </div>
                    </details>
                    <span className="nom-a">Commercial</span>
                  </li>
                  <li style={{ "--col": 1, "--row": 1 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary className="badge" aria-label="Accueil : voir un exemple de tâche">
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-bell" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Accueil</h4>
                        <p>Exemple de tâche{"\u202f"}: Les appels orientés, les messages notés.</p>
                      </div>
                    </details>
                    <span className="nom-a">Accueil</span>
                  </li>
                  <li style={{ "--col": 1, "--row": 2 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Service client : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-chat" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Service client</h4>
                        <p>
                          Exemple de tâche{"\u202f"}: Les délais de réponse, suivis client par
                          client.
                        </p>
                      </div>
                    </details>
                    <span className="nom-a">Service client</span>
                  </li>
                  <li style={{ "--col": 1, "--row": 3 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Communication : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-megaphone" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Communication</h4>
                        <p>
                          Exemple de tâche{"\u202f"}: La lettre d’information du mois, préparée.
                        </p>
                      </div>
                    </details>
                    <span className="nom-a">Communication</span>
                  </li>
                </ul>
              </details>
              <details className="plie pole">
                <summary className="pole-t s-t">
                  <h3 className="pole-n">Finances et achats</h3>
                </summary>
                <ul>
                  <li style={{ "--col": 2, "--row": 0 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Comptabilité : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-calc" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Comptabilité</h4>
                        <p>Exemple de tâche{"\u202f"}: La clôture du mois, pièces réunies.</p>
                      </div>
                    </details>
                    <span className="nom-a">Comptabilité</span>
                  </li>
                  <li style={{ "--col": 2, "--row": 1 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Facturation : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-bill" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Facturation</h4>
                        <p>
                          Exemple de tâche{"\u202f"}: Les factures clients émises depuis le bon de
                          livraison.
                        </p>
                      </div>
                    </details>
                    <span className="nom-a">Facturation</span>
                  </li>
                  <li style={{ "--col": 2, "--row": 2 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary className="badge" aria-label="Achats : voir un exemple de tâche">
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-cart" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Achats</h4>
                        <p>
                          Exemple de tâche{"\u202f"}: Les nouveaux fournisseurs repérés et
                          qualifiés.
                        </p>
                      </div>
                    </details>
                    <span className="nom-a">Achats</span>
                  </li>
                  <li style={{ "--col": 2, "--row": 3 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Énergie et frais généraux : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-bolt" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Énergie et frais généraux</h4>
                        <p>
                          Exemple de tâche{"\u202f"}: Les consommations comparées d’un site à
                          l’autre.
                        </p>
                      </div>
                    </details>
                    <span className="nom-a">Énergie et frais généraux</span>
                  </li>
                </ul>
              </details>
              <details className="plie pole">
                <summary className="pole-t s-t">
                  <h3 className="pole-n">Équipes</h3>
                </summary>
                <ul>
                  <li style={{ "--col": 3, "--row": 0 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Ressources humaines : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-people" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Ressources humaines</h4>
                        <p>Exemple de tâche{"\u202f"}: L’entretien annuel préparé.</p>
                      </div>
                    </details>
                    <span className="nom-a">Ressources humaines</span>
                  </li>
                  <li style={{ "--col": 3, "--row": 1 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Paie et administration : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-euro" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Paie et administration</h4>
                        <p>
                          Exemple de tâche{"\u202f"}: Les éléments variables de paie rassemblés.
                        </p>
                      </div>
                    </details>
                    <span className="nom-a">Paie et administration</span>
                  </li>
                  <li style={{ "--col": 3, "--row": 2 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Manager d’équipe : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-flag" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Manager d’équipe</h4>
                        <p>
                          Exemple de tâche{"\u202f"}: Les objectifs de l’équipe, suivis chaque
                          semaine.
                        </p>
                      </div>
                    </details>
                    <span className="nom-a">Manager d’équipe</span>
                  </li>
                  <li style={{ "--col": 3, "--row": 3 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Appels d’offres : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-folder-check" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Appels d’offres</h4>
                        <p>
                          Exemple de tâche{"\u202f"}: Les critères de l’acheteur repérés dans le
                          règlement.
                        </p>
                      </div>
                    </details>
                    <span className="nom-a">Appels d’offres</span>
                  </li>
                </ul>
              </details>
              <details className="plie pole">
                <summary className="pole-t s-t">
                  <h3 className="pole-n">Terrain et opérations</h3>
                </summary>
                <ul>
                  <li style={{ "--col": 4, "--row": 0 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Chantier et atelier : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-helmet" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Chantier et atelier</h4>
                        <p>
                          Exemple de tâche{"\u202f"}: Le temps passé par chantier, comparé au prévu.
                        </p>
                      </div>
                    </details>
                    <span className="nom-a">Chantier et atelier</span>
                  </li>
                  <li style={{ "--col": 4, "--row": 1 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary className="badge" aria-label="Planning : voir un exemple de tâche">
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-cal" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Planning</h4>
                        <p>
                          Exemple de tâche{"\u202f"}: Les remplacements trouvés en cas d’absence.
                        </p>
                      </div>
                    </details>
                    <span className="nom-a">Planning</span>
                  </li>
                  <li style={{ "--col": 4, "--row": 2 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Logistique et stocks : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-truck" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Logistique et stocks</h4>
                        <p>Exemple de tâche{"\u202f"}: Les ruptures de stock anticipées.</p>
                      </div>
                    </details>
                    <span className="nom-a">Logistique et stocks</span>
                  </li>
                  <li style={{ "--col": 4, "--row": 3 } as CSSProperties}>
                    <details className="fi" name="fiche">
                      <summary
                        className="badge"
                        aria-label="Informatique : voir un exemple de tâche"
                      >
                        <svg className="ic" aria-hidden="true" focusable="false">
                          <use href="#t-monitor" />
                        </svg>
                      </summary>
                      <div className="fiche">
                        <h4>Informatique</h4>
                        <p>Exemple de tâche{"\u202f"}: Les accès et licences recensés.</p>
                      </div>
                    </details>
                    <span className="nom-a">Informatique</span>
                  </li>
                </ul>
              </details>
            </div>
          </div>
          <div className="pied-eq">
            <p className="leg-a">
              Vous validez ce que l’IA prépare. Rien ne part sans votre accord.{" "}
              <Link className="lien-fl clair" href="/fr/implementation" prefetch={false}>
                Mise en place de l’IA, sur devis
              </Link>
            </p>
          </div>
        </div>
      </section>
      <section className="band brique qui" id="qui-dirige" aria-labelledby="t-qui">
        <div className="in">
          <div>
            <div className="arche">
              <img
                src="/refonte/pages/accueil/img/williams-jullin-visage-300.webp"
                srcSet="/refonte/pages/accueil/img/williams-jullin-visage-300.webp 300w, /refonte/pages/accueil/img/williams-jullin-visage-600.webp 600w"
                sizes="(max-width: 767px) 220px, 300px"
                width="300"
                height="380"
                loading="lazy"
                decoding="async"
                alt="Williams Jullin, fondateur d’Axion-IA.com"
              />
            </div>
          </div>
          <div>
            <h2 className="h2" id="t-qui">
              Qui <em className="acc">dirige</em> Axion-IA.com
            </h2>
            <h3>Williams Jullin</h3>
            <p className="fonc">Fondateur d’Axion-IA.com</p>
            <blockquote className="cit">
              Partir de vos tâches, pas d’un outil{"\u202f"}: nous trouvons où l’IA vous fait gagner
              des heures, et nous les chiffrons dans le rapport.
            </blockquote>
            <Link className="lien-fl" href="/fr/equipe/williams" prefetch={false}>
              Le parcours de Williams Jullin →
            </Link>
          </div>
        </div>
      </section>
      <section className="band sable" id="france" aria-labelledby="t-france">
        <div className="in fr-grid">
          <h2 className="h2 fr-titre" id="t-france">
            Dans vos locaux, partout en <em className="acc">France</em>
          </h2>
          <div className="carte-w">{carte}</div>
          <div className="fr-tx">
            <details className="regs-d">
              <summary>Les régions</summary>
              <ul className="regs" aria-label="Régions">
                <li>
                  <Link href="/fr/implantations/ile-de-france" prefetch={false}>
                    Île-de-France
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/auvergne-rhone-alpes" prefetch={false}>
                    Auvergne-Rhône-Alpes
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/provence-alpes-cote-d-azur" prefetch={false}>
                    Provence-Alpes-Côte d’Azur
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/occitanie" prefetch={false}>
                    Occitanie
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/nouvelle-aquitaine" prefetch={false}>
                    Nouvelle-Aquitaine
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/hauts-de-france" prefetch={false}>
                    Hauts-de-France
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/grand-est" prefetch={false}>
                    Grand Est
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/pays-de-la-loire" prefetch={false}>
                    Pays de la Loire
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/bretagne" prefetch={false}>
                    Bretagne
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/normandie" prefetch={false}>
                    Normandie
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/bourgogne-franche-comte" prefetch={false}>
                    Bourgogne-Franche-Comté
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/centre-val-de-loire" prefetch={false}>
                    Centre-Val de Loire
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/corse" prefetch={false}>
                    Corse
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/guadeloupe" prefetch={false}>
                    Guadeloupe
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/martinique" prefetch={false}>
                    Martinique
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/guyane" prefetch={false}>
                    Guyane
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/la-reunion" prefetch={false}>
                    La Réunion
                  </Link>
                </li>
                <li>
                  <Link href="/fr/implantations/mayotte" prefetch={false}>
                    Mayotte
                  </Link>
                </li>
              </ul>
            </details>
            <Link className="lien-fl" href="/fr/implantations" prefetch={false}>
              Où nous intervenons{" "}
              <svg aria-hidden="true" focusable="false">
                <use href="#i-arrow" />
              </svg>
            </Link>
          </div>
        </div>
      </section>
      <section className="band faq" id="faq" aria-labelledby="t-faq">
        <div className="in b12-g">
          <div className="b12-t">
            <h2 className="h2 large" id="t-faq">
              Questions fréquentes sur l’IA en <em className="acc">entreprise</em>
            </h2>
            <p className="bref reponse" data-en-bref>
              <b>En bref.</b> Axion-IA.com met l’IA au travail dans les entreprises, associations,
              collectivités et administrations, partout en France. Audit IA approfondi, formations,
              automatisations et mise en place de l’IA{"\u202f"}; la Journée IA est notre offre
              phare{"\u202f"}: {PRIX}, dans vos locaux. Le premier pas{"\u202f"}: un échange
              gratuit.
            </p>
          </div>
          <div className="b12-l">
            <div className="qs">
              {FAQ.map((x, i) => (
                <details name="faq" key={x.q} open={i === 0}>
                  <summary>
                    <span>{x.q}</span>
                  </summary>
                  <p className="reponse">{avecLiens(x.r)}</p>
                </details>
              ))}
            </div>
            <details className="plie pl-src">
              <summary className="s-bt">Sources, date et liens</summary>
              <p className="src">
                Source{"\u202f"}:{" "}
                <a
                  href="https://eur-lex.europa.eu/eli/reg/2026/1744/oj"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Règlement (UE) 2024/1689, art. 4, modifié par le règlement (UE) 2026/1744
                  <span className="sr"> (nouvel onglet)</span>
                </a>
                . Page mise à jour le{" "}
                <time dateTime={DATE_MISE_A_JOUR_JOURNEE_IA}>{DATE_LONGUE}</time>. Les
                collaborateurs d’Axion-IA.com exercent sous leur propre statut professionnel. Pour
                aller plus loin{"\u202f"}:{" "}
                <Link href="/fr/faq/ai-act-2026" prefetch={false}>
                  l’AI Act en détail
                </Link>
                ,{" "}
                <Link href="/fr/roi" prefetch={false}>
                  estimer vos gains
                </Link>
                ,{" "}
                <Link href="/fr/guide-ia" prefetch={false}>
                  le guide pour démarrer
                </Link>
                ,{" "}
                <Link href="/fr/tarifs" prefetch={false}>
                  les tarifs
                </Link>
                ,{" "}
                <Link href="/fr/faq" prefetch={false}>
                  toutes les questions
                </Link>
                .
              </p>
            </details>
            {/* Liens vers les derniers articles (Search Console 28/11) : composant existant, rien de rendu sans article */}
            <DerniersArticlesBlog
              titre={BLOG_ACCUEIL.titre}
              lienBlog={BLOG_ACCUEIL.tous}
              classeLien="lien-f"
            />
          </div>
        </div>
      </section>
      <section className="nuit" id="appel-final" aria-labelledby="t-final">
        <div className="in">
          <p className="h2" id="t-final">
            Des heures rendues <em className="acc">chaque semaine</em>
            {"\u202f"}?
          </p>
          <p className="st">
            Parlons-en. Un échange, en visio ou par téléphone, gratuit et sans engagement.
          </p>
          <div className="actions">
            <Link
              className={`btn-p clair ${classeEvenementAppel("accueil-final")}`}
              href={CHEMIN_APPEL_FR}
              prefetch={false}
            >
              Réserver un appel{" "}
              <svg aria-hidden="true" focusable="false">
                <use href="#i-arrow" />
              </svg>
            </Link>
            <Link className="l lien-f" href="/fr/contact" prefetch={false}>
              Une question{"\u202f"}? Nous écrire
            </Link>
          </div>
        </div>
        <picture>
          <source
            media="(max-width:767px)"
            srcSet="/refonte/pages/accueil/visuels/dir-a/nuit-m.svg"
            width="390"
            height="200"
          />
          <img
            className="fen"
            src="/refonte/pages/accueil/visuels/dir-a/nuit-d.svg"
            alt=""
            width="1440"
            height="300"
            loading="lazy"
            decoding="async"
          />
        </picture>
      </section>
      <JsonLd graphe={jsonLdAccueil2027()} />
    </CadrePage2027>
  );
}
