import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArticleSources, type ArticleSourceItem } from "@/components/content-gen/ArticleSources";
import { inversionInsecable } from "@/components/typo/inversion-insecable";
import { UnsplashCredit } from "@/components/media/UnsplashCredit";
import {
  estUrlPhotoUnsplash,
  photoAffichable,
  urlUnsplashLargeur,
} from "@/lib/images/photo-unsplash";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import type { GabaritArticle } from "@/server/content-gen/blog/gabarits";
import type { Releve } from "@/server/content-gen/blog/charger-releve";
import { LIBELLE_GABARIT_2027 } from "./gabarit-presentation";
import { GABARITS_2027 } from "./gabarits";
import {
  CorpsGabarit2027,
  ouvertureIdentique2027,
  preparerCorps2027,
  uneSeuleFaq2027,
} from "./corps-gabarit";
import { EncartSystemeIo } from "@/components/partenaires/EncartSystemeIo";
import {
  EncartParrainage,
  FeuillePartenaires,
  FinParrainage,
} from "@/components/partenaires/EncartsParrainage";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { parrainageActif } from "@/lib/partenaires/offres-visibles";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { PartageArticle } from "@/components/pages-2027/socle/PartageArticle";
import { FOUNDER, FOUNDER_PERSON_ID } from "@/lib/brand";
import { buildFaqJsonLd, SITE_URL } from "@/lib/seo";
import {
  Feuille2027,
  dateLongue,
  jourIso,
  libelleRubrique,
  teinteDe,
  type CarteArticle2027,
} from "./commun";
import { fusionnerJsonLd2027, itemListBlog2027 } from "./jsonld-2027";
import {
  FilB,
  GrilleB,
  Ico,
  ImgScene,
  NuitB,
  QuestionsB,
  SpriteBlog,
  TitreB,
  altScene,
  sceneDe,
} from "./nv";

/** Compléments déclarés par la page : chaque nœud se rend seul (null ou composant vide = rien). */
export interface ComplementsArticle2027 {
  /** Point clé (`Article.keyTakeaway`), texte brut. */
  readonly keyTakeaway?: string | null;
  /** Citation d'expert (composant existant, signée « Point de vue d'Axion-IA.com »). */
  readonly citation?: ReactNode;
  /** Lien vers la page ville liée à l'article ; `formation` : page formation de la ville, en plus. */
  readonly ville?: {
    href: string;
    nom: string;
    formation?: { href: string; ancre: string };
  } | null;
  /** Infographies de la page (images avec texte alternatif français). */
  readonly infographies?: ReactNode;
  /** People Also Ask (questions d'autres articles ; aucun JSON-LD propre). */
  readonly questions?: ReactNode;
}

