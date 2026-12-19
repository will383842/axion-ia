import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  GLOSSARY_CATEGORY_LABELS,
  GLOSSARY_UPDATED_ISO,
  getGlossaryTermBySlug,
  type GlossaryCategory,
} from "@/content/glossary-extension";
import { AppelFinal2027, FeuillesGlossaire2027, Heros2027, dateLisible } from "./commun";
import { PICTO_FAMILLE, Picto2027, VisuelAZ } from "./Pictos";
import { RechercheMots } from "./RechercheMots";
import {
  MOTS_POUR_COMMENCER,
  NB_TERMES,
  POUR_ALLER_PLUS_LOIN,
  TEINTES_FAMILLES,
  groupesDeFamilles,
} from "./contenu-2027";
import { jsonLdHub2027 } from "./jsonld-2027";

/** Hub du glossaire v2027 : corps serveur, aucun JavaScript client. Les 105 définitions restent dans le HTML. */
export function CorpsGlossaire2027() {
  const groupes = groupesDeFamilles();
  const demarrer = MOTS_POUR_COMMENCER.map((s) => getGlossaryTermBySlug(s)).filter(
    (t): t is NonNullable<typeof t> => Boolean(t),
  );
  const libelleFamille = (c: GlossaryCategory) => GLOSSARY_CATEGORY_LABELS[c];
  const nbMots = (c: GlossaryCategory) => groupes.find((g) => g.cat === c)?.termes.length ?? 0;
  return (
    <CadrePage2027 cle="glossaire">
      <FeuillesGlossaire2027 />
      <JsonLd graphe={jsonLdHub2027()} />
      <Heros2027
        fond="brique"
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Glossaire", href: "/glossaire" },
        ]}
        retour={{ nom: "Accueil", href: "" }}
        titre={{ avant: "Glossaire de l’IA en ", accent: "entreprise" }}
        brefAttrs={{ "data-aeo": "glossary-intro" }}
        apresTitre={
          <>
            <RechercheMots />
            <p className="gr-pastille">
              <b>{NB_TERMES}</b> mots, <b>{groupes.length}</b> familles
            </p>
          </>
        }
        bref={
          <p data-en-bref>
            {`Comprendre les mots, c’est décider plus vite et piloter vos projets d’IA sans dépendre de personne. Axion-IA.com explique ${NB_TERMES} termes, de l’agent IA à l’AI Act : une définition claire, un exemple concret, les limites à connaître.`}
          </p>
        }
        droite={<VisuelAZ />}
        maj={
          <>
            Mis à jour le{" "}
            <time dateTime={GLOSSARY_UPDATED_ISO}>{dateLisible(GLOSSARY_UPDATED_ISO)}</time>
          </>
        }
      />

      <Section id="familles" etiquette="t-fam">
        <Titre niveau={2} texte={{ avant: "Choisissez une ", accent: "famille" }} id="t-fam" />
        <ul className="gr-grille gr-grille--3">
          {groupes.map((g) => (
            <li key={g.cat}>
              <a className={`gr-carte ${TEINTES_FAMILLES[g.cat]}`} href={`#famille-${g.cat}`}>
                <span className="gr-n" aria-hidden="true">
                  {g.termes.length}
                </span>
                <span className="gr-ic">
                  <Picto2027 nom={PICTO_FAMILLE[g.cat]} />
                </span>
                <span>
                  <b>{g.libelle}</b>
                  <small>
                    <span>{g.termes.length} mots</span>
                    <Picto2027 nom="fleche" />
                  </small>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </Section>

      <Section fond="mocha" id="demarrer" etiquette="t-dep">
        <Titre niveau={2} texte={{ avant: "Six mots pour ", accent: "commencer" }} id="t-dep" />
        <ul className="gr-grille gr-grille--3">
          {demarrer.map((t) => (
            <li key={t.slug}>
              <div className="gr-carte">
                <h3>{t.term}</h3>
                <p>{t.definition}</p>
                <Link
                  href={`/fr/glossaire/${t.slug}`}
                  prefetch={false}
                  aria-label={`Lire la définition : ${t.term}`}
                >
                  Lire la définition
                  <Picto2027 nom="fleche" />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="lire" etiquette="t-lire">
        <Titre niveau={2} texte="Comment lire ce glossaire" id="t-lire" />
        <p>
          Chaque mot a sa propre page : une définition claire, un exemple concret et les limites à
          connaître. Cette page sert de sommaire, avec l’idée générale de chaque mot en une ligne.
        </p>
        <p>
          {`Vous découvrez l’IA ? Commencez par les six mots ci-dessus, puis ouvrez la famille « ${libelleFamille("foundational")} » (${nbMots("foundational")} mots). Vous préparez un projet ? Les familles « ${libelleFamille("usages")} » (${nbMots("usages")} mots) et « ${libelleFamille("security")} » (${nbMots("security")} mots) répondent aux questions que se posent les dirigeants avant de décider. Un terme vous échappe en réunion ? Tapez-le dans la recherche en haut de page.`}
        </p>
      </Section>

      <Section fond="sable" id="mots" etiquette="t-mots">
        <Titre
          niveau={2}
          texte={{ avant: `Les ${NB_TERMES} mots, famille par `, accent: "famille" }}
          id="t-mots"
          large
        />
        <div className="gr-idx">
          {groupes.map((g) => (
            <details key={g.cat} className="gr-fam" id={`famille-${g.cat}`} open>
              <summary>
                <span className={`gr-pt ${TEINTES_FAMILLES[g.cat]}`}>
                  <Picto2027 nom={PICTO_FAMILLE[g.cat]} />
                </span>
                <h3>{g.libelle}</h3>
                <span className="gr-k">{g.termes.length}</span>
              </summary>
              <dl>
                {g.termes.map((t) => (
                  <div key={t.slug} id={t.slug}>
                    <dt>
                      <Link href={`/fr/glossaire/${t.slug}`} prefetch={false}>
                        {t.term}
                      </Link>
                    </dt>
                    <dd>{t.definition}</dd>
                  </div>
                ))}
              </dl>
            </details>
          ))}
        </div>
      </Section>

      <Section id="suite" etiquette="t-suite">
        <Titre niveau={2} texte={{ avant: "Pour aller ", accent: "plus loin" }} id="t-suite" />
        <ul className="gr-grille">
          {POUR_ALLER_PLUS_LOIN.map((l) => (
            <li key={l.href}>
              <Link className="gr-carte gr-lien-carte" href={l.href} prefetch={false}>
                <span>
                  <b>{l.titre}</b>
                  <small>{l.appui}</small>
                </span>
                <Picto2027 nom="fleche" />
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <AppelFinal2027
        titre={{
          avant: "Du temps rendu à vos équipes, ",
          accent: "chez vous",
          apres: " ? Parlons-en.",
        }}
        depuis="glossaire"
      />
    </CadrePage2027>
  );
}
