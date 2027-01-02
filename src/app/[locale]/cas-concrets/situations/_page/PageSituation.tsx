/**
 * Page d'une SITUATION du dirigeant. Composant SERVEUR, aucun JavaScript client.
 * Le contenu est affiché TEL QUEL ; seuls les cas PUBLIÉS arrivent ici (`donneesSituation`).
 * Idée visuelle : le tableau de l'exemple posé en papier sur le lieu de travail, la ligne qui décide au feutre ; puis
 * une suite d'étapes numérotées en grand, chacune avec ses cas.
 */
import Link from "next/link";

import { AffichesDeLaPage } from "@/components/affiches/AffichesDeLaPage";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027, FeuillePages2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section, type FondSection } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { sceneDuDecor } from "@/lib/cas-concrets/decors";
import { AUTEUR_CAS } from "@/lib/cas-concrets/enrichi";
import { versCarte } from "@/lib/cas-concrets/liste";
import {
  insecables,
  paragraphes,
  type ChiffreSituation,
  type PartieAffichee,
  type Situation,
} from "@/lib/cas-concrets/situations";
import type { DonneesSituation } from "@/lib/cas-concrets/situations-publication";
import {
  cheminImageSituation,
  cheminSituation,
  jsonLdSituation,
} from "@/lib/cas-concrets/situations-seo";

import { Carte } from "../../_v2027/blocs";
import { SceneDecor } from "../../_v2027/scenes";
import {
  APPEL,
  APPEL_FINAL,
  CLE_FEUILLE_CAS,
  HUB,
  LIBELLES,
  PIED,
  SECTIONS,
  dateLisible,
} from "../../_v2027/textes";
import { CLE_FEUILLE_SITUATION, TITRES, etapeSur } from "./textes";

function Paragraphes({ texte }: { texte: string }) {
  return paragraphes(texte).map((p) => <p key={p}>{p}</p>);
}

/** Le visuel d'ouverture : décor (les mêmes valeurs sont dans le vrai tableau de l'exemple, plus bas). */
function VisuelSituation({
  image,
  decor,
}: {
  image: Situation["image"];
  decor: string | undefined;
}) {
  return (
    <div className="cs-visuel" aria-hidden="true">
      <SceneDecor scene={sceneDuDecor(decor ?? "")} classe="cs-visuel-s" />
      <div className="cs-papier">
        <p className="cs-papier-h">{LIBELLES.fictif}</p>
        {image.lignes.map(([nom, valeur], i) => (
          <p
            key={nom}
            className={i === image.decisive ? "cs-papier-l cs-papier-l--on" : "cs-papier-l"}
          >
            <span>{nom}</span>
            <b>{valeur}</b>
          </p>
        ))}
      </div>
    </div>
  );
}

function Hero({ situation: s, parties }: Pick<DonneesSituation, "situation" | "parties">) {
  return (
    <section className="cc-hero cs-hero" aria-labelledby="hero-heading">
      <div className="p27-in">
        <FilAriane
          items={[
            { nom: "Accueil", href: "/" },
            { nom: HUB.fil, href: "/cas-concrets" },
            { nom: s.titre_question, href: cheminSituation(s.slug) },
          ]}
        />
        <div className="cs-hero-g">
          <div>
            <Titre niveau={1} id="hero-heading" texte={s.titre_question} />
            <p className="cs-reponse" data-en-bref>
              {s.reponse_directe}
            </p>
            <p className="cc-exemple">{s.mention}</p>
            <div className="cc-actions">
              <Link className="p27-btn" href={APPEL.href} prefetch={false}>
                {APPEL.libelle}
              </Link>
            </div>
          </div>
          <VisuelSituation image={s.image} decor={parties[0]?.cas[0]?.cas.decor} />
        </div>
      </div>
    </section>
  );
}