export interface PropsArticle2027 {
  /** Adresse de l'article (choix de l'illustration). */
  readonly slug?: string;
  readonly titre: string;
  readonly chapo: string;
  readonly categorySlug: string | null;
  /** Libellé de la catégorie tel que la page l'a chargé (repli si la rubrique n'est pas dans la surcouche). */
  readonly categorie: string;
  readonly publieLe: string;
  readonly majLe: string | null;
  readonly lecture: string;
  /** Signature : Williams Jullin (décision du 02/12), fiche `/equipe/williams`. */
  readonly auteur: { nom: string; href: string; role: string; avatarUrl: string };
  /** Corps déjà assaini, ancres de titres posées (`buildToc`), liens internes préfixés. */
  readonly html: string;
  readonly sommaire: ReadonlyArray<{ anchor: string; title: string }>;
  readonly essentiel: string | null;
  /** Questions de la FAQ visible (réponses en texte brut, déjà filtrées) ; le FAQPage est émis ici, depuis la même liste. */
  readonly faqItems?: ReadonlyArray<{ question: string; answer: string }>;
  /** Ancien rendu de la FAQ : ignoré (la FAQ est rendue ici, au gabarit de la maquette). */
  readonly faqNode?: ReactNode;
  /** Vrai si la page émet déjà son propre FAQPage (corps + questions restantes) : pas de second ici. */
  readonly faqSansJsonLd?: boolean;
  /** Photo de l'article quand il en a une (le BlogPosting la déclare) ; sinon l'illustration de rubrique. */
  readonly photo: {
    src: string;
    alt: string;
    /** Photographe Unsplash (F122) : requis pour afficher une photo Unsplash, sinon illustration. */
    photographerName?: string | null;
    photographerUrl?: string | null;
    /** F148 (D5) : dimensions d'origine MESURÉES de la photo ; sans elles, `fill` dans le cadre 16/9. */
    largeur?: number | null;
    hauteur?: number | null;
  } | null;
  readonly jsonLd: ReadonlyArray<Record<string, unknown>>;
  /** Aperçu de la console (lecture seule) : aucun JSON-LD (fil d'Ariane compris). Absent sur le site. */
  readonly apercu?: boolean;
  /**
   * Gabarit détecté (drapeau BLOG_GABARITS_V2 allumé seulement) : ses blocs, sa feuille, son JSON-LD,
   * data-gabarit et pastille. Absent = corps en simples sections.
   */
  readonly gabarit?: GabaritArticle;
  /** Ville de l'article (fiche « Contexte » du gabarit Cas). */
  readonly villeNom?: string | null;
  /** Relevé de l'Observatoire rattaché à l'article (gabarit Chiffres) ; sans lui, repli sur Analyse. */
  readonly releve?: Releve | null;
  readonly fil: ReadonlyArray<{ nom: string; href: string }>;
  readonly sources: ReadonlyArray<ArticleSourceItem>;
  readonly sourcesVerifiees: Date | null;
  /** Adresses déjà complètes (avec `/fr`), telles que `loadAdjacentArticles` les rend. */
  readonly voisins: {
    prev: { title: string; href: string } | null;
    next: { title: string; href: string } | null;
  };
  readonly lies: ReadonlyArray<CarteArticle2027>;
  /** Alternative markdown pour les moteurs (articles indexables seulement), comme l'ancien rendu. */
  readonly markdown: { href: string; title: string } | null;
  /** Compléments de l'article, chacun rendu à sa place ; un complément absent ne rend rien. */
  readonly complements: ComplementsArticle2027 | null;
  /** Maillage vers les pages qui vendent, rendu juste avant l'appel final. */
  readonly liensCommerciaux?: ReactNode;
  /** Horloge injectée pour les primes affichées (défaut : maintenant). */
  readonly maintenant?: Date;
  /** Non affiché en v2027 (absent de la maquette : vidéo, lettre, liens commerciaux). Conservé pour la page. */
  readonly fin: ReactNode;
}

/**
 * Article v2027 : ne lit que ce que la page a déjà chargé et calculé (mêmes champs que l'ancien rendu, mêmes JSON-LD).
 * Corps serveur, aucun JavaScript client. Le texte de l'article est celui du générateur, jamais modifié ici.
 */
