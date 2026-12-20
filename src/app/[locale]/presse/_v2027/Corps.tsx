/**
 * Salle de presse, corps v2027 : composant SERVEUR, aucun JavaScript client. Le balisage et les classes sont ceux de la maquette
 * (`34-presse/maquette-salle-de-presse.html`, feuille reprise sous `.p27`). Écarts : pas de bouton « Copier ce texte » ni de barre
 * fixe (JavaScript client), le texte à citer reste sélectionnable. Rendu seulement si `pageNouvelle("presse", locale)`.
 *
 * Preuves réelles seulement : un communiqué par ligne publiée en console (jamais d'exemple), la citation du fondateur,
 * le vrai portrait. Aucun client, avis, cas ni logo de média. Le lien « Ils parlent de nous » n'est PAS rendu tant que
 * la page n'existe pas (décision D5) : à la bascule, une petite PR de liens croisés l'ajoute.
 * CSS : `public/refonte/pages/presse.css` (statique, sous `.p27`).
 */
import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { fmtDate } from "@/lib/intl";
import { getPublishedPressReleases } from "@/server/press/queries";

import {
  ACTIONS_HERO_SALLE,
  ACTIONS_PORTE_PAROLE,
  APPEL_FINAL_SALLE,
  CHEMIN,
  CHEMIN_KIT,
  CLE_PAGE,
  COMMUNIQUES_SUITE,
  COMMUNIQUES_VIDE,
  COMMUNIQUES_VIDE_TITRE,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  FAITS,
  FAQ,
  FIL,
  H1,
  HERO_NOTE,
  HERO_PITCH_DEBUT,
  HERO_PITCH_SUITE,
  LEGENDE_PREUVES,
  LIRE_COMMUNIQUE,
  LOGOS,
  LOGO_HAUTEUR,
  LOGO_LARGEUR,
  ALT_LOGO_PREUVE,
  PARUTIONS,
  PIED_PRODUCTION,
  PREUVES,
  PORTE_PAROLE,
  SURTITRE,
  TITRE_COMMUNIQUES,
  TITRE_FAITS,
  TITRE_FAQ,
  TITRE_PARUTIONS,
  TITRE_PORTE_PAROLE,
  mailto,
  type IconeFait,
} from "./contenu-2027";
import { Fleche, Ico, type NomIcone } from "./Icones";
import { jsonLdPresse2027 } from "./jsonld-2027";
import { Morceaux } from "./Morceaux";
import { Nw } from "./Nw";

const BASE = "/refonte/pages/presse";

const ICONES: Record<IconeFait, NomIcone> = {
  societe: "doc",
  personne: "person",
  prestations: "grid",
  prix: "euro",
  remboursement: "shield",
  immatriculation: "doc",
};

/** Titre à mot d'accent : « avant <em class="acc">accent</em> après » (la marque reste insécable). */
function Accent({ t }: { t: { avant: string; accent: string; apres?: string } }): ReactNode {
  return (
    <>
      <Nw>{t.avant}</Nw>
      <em className="acc">
        <Nw>{t.accent}</Nw>
      </em>
      {t.apres ? <Nw>{t.apres}</Nw> : null}
    </>
  );
}

