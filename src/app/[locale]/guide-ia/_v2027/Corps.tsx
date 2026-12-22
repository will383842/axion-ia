/**
 * Le Guide IA entreprise, corps v2027 : composant SERVEUR, aucun JavaScript client nouveau.
 * Rendu seulement si `pageNouvelle("guide-ia", locale)` (aperçu admin, ou clé à « nouvelle »).
 *
 * Îlots clients RÉUTILISÉS TELS QUELS (déjà dans le chunk de l'ancienne page, donc 0 octet de plus) :
 * `NewsletterForm` (les deux formulaires) et `BarreGuideCollante` (barre du bas au téléphone).
 * CSS : `public/refonte/pages/guide-ia.css` (fichier statique, sous `.p27`, feuille de la maquette), lié par `FeuillePage2027`.
 * Le balisage et les noms de classes sont ceux de la maquette `26-aiact-guide-simulateur/maquette-guide-ia.html`.
 * Sans JavaScript : volets fermés au téléphone et ouverts à l'ordinateur par `::details-content` (classe `d-ouv`).
 */
import Image from "next/image";
import Link from "next/link";
import { classeEvenementAppel } from "@/lib/appel/evenement-appel";
import { Fragment, type ReactNode } from "react";

import { BarreGuideCollante } from "@/components/guide-ia/BarreGuideCollante";
import { ATTRIBUT_FORMULAIRE_GUIDE } from "@/components/guide-ia/attribut-formulaire";
import { NewsletterForm } from "@/components/forms/NewsletterForm";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { libellesFormulaireGuide } from "@/content/guide-ia-formulaire";
import { buildBreadcrumbJsonLd } from "@/lib/seo";

import {
  ALT_COUVERTURE,
  ANCRE_FORMULAIRE,
  APERCUS,
  APERCU_DIMENSIONS,
  BARRE,
  CHAPITRES_AUTRES,
  CHAPITRES_VISIBLES,
  CLE_PAGE,
  COUVERTURE_GUIDE,
  DATE_MAJ_ISO,
  EN_BREF,
  FAQ_D_EMBLEE,
  FAQ_VISIBLES,
  FICHE,
  FIL,
  GAGES,
  H1,
  OUTILS,
  OUTILS_AUTRES,
  OUTILS_VISIBLES,
  PAGES,
  PROFILS,
  SOUS_TITRE,
  SOURCES,
  SUITE,
} from "./contenu-2027";
import { jsonLdGuideIa2027 } from "./jsonld-2027";

type Chapitre = (typeof CHAPITRES_VISIBLES)[number];

