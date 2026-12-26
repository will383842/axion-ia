import type { ReactNode } from "react";
import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq, type QuestionFaq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { FinNuit2027, Icone2027, type Picto } from "@/components/pages-2027/ressources/commun";
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { reserveDesLignes } from "@/lib/galerie/lignes-reservees";
import { chapeau, enParagraphes } from "@/lib/galerie/paragraphes";
import type { TexteImage } from "@/server/image-bank/texte-image";
import { SCRIPT_CHOIX_ATTENDU } from "@/lib/galerie/choix-cookies-attendu";
import { insecables, motAccent, texteFini } from "@/lib/galerie/typographie";
import { SITE_URL } from "@/lib/seo";
import { DEFAULT_CREDIT_TEXT } from "@/server/image-bank/constants";
import { CREDIT_ORGANISATION } from "@/server/image-bank/services/image-seo.service";
import { dateLongue } from "@/app/[locale]/actualites/_v2027/commun";
import { FIN_FICHE_2027 } from "./contenu-2027";
import { CadreImage2027, Voisines2027, type ImageGalerie } from "./commun";
import { OuvrirEnGrand, VueEnGrand } from "./VueEnGrand";

export interface PropsFicheGalerie2027 {
  titre: string;
  slug: string;
  /** Texte alternatif de l'image. */
  alt: string;
  /** Rubrique de l'image (`image.module`) : règle seulement les couleurs du cadre (charte § 10.3). */
  teinte?: string | null;
  /** Image jumelle : slug de sa principale, déclaré dans le fil d'Ariane (dernier élément, non lié). */
  slugCanonique?: string | null;
  /** Résumé « en bref » : il ouvre la page (voir `chapeau`). À défaut, le début de la description, puis la légende. */
  bref: string | null;
  legende: string | null;
  description: string | null;
  /** Texte gravé dans l'image, ou `null` : pas de bloc. */
  texteImage: TexteImage | null;
  /** Image principale : l'adresse déclarée en JSON-LD, ses variantes et ses dimensions réelles. */
  src: string;
  srcSet: string | undefined;
  sizes: string | undefined;
  largeur: number;
  hauteur: number;
  logo: boolean;
  reservee: boolean;
  /** Crédit court affiché sous l'image, licence comprise. */
  credit: string;
  /** Mention complète à copier (licence, source) ou mention de droits réservés. */
  attribution: string;
  licence: string;
  /** Aucune licence annoncée (image faite par IA) : ni licence, ni « © », le crédit seul. */
  sansLicence?: boolean;
  /** Image réservée hors logo : ce qui est permis, avant la mention à recopier. */
  consigneDroits?: string;
  /** Adresse du texte de la licence (CC BY) : lien conservé comme sur l'ancienne fiche ; absente pour logo et droits réservés. */
  licenceHref?: string | undefined;
  telechargerJpeg: string;
  telechargerWebp: string;
  details: ReadonlyArray<{ nom: string; valeur: string }>;
  sujets: ReadonlyArray<string>;
  etiquettes: ReadonlyArray<string>;
  publieLe: Date | null;
  misAJourLe: Date | null;
  auteur: { nom: string; href: string | null };
  rubrique: { nom: string; blurb: string; href: string; cta: string } | null;
  /** Niveau rubrique du fil (libellé du module et galerie filtrée, adresse SANS préfixe de langue), comme l'ancienne fiche. */
  filRubrique?: { nom: string; href: string } | null;
  faq: ReadonlyArray<QuestionFaq>;
  liens: ReadonlyArray<{ href: string; label: string }>;
  voisines: ReadonlyArray<ImageGalerie>;
  graphe: ReadonlyArray<Record<string, unknown>>;
  /**
   * L'image montre le fondateur : page au ton de portrait de presse. Le résumé commercial, le renvoi vers l'offre, la
   * liste « Pour aller plus loin » et le bandeau d'appel disparaissent ; reste CE seul lien, discret.
   */
  fondateur?: { nom: string; href: string } | null;
}