export function CorpsArticle2027(p: PropsArticle2027) {
  const jPub = jourIso(p.publieLe);
  const jMaj = jourIso(p.majLe);
  // « Mis à jour » dès que la mise à jour est postérieure à la publication (à l'heure près, même jour).
  const majPosterieure = !!p.majLe && (!p.publieLe || Date.parse(p.majLe) > Date.parse(p.publieLe));
  // Fil : Accueil, Blog, [rubrique], article : la rubrique n'est liée que si elle est rendable.
  const rubriqueLiee = p.fil.length > 3;
  const rubriqueNom = libelleRubrique(p.categorySlug, p.categorie || "Blog");
  // Une seule FAQ à l'écran : les questions restantes rejoignent celle du corps quand il en a une.
  const fusionFaq = p.gabarit
    ? uneSeuleFaq2027(p.html, p.faqItems ?? [])
    : { html: p.html, restantes: p.faqItems ?? [] };
  const { restantes: faqItems } = fusionFaq;
  // Gabarit : le premier paragraphe identique à « L'essentiel » n'est montré qu'une fois.
  const ouverture = p.gabarit ? ouvertureIdentique2027(fusionFaq.html, p.essentiel) : null;
  const phrases = (p.essentiel ?? "")
    .split(/(?<=[.!?])\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const essentiel = ouverture && p.gabarit === "definition" ? null : p.essentiel;
  const html =
    ouverture && p.gabarit !== "definition" && phrases.length <= 3
      ? fusionFaq.html.replace(ouverture, () => "")
      : fusionFaq.html;
  // Adresse de l'`@id` de l'article déjà dans le graphe : les fragments du gabarit s'y rattachent.
  const idArticle = p.jsonLd
    .map((n) => n["@id"])
    .find((id): id is string => typeof id === "string" && id.endsWith("#article"));
  const pageUrl = idArticle?.slice(0, -"#article".length) ?? `${SITE_URL}/fr/blog/${p.slug ?? ""}`;
  const sortie = p.gabarit
    ? GABARITS_2027[p.gabarit]({
        html,
        titre: p.titre,
        categorySlug: p.categorySlug,
        villeNom: p.villeNom ?? null,
        releve: p.releve ?? null,
        pageUrl,
        faqAffichee: faqItems.map((x) => x.question),
      })
    : null;
  const corps = preparerCorps2027({
    blocs: sortie?.blocs ?? [{ type: "html", html }],
    gabarit: p.gabarit,
    pointEncart: sortie?.pointEncart,
    systemeInterdit: sortie?.systemeInterdit,
    titres: p.sommaire,
  });
  const sommaire = (sortie ? corps.sommaire : p.sommaire).filter(
    (s) => !/^\s*À vérifier/i.test(s.title),
  );
  const aUnSommaire = sommaire.length >= 3 && !sortie?.sansSommaire;
  const puces = phrases.slice(0, 3);

  const photoUnsplash = p.photo !== null && estUrlPhotoUnsplash(p.photo.src);
  const photoRetenue =
    p.photo &&
    (!photoUnsplash ||
      photoAffichable(p.photo.src, { nom: p.photo.photographerName, url: p.photo.photographerUrl }))
      ? p.photo
      : null;
  const scene = sceneDe(p.slug ?? null, p.categorySlug);
  const dernier = p.fil[p.fil.length - 1];
  const filNav = p.fil.map((it, i) => (rubriqueLiee && i === 2 ? { ...it, nom: rubriqueNom } : it));
  const pastilleGabarit =
    p.gabarit && !sortie?.sansPastille ? LIBELLE_GABARIT_2027[p.gabarit] : null;
  // Encarts partenaires : jamais dans la colonne collante (`.a-som`), seulement dans `.a-main`.
  // Interrupteur PARRAINAGE_BLOC=off : corps rendu d'un seul tenant, comme avant.
  const maintenant = p.maintenant ?? new Date();
  const encarts = parrainageActif();
  const faq = faqItems.map((x) => ({ q: x.question, r: x.answer }));

  const dimensionsPhoto =
    photoRetenue &&
    typeof photoRetenue.largeur === "number" &&
    typeof photoRetenue.hauteur === "number" &&
    photoRetenue.largeur > 0 &&
    photoRetenue.hauteur > 0
      ? photoUnsplash
        ? {
            width: 1200,
            height: Math.round((1200 * photoRetenue.hauteur) / photoRetenue.largeur),
          }
        : { width: photoRetenue.largeur, height: photoRetenue.hauteur }
      : null;

  return (
    <CadrePage2027 cle="blog-article">
      <Feuille2027 />
      {sortie?.feuille ? (
        <>
          <FeuillePage2027 cle="blog-gabarits-commun" />
          <FeuillePage2027 cle={sortie.feuille} />
        </>
      ) : null}
      {encarts ? <FeuillePartenaires /> : null}
      <SpriteBlog />
      <JsonLd
        graphe={[
          ...fusionnerJsonLd2027(p.jsonLd, p.apercu ? [] : (sortie?.jsonLdEnPlus ?? [])),
          ...(faq.length > 0 && !p.faqSansJsonLd
            ? [
                buildFaqJsonLd({
                  items: faqItems.map((x) => ({
                    question: x.question,
                    answer: x.answer,
                  })),
                  ...(p.majLe || p.publieLe ? { dateModified: p.majLe ?? p.publieLe } : {}),
                  authorId: FOUNDER_PERSON_ID,
                }),
              ]
            : []),
          ...(p.lies.length > 0
            ? [itemListBlog2027(dernier?.href ?? "/blog", "À lire aussi", p.lies)]
            : []),
        ]}
      />
      {p.markdown ? (
        <link
          rel="alternate"
          type="text/markdown"
          href={p.markdown.href}
          title={p.markdown.title}
        />
      ) : null}
      <div className="bgp blog-pg">
        <article {...(p.gabarit ? { "data-gabarit": p.gabarit } : {})}>
          <header className="band a-top" aria-labelledby="hero-heading">
            <div className="in">
              <FilB items={filNav} sansJsonLd={p.apercu === true} />
              <Link className="a-retour" href="/fr/blog" prefetch={false}>
                <Ico id="i-back" /> Le blog
              </Link>
              <p>
                {rubriqueLiee && p.categorySlug ? (
                  <Link
                    className={`b-kick tt-${teinteDe(p.categorySlug)}`}
                    href={`/fr/blog/categorie/${p.categorySlug}`}
                    prefetch={false}
                    style={{ minHeight: 44 }}
                  >
                    {rubriqueNom}
                  </Link>
                ) : (
                  <span className={`b-kick tt-${teinteDe(p.categorySlug)}`}>{rubriqueNom}</span>
                )}
              </p>
              {pastilleGabarit ? (
                <p>
                  <span className="b-kick" data-pastille-gabarit style={{ fontSize: 16 }}>
                    {pastilleGabarit}
                  </span>
                </p>
              ) : null}
              <h1 className="a-h1" id="hero-heading">
                {inversionInsecable(p.titre)}
              </h1>
              {p.chapo ? (
                <p className="a-chapo" data-en-bref>
                  {p.chapo}
                </p>
              ) : null}
              <div className="a-by">
                <div className="qui">
                  <Image
                    className="a-por"
                    src={p.auteur.avatarUrl}
                    width={104}
                    height={132}
                    sizes="52px"
                    alt={`Portrait de ${p.auteur.nom}`}
                  />
                  <span>
                    <b>
                      <Link href={`/fr${p.auteur.href}`} rel="author" prefetch={false}>
                        {p.auteur.nom}
                      </Link>
                    </b>
                    <span className="role">{p.auteur.role}</span>
                  </span>
                </div>
                <span className="dates">
                  {jPub ? (
                    <span>
                      Publié le <time dateTime={jPub}>{dateLongue(jPub)}</time>
                    </span>
                  ) : null}
                  {jMaj && majPosterieure ? (
                    <span>
                      Mis à jour le <time dateTime={jMaj}>{dateLongue(jMaj)}</time>
                    </span>
                  ) : null}
                  {p.lecture ? (
                    <span>
                      <Ico id="i-clock" classe="ic-h" /> {p.lecture} de lecture
                    </span>
                  ) : null}
                </span>
              </div>
              <figure className="a-fig">
                {photoRetenue ? (
                  <>
                    <div className="bl-photo">
                      <Image
                        className="bl-ph bl-ph--art"
                        src={
                          photoUnsplash
                            ? urlUnsplashLargeur(photoRetenue.src, 1200)
                            : photoRetenue.src
                        }
                        alt={photoRetenue.alt}
                        {...(dimensionsPhoto ?? { fill: true })}
                        // Cadre 16/9 réservé quelle que soit la photo : recadrage `cover`, aucun CLS.
                        {...(dimensionsPhoto
                          ? { style: { aspectRatio: "16 / 9", objectFit: "cover" as const } }
                          : {})}
                        priority
                        unoptimized={photoUnsplash}
                        sizes="(max-width: 1100px) 100vw, 1100px"
                      />
                    </div>
                    {photoUnsplash ? (
                      <figcaption>
                        <UnsplashCredit
                          photographerName={photoRetenue.photographerName}
                          photographerUrl={photoRetenue.photographerUrl}
                        />
                      </figcaption>
                    ) : null}
                  </>
                ) : (
                  <>
                    <ImgScene scene={scene} priorite alt={altScene(scene)} />
                    <figcaption>Illustration : Axion-IA.com.</figcaption>
                  </>
                )}
              </figure>
            </div>
          </header>

          <div className="band a-corps">
            <div className="in">
              <div className="a-grid">
                {aUnSommaire ? (
                  <nav className="a-som" aria-labelledby="t-som">
                    <details className="a-somd" data-m>
                      <summary className="a-somt" id="t-som">
                        Dans cet article
                      </summary>
                      <ol>
                        {sommaire.map((s) => (
                          <li key={s.anchor}>
                            <a href={`#${s.anchor}`}>{inversionInsecable(s.title)}</a>
                          </li>
                        ))}
                      </ol>
                    </details>
                  </nav>
                ) : null}
                <div className="a-main">
                  {p.complements?.keyTakeaway?.trim() ? (
                    <aside className="a-ess" data-aeo="key-point" data-en-bref>
                      <h2>Point clé</h2>
                      <p>{p.complements.keyTakeaway.trim()}</p>
                    </aside>
                  ) : null}
                  {essentiel ? (
                    <section className="a-ess" aria-labelledby="t-ess">
                      <h2 id="t-ess">L’essentiel</h2>
                      {puces.length >= 2 ? (
                        <ul className="tldr-answer" data-aeo="tldr">
                          {puces.map((t) => (
                            <li key={t}>
                              <Ico id="i-check" />
                              <span>{t}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="tldr-answer" data-aeo="tldr">
                          {essentiel}
                        </p>
                      )}
                    </section>
                  ) : null}
                  <CorpsGabarit2027
                    corps={corps}
                    avecEncarts={encarts}
                    finom={<EncartParrainage maintenant={maintenant} feuille={false} />}
                    systeme={<EncartSystemeIo maintenant={maintenant} feuille={false} />}
                  />
                  {encarts ? (
                    <FinParrainage
                      maintenant={maintenant}
                      cible={corps.placement.finCible}
                      feuille={false}
                    />
                  ) : null}
                  {p.complements?.citation}
                  {p.complements?.ville ? (
                    <p className="a-ia">
                      Cet article concerne{" "}
                      <Link href={p.complements.ville.href} prefetch={false}>
                        l’IA à {p.complements.ville.nom}
                      </Link>{" "}
                      : voir la page locale.
                      {p.complements.ville.formation ? (
                        <>
                          {" "}
                          Voir aussi{" "}
                          <Link href={p.complements.ville.formation.href} prefetch={false}>
                            {p.complements.ville.formation.ancre}
                          </Link>
                          .
                        </>
                      ) : null}
                    </p>
                  ) : null}
                  {p.complements?.infographies}
                  <p className="a-ia">
                    <strong>Rédaction.</strong> Article rédigé avec l’aide d’une IA générative, sous
                    la direction de{" "}
                    <Link href={`/fr${p.auteur.href}`} prefetch={false}>
                      {p.auteur.nom}
                    </Link>
                    , puis contrôlé avant publication.{" "}
                    <Link href="/fr/transparence" prefetch={false}>
                      Notre transparence sur l’IA
                    </Link>
                    .
                  </p>
                  {p.slug ? (
                    <PartageArticle
                      url={`${SITE_URL}/fr/blog/${p.slug}`}
                      titre={p.titre}
                      auteurNom={p.auteur.nom}
                      auteurLinkedin={FOUNDER.linkedin}
                    />
                  ) : null}
                  {p.voisins.prev || p.voisins.next ? (
                    <nav className="a-pn" aria-label="Articles précédent et suivant">
                      {p.voisins.prev ? (
                        <Link href={p.voisins.prev.href} prefetch={false}>
                          <small>Précédent</small>
                          {p.voisins.prev.title}
                        </Link>
                      ) : (
                        <span />
                      )}
                      {p.voisins.next ? (
                        <Link href={p.voisins.next.href} prefetch={false}>
                          <small>Suivant</small>
                          {p.voisins.next.title}
                        </Link>
                      ) : null}
                    </nav>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </article>

        {faq.length > 0 ? (
          <section className="band" id="faq" aria-labelledby="t-faq">
            <div className="in">
              <TitreB avant="Vos " accent="questions" apres=" sur cet article" id="t-faq" />
              <QuestionsB items={faq} ancres={sortie?.ancresFaq} />
            </div>
          </section>
        ) : null}

        {p.complements?.questions}

        {p.sources.length > 0 ? (
          <div className="bl-pied p27-in">
            <ArticleSources
              items={p.sources}
              locale="fr"
              lastVerified={
                p.sourcesVerifiees ? p.sourcesVerifiees.toISOString().slice(0, 10) : null
              }
            />
          </div>
        ) : null}

        {p.lies.length > 0 ? (
          <section className="band sable" id="lire-aussi" aria-labelledby="t-la">
            <div className="in">
              <TitreB avant="À lire " accent="aussi" id="t-la" />
              <GrilleB articles={p.lies} />
            </div>
          </section>
        ) : null}

        {p.liensCommerciaux}

        <NuitB
          depuis="blog-article"
          titre={{ avant: "Une question sur l’IA dans ", accent: "votre", apres: " entreprise ?" }}
        />
        {/* Barre mobile (BarreParrainage) retirée de cette PR : son recouvrement du pied fait échouer axe (contraste) à 390 et 768 px. À reprendre à part. */}
      </div>
    </CadrePage2027>
  );
}