/** Date lisible, dérivée de l'ISO du JSON-LD : les deux ne peuvent pas diverger. */
function dateLisible(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

const CHEMINS_ICONES = {
  fleche: "M5 12h14M13 6l6 6-6 6",
  recherche: "M20 20l-3.5-3.5",
  livre: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z M4 19a2 2 0 0 1 2-2h13",
  balance: "M12 3v18M6 21h12M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7Zm14 0-3 7a3 3 0 0 0 6 0l-3-7Z",
  haut: "M12 19V5M6 11l6-6 6 6",
} as const;

function Icone({ nom }: { nom: keyof typeof CHEMINS_ICONES }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {nom === "recherche" ? (
        <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
      ) : null}
      <path
        d={CHEMINS_ICONES[nom]}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Formulaire({ source, nom }: { source: "guide-ia" | "guide-ia-bas"; nom: string }) {
  return (
    <div {...{ [ATTRIBUT_FORMULAIRE_GUIDE]: "" }} className="g-form" id={nom}>
      <NewsletterForm source={source} libelles={libellesFormulaireGuide("guide", "fr")} />
    </div>
  );
}

function Chapitres({ liste }: { liste: ReadonlyArray<Chapitre> }) {
  return (
    <ol className="g-som">
      {liste.map((c) => (
        <li key={c.titre}>
          <details>
            <summary>
              <span className="n" aria-hidden="true">
                {c.numero}
              </span>
              <span className="t">{c.titre}</span>
              <span className="p">
                p. {c.page}–{c.fin}
              </span>
            </summary>
            <ul>
              {c.parties.map((partie) => (
                <li key={partie}>{partie}</li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ol>
  );
}

function Outils({
  liste,
  suite,
}: {
  liste: ReadonlyArray<{ titre: string; page: number }>;
  suite?: boolean;
}) {
  return (
    <ul className={suite ? "g-outils g-o2" : "g-outils"}>
      {liste.map((o) => (
        <li key={o.titre}>
          {o.titre}
          <b>p. {o.page}</b>
        </li>
      ))}
    </ul>
  );
}

function Question({ f, ouvert }: { f: (typeof FAQ_VISIBLES)[number]; ouvert?: boolean }) {
  return (
    <details className={ouvert ? "d-ouv" : undefined}>
      <summary data-faq-q="">
        <span>{f.q}</span>
      </summary>
      <div className="rep">
        <p data-faq-a="">{f.r}</p>
      </div>
    </details>
  );
}

function EnteteSection({
  id,
  titre,
  appui,
  clip = true,
}: {
  id: string;
  titre: ReactNode;
  appui?: string;
  clip?: boolean;
}) {
  return (
    <div className="k-sec-h">
      <h2 className="h2" id={id}>
        {titre}
      </h2>
      {appui ? <p className={clip ? "st m-clip" : "st"}>{appui}</p> : null}
    </div>
  );
}

const Acc = ({ children }: { children: ReactNode }) => <em className="acc">{children}</em>;

export function CorpsGuideIa2027() {
  const premieres = FAQ_VISIBLES.slice(0, FAQ_D_EMBLEE);
  const autres = FAQ_VISIBLES.slice(FAQ_D_EMBLEE);

  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={jsonLdGuideIa2027()} />
      <div className="k-pg">
        {/* 1. Premier écran : titre, phrase d'appui, formulaire, couverture */}
        <section className="g-hero" id="haut" aria-labelledby="hero-heading">
          <div className="in">
            <div>
              <div className="g-t">
                <nav aria-label="Fil d’Ariane">
                  <ol className="k-fil">
                    {FIL.map((e, i) => (
                      <li key={e.nom}>
                        {i < FIL.length - 1 ? (
                          <Link href={`/fr${e.href === "/" ? "" : e.href}`} prefetch={false}>
                            {e.nom}
                          </Link>
                        ) : (
                          <span aria-current="page">{e.nom}</span>
                        )}
                      </li>
                    ))}
                  </ol>
                </nav>
                <JsonLd
                  graphe={[
                    buildBreadcrumbJsonLd({
                      locale: "fr",
                      items: FIL.map((i) => ({ name: i.nom, href: i.href })),
                    }),
                  ]}
                />
                <h1 className="k-h1" id="hero-heading">
                  {H1.avant}
                  <Acc>{H1.accent}</Acc>
                </h1>
                <p className="g-sous">{SOUS_TITRE}</p>
                <p className="k-bref" data-en-bref>
                  <span className="nw">Axion-IA.com</span>
                  {EN_BREF.slice("Axion-IA.com".length)}
                </p>
              </div>
              <div className="g-f">
                <Formulaire source="guide-ia" nom={ANCRE_FORMULAIRE} />
              </div>
            </div>
            <div className="g-couv">
              <Image
                src={COUVERTURE_GUIDE.src}
                width={COUVERTURE_GUIDE.width}
                height={COUVERTURE_GUIDE.height}
                alt={ALT_COUVERTURE}
                preload
                sizes="(min-width: 900px) 270px, 96px"
              />
              <span className="g-badge">
                <b>{PAGES}</b> pages
              </span>
            </div>
          </div>
        </section>

        {/* 2. Quatre pages du guide */}
        <section className="band mocha" id="apercu" aria-labelledby="t-ap">
          <div className="in">
            <EnteteSection
              id="t-ap"
              titre={
                <>
                  Feuilletez le <Acc>guide</Acc>
                </>
              }
              appui={`Quatre pages sur ${PAGES}.`}
            />
            <ul className="g-prev" tabIndex={0} aria-label="Quatre pages du guide : faire défiler">
              {APERCUS.map((p) => (
                <li key={p.page}>
                  <figure>
                    <Image
                      src={p.src}
                      width={APERCU_DIMENSIONS.width}
                      height={APERCU_DIMENSIONS.height}
                      alt={p.alt}
                      sizes="(min-width: 900px) 300px, (min-width: 640px) 44vw, 62vw"
                    />
                    <figcaption>
                      <small>Page {p.page}</small>
                      {p.legende}
                    </figcaption>
                  </figure>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 3. Les 13 outils */}
        <section className="band safran" id="outils" aria-labelledby="t-ou">
          <div className="in">
            <EnteteSection
              id="t-ou"
              titre={
                <>
                  {OUTILS.length} outils pour <Acc>décider vite</Acc>
                </>
              }
              appui="Prêtes à remplir, avec leur page."
            />
            <Outils liste={OUTILS_VISIBLES} />
            <details className="g-outils-plus d-ouv" data-m="">
              <summary className="k-plus">Les {OUTILS_AUTRES.length} autres outils</summary>
              <Outils liste={OUTILS_AUTRES} suite />
            </details>
          </div>
        </section>

        {/* 4. Sommaire réel */}
        <section className="band" id="sommaire" aria-labelledby="t-so">
          <div className="in">
            <EnteteSection
              id="t-so"
              titre={
                <>
                  Au <Acc>sommaire</Acc>
                </>
              }
              appui="Sept parties."
            />
            <Chapitres liste={CHAPITRES_VISIBLES} />
            <details className="k-reste d-ouv" data-m="" style={{ maxWidth: "none" }}>
              <summary>Voir les {CHAPITRES_AUTRES.length} autres parties</summary>
              <div style={{ marginTop: 14 }}>
                <Chapitres liste={CHAPITRES_AUTRES} />
              </div>
            </details>
          </div>
        </section>

        {/* 5. Pour qui */}
        <section className="band sable" id="pour-qui" aria-labelledby="t-pq">
          <div className="in">
            <EnteteSection
              id="t-pq"
              titre={
                <>
                  Pour qui, <Acc>pour quoi faire</Acc>
                </>
              }
              appui="Quatre parcours, selon votre taille."
            />
            <ul
              className="g-pro m-car"
              tabIndex={0}

              aria-label="Pour qui, pour quoi faire : faire défiler"
            >
              {PROFILS.map((p) => (
                <li key={p.nom}>
                  <article>
                    <span className="eff">{p.effectif}</span>
                    <h3>{p.nom}</h3>
                    <details className="d-ouv" data-m="">
                      <summary
                        className="k-plus"
                        aria-label={`Une seule chose à faire lundi matin, ${p.nom}`}
                      >
                        Lundi matin
                      </summary>
                      <p>{p.lundi}</p>
                    </details>
                  </article>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 6. Pourquoi s'y fier */}
        <section className="band encre" id="confiance" aria-labelledby="t-cr">
          <div className="in">
            <EnteteSection
              id="t-cr"
              titre={
                <>
                  Un guide écrit pour <Acc>décider</Acc>
                </>
              }
            />
            <ul
              className="g-cr m-car"
              tabIndex={0}

              aria-label="Un guide écrit pour décider : faire défiler"
            >
              {GAGES.map((g, i) => (
                <li key={g.titre}>
                  <span className="ic">
                    <Icone
                      nom={(["recherche", "livre", "balance", "haut"] as const)[i] ?? "haut"}
                    />
                  </span>
                  <h3>{g.titre}</h3>
                  <p>{g.texte}</p>
                </li>
              ))}
            </ul>
            <details className="g-fiche" data-m="">
              <summary className="k-plus g-sum">Fiche du guide et sources</summary>
              <dl>
                {FICHE.map(([cle, valeur]) => (
                  <div key={cle}>
                    <dt>{cle}</dt>
                    <dd>{valeur}</dd>
                  </div>
                ))}
              </dl>
              <ul>
                {SOURCES.map((s) => (
                  <li key={s.libelle}>
                    {s.href ? (
                      <a href={s.href} target="_blank" rel="noopener noreferrer external">
                        {s.libelle}
                      </a>
                    ) : (
                      s.libelle
                    )}
                  </li>
                ))}
              </ul>
            </details>
          </div>
        </section>

        {/* 7. Second formulaire */}
        <section className="band safran" id="guide-second" aria-labelledby="t-g2">
          <div className="in g-second">
            <div className="g-couv">
              <Image
                src={COUVERTURE_GUIDE.src}
                width={COUVERTURE_GUIDE.width}
                height={COUVERTURE_GUIDE.height}
                alt="Couverture du Guide IA entreprise 2026"
                sizes="200px"
              />
            </div>
            <div>
              <h2 className="h2" id="t-g2">
                Recevoir le <Acc>guide</Acc>
              </h2>
              <p className="st" style={{ marginTop: "var(--s-3)" }}>
                {PAGES} pages, {OUTILS.length} outils. Envoyé par e-mail, gratuitement.
              </p>
              <Formulaire source="guide-ia-bas" nom={`${ANCRE_FORMULAIRE}-bas`} />
            </div>
          </div>
        </section>

        {/* 8. FAQ (texte visible = FAQPage du JSON-LD de la page) */}
        <section className="band" id="questions" aria-labelledby="t-faq">
          <div className="in">
            <EnteteSection id="t-faq" titre="Vos questions sur le guide" />
            <div className="k-faq">
              {premieres.map((f, i) => (
                <Question key={f.q} f={f} ouvert={i === 0} />
              ))}
            </div>
            {autres.length > 0 ? (
              <details className="k-reste d-ouv" data-m="" style={{ maxWidth: "none" }}>
                <summary>Voir les {autres.length} autres questions</summary>
                <div className="k-faq k-faq-i">
                  {autres.map((f) => (
                    <Question key={f.q} f={f} />
                  ))}
                </div>
              </details>
            ) : null}
            <p className="k-maj">
              Page mise à jour le{" "}
              <time dateTime={DATE_MAJ_ISO.slice(0, 10)}>{dateLisible(DATE_MAJ_ISO)}</time>. Guide :
              édition de septembre 2026.
            </p>
            <p className="k-ia">
              <strong>Contenu rédigé avec l’aide de l’IA</strong>
              Contrôlé automatiquement avant publication, conformément à l’article 50 du règlement
              européen sur l’IA.{" "}
              <Link href="/fr/transparence" prefetch={false}>
                Transparence IA
              </Link>{" "}
              ·{" "}
              <Link href="/fr/a-propos" prefetch={false}>
                Qui sommes-nous
              </Link>
            </p>
          </div>
        </section>

        {/* 9. De la lecture à l'action */}
        <section className="band peche" id="suite" aria-labelledby="t-su">
          <div className="in">
            <EnteteSection
              id="t-su"
              titre={
                <>
                  {SUITE.titre.avant}
                  <Acc>{SUITE.titre.accent}</Acc>
                </>
              }
            />
            <div className="g-suite">
              <article>
                <h3>{SUITE.score.titre}</h3>
                <p>{SUITE.score.texte}</p>
                <Link className="lien-fl" href={`/fr${SUITE.score.href}`} prefetch={false}>
                  {SUITE.score.lien} <Icone nom="fleche" />
                </Link>
              </article>
              <article className="b">
                <h3>{SUITE.appel.titre}</h3>
                <p>{SUITE.appel.texte}</p>
                <Link
                  className={`lien-fl ${classeEvenementAppel("guide-ia")}`}
                  href="/fr/appel"
                  prefetch={false}
                >
                  Réserver un appel <Icone nom="fleche" />
                </Link>
              </article>
            </div>
            {/* Liens alignés à gauche, sur une ligne ou empilés (`.g-liens`) : la marge en ligne décalait le second au téléphone. */}
            <p className="g-liens">
              {SUITE.liens.map((l, i) => (
                <Fragment key={l.href}>
                  {i > 0 ? " " : null}
                  <Link className="lien-fl" href={`/fr${l.href}`} prefetch={false}>
                    {l.libelle} <Icone nom="fleche" />
                  </Link>
                </Fragment>
              ))}
            </p>
          </div>
        </section>
      </div>

      <BarreGuideCollante libelle={BARRE.libelle} cta={BARRE.cta} cible={ANCRE_FORMULAIRE} />
    </CadrePage2027>
  );
}
