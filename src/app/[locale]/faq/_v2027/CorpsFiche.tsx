/**
 * Une fiche de la FAQ v2027 (`/fr/faq/<id>`) : la question est le H1, la réponse courte d'abord, puis la suite,
 * les points clés, les chiffres, les étapes, les nuances, les questions liées. Composant SERVEUR, aucun JavaScript
 * client. Texte lu du corpus 2027 seulement (jamais la base) : une fiche absente du corpus garde l'ancienne page.
 */
import Link from "next/link";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { BarreAppel } from "./BarreAppel";
import { PointsDefilement } from "./PointsDefilement";
import { AppelFinal, DateMaj, Feuille, Fleche, MentionIA, adresse } from "./commun";
import { DATE_MAJ_ISO, DATE_MAJ_LISIBLE, TEINTE_THEME } from "./contenu-2027";
import {
  decouperReponse,
  questionParId,
  questionsDuTheme,
  themeParSlug,
  type QuestionFaq2027,
} from "./donnees-2027";
import { ICONE_THEME, Pic } from "./icones";
import { descriptionFiche } from "./meta-2027";
import { jsonLdFiche } from "./jsonld-2027";

export function CorpsFiche2027({ id }: { id: string }) {
  const q = questionParId(id);
  if (!q) return null;
  const theme = themeParSlug(q.cat);
  const { court, suite } = decouperReponse(q.reponse);
  const liees = q.liees
    .map((l) => questionParId(l))
    .filter((x): x is QuestionFaq2027 => x !== undefined)
    .slice(0, 3);
  const dansTheme = questionsDuTheme(q.cat);
  const rang = dansTheme.findIndex((x) => x.id === q.id);
  const suivante = dansTheme.length > 1 ? dansTheme[(rang + 1) % dansTheme.length] : undefined;
  const precedente =
    dansTheme.length > 1 ? dansTheme[(rang - 1 + dansTheme.length) % dansTheme.length] : undefined;
  const teinte = TEINTE_THEME[q.cat] ?? "sable";
  // Hors de l'attribut `className` : le tri des classes de Prettier y retire l'espace de « " ff-seul" » (22/12/2026).
  const classeColonnes = suite.length > 0 && q.points.length > 0 ? "fq-2c" : "fq-2c ff-seul";

  return (
    <CadrePage2027 cle="faq-fiche">
      <Feuille />
      <FeuillePage2027 cle="faq-fiche" />
      <JsonLd graphe={jsonLdFiche(q, descriptionFiche(q))} />

      <section className="fq-hero fq-hero--fiche ff-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: "FAQ", href: "/faq" },
              { nom: theme?.label ?? "Thème", href: `/faq/par-thematique/${q.cat}` },
              { nom: q.q, href: `/faq/${q.id}` },
            ]}
          />
          <div className="ff-g">
            <div className="ff-t">
              <p>
                <Link
                  className={`fq-cap fq-t-${teinte}`}
                  href={adresse(`/faq/par-thematique/${q.cat}`)}
                  prefetch={false}
                >
                  <Pic nom={ICONE_THEME[q.cat] ?? "help"} className="fq-cap-i" />
                  {theme?.label}
                </Link>
              </p>
              <Titre niveau={1} texte={q.q} id="hero-heading" />
            </div>
            {/* La réponse courte est le visuel du premier écran : une bulle, signée, citable (norme N10). */}
            <div className="ff-v">
              <div className="ff-bulle">
                <span className="ff-qui">
                  <Pic nom="check" />
                  Réponse d’Axion-IA.com
                </span>
                <p className="fq-lead" data-en-bref data-faq-q>
                  <span data-faq-a>{court}</span>
                </p>
              </div>
            </div>
            <div className="ff-act">
              <BoutonAppel depuis={`faq-${q.cat}-fiche-heros`} />
              {suite.length > 0 || q.points.length > 0 ? (
                <a className="ff-suite" href="#reponse">
                  {suite.length > 0 ? "La suite de la réponse" : "Ce qu’il faut retenir"}{" "}
                  <span aria-hidden="true">↓</span>
                </a>
              ) : null}
            </div>
            <div className="ff-date">
              <DateMaj iso={DATE_MAJ_ISO} lisible={DATE_MAJ_LISIBLE} />
            </div>
          </div>
        </div>
      </section>

      <Section id="reponse" etiquette="titre-reponse">
        <div className={classeColonnes}>
          {suite.length > 0 ? (
            <div>
              <Titre
                niveau={2}
                texte={{ avant: "La réponse ", accent: "en détail" }}
                id="titre-reponse"
              />
              <div className="fq-corps ff-corps">
                {suite.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
              <MentionIA repliable />
            </div>
          ) : null}
          {q.points.length > 0 ? (
            <aside
              className="fq-kp"
              aria-labelledby={suite.length > 0 ? "titre-points" : "titre-reponse"}
            >
              <h2 id={suite.length > 0 ? "titre-points" : "titre-reponse"}>À retenir</h2>
              <ul className="fq-mcar" tabIndex={0} aria-label="À retenir">
                {q.points.map((p) => (
                  <li key={p}>
                    <Pic nom="check" className="fq-ok" />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
              <PointsDefilement n={q.points.length} />
            </aside>
          ) : null}
          {/* Ni suite ni points : la section garde un titre, visé par son `aria-labelledby`. */}
          {suite.length === 0 && q.points.length === 0 ? (
            <Titre
              niveau={2}
              texte={{ avant: "À propos de cette ", accent: "réponse" }}
              id="titre-reponse"
            />
          ) : null}
          {suite.length === 0 ? <MentionIA repliable /> : null}
        </div>
      </Section>

      {q.chiffres.length > 0 ? (
        <Section fond="safran" id="chiffres" etiquette="titre-chiffres">
          <h2 id="titre-chiffres" className="fq-sr">
            Les chiffres à retenir
          </h2>
          <dl
            className="fq-fait fq-mcar"
            tabIndex={0}

            aria-label="Les chiffres à retenir"
          >
            {q.chiffres.map((c) => (
              <div key={c.valeur + c.legende}>
                <dt>{c.legende}</dt>
                <dd>{c.valeur}</dd>
              </div>
            ))}
          </dl>
          <PointsDefilement n={q.chiffres.length} />
        </Section>
      ) : null}

      {q.etapes.length > 0 ? (
        <Section id="deroule" etiquette="titre-etapes">
          <Titre
            niveau={2}
            texte={{ avant: "Comment ça se ", accent: "passe" }}
            id="titre-etapes"
          />
          <ol className="fq-chem fq-mcar" tabIndex={0} aria-label="Les étapes">
            {q.etapes.map((e) => (
              <li key={e.titre}>
                <details className="fq-repli fq-cd">
                  <summary>
                    <h3>{e.titre}</h3>
                  </summary>
                  <p>{e.detail}</p>
                </details>
              </li>
            ))}
          </ol>
          <PointsDefilement n={q.etapes.length} />
        </Section>
      ) : null}

      {q.nuances.length > 0 ? (
        <Section fond="mocha" id="nuances" etiquette="titre-nuances">
          <Titre niveau={2} texte={{ avant: "Ne pas ", accent: "confondre" }} id="titre-nuances" />
          <ul className="fq-nu fq-mcar" tabIndex={0} aria-label="Ne pas confondre">
            {q.nuances.map((n) => (
              <li key={n.titre}>
                <details className="fq-repli fq-cd">
                  <summary>
                    <h3>{n.titre}</h3>
                  </summary>
                  <p>{n.detail}</p>
                </details>
              </li>
            ))}
          </ul>
          <PointsDefilement n={q.nuances.length} />
        </Section>
      ) : null}

      <Section fond="sable" id="liees" etiquette="titre-liees">
        <Titre niveau={2} texte={{ avant: "Pour aller ", accent: "plus loin" }} id="titre-liees" />
        <ul className="fq-lies">
          {liees.map((l) => (
            <li key={l.id}>
              <Link href={adresse(`/faq/${l.id}`)} prefetch={false}>
                <span>{l.q}</span>
                <Fleche />
              </Link>
            </li>
          ))}
        </ul>
        {precedente && suivante ? (
          <div className="fq-ps">
            <Link href={adresse(`/faq/${precedente.id}`)} prefetch={false} rel="prev">
              ← Question précédente
            </Link>
            <Link href={adresse(`/faq/${suivante.id}`)} prefetch={false} rel="next">
              Question suivante →
            </Link>
          </div>
        ) : null}
      </Section>

      <AppelFinal depuis={`faq-${q.cat}-fiche`} />
      <BarreAppel depuis="faq-pouce" />
    </CadrePage2027>
  );
}
