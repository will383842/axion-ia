import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq, type QuestionFaq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { Feuilles2027, FinNuit2027, Icone2027 } from "@/components/pages-2027/ressources/commun";
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { enParagraphes, phrases } from "@/lib/galerie/paragraphes";
import { SITE_URL } from "@/lib/seo";
import { dateLongue } from "@/app/[locale]/actualites/_v2027/commun";
import { FIN_FICHE_2027 } from "./contenu-2027";
import { CadreImage2027, Voisines2027, type ImageGalerie } from "./commun";

export interface PropsFicheGalerie2027 {
  titre: string;
  slug: string;
  /** Texte alternatif de l'image. */
  alt: string;
  /** Résumé « en bref » (réponse directe). À défaut : la première phrase de la description, puis la légende. */
  bref: string | null;
  legende: string | null;
  description: string | null;
  texteImage: string | null;
  /** Image principale : l'adresse déclarée en JSON-LD, ses variantes et ses dimensions réelles. */
  src: string;
  srcSet: string | undefined;
  sizes: string | undefined;
  avifPath: string | null;
  largeur: number;
  hauteur: number;
  logo: boolean;
  reservee: boolean;
  /** Crédit court affiché sous l'image, licence comprise. */
  credit: string;
  /** Mention complète à copier (licence, source) ou mention de droits réservés. */
  attribution: string;
  licence: string;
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
/** Au téléphone, les paragraphes suivants se déplient (dans le HTML à toutes les largeurs). */
const PARAGRAPHES_VISIBLES = 3;
const MISE_EN_SITUATION = /^Mise en situation\s*:\s*/;

/** Légende : la mention « Mise en situation » reste écrite, en petit (demande du propriétaire). */
function Legende({ texte }: { texte: string }) {
  const mention = MISE_EN_SITUATION.exec(texte)?.[0];
  if (!mention) return <>{texte}</>;
  return (
    <>
      <small>{mention}</small>
      {texte.slice(mention.length)}
    </>
  );
}

/**
 * Page d'une image de la galerie, gabarit UNIQUE (2027) : le corps seul, toutes les données viennent de la page.
 * Composant serveur, aucun JavaScript client. Ordre du HTML (et du téléphone) : fil, titre, image, légende, réponse
 * directe, texte, points clés, licence, questions, images voisines, service lié.
 */
export function CorpsFicheGalerie2027(p: PropsFicheGalerie2027) {
  const reserve = p.logo || p.reservee;
  const fondateur = p.fondateur ?? null;
  const type = p.logo ? "Logo" : fondateur ? (p.reservee ? "Photo" : "Image") : "Illustration";

  // Une phrase n'est écrite qu'une fois : sans résumé, la première phrase de la description répond, le texte reprend
  // à la deuxième.
  const description = p.description?.trim() ?? "";
  const resume = fondateur ? null : p.bref;
  const premiere = resume ? "" : (phrases(description)[0] ?? "");
  const bref =
    resume ||
    premiere ||
    p.legende ||
    "Une image de la galerie d’Axion-IA.com, avec son crédit et ses dimensions.";
  const corps = enParagraphes(description.slice(premiere.length));
  const visibles = corps.slice(0, PARAGRAPHES_VISIBLES);
  const suite = corps.slice(PARAGRAPHES_VISIBLES);

  const sujets = [...new Set([...p.sujets, ...p.etiquettes])];
  const cles = p.details.filter((d) => !REPLIES.has(d.nom));
  const fichier = p.details.filter((d) => REPLIES.has(d.nom));
  const autresLiens = p.liens.filter((l) => l.href !== p.rubrique?.href);

  return (
    <CadrePage2027 cle="galerie-fiche">
      <Feuilles2027 />
      <FeuillePage2027 cle="galerie-fiche" />
      <JsonLd graphe={p.graphe} />
      <article aria-labelledby="hero-heading">
        <header className="p27-sec gf-tete">
          <div className="p27-in">
            <FilAriane
              classe="p27-fil gf-fil"
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Ressources", href: "/ressources" },
                { nom: "Banque d’images", href: "/galerie" },
                ...(p.filRubrique ? [p.filRubrique] : []),
                { nom: p.titre, href: `/galerie/${p.slug}` },
              ]}
            />
            <div className="gf-une">
              <div className="gf-titre">
                <p className="gf-type">{type}</p>
                <Titre niveau={1} texte={p.titre} id="hero-heading" />
              </div>
              <figure className="gf-fig">
                <CadreImage2027 largeur={p.largeur} hauteur={p.hauteur}>
                  <picture>
                    {p.avifPath ? (
                      <source type="image/avif" srcSet={p.srcSet} sizes={p.sizes} />
                    ) : null}
                    {/* Même adresse que le JSON-LD (`contentUrl`) : une seule URL pour le visuel et les données. */}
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
                  </picture>
                </CadreImage2027>
                <figcaption>
                  {p.legende && p.legende !== bref ? (
                    <span className="gf-legende">
                      <Legende texte={p.legende} />
                    </span>
                  ) : null}
                  <span className="gf-credit">{p.credit}</span>
                </figcaption>
              </figure>
              <div className="gf-intro">
                <p className="gf-bref" data-en-bref>
                  {bref}
                </p>
                <div className="gf-actions">
                  <a
                    className={fondateur ? "gf-btn" : "gf-btn gf-btn--plein"}
                    href={p.telechargerJpeg}
                    download
                    rel="nofollow"
                  >
                    <Icone2027 nom="telecharger" />
                    Télécharger JPG
                  </a>
                  <a className="gf-lien" href={p.src}>
                    Voir en grand
                  </a>
                </div>
                <p className="gf-par">
                  <span>Par {p.auteur.nom}</span>
                  {p.publieLe ? (
                    <span>
                      Publié le{" "}
                      <time dateTime={p.publieLe.toISOString()}>{dateLongue(p.publieLe)}</time>
                    </span>
                  ) : null}
                  {p.misAJourLe &&
                  (!p.publieLe || dateLongue(p.misAJourLe) !== dateLongue(p.publieLe)) ? (
                    <span>
                      Mis à jour le{" "}
                      <time dateTime={p.misAJourLe.toISOString()}>{dateLongue(p.misAJourLe)}</time>
                    </span>
                  ) : null}
                </p>
              </div>
            </div>
          </div>
        </header>