/** Une étape : le numéro en grand, le texte, puis les cartes de ses cas publiés avec leur phrase propre à la page. */
function Etape({
  partie,
  n,
  total,
  fond,
}: {
  partie: PartieAffichee;
  n: number;
  total: number;
  fond: FondSection;
}) {
  return (
    <Section fond={fond} id={`etape-${n}`} etiquette={`cs-t-etape-${n}`}>
      <div className="cs-etape">
        <div className="cs-etape-t">
          <p className="cs-etape-n">
            <span aria-hidden="true">{n}</span>
            {etapeSur(n, total)}
          </p>
          <Titre niveau={2} id={`cs-t-etape-${n}`} texte={partie.intertitre} large />
          <div className="cs-texte">
            <Paragraphes texte={partie.texte} />
          </div>
        </div>
        <ul className="cs-cartes">
          {partie.cas.map(({ cas, phrase }) => (
            <li key={cas.id}>
              <Carte carte={{ ...versCarte(cas), resume: phrase }} />
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}

function Exemple({ s }: { s: Situation }) {
  const t = s.exemple.tableau;
  return (
    <Section fond="peche" id="exemple" etiquette="cs-t-exemple">
      <div className="cs-ex">
        <div>
          <p className="cc-fictif">{LIBELLES.fictif}</p>
          <Titre niveau={2} id="cs-t-exemple" texte={s.exemple.intertitre} large />
          <p className="cc-texte">{s.exemple.entree}</p>
        </div>
        <figure className="cc-demo-img">
          {/* eslint-disable-next-line @next/next/no-img-element -- PNG statique 1 200 × 630, dimensions posées (CLS 0) */}
          <img
            src={cheminImageSituation(s.slug)}
            width={1200}
            height={630}
            alt={s.image.alt}
            loading="lazy"
            decoding="async"
          />
          <figcaption>{s.image.legende}</figcaption>
        </figure>
        <div className="cc-demo-tab cs-ex-tab">
          {/* Mêmes classes que les pages de cas : sur téléphone, une fiche par ligne (`data-col` nomme la colonne) ;
              les rôles ARIA gardent le tableau lisible par un lecteur d'écran. */}
          <table id="cs-tableau" className="cc-tab cs-tab" role="table">
            <caption>{t.titre}</caption>
            <thead role="rowgroup">
              <tr role="row">
                {t.colonnes.map((c) => (
                  <th key={c} scope="col" role="columnheader">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {t.lignes.map((ligne, i) => (
                <tr key={`${i}-${ligne[0]}`} role="row">
                  {ligne.map((v, j) =>
                    j === 0 ? (
                      <th key={j} scope="row" role="rowheader">
                        {v}
                      </th>
                    ) : (
                      <td key={j} role="cell" data-col={t.colonnes[j]}>
                        {v}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="cc-demo-lecture">{s.exemple.lecture}</p>
        </div>
      </div>
    </Section>
  );
}

function Chiffre({ c }: { c: ChiffreSituation }) {
  return (
    <figure className="cs-chiffre" data-chiffre-public>
      <p>{c.phrase}</p>
      <figcaption>
        <span>
          {LIBELLES.source.replace(" ", "\u00a0")} {c.organisme}
        </span>
        <a href={c.url} rel="noopener noreferrer" target="_blank">
          {c.document}
        </a>
        <span>
          {LIBELLES.publieLe} <time dateTime={c.date}>{dateLisible(c.date)}</time> (
          {LIBELLES.consulteLe} {dateLisible(c.consulte_le)})
        </span>
      </figcaption>
    </figure>
  );
}

export function PageSituation({ dates, ...brut }: DonneesSituation) {
  const { situation: s, parties, voisines } = insecables(brut);
  return (
    <div className="p27 cc cs" data-refonte="2027" data-page="cas-concrets">
      <FeuillePages2027 />
      <FeuillePage2027 cle={CLE_FEUILLE_CAS} />
      <FeuillePage2027 cle={CLE_FEUILLE_SITUATION} />
      <JsonLd graphe={jsonLdSituation(brut.situation, brut.parties, dates)} />
      <Hero situation={s} parties={parties} />

      <Section id="situation" etiquette="cs-t-vecu">
        <div className="cs-vecu">
          <p className="cs-def" data-definition>
            {s.definition}
          </p>
          <div>
            <Titre niveau={2} id="cs-t-vecu" texte={TITRES.vecu} />
            <div className="cs-texte">
              <Paragraphes texte={s.intro} />
            </div>
          </div>
        </div>
      </Section>

      <Section fond="mocha" id="signaux" etiquette="cs-t-signaux">
        <Titre niveau={2} id="cs-t-signaux" texte={TITRES.signaux} large />
        <ul className="cs-signaux">
          {s.signaux.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </Section>

      <Section fond="peche" id="etapes" etiquette="cs-t-etapes">
        <Titre niveau={2} id="cs-t-etapes" texte={TITRES.etapes} large />
        <ol className="cs-chemin">
          {parties.map((p, i) => (
            <li key={p.intertitre}>
              <a href={`#etape-${i + 1}`}>
                <span className="cc-num" aria-hidden="true">
                  {i + 1}
                </span>
                {p.intertitre}
              </a>
            </li>
          ))}
        </ol>
      </Section>
      {parties.map((p, i) => (
        <Etape
          key={p.intertitre}
          partie={p}
          n={i + 1}
          total={parties.length}
          fond={i % 2 === 0 ? "ivoire" : "sable"}
        />
      ))}

      <Exemple s={s} />

      <Section fond="safran" id="premier-pas" etiquette="cs-t-pas">
        <div className="cs-pas">
          <Titre niveau={2} id="cs-t-pas" texte={TITRES.premierPas} />
          <div className="cs-pas-p">
            <Paragraphes texte={s.premier_pas} />
          </div>
        </div>
      </Section>

      <Section id="limites" etiquette="cs-t-limites">
        <Titre niveau={2} id="cs-t-limites" texte={TITRES.limites} large />
        <ul className="cs-limites">
          {s.limites.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </Section>

      {s.chiffres_publics.length > 0 ? (
        <Section fond="mocha" id="chiffres" etiquette="cs-t-chiffres">
          <Titre niveau={2} id="cs-t-chiffres" texte={TITRES.chiffres} large />
          <div className="cs-chiffres">
            {s.chiffres_publics.map((c) => (
              <Chiffre key={c.phrase} c={c} />
            ))}
          </div>
        </Section>
      ) : null}

      <AffichesDeLaPage chemin={cheminSituation(brut.situation.slug)} />

      <Section fond="sable" id="questions" etiquette="cs-t-questions">
        <div className="cc-faq">
          <Titre niveau={2} id="cs-t-questions" texte={TITRES.questions} />
          <Faq
            id="faq"
            jsonLd={false}
            premiereOuverte
            questions={s.questions.map((q) => ({ q: q.question, r: q.reponse }))}
          />
        </div>
      </Section>

      <Section
        id="situations-voisines"
        {...(voisines.length > 0 ? { etiquette: "cs-t-voisines" } : {})}
      >
        {voisines.length > 0 ? (
          <>
            <Titre niveau={2} id="cs-t-voisines" texte={TITRES.voisines} large />
            <ul className="cs-voisines">
              {voisines.map((v) => (
                <li key={v.slug}>
                  <Link href={`/fr${cheminSituation(v.slug)}`} prefetch={false}>
                    {v.titre_question}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <p className="cc-suite">
          <Link className="cc-lien" href={PIED.tous.href} prefetch={false}>
            {PIED.tous.libelle}
          </Link>
        </p>
      </Section>

      <div className="cc-pied cs-signature">
        <div className="p27-in">
          <p className="cc-signature" data-auteur>
            <Link href={AUTEUR_CAS.href} prefetch={false}>
              {AUTEUR_CAS.ligne}
            </Link>
          </p>
          <p>
            {PIED.maj} <time dateTime={dates.modification}>{dateLisible(dates.modification)}</time>
          </p>
        </div>
      </div>

      <Section fond="brique" id="echange" etiquette="cs-t-appel">
        <div className="cs-appel">
          <Titre niveau={2} id="cs-t-appel" texte={SECTIONS.appel} large />
          <p className="cc-texte">{APPEL_FINAL.texte}</p>
          <Link className="p27-btn cc-btn-clair" href={APPEL.href} prefetch={false}>
            {APPEL.libelle}
          </Link>
        </div>
      </Section>
    </div>
  );
}