export async function CorpsPresse2027() {
  const communiques = await getPublishedPressReleases("fr");
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={[jsonLdPresse2027(communiques)]} />

      <FilAriane items={[...FIL]} classe="pr-fil" />

      {/* 1. Héros (maquette) : texte de reprise, « Voir le kit média », note, puis les quatre preuves réelles. */}
      <section className="hero pr-hero" aria-labelledby="hero-heading">
        <div className="in">
          <div>
            <p className="chip">
              {SURTITRE.split(" · ").map((m, i, tout) => (
                <Fragment key={m}>
                  {i > 0 ? " " : null}
                  <span>
                    {m}
                    {i < tout.length - 1 ? (
                      <>
                        &nbsp;<i>·</i>
                      </>
                    ) : null}
                  </span>
                </Fragment>
              ))}
            </p>
            <h1 className="pr-h1" id="hero-heading">
              <Accent t={H1} />
            </h1>
            <div className="pr-cit hero-pitch">
              <p id="press-pitch" className="reponse" data-en-bref>
                <Nw>{HERO_PITCH_DEBUT}</Nw>
                <span className="pc-seul">
                  <Nw>{HERO_PITCH_SUITE}</Nw>
                </span>
              </p>
            </div>
            <div className="pr-act">
              <Link className="btn-p" href={`/fr${CHEMIN_KIT}`} prefetch={false}>
                <span className="bt">{ACTIONS_HERO_SALLE.kit}</span>
                <Fleche />
              </Link>
            </div>
            <details className="pr-pli pr-note tel">
              <summary>
                <span>{HERO_NOTE.titre}</span>
              </summary>
              <p className="pr-cond">
                <Nw>{HERO_NOTE.texte}</Nw>
              </p>
            </details>
            <figure className="pr-preuves" aria-label={LEGENDE_PREUVES}>
              <a className="pv pv-portrait" href="#porte-parole">
                <Image
                  src={`${BASE}/williams-jullin-visage-600.webp`}
                  width={600}
                  height={760}
                  sizes="(min-width: 900px) 24vw, 92vw"
                  alt={PORTE_PAROLE.alt}
                  priority
                />
                <figcaption>
                  <b>{PORTE_PAROLE.nom}</b>
                </figcaption>
              </a>
              <Link className="pv pv-logo" href={`/fr${CHEMIN_KIT}`} prefetch={false}>
                <Image
                  src={LOGOS[0]!.fichier}
                  width={LOGO_LARGEUR}
                  height={LOGO_HAUTEUR}
                  alt={ALT_LOGO_PREUVE}
                />
              </Link>
              <a className="pv pv-com" href="#communiques">
                <span className="pv-k">{PREUVES.communique.cle}</span>
                <b>{PREUVES.communique.valeur}</b>
              </a>
              <a className="pv pv-parus" href="#parutions">
                <span className="pv-k">{PREUVES.parutions.cle}</span>
                <b>{PREUVES.parutions.valeur}</b>
              </a>
            </figure>
          </div>
        </div>
      </section>

      {/* 2. Les faits */}
      <section className="band pr-sec" id="faits" aria-labelledby="t-faits">
        <div className="in">
          <h2 className="h2" id="t-faits">
            <Accent t={TITRE_FAITS} />
          </h2>
          <ul className="pr-faits" role="list" aria-label="Faits clés, faites défiler de côté">
            {FAITS.map((f) => (
              <li key={f.icone} className={f.fort ? "pr-fait fort" : "pr-fait regle"}>
                <span className="ic">
                  <Ico n={ICONES[f.icone]} />
                </span>
                <b>{f.valeur}</b>
                <span>
                  <Nw>{f.texte}</Nw>
                  {f.lien ? (
                    <>
                      {f.saut ? <br /> : " "}
                      <Link
                        href={`/fr${f.lien.href}`}
                        prefetch={false}
                        style={f.saut ? { display: "inline-block", paddingBlock: 12 } : undefined}
                      >
                        {f.lien.libelle}
                      </Link>
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 3. Communiqués : ceux publiés en console, du plus récent au plus ancien (jamais d'exemple) */}
      <section className="band pr-sec sable" id="communiques" aria-labelledby="t-com">
        <div className="in">
          <h2 className="h2" id="t-com">
            <Accent t={TITRE_COMMUNIQUES} />
          </h2>
          {[...communiques]
            .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
            .map((c) => {
              const d = new Date(`${c.publishedAt}T12:00:00Z`);
              return (
                <article key={c.slug} className="pr-com" aria-labelledby={`com-${c.slug}`}>
                  <div className="date">
                    <span className="jour">{d.getUTCDate()}</span>
                    <span className="mois">{fmtDate(d, "fr").replace(/^\d+(?:er)?\s/, "")}</span>
                  </div>
                  <div className="corps">
                    <h3 id={`com-${c.slug}`}>
                      <Nw>{c.title}</Nw>
                    </h3>
                    {c.dek ? (
                      <p>
                        <Nw>{c.dek}</Nw>
                      </p>
                    ) : null}
                    <Link className="btn-p" href={`/fr${CHEMIN}/${c.slug}`} prefetch={false}>
                      <span className="bt">{LIRE_COMMUNIQUE}</span>
                      <Fleche />
                    </Link>
                  </div>
                </article>
              );
            })}
          {communiques.length === 0 ? (
            <article className="pr-com sans-date" aria-labelledby="com-vide">
              <div className="corps">
                <h3 id="com-vide">{COMMUNIQUES_VIDE_TITRE}</h3>
                <p>{COMMUNIQUES_VIDE}</p>
              </div>
            </article>
          ) : (
            <p className="pr-cond">{COMMUNIQUES_SUITE}</p>
          )}
        </div>
      </section>

      {/* 4. Porte-parole */}
      <section className="band pr-sec nuit-pp encre" id="porte-parole" aria-labelledby="t-pp">
        <div className="in">
          <h2 className="h2" id="t-pp">
            <Accent t={TITRE_PORTE_PAROLE} />
          </h2>
          <div className="pr-pp">
            <figure className="arche" style={{ margin: "0 auto" }}>
              <Image
                src={`${BASE}/williams-jullin-visage-600.webp`}
                width={600}
                height={760}
                sizes="(min-width: 900px) 280px, 70vw"
                alt=""
                loading="lazy"
              />
            </figure>
            <div>
              <p className="nom">{PORTE_PAROLE.nom}</p>
              <p className="role">
                <Nw>{PORTE_PAROLE.role}</Nw>
              </p>
              <blockquote>
                <p>« {PORTE_PAROLE.citation} »</p>
              </blockquote>
              <div className="pr-act">
                <a className="btn-p clair" href={mailto("Demande d’interview")}>
                  <span className="bt">{ACTIONS_PORTE_PAROLE.interview}</span>
                  <Fleche />
                </a>
                <Link className="pr-btn2" href="/fr/equipe/williams" prefetch={false}>
                  <span className="bt">{ACTIONS_PORTE_PAROLE.fiche}</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Ce que la presse a publié : les deux parutions de la maquette, liens externes */}
      <section className="band pr-sec" id="parutions" aria-labelledby="t-ip">
        <div className="in">
          <h2 className="h2" id="t-ip">
            <Accent t={TITRE_PARUTIONS} />
          </h2>
          <ul className="pr-parus" role="list">
            {PARUTIONS.map((x) => (
              <li key={x.href} className="pr-paru">
                <h3 className="pr-sujet">{x.sujet}</h3>
                <a className="pr-dl sec" href={x.href} rel="noopener" aria-label={x.aria}>
                  <span className="bt">{x.libelle}</span>
                  <Ico n="ext" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 6. Questions des journalistes (texte visible ; pas de FAQPage, décision de la fiche SEO) */}
      <section className="band pr-sec sable pr-faq" id="faq" aria-labelledby="t-faq">
        <div className="in">
          <h2 className="h2" id="t-faq">
            <Accent t={TITRE_FAQ} />
          </h2>
          <div style={{ maxWidth: "78ch" }}>
            {FAQ.map((x, i) => (
              <details key={x.q} name="faq-presse" open={i === 0}>
                <summary data-faq-q>
                  <span>
                    <Nw>{x.q}</Nw>
                  </span>
                </summary>
                <p data-faq-a>
                  <Morceaux liste={x.r} />
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Appel final (maquette) : une question, une seule action */}
      <section className="nuit" id="appel-final" aria-labelledby="t-final">
        <div className="in">
          <p className="h2" id="t-final">
            <Accent t={APPEL_FINAL_SALLE.titre} />
          </p>
          <p className="st">{APPEL_FINAL_SALLE.appui}</p>
          <div className="actions">
            <a className="btn-p clair" href={mailto(APPEL_FINAL_SALLE.objet)}>
              <span className="bt">
                <Nw>{APPEL_FINAL_SALLE.bouton}</Nw>
              </span>
              <Fleche />
            </a>
          </div>
          <p className="pr-cond pr-micro">{APPEL_FINAL_SALLE.micro}</p>
          <p className="pr-cond pr-prod">
            <Nw>{PIED_PRODUCTION.avant}</Nw>
            <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.{" "}
            <Link href={`/fr${PIED_PRODUCTION.lien.href}`} prefetch={false}>
              {PIED_PRODUCTION.lien.texte}
            </Link>
          </p>
        </div>
      </section>
    </CadrePage2027>
  );
}
