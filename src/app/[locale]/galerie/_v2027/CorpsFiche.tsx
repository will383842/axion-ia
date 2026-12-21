import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq, type QuestionFaq } from "@/components/pages-2027/socle/Faq";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { Feuilles2027, FinNuit2027, Icone2027 } from "@/components/pages-2027/ressources/commun";
import { dateLongue } from "@/app/[locale]/actualites/_v2027/commun";
import { FIN_FICHE_2027 } from "./contenu-2027";
import { GrilleImages2027, type ImageGalerie } from "./commun";

export interface PropsFicheGalerie2027 {
  titre: string;
  slug: string;
  /** Texte alternatif de l'image. */
  alt: string;
  /** Résumé « en bref » (réponse directe), sinon la légende. */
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
  /** Adresse du texte de la licence (CC BY) : lien conservé comme sur l'ancienne fiche ; absente pour logo, droits réservés, photo hors Google. */
  licenceHref?: string | undefined;
  /** Photo du fondateur hors Google : aucun bouton ni lien de téléchargement ni d'intégration. */
  sansTelechargement?: boolean;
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
}

/** Fiche d'une image de la galerie v2027 : le corps seul, toutes les données viennent de la page. */
export function CorpsFicheGalerie2027(p: PropsFicheGalerie2027) {
  const sansTelechargement = p.sansTelechargement === true;
  const droits = p.logo ? "Droits" : p.reservee ? "Droits et crédit" : "Licence et citation";
  return (
    <CadrePage2027 cle="galerie-fiche">
      <Feuilles2027 />
      <JsonLd graphe={p.graphe} />
      <header className="p27-sec p27-sec--peche ac-top" aria-labelledby="hero-heading">
        <div className="p27-in">
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: "Ressources", href: "/ressources" },
              { nom: "Banque d’images", href: "/galerie" },
              ...(p.filRubrique ? [p.filRubrique] : []),
              { nom: p.titre, href: `/galerie/${p.slug}` },
            ]}
          />
          <Link className="ac-retour" href="/fr/galerie" prefetch={false}>
            ‹ La galerie
          </Link>
          <p className="ac-type">Illustration</p>
          <Titre niveau={1} texte={p.titre} id="hero-heading" large />
          <p className="ac-chapo-h" data-en-bref>
            {p.bref ??
              p.legende ??
              `Une image de la galerie d’Axion-IA.com, avec son crédit et ses dimensions.`}
          </p>
          <p className="ac-by">
            {p.auteur.href ? (
              <span>
                Par{" "}
                <Link href={p.auteur.href} prefetch={false}>
                  {p.auteur.nom}
                </Link>
              </span>
            ) : (
              <span>Par {p.auteur.nom}</span>
            )}
            {p.publieLe ? (
              <span>
                Publié le <time dateTime={p.publieLe.toISOString()}>{dateLongue(p.publieLe)}</time>
              </span>
            ) : null}
            {p.misAJourLe && p.misAJourLe.getTime() !== p.publieLe?.getTime() ? (
              <span>
                Mis à jour le{" "}
                <time dateTime={p.misAJourLe.toISOString()}>{dateLongue(p.misAJourLe)}</time>
              </span>
            ) : null}
          </p>
        </div>
      </header>

      <Section id="image" etiquette="t-image">
        <h2 id="t-image" className="ac-sr">
          L’image et ses informations
        </h2>
        <div className="gg-fgrid">
          <figure className="gg-fimg">
            <picture>
              {p.avifPath ? <source type="image/avif" srcSet={p.srcSet} sizes={p.sizes} /> : null}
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
            <figcaption>
              {p.legende ? <>{p.legende} </> : null}
              {p.credit}
            </figcaption>
          </figure>
          <aside className="gg-fcard" aria-labelledby="t-inf">
            <h2 id="t-inf">Informations</h2>
            <dl className="gg-dl">
              <div>
                <dt>Texte alternatif</dt>
                <dd>{p.alt}</dd>
              </div>
              {p.details.map((d) => (
                <div key={d.nom}>
                  <dt>{d.nom}</dt>
                  <dd>{d.valeur}</dd>
                </div>
              ))}
              <div>
                <dt>Utilisation</dt>
                <dd>
                  {p.licenceHref ? (
                    <a href={p.licenceHref} target="_blank" rel="noopener noreferrer">
                      {p.licence}
                    </a>
                  ) : (
                    p.licence
                  )}
                </dd>
              </div>
            </dl>
            <div className="gg-actions">
              {sansTelechargement ? null : (
                <>
                  <a className="gg-plein" href={p.telechargerJpeg} download rel="nofollow">
                    Télécharger JPG
                  </a>
                  <a href={p.telechargerWebp} download rel="nofollow">
                    Télécharger WebP
                  </a>
                </>
              )}
              <a href="#licence">{droits}</a>
            </div>
            <p className="ac-act">
              <Link className="ac-lien" href="/fr/galerie" prefetch={false}>
                Toute la galerie
              </Link>
            </p>
          </aside>
        </div>
      </Section>

      {p.description || p.texteImage || p.rubrique ? (
        <Section fond="sable" id="description" etiquette="t-description">
          <Titre
            niveau={2}
            texte={{ avant: "À propos de ", accent: "cette image" }}
            id="t-description"
          />
          <div className="ac-corps ac-corps--lat">
            <div className="ac-art">
              {p.description ? <p>{p.description}</p> : null}
              {p.texteImage ? (
                <>
                  <h3>Ce que dit l’image</h3>
                  <p>{p.texteImage}</p>
                </>
              ) : null}
            </div>
            {p.rubrique ? (
              <aside className="ac-aside" aria-labelledby="t-lien">
                <div className="ac-boite">
                  <b id="t-lien">En lien avec ce visuel</b>
                  <p>{p.rubrique.blurb}</p>
                  <Link href={p.rubrique.href} prefetch={false}>
                    {p.rubrique.cta}
                  </Link>
                </div>
              </aside>
            ) : null}
          </div>
        </Section>
      ) : null}

      <Section id="licence" etiquette="t-licence">
        <Titre
          niveau={2}
          texte={
            sansTelechargement
              ? { avant: "", accent: "Droits" }
              : p.logo || p.reservee
                ? { avant: "Droits et ", accent: "téléchargement" }
                : { avant: "Licence et ", accent: "citation" }
          }
          id="t-licence"
        />
        {p.logo || p.reservee ? (
          <p>
            {p.logo
              ? p.attribution
              : "Cette image n’est pas réutilisable sans autorisation écrite. Mention de droits :"}
          </p>
        ) : (
          <p>Réutilisez cette image librement en créditant :</p>
        )}
        {!p.logo ? <code className="gg-code">{p.attribution}</code> : null}
        {p.sujets.length > 0 || p.etiquettes.length > 0 ? (
          <ul className="gg-chips">
            {[...p.sujets, ...p.etiquettes].map((k) => (
              <li key={k}>
                <span className="gg-chip">{k}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Section>

      {p.faq.length > 0 ? (
        <Section fond="sable" id="faq" etiquette="t-faq">
          <Titre niveau={2} texte={{ avant: "Questions ", accent: "fréquentes" }} id="t-faq" />
          <Faq id="faq-image" questions={p.faq} />
        </Section>
      ) : null}

      {p.voisines.length > 0 ? (
        <Section id="voisines" etiquette="t-voisines">
          <Titre niveau={2} texte={{ avant: "Images ", accent: "voisines" }} id="t-voisines" />
          <GrilleImages2027 images={p.voisines} badge={!p.logo} />
          <p className="gg-plus">
            <Link className="ac-lien" href="/fr/galerie" prefetch={false}>
              <Icone2027 nom="fleche" classe="gg-ico" /> Voir toute la banque d’images
            </Link>
          </p>
        </Section>
      ) : null}

      {p.liens.length > 0 ? (
        <Section fond="sable" id="loin" etiquette="t-loin">
          <Titre niveau={2} texte={{ avant: "Pour aller ", accent: "plus loin" }} id="t-loin" />
          <ul className="gg-chips">
            {p.liens.map((l) => (
              <li key={l.href}>
                <Link className="gg-chip" href={l.href} prefetch={false}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      <FinNuit2027 titre={FIN_FICHE_2027} depuis="galerie-fiche" />
    </CadrePage2027>
  );
}