/** Détails de fichier : utiles à qui réutilise l'image, repliés pour les autres. */
const REPLIES: ReadonlySet<string> = new Set(["Orientation", "Format", "Ratio"]);
const MISE_EN_SITUATION = /^Mise en situation\s*:\s*/;

/** Légende : la mention « Mise en situation » reste écrite, en petit (demande du propriétaire). */
function Legende({ texte }: { texte: string }) {
  const mention = MISE_EN_SITUATION.exec(texte)?.[0];
  if (!mention) return <>{texteFini(texte)}</>;
  return (
    <>
      <small>{texteFini(mention)}</small>
      {texteFini(texte.slice(mention.length))}
    </>
  );
}

/**
 * Bloc de texte, même HTML partout : une ligne à déplier au téléphone (le premier écran ne montre que l'image, le
 * titre, une phrase et le bouton) ; ouvert et sans repère de pliage à l'ordinateur, par la feuille (`::details-content`).
 * Navigateur sans cette règle : la ligne reste dépliable à toutes les largeurs, rien n'est perdu.
 */
function Bloc({
  id,
  avant,
  accent,
  icone,
  classe,
  children,
}: {
  id: string;
  avant: string;
  accent: string;
  icone: Picto;
  classe?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className={classe ? `gf-bloc ${classe}` : "gf-bloc"}
      aria-labelledby={`t-${id}`}
    >
      <details className="gf-pli">
        <summary>
          <span className="gf-ico" aria-hidden="true">
            <Icone2027 nom={icone} />
          </span>
          <h2 id={`t-${id}`}>
            {avant}
            <em className="p27-acc">{accent}</em>
          </h2>
        </summary>
        <div className="gf-dedans">{children}</div>
      </details>
    </section>
  );
}

/**
 * Page d'une image de la galerie, gabarit UNIQUE (2027) : le corps seul, toutes les données viennent de la page.
 * Composant serveur, aucun composant client (un script en ligne de quelques octets, `SCRIPT_CHOIX_ATTENDU`). Ordre du HTML, du téléphone et de l'ordinateur : image, titre, une
 * phrase, bouton, puis les blocs. À l'ordinateur, l'image reste à l'écran à gauche et le texte défile à droite.
 */
