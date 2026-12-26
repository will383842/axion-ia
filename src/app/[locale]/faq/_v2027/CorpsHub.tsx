/**
 * Le hub « Questions fréquentes » v2027 : composant SERVEUR, aucun JavaScript client. Rendu seulement si
 * `pageNouvelle("faq", locale)` (aperçu admin, ou clé à « nouvelle »). Les 87 questions sont des liens (index complet,
 * sans recherche en direct : la recherche de la page ancienne demandait du JavaScript, cf. description de la PR).
 * `FAQPage` des seules questions « pour démarrer », dont la réponse est à l'écran ; les questions de l'index n'ont
 * pas de réponse visible ici et n'y entrent pas (règle de Williams, 16/12).
 */
import type { ImageDePartage } from "@/lib/seo/image-de-partage";
import Link from "next/link";
import { Fragment } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { AppelFinal, Feuille, Fleche, LienFleche, adresse } from "./commun";
import { DATE_MAJ_ISO, DATE_MAJ_LISIBLE, HUB, TEINTE_THEME, typo } from "./contenu-2027";
import { Pic, ICONE_THEME } from "./icones";
import { BarreAppel } from "./BarreAppel";
import { PointsDefilement } from "./PointsDefilement";
import { RechercheFaq } from "./RechercheFaq";
import { QUESTIONS, THEMES, questionsDuTheme } from "./donnees-2027";
import { jsonLdHub, questionsVisiblesHub } from "./jsonld-2027";

/** Illustration décorative du héros (maquette 24-faq) : médaillon « ? » et bulles de questions. */
function HeroVisuel() {
  return (
    <svg
      className="fq-deco"
      viewBox="0 0 520 440"
      role="presentation"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="262" cy="214" r="168" fill="var(--color-ink)" />
      <circle
        cx="262"
        cy="214"
        r="168"
        fill="none"
        stroke="var(--color-pep-safran)"
        strokeWidth="6"
        strokeDasharray="2 18"
        strokeLinecap="round"
      />
      <text
        x="262"
        y="296"
        textAnchor="middle"
        fontWeight="800"
        fontSize="270"
        fill="var(--color-pep-safran)"
      >
        ?
      </text>
      <g transform="rotate(-8 108 96)">
        <path
          d="M32 52h150a18 18 0 0 1 18 18v52a18 18 0 0 1-18 18h-96l-30 30v-30h-24a18 18 0 0 1-18-18V70a18 18 0 0 1 18-18Z"
          fill="var(--color-mocha-fg)"
        />
        <rect x="42" y="76" width="104" height="10" rx="5" fill="var(--color-terracotta)" />
        <rect x="42" y="98" width="70" height="10" rx="5" fill="var(--color-hm-sable-clair)" />
      </g>
      <g transform="rotate(7 420 120)">
        <path
          d="M356 70h118a18 18 0 0 1 18 18v44a18 18 0 0 1-18 18h-14v28l-30-28h-74a18 18 0 0 1-18-18V88a18 18 0 0 1 18-18Z"
          fill="var(--color-pep-vert-light)"
        />
        <rect x="372" y="92" width="92" height="10" rx="5" fill="var(--color-ink)" />
        <rect x="372" y="114" width="56" height="10" rx="5" fill="var(--color-ink)" opacity=".5" />
      </g>
      <g transform="rotate(5 118 356)">
        <path
          d="M40 318h132a18 18 0 0 1 18 18v40a18 18 0 0 1-18 18h-96l-30 28v-28h-6a18 18 0 0 1-18-18v-40a18 18 0 0 1 18-18Z"
          fill="var(--color-pep-prune-light)"
        />
        <rect x="52" y="338" width="96" height="10" rx="5" fill="var(--color-ink)" />
        <rect x="52" y="358" width="60" height="10" rx="5" fill="var(--color-ink)" opacity=".5" />
      </g>
      <g transform="rotate(-6 420 360)">
        <path
          d="M352 322h126a18 18 0 0 1 18 18v36a18 18 0 0 1-18 18h-8v26l-28-26h-90a18 18 0 0 1-18-18v-36a18 18 0 0 1 18-18Z"
          fill="var(--color-pep-jaune-clair)"
        />
        <rect x="368" y="342" width="90" height="10" rx="5" fill="var(--color-ink)" />
        <rect x="368" y="362" width="52" height="10" rx="5" fill="var(--color-ink)" opacity=".5" />
      </g>
    </svg>
  );
}

/** Grandes tuiles (deux colonnes) de la maquette 24-faq. */
const TUILE_LARGE = new Set(["general", "audit", "sites-web", "un-a-un"]);
/**
 * Libellés courts du hub (maquette 24-faq) ; les pages thème gardent le libellé complet. Une seule table pour les tuiles
 * et pour l'index : un sujet porte le même nom dans les deux blocs.
 */
const LIBELLE_COURT: Record<string, string> = { "sites-web": "Sites web IA" };

