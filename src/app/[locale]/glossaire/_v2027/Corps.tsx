import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { GLOSSARY_UPDATED_ISO, getGlossaryTermBySlug } from "@/content/glossary-extension";
import { AppelFinal2027, Feuille2027, Heros2027, dateLisible } from "./commun";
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
  return (
    <CadrePage2027 cle="glossaire">
      <Feuille2027 />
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
        bref={
          <p data-en-bref>
            {`Axion-IA.com explique en mots simples le vocabulaire de l’IA en entreprise : ${NB_TERMES} termes, de l’agent IA à l’AI Act. Chaque fiche donne une définition claire, un exemple concret et les limites à connaître, sans jargon.`}
          </p>
        }
        bas={
          <>
            <p className="gr-act">
              <a className="p27-btn gr-btn-clair" href="#mots">
                Voir les mots
              </a>
            </p>
            <p className="gr-pastille">
              <b>{NB_TERMES}</b> mots, <b>{groupes.length}</b> familles
            </p>
          </>
        }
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
                <b>{g.libelle}</b>
                <small>{g.termes.length} mots</small>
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
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section fond="sable" id="mots" etiquette="t-mots">
        <Titre niveau={2} texte={{ avant: "Tous les ", accent: "mots" }} id="t-mots" />
        {groupes.map((g, i) => (
          <details key={g.cat} className="gr-fam" id={`famille-${g.cat}`} open={i === 0}>
            <summary>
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
      </Section>

      <Section id="suite" etiquette="t-suite">
        <Titre niveau={2} texte={{ avant: "Pour aller ", accent: "plus loin" }} id="t-suite" />
        <ul className="gr-grille">
          {POUR_ALLER_PLUS_LOIN.map((l) => (
            <li key={l.href}>
              <Link className="gr-carte" href={l.href} prefetch={false}>
                <b>{l.titre}</b>
                <small>{l.appui}</small>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <AppelFinal2027 titre={{ avant: "Parlons de ", accent: "votre projet" }} depuis="glossaire" />
    </CadrePage2027>
  );
}