export function CorpsFicheGalerie2027(p: PropsFicheGalerie2027) {
  const reserve = p.logo || p.reservee;
  // Un logo est réservé lui aussi (usage de presse autorisé) : il garde ses fichiers ; une photo réservée, non.
  const photoReservee = p.reservee && !p.logo;
  const fondateur = p.fondateur ?? null;
  const type = p.logo
    ? "Logo"
    : p.legende && MISE_EN_SITUATION.test(p.legende)
      ? "Mise en situation"
      : fondateur
        ? "Photo"
        : "Illustration";

  // En tête : le résumé s'il est court, sinon sa première phrase ; le reste dans « À propos », qui ne commence jamais par
  // un pronom orphelin. Rien n'est écrit deux fois.
  const description = p.description?.trim() ?? "";
  const source = (fondateur ? "" : (p.bref?.trim() ?? "")) || description;
  const { tete, suite } = chapeau(source, p.legende);
  const bref =
    tete ||
    p.legende ||
    "Une image de la galerie d’Axion-IA.com, avec son crédit et ses dimensions.";
  // Résumé et description restent deux textes : jamais fondus dans un même paragraphe.
  const corps = enParagraphes(source === description ? suite : `${suite}\n${description}`);

  const h1 = motAccent(p.titre);
  const apres = h1.apres.replace(/ /g, "\u00a0");
  const sujets = [...new Set([...p.sujets, ...p.etiquettes])];
  const cles = p.details.filter((d) => !REPLIES.has(d.nom));
  const fichier = p.details.filter((d) => REPLIES.has(d.nom));
  const autresLiens = p.liens.filter((l) => l.href !== p.rubrique?.href);
  const misAJour =
    p.misAJourLe && (!p.publieLe || dateLongue(p.misAJourLe) !== dateLongue(p.publieLe))
      ? p.misAJourLe
      : null;

  return (
    <CadrePage2027 cle="galerie-fiche">
      <FeuillePage2027 cle="galerie-fiche" />
      <JsonLd graphe={p.graphe} />
      <article
        className="gf-page"
        aria-labelledby="hero-heading"
        data-teinte={p.logo ? "logo" : (p.teinte ?? "neutre")}
        // Le script ci-dessous peut poser `data-bandeau` avant l'hydratation, sur cet élément seulement.
        suppressHydrationWarning
      >
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_CHOIX_ATTENDU }} />
        <div className="p27-in gf-grille">
          <figure className="gf-fig">
            <span className="gf-vitrine">
              <CadreImage2027 largeur={p.largeur} hauteur={p.hauteur}>
                {/* Même adresse que le JSON-LD (`contentUrl`) : une seule URL pour le visuel et les données. Pas de
                    `<picture>` : `/_next/image` choisit déjà AVIF ou WebP, et React ne précharge en tête du HTML
                    (avant la feuille de style) qu'une image `fetchPriority="high"` posée seule. */}
                {/* eslint-disable-next-line @next/next/no-img-element -- variantes `/_next/image` déjà posées */}
                <img
                  src={p.src}
                  srcSet={p.srcSet}
                  sizes={p.sizes}
                  alt={p.alt}
                  width={p.largeur}
                  height={p.hauteur}
                  fetchPriority="high"
                  decoding="async"
                />
              </CadreImage2027>
              <OuvrirEnGrand classe="gf-zoom" src={p.src}>
                <span className="gf-signe">
                  <Icone2027 nom="loupe" />
                  <span>Voir en grand</span>
                </span>
              </OuvrirEnGrand>
            </span>
            <p className="gf-type">{type}</p>
            <figcaption>
              <details className="gf-leg">
                <summary>
                  <span>Légende et crédit</span>
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d="M12 11v6M12 7.5v.01" />
                  </svg>
                </summary>
                {p.legende && p.legende !== bref ? (
                  <p className="gf-legende">
                    <Legende texte={p.legende} />
                  </p>
                ) : null}
                <p className="gf-credit">{texteFini(p.credit)}</p>
              </details>
            </figcaption>
          </figure>

          <div className="gf-col">
            {/* Hauteur des textes réservée : l'arrivée de la police ne déplace plus la suite. Titre, résumé et « À propos »
                sont écrits d'un seul tenant (pas de `texteFini`) : leur largeur, réglée ici, garde la marque entière. */}
            <style>{reserveDesLignes({ titre: { ...h1, apres }, bref, paragraphes: corps })}</style>
            <header className="gf-intro">
              <h1 id="hero-heading" className="p27-h">
                {insecables(h1.avant)}
                {h1.accent ? <em className="p27-acc gf-sou">{h1.accent}</em> : null}
                {apres}
              </h1>
              <p className="gf-bref" data-en-bref>
                {insecables(bref)}
              </p>
              <div className="gf-actions">
                {reserve ? (
                  <>
                    <OuvrirEnGrand classe="gf-btn" src={p.src}>
                      <Icone2027 nom="loupe" />
                      Voir en grand
                    </OuvrirEnGrand>
                    <a className="gf-lien" href="#droits">
                      Droits de l’image
                    </a>
                  </>
                ) : (
                  <>
                    <a
                      className={fondateur ? "gf-btn" : "gf-btn gf-btn--plein"}
                      href={p.telechargerJpeg}
                      download
                      rel="nofollow"
                    >
                      <Icone2027 nom="telecharger" />
                      Télécharger JPG
                    </a>
                    <OuvrirEnGrand classe="gf-lien" src={p.src}>
                      Voir en grand
                    </OuvrirEnGrand>
                  </>
                )}
              </div>
            </header>

            {corps.length > 0 || fondateur ? (
              <Bloc
                id="description"
                icone="crayon"
                avant={fondateur ? "Le " : "À propos de "}
                accent={fondateur ? "contexte" : "cette image"}
              >
                {corps.map((t) => (
                  <p key={t}>{insecables(t)}</p>
                ))}
                {fondateur ? (
                  <p>
                    <Link className="gf-lien" href={fondateur.href} prefetch={false}>
                      Qui est {fondateur.nom}
                    </Link>
                  </p>
                ) : null}
              </Bloc>
            ) : null}

            {p.texteImage ? (
              <Bloc id="texte-image" icone="copie" avant="Ce que dit " accent="l’image">
                <blockquote className="gf-ocr" lang={p.texteImage.langue}>
                  {p.texteImage.lignes.map((l, i) => (
                    <p key={i}>{texteFini(l)}</p>
                  ))}
                </blockquote>
              </Bloc>
            ) : null}

            <Bloc id="cles" icone="etoile" avant="Points " accent="clés">
              <dl className="gf-tuiles">
                {sujets.length > 0 ? (
                  <div className="gf-tuile--large">
                    <dt>{sujets.length > 1 ? "Sujets" : "Sujet"}</dt>
                    {sujets.map((s) => (
                      <dd className="gf-puce" key={s}>
                        {texteFini(s)}
                      </dd>
                    ))}
                  </div>
                ) : null}
                {cles.map((d) => (
                  <div key={d.nom}>
                    <dt>{d.nom}</dt>
                    <dd>{texteFini(d.valeur)}</dd>
                  </div>
                ))}
                {p.sansLicence ? null : (
                  <div>
                    <dt>Utilisation</dt>
                    <dd>{p.licence}</dd>
                  </div>
                )}
                {cles.some(
                  (d) =>
                    d.valeur === p.auteur.nom ||
                    // « Axion-IA.com » (crédit) et « Axion IA SAS » (auteur) : la même société.
                    (d.nom === "Crédit" &&
                      d.valeur === DEFAULT_CREDIT_TEXT &&
                      p.auteur.nom === CREDIT_ORGANISATION),
                ) ? null : (
                  <div>
                    <dt>Auteur</dt>
                    <dd>{p.auteur.nom}</dd>
                  </div>
                )}
                {p.publieLe ? (
                  <div>
                    <dt>Publié le</dt>
                    <dd>
                      <time dateTime={p.publieLe.toISOString()}>{dateLongue(p.publieLe)}</time>
                    </dd>
                  </div>
                ) : null}
                {misAJour ? (
                  <div>
                    <dt>Mis à jour le</dt>
                    <dd>
                      <time dateTime={misAJour.toISOString()}>{dateLongue(misAJour)}</time>
                    </dd>
                  </div>
                ) : null}
              </dl>
              <details className="gf-fichier">
                <summary>Détails du fichier</summary>
                <dl className="gf-dl">
                  {fichier.map((d) => (
                    <div key={d.nom}>
                      <dt>{d.nom}</dt>
                      <dd>{d.valeur}</dd>
                    </div>
                  ))}
                  <div>
                    <dt>Texte alternatif</dt>
                    <dd>{texteFini(p.alt)}</dd>
                  </div>
                </dl>
                {/* Photo réservée : aucun téléchargement proposé, la page dit qu'elle n'est pas réutilisable. */}
                {photoReservee ? null : (
                  <p className="gf-fichiers">
                    {p.logo ? (
                      <a className="gf-lien" href={p.telechargerJpeg} download rel="nofollow">
                        Télécharger JPG
                      </a>
                    ) : null}
                    <a className="gf-lien" href={p.telechargerWebp} download rel="nofollow">
                      Télécharger WebP
                    </a>
                  </p>
                )}
              </details>
            </Bloc>

            <Bloc
              id="licence"
              icone="balance"
              classe="gf-bloc--nuit"
              avant={reserve ? "Droits et " : p.sansLicence ? "Le " : "Licence et "}
              accent="crédit"
            >
              {/* Cible du lien « Droits de l'image » : dans le contenu replié, le navigateur ouvre alors le bloc. */}
              <div id="droits">
                {p.logo ? (
                  <p>{texteFini(p.attribution)}</p>
                ) : (
                  <>
                    <p>
                      {p.sansLicence ? (
                        "Pour citer cette image\u00a0:"
                      ) : p.reservee ? (
                        (p.consigneDroits?.replace(/ :$/, "\u00a0:") ??
                        "Cette image n’est pas réutilisable sans autorisation écrite. Mention de droits\u00a0:")
                      ) : (
                        <>
                          Réutilisez cette image librement, sous licence{" "}
                          {p.licenceHref ? (
                            <a
                              href={p.licenceHref}
                              target="_blank"
                              rel="license noopener noreferrer"
                            >
                              Creative Commons CC BY 4.0
                            </a>
                          ) : (
                            p.licence
                          )}
                          , en créditant{"\u00a0"}:
                        </>
                      )}
                    </p>
                    <code className="gf-code">{p.attribution}</code>
                  </>
                )}
              </div>
            </Bloc>

            {p.faq.length > 0 ? (
              <Bloc id="faq" icone="aide" avant="Questions " accent="fréquentes">
                <Faq
                  id="faq-image"
                  questions={p.faq}
                  auteurId={p.auteur.href ? FOUNDER_PERSON_ID : `${SITE_URL}/#organization`}
                  rendu={texteFini}
                />
              </Bloc>
            ) : null}

            {!fondateur && (p.rubrique || autresLiens.length > 0) ? (
              <Bloc
                id="loin"
                icone="fleche"
                classe="gf-bloc--brique"
                avant={p.rubrique ? "En lien avec " : "Pour aller "}
                accent={p.rubrique ? "ce visuel" : "plus loin"}
              >
                {p.rubrique ? (
                  <>
                    <p>{texteFini(p.rubrique.blurb)}</p>
                    <Link className="gf-btn" href={p.rubrique.href} prefetch={false}>
                      {p.rubrique.cta}
                      <Icone2027 nom="fleche" />
                    </Link>
                  </>
                ) : null}
                {autresLiens.length > 0 ? (
                  <ul className="gf-liens">
                    {autresLiens.map((l) => (
                      <li key={l.href}>
                        <Link href={l.href} prefetch={false}>
                          {l.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Bloc>
            ) : null}
          </div>
        </div>
        <VueEnGrand
          src={p.src}
          alt={p.alt}
          titre={p.titre}
          largeur={p.largeur}
          hauteur={p.hauteur}
          lienFichier={!photoReservee}
        />
      </article>

      <div className="gf-bas">
        <div className="p27-in">
          {p.voisines.length > 0 ? (
            <Bloc id="voisines" icone="loupe" avant="Images " accent="voisines">
              <Voisines2027 images={p.voisines} />
              <p className="gf-toutes">
                <Link className="gf-lien" href="/fr/galerie" prefetch={false}>
                  Voir toute la banque d’images
                </Link>
              </p>
            </Bloc>
          ) : null}
          {/* Fil d'Ariane en bas de page : au téléphone l'image ouvre la page, et l'ordre lu reste l'ordre vu. */}
          <details className="gf-pli gf-situer">
            <summary>
              <span className="gf-ico" aria-hidden="true">
                <Icone2027 nom="dossier" />
              </span>
              <span className="gf-situer-t">Où se trouve cette image</span>
            </summary>
            <div className="gf-dedans">
              <FilAriane
                items={[
                  { nom: "Accueil", href: "/" },
                  { nom: "Ressources", href: "/ressources" },
                  { nom: "Banque d’images", href: "/galerie" },
                  ...(p.filRubrique ? [p.filRubrique] : []),
                  {
                    nom: p.titre,
                    nomVisible: insecables(p.titre),
                    href: `/galerie/${p.slugCanonique ?? p.slug}`,
                  },
                ]}
              />
            </div>
          </details>
        </div>
      </div>

      {fondateur ? null : <FinNuit2027 titre={FIN_FICHE_2027} depuis="galerie-fiche" />}
    </CadrePage2027>
  );
}