        <Section fond="sable" id="description" etiquette="t-description">
          <div className="gf-deux">
            <div className="gf-texte">
              <Titre
                niveau={2}
                texte={
                  fondateur
                    ? { avant: "Le ", accent: "contexte" }
                    : { avant: "À propos de ", accent: "cette image" }
                }
                id="t-description"
              />
              {visibles.map((t) => (
                <p key={t}>{t}</p>
              ))}
              {suite.length > 0 ? (
                <details className="gf-suite">
                  <summary>Lire la suite</summary>
                  {suite.map((t) => (
                    <p key={t}>{t}</p>
                  ))}
                </details>
              ) : null}
              {p.texteImage ? (
                <>
                  <h3>Ce que dit l’image</h3>
                  <p className="gf-ocr">{p.texteImage}</p>
                </>
              ) : null}
              {fondateur ? (
                <p>
                  <Link className="gf-lien" href={fondateur.href} prefetch={false}>
                    Qui est {fondateur.nom}
                  </Link>
                </p>
              ) : null}
            </div>
            <aside className="gf-carte" aria-labelledby="t-cles">
              <h2 id="t-cles">Points clés</h2>
              <dl className="gf-dl">
                {sujets.length > 0 ? (
                  <div>
                    <dt>{sujets.length > 1 ? "Sujets" : "Sujet"}</dt>
                    <dd>{sujets.join(", ")}</dd>
                  </div>
                ) : null}
                {cles.map((d) => (
                  <div key={d.nom}>
                    <dt>{d.nom}</dt>
                    <dd>{d.valeur}</dd>
                  </div>
                ))}
                <div>
                  <dt>Utilisation</dt>
                  <dd>{p.licence}</dd>
                </div>
              </dl>
            </aside>
          </div>
        </Section>

        <Section id="licence" etiquette="t-licence">
          <div className="gf-deux">
            <div className="gf-texte">
              <Titre
                niveau={2}
                texte={
                  reserve
                    ? { avant: "Droits et ", accent: "crédit" }
                    : { avant: "Licence et ", accent: "crédit" }
                }
                id="t-licence"
              />
              {p.logo ? (
                <p>{p.attribution}</p>
              ) : (
                <>
                  <p>
                    {p.reservee ? (
                      "Cette image n’est pas réutilisable sans autorisation écrite. Mention de droits :"
                    ) : (
                      <>
                        Réutilisez cette image librement, sous licence{" "}
                        {p.licenceHref ? (
                          <a href={p.licenceHref} target="_blank" rel="license noopener noreferrer">
                            Creative Commons CC BY 4.0
                          </a>
                        ) : (
                          p.licence
                        )}
                        , en créditant :
                      </>
                    )}
                  </p>
                  <code className="gf-code">{p.attribution}</code>
                </>
              )}
            </div>
            <details className="gf-carte gf-fichier">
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
                  <dd>{p.alt}</dd>
                </div>
              </dl>
              <a className="gf-lien" href={p.telechargerWebp} download rel="nofollow">
                Télécharger WebP
              </a>
            </details>
          </div>
        </Section>

        {p.faq.length > 0 ? (
          <Section fond="sable" id="faq" etiquette="t-faq">
            <div className="gf-faq">
              <Titre niveau={2} texte={{ avant: "Questions ", accent: "fréquentes" }} id="t-faq" />
              <Faq
                id="faq-image"
                questions={p.faq}
                auteurId={p.auteur.href ? FOUNDER_PERSON_ID : `${SITE_URL}/#organization`}
              />
            </div>
          </Section>
        ) : null}
      </article>

      {p.voisines.length > 0 ? (
        <Section id="voisines" etiquette="t-voisines">
          <Titre niveau={2} texte={{ avant: "Images ", accent: "voisines" }} id="t-voisines" />
          <Voisines2027 images={p.voisines} />
          <p className="gf-toutes">
            <Link className="gf-lien" href="/fr/galerie" prefetch={false}>
              Voir toute la banque d’images
            </Link>
          </p>
        </Section>
      ) : null}

      {!fondateur && (p.rubrique || p.liens.length > 0) ? (
        <Section fond="sable" id="loin" etiquette="t-loin">
          <div className="gf-deux">
            <div className="gf-texte">
              <Titre
                niveau={2}
                texte={
                  p.rubrique
                    ? { avant: "En lien avec ", accent: "ce visuel" }
                    : { avant: "Pour aller ", accent: "plus loin" }
                }
                id="t-loin"
              />
              {p.rubrique ? (
                <>
                  <p>{p.rubrique.blurb}</p>
                  <p>
                    <Link className="gf-btn" href={p.rubrique.href} prefetch={false}>
                      {p.rubrique.cta}
                      <Icone2027 nom="fleche" />
                    </Link>
                  </p>
                </>
              ) : null}
            </div>
            {autresLiens.length > 0 ? (
              <ul className="gf-liens">
                {autresLiens.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} prefetch={false}>
                      {l.label}
                      <Icone2027 nom="fleche" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </Section>
      ) : null}

      {fondateur ? null : <FinNuit2027 titre={FIN_FICHE_2027} depuis="galerie-fiche" />}
    </CadrePage2027>
  );
}
