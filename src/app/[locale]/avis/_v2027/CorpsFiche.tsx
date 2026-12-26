import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { ReviewAvatar } from "@/components/reviews/ReviewAvatar";
import { reviewAuthorName } from "@/lib/reviews/display";
import { getOffre } from "@/lib/reviews/offres";
import { offreDeAvis } from "@/lib/reviews/offre-avis";
import {
  datePublicationAffichee,
  libelleDatePublication,
  libelleMoisExperience,
} from "@/lib/reviews/dates";
import { clientSectorLabel } from "@/content/sectors";
import { buildWebPageJsonLd } from "@/lib/seo";
import { reviewToJsonLd } from "@/server/reviews/jsonld";
import type { PublicReview } from "@/server/reviews/queries";
import {
  AppelFinalFamille,
  EtoilesAvis,
  FeuilleFamilleAvis,
  GrilleAvisFamille,
  LIENS_AVIS,
  VoirAussiFamille,
} from "./famille";

export interface FacetteLien {
  key: string;
  href: string;
  label: string;
}

const DATE_LONGUE = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" });

/**
 * Fiche d'un avis publié v2027. Idée visuelle : une conversation. La note de CET avis est écrite en très grand au
 * premier écran, puis l'avis est une bulle de papier (le client) et la réponse une bulle sombre décalée (l'équipe).
 * Contenu complet, `Review` en JSON-LD, aucune note moyenne. Feuilles : `avis-famille.css`, `avis-fiche.css`.
 */