export function CorpsHub2027({ image }: { image?: ImageDePartage | null } = {}) {
  const depart = questionsVisiblesHub();

  return (
    <CadrePage2027 cle="faq">
      <Feuille />
      <JsonLd graphe={jsonLdHub(image)} />

      <section className="fq-hero fq-hero--brique" aria-labelledby="hero-heading">
        <div className="p27-in">
          <div className="fq-hero-in fq-hero-in--deco">
            <div className="fq-hero-t">
              <FilAriane
                classe="p27-fil fq-mclip"
                items={[
                  { nom: "Accueil", href: "/" },
                  { nom: "FAQ", href: "/faq" },
                ]}
              />
              <Titre niveau={1} texte={HUB.h1Accent} id="hero-heading" />
              <RechercheFaq />
              <noscript>
                <p className="fq-voir">
                  <a href="#questions">
                    Voir les questions
                    <Fleche />
                  </a>
                </p>
              </noscript>
              <p className="fq-pastille">
                <b>{QUESTIONS.length}</b> réponses, <b>{THEMES.length}</b> sujets
              </p>
              <div className="fq-carte-bref fq-mclip">
                <b>En bref</b>
                <p className="fq-bref" data-en-bref>
                  {typo(HUB.enBref)}
                </p>
              </div>
              <p className="fq-rss fq-mclip">
                <a className="fq-lien" href="/fr/faq/feed.xml">
                  <Pic nom="rss" className="fq-fl" />
                  Suivre les nouvelles réponses (RSS)
                </a>
              </p>
              <p className="fq-maj fq-mclip">
                Mis à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>
              </p>
            </div>
            <HeroVisuel />
          </div>
        </div>
      </section>

      <Section id="sujets" etiquette="titre-sujets">
        <Titre niveau={2} texte={HUB.sujets} id="titre-sujets" />
        <ul className="fq-tuiles">
          {THEMES.map((t) => {
            const n = questionsDuTheme(t.slug).length;
            return (
              <li key={t.slug} className={TUILE_LARGE.has(t.slug) ? "fq-large" : undefined}>
                <Link
                  href={adresse(`/faq/par-thematique/${t.slug}`)}
                  prefetch={false}
                  className={`fq-t-${TEINTE_THEME[t.slug] ?? "sable"}`}
                >
                  <span className="fq-n" aria-hidden="true" data-n={n} />
                  <span className="fq-ic">
                    <Pic nom={ICONE_THEME[t.slug] ?? "help"} />
                  </span>
                  <span>
                    <b>{LIBELLE_COURT[t.slug] ?? t.label}</b>
                    <small>
                      <span>{n} questions</span>
                      <Fleche />
                    </small>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section fond="mocha" id="demarrer" etiquette="titre-demarrer">
        <Titre niveau={2} texte={HUB.demarrer} id="titre-demarrer" />
        <div className="fq-dep">
          {depart.map((q) => (
            <article key={q.id}>
              <h3>{q.q}</h3>
              <p>{q.r}</p>
              <LienFleche href={`/faq/${q.id}`} etiquette={`Lire la réponse : ${q.q}`}>
                Lire la réponse
              </LienFleche>
            </article>
          ))}
        </div>
        <PointsDefilement n={depart.length} />
        <p className="fq-offres">
          {"Les offres\u00a0: "}
          {HUB.offres.map((o, i) => (
            <Fragment key={o.href}>
              {i > 0 ? " · " : null}
              <Link href={adresse(o.href)} prefetch={false}>
                {o.nom}
              </Link>
            </Fragment>
          ))}
        </p>
        <p className="fq-offres">
          <Link href={adresse(HUB.tarifs.href)} prefetch={false}>
            {HUB.tarifs.nom}
          </Link>
        </p>
      </Section>

      <Section fond="sable" id="questions" etiquette="titre-toutes">
        <Titre niveau={2} texte={HUB.toutes} id="titre-toutes" large />
        <div className="fq-idx">
          {THEMES.map((t, i) => {
            const qs = questionsDuTheme(t.slug);
            return (
              <details key={t.slug} {...(i === 0 ? { "data-m": "" } : {})}>
                <summary>
                  <span
                    className={`fq-pt fq-t-${TEINTE_THEME[t.slug] ?? "sable"}`}
                    aria-hidden="true"
                  >
                    <Pic nom={ICONE_THEME[t.slug] ?? "help"} />
                  </span>
                  <span>{LIBELLE_COURT[t.slug] ?? t.label}</span>
                  <span className="fq-k">{qs.length}</span>
                </summary>
                <ul>
                  {qs.map((q) => (
                    <li key={q.id}>
                      <Link href={adresse(`/faq/${q.id}`)} prefetch={false}>
                        {q.q}
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
      </Section>

      <AppelFinal depuis="faq-fin" />
      <BarreAppel depuis="faq-pouce" />
    </CadrePage2027>
  );
}
