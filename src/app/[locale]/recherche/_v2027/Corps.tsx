import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { extraitAffichable } from "@/lib/knowledge/extrait-affichable";
import { titreAffichable } from "@/lib/knowledge/titre-affichable";
import { searchSite } from "@/lib/search/site-search";
import { sansDocumentsInternes } from "@/server/content-gen/shared/sans-documents-internes";

import { libelleType2027 } from "../../connaissances/_v2027/contenu-2027";
import { Icone, Pastille } from "../../contact/_v2027/icones";
import * as c from "./contenu-2027";
import { jsonLdRecherche2027 } from "./jsonld-2027";

const fr = (href: string): string => (href.startsWith("/fr") ? href : `/fr${href}`);

// Classes assemblées hors `className` : le formateur de classes (Tailwind) supprimait l'espace d'un gabarit.
const classeTuiles = (deux: boolean): string => (deux ? "cr-tuiles cr-tuiles--2" : "cr-tuiles");

function Tuiles({ liste, deux = false }: { liste: ReadonlyArray<c.Entree>; deux?: boolean }) {
  return (
    <ul className={classeTuiles(deux)}>
      {liste.map((e) => (
        <li key={e.href}>
          <Link className="cr-tuile" href={e.href} prefetch={false}>
            <Pastille nom={e.icone} />
            <span className="cr-autre-t">
              <b>{e.titre}</b>
              <span>{e.appui}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * « Recherche » v2027 : serveur seulement, même moteur que l'ancienne page (`searchSite`, 20 résultats, sources en
 * échec silencieux). Le formulaire est un GET natif (aucun JavaScript). Les résultats viennent AVANT les entrées.
 */
export async function CorpsRecherche2027({ q }: { q?: string | undefined }) {
  const requete = (typeof q === "string" ? q : "").trim().slice(0, c.LONGUEUR_MAX_REQUETE);
  const res = requete ? await searchSite({ query: requete, locale: "fr", limit: 20 }) : null;

  return (
    <CadrePage2027 cle="recherche">
      <FeuillePage2027 cle="contact-recherche" />
      <JsonLd graphe={[jsonLdRecherche2027()]} />
      <Section fond="peche" etiquette="hero-heading">
        <FilAriane items={c.FIL} />
        <div className="cr-recherche">
          <p className="cr-chip">{c.SURTITRE}</p>
          <Titre niveau={1} texte={c.H1} id="hero-heading" />
          <form className="cr-sform" role="search" action="/fr/recherche" method="get">
            <label className="cr-sr" htmlFor="q">
              {c.LIBELLE_CHAMP}
            </label>
            <Icone nom="loupe" className="cr-sloupe" />
            <input
              id="q"
              name="q"
              type="search"
              defaultValue={requete}
              maxLength={c.LONGUEUR_MAX_REQUETE}
              placeholder={c.PLACEHOLDER}
              autoComplete="off"
              enterKeyHint="search"
            />
            <button type="submit">
              <span>Rechercher</span>
              <Icone nom="fleche" />
            </button>
          </form>
          <div className="cr-sugg">
            <p className="p27-micro">Essayez</p>
            <ul aria-label="Recherches proposées">
              {c.SUGGESTIONS.map((s) => (
                <li key={s}>
                  <Link
                    href={`/fr/recherche?q=${encodeURIComponent(s)}`}
                    prefetch={false}
                    rel="nofollow"
                  >
                    {s}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      {res && res.total > 0 ? (
        <Section fond="sable" etiquette="t-res">
          <h2 className="p27-h p27-h--2 p27-h--large" id="t-res">
            {c.nombreResultats(res.total)} «&nbsp;<em className="p27-acc">{requete}</em>&nbsp;»
          </h2>
          <div className="cr-res">
            <div>
              {res.articles.length > 0 ? (
                <div className="cr-grp">
                  <h3>
                    <Pastille nom="stylo" />
                    {c.GROUPES.articles} <span className="cr-nb">({res.articles.length})</span>
                  </h3>
                  <ul className="cr-liste">
                    {res.articles.map((a) => (
                      <li key={a.slug}>
                        <Link href={`/fr/blog/${a.slug}`} prefetch={false}>
                          {a.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {res.kb.length > 0 ? (
                <div className="cr-grp">
                  <h3>
                    <Pastille nom="loupe" />
                    {c.GROUPES.kb} <span className="cr-nb">({res.kb.length})</span>
                  </h3>
                  <ul className="cr-liste">
                    {res.kb.map((h) => (
                      <li key={h.translationId}>
                        <Link href={`/fr/connaissances/${h.slug}`} prefetch={false}>
                          <span className="cr-type">
                            {libelleType2027(String(h.type), h.slug, c.TYPE_INCONNU)}
                          </span>
                          {titreAffichable(h.title)}
                          {h.excerpt ? (
                            <small>{extraitAffichable(sansDocumentsInternes(h.excerpt))}</small>
                          ) : null}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
            <div>
              {res.services.length > 0 ? (
                <div className="cr-grp">
                  <h3>
                    <Pastille nom="engrenage" />
                    {c.GROUPES.services} <span className="cr-nb">({res.services.length})</span>
                  </h3>
                  <ul className="cr-pills">
                    {res.services.map((s) => (
                      <li key={s.href}>
                        <Link href={fr(s.href)} prefetch={false}>
                          {c.nomService(s)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {res.villes.length > 0 ? (
                <div className="cr-grp">
                  <h3>
                    <Pastille nom="drapeau" />
                    {c.GROUPES.villes} <span className="cr-nb">({res.villes.length})</span>
                  </h3>
                  <ul className="cr-pills">
                    {res.villes.map((v) => (
                      <li key={v.slug}>
                        <Link href={`/fr/implantations/${v.region}/${v.slug}`} prefetch={false}>
                          {v.nameFr}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>
        </Section>
      ) : null}

      {res && res.total === 0 ? (
        <Section etiquette="t-aucun">
          <h2 className="p27-h p27-h--2 p27-h--large" id="t-aucun">
            Rien pour «&nbsp;<em className="p27-acc">{requete}</em>&nbsp;»
          </h2>
          <p className="cr-appui">Essayez plutôt :</p>
          <Tuiles liste={c.AUCUN} deux />
        </Section>
      ) : null}

      <Section etiquette="t-entrees">
        <Titre niveau={2} texte={c.TITRE_ENTREES} id="t-entrees" />
        <Tuiles liste={c.ENTREES} />
        <details className="cr-plus">
          <summary>{c.PLUS}</summary>
          <Tuiles liste={c.ENTREES_PLUS} />
        </details>
      </Section>

      <Section fond="mocha" etiquette="t-final">
        <div className="cr-final">
          <Titre niveau={2} texte={c.FINAL.titre} id="t-final" />
          <p className="cr-appui">{c.FINAL.appui}</p>
          <div className="cr-actions">
            <Link className="p27-btn" href={c.FINAL.contact} prefetch={false}>
              {c.FINAL.bouton}
              <Icone nom="fleche" className="cr-go" />
            </Link>
            <Link className="cr-lien" href={c.FINAL.appel.href} prefetch={false}>
              {c.FINAL.appel.nom}
            </Link>
          </div>
        </div>
      </Section>
    </CadrePage2027>
  );
}