export function CorpsFiche2027({
  r,
  slug,
  ville,
  contexte,
  facettes,
  similaires,
}: {
  r: PublicReview;
  slug: string;
  ville: string | null;
  /** Phrase d'ensemble, seulement si le seuil de 5 avis est atteint (sinon null). */
  contexte: string | null;
  facettes: ReadonlyArray<FacetteLien>;
  similaires: ReadonlyArray<PublicReview>;
}) {
  const auteur = reviewAuthorName(r);
  const date = datePublicationAffichee(r);
  const offre = getOffre(offreDeAvis(r));
  const secteur = r.clientSector ? clientSectorLabel(r.clientSector) : null;
  const entreprise = r.entrepriseAffichee === false ? null : r.companyName;
  const verifie = r.origine === "invitation";
  const pageJsonLd = buildWebPageJsonLd({
    locale: "fr",
    path: `/avis/${slug}`,
    name: r.title ?? `Avis de ${auteur}`,
    dateModified: date.toISOString(),
    speakable: { selectors: ["#av-h1", "[data-en-bref]"] },
  });
  return (
    <CadrePage2027 cle="avis-fiche">
      <FeuilleFamilleAvis />
      <FeuillePage2027 cle="avis-fiche" />
      <JsonLd graphe={[pageJsonLd, reviewToJsonLd(r)]} />

      <section className="avm-hero avf-hero" aria-labelledby="av-h1">
        <div className="p27-in">
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: "Avis clients", href: "/avis" },
              { nom: auteur, href: `/avis/${slug}` },
            ]}
          />
          <div className="avm-hero-g">
            <div className="avm-hero-t">
              <p className="avm-chip">
                {verifie ? <BadgeCheck aria-hidden="true" width={18} height={18} /> : null}
                {verifie ? "Avis client · expérience vérifiée" : "Avis client"}
              </p>
              <Titre niveau={1} texte={r.title ?? `Avis de ${auteur}`} id="av-h1" />
              <p className="avm-appui" data-en-bref>
                {auteur} attribue la note de {r.rating}/5 à{" "}
                <span className="avm-nb">Axion-IA.com</span>
                {offre ? ` pour ${offre.avecArticle}` : ""}
                {ville ? `, à ${ville}` : ""}. Avis publié le {libelleDatePublication(date)}.
              </p>
              <div className="avm-actions">
                <BoutonAppel depuis="avis-fiche" />
                <a className="avm-lien" href="#av-avis">
                  Lire l’avis
                </a>
              </div>
            </div>
            <figure className="avf-note" aria-hidden="true">
              <span className="avf-note-n">
                <b>{r.rating}</b>
                <small>/5</small>
              </span>
              <EtoilesAvis note={r.rating} taille={40} />
              <span className="avf-note-qui">
                <ReviewAvatar name={auteur} photoUrl={r.photoUrl} photoAlt="" size={48} />
                <span>
                  <b>{auteur}</b>
                  {entreprise ?? offre?.libelle ?? "Avis publié"}
                </span>
              </span>
            </figure>
          </div>
        </div>
      </section>

      <Section id="av-avis" etiquette="av-avis-t">
        <h2 id="av-avis-t" className="avf-sr">
          L’avis de {auteur}
        </h2>
        <div className="avf-g">
          <article className="avf-fil">
            <div className="avf-bulle">
              <div className="avf-bulle-h">
                <ReviewAvatar name={auteur} photoUrl={r.photoUrl} photoAlt={r.photoAlt} size={56} />
                <p>
                  <b>{auteur}</b>
                  {entreprise ? <span>{entreprise}</span> : null}
                </p>
                <EtoilesAvis note={r.rating} taille={24} />
              </div>
              <p className="avf-corps" data-answer>
                {r.comment}
              </p>
            </div>
            {r.replyBody ? (
              <div className="avf-bulle avf-bulle--rep">
                <p className="avf-bulle-qui">
                  <b>Réponse d’Axion-IA.com</b>
                  {r.repliedAt ? (
                    <time dateTime={r.repliedAt.toISOString()}>
                      {DATE_LONGUE.format(r.repliedAt)}
                    </time>
                  ) : null}
                </p>
                <p className="avf-corps">{r.replyBody}</p>
              </div>
            ) : null}
          </article>

          <aside className="avf-faits" aria-label="Repères de cet avis">
            <dl>
              {offre ? (
                <div>
                  <dt>Prestation concernée</dt>
                  <dd>
                    <Link href={`/fr${offre.chemin}`} prefetch={false}>
                      {offre.libelle}
                    </Link>
                  </dd>
                </div>
              ) : null}
              {secteur || ville ? (
                <div>
                  <dt>{secteur && ville ? "Secteur et ville" : secteur ? "Secteur" : "Ville"}</dt>
                  <dd>{[secteur, ville].filter(Boolean).join(" · ")}</dd>
                </div>
              ) : null}
              {r.dateExperience ? (
                <div>
                  <dt>Expérience</dt>
                  <dd>{libelleMoisExperience(r.dateExperience)}</dd>
                </div>
              ) : null}
              <div>
                <dt>Publié le</dt>
                <dd>
                  <time dateTime={date.toISOString()}>{libelleDatePublication(date)}</time>
                </dd>
              </div>
            </dl>
            {verifie ? (
              <p className="avm-badge">
                <BadgeCheck aria-hidden="true" width={16} height={16} /> Expérience vérifiée
              </p>
            ) : null}
            <Link className="avm-lien" href="/fr/avis/charte" prefetch={false}>
              Comment nous contrôlons les avis
            </Link>
          </aside>
        </div>
      </Section>

      {contexte || facettes.length ? (
        <Section fond="peche" etiquette="av-contexte">
          <div className="avf-contexte">
            <Titre
              niveau={2}
              texte={{ avant: "Cet avis dans ", accent: "son ensemble" }}
              id="av-contexte"
            />
            <div>
              {contexte ? <p className="avf-contexte-x">{contexte}</p> : null}
              {facettes.length ? (
                <ul className="avm-puces">
                  {facettes.map((f) => (
                    <li key={f.key}>
                      <Link href={f.href} prefetch={false}>
                        {f.label}
                      </Link>
                    </li>
                  ))}
                  <li>
                    <Link href="/fr/avis" prefetch={false}>
                      Tous les avis clients
                    </Link>
                  </li>
                </ul>
              ) : null}
            </div>
          </div>
        </Section>
      ) : null}

      {similaires.length ? (
        <Section etiquette="av-simil">
          <Titre niveau={2} texte={{ avant: "Avis ", accent: "similaires" }} id="av-simil" />
          <GrilleAvisFamille avis={similaires} />
        </Section>
      ) : null}

      <VoirAussiFamille liens={LIENS_AVIS} />
      <AppelFinalFamille />
    </CadrePage2027>
  );
}
