import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { buildCollectionPageJsonLd, buildItemListJsonLd } from "@/lib/seo";
import { SITE_URL } from "@/lib/site-url";
import { getKbTypeMeta } from "@/content/knowledge/types";
import { listPublicEntriesForFeed } from "@/server/exporters/knowledge-rss";
import {
  BAROMETRE_PATH,
  CHIFFRES_CLES,
  barometreEstPublic,
} from "@/content/barometre-2027/donnees";
import { Feuille2027, Heros2027, NuitFinale2027, dateLisible } from "../../glossaire/_v2027/commun";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Picto2027, VisuelHeros2027 } from "./icones-2027";
import {
  BREF_RESSOURCES_2027,
  DESCRIPTION_RESSOURCES_2027,
  ENTREES_2027,
  TOUTES_2027,
  chiffresBande,
} from "./contenu-2027";

/** Libellés courts de la maquette pour les types les plus fréquents de la liste. */
const LIBELLE_TYPE: Readonly<Record<string, string>> = {
  glossary_term: "Glossaire",
  faq: "Question",
};

/** Densité de la maquette 29 : six cartes ; les autres publications restent en liens dans un repli. */
const NB_CARTES_RECENTES = 6;

/** Hub des ressources v2027 : corps serveur ; la liste des publications est celle de la base (ISR 1 h). */
export async function CorpsRessources2027() {
  const entries = await listPublicEntriesForFeed("fr");
  const baro = barometreEstPublic();
  const entrees = baro ? ENTREES_2027 : ENTREES_2027.filter((e) => !e.href.includes("barometre"));
  const effectif = /([\d\s\u00a0\u202f]+) entreprises interrogées/
    .exec(CHIFFRES_CLES[0]?.source ?? "")?.[1]
    ?.trim();
  const derniere = entries
    .find((e) => e.publishedAt)
    ?.publishedAt?.toISOString()
    .slice(0, 10);
  return (
    <CadrePage2027 cle="ressources">
      <Feuille2027 />
      <FeuillePage2027 cle="ressources" />
      <JsonLd
        graphe={[
          buildCollectionPageJsonLd({
            locale: "fr",
            path: "/ressources",
            name: "Ressources IA pour décider plus vite",
            description: DESCRIPTION_RESSOURCES_2027,
            ...(derniere ? { dateModified: derniere } : {}),
            speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
          }),
          entries.length > 0
            ? buildItemListJsonLd({
                locale: "fr",
                path: "/ressources",
                name: "Publications d’Axion-IA.com",
                items: entries.map((e, i) => ({
                  url: `${SITE_URL}/fr${e.url}`,
                  name: e.title,
                  position: i + 1,
                })),
              })
            : null,
        ]}
      />
      <Heros2027
        fond="mocha"
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Ressources", href: "/ressources" },
        ]}
        retour={{ nom: "Accueil", href: "" }}
        titre={{ avant: "Ressources IA pour décider ", accent: "plus vite" }}
        bref={<p data-en-bref>{BREF_RESSOURCES_2027}</p>}
        bas={
          <p className="gr-act">
            <a className="p27-btn btn-p gr-btn" href="#entrees">
              Par où commencer <Picto2027 nom="fleche" />
            </a>
            <Link className="gr-lf" href="/fr/ressources/feed.xml" prefetch={false}>
              <Picto2027 nom="rss" /> Suivre les nouveautés (RSS)
            </Link>
          </p>
        }
        droite={<VisuelHeros2027 />}
        maj={null}
      />

      <Section id="entrees" etiquette="t-ent">
        <Titre
          niveau={2}
          texte={{ avant: "Que voulez-vous ", accent: "faire", apres: "\u00a0?" }}
          id="t-ent"
        />
        <ul className="gr-entrees">
          {entrees.map((e) => (
            <li key={e.href}>
              <Link className={e.teinte} href={e.href} prefetch={false}>
                <span className="gr-ic">
                  <Picto2027 nom={e.picto} />
                </span>
                <b>{e.titre}</b>
                <em>{e.appui}</em>
                <span className="gr-nb">
                  {e.n} <small>{e.unite}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {baro ? (
        <Section fond="safran" id="barometre" etiquette="t-baro">
          <Titre
            niveau={2}
            texte={{ avant: "Le Baromètre : l’IA en ", accent: "chiffres" }}
            id="t-baro"
          />
          <ul className="gr-chiffres" tabIndex={0} aria-label="Les chiffres du baromètre">
            {chiffresBande().map((c) => (
              <li key={c.legende}>
                <b>{c.valeur}</b>
                <span>{c.legende}</span>
              </li>
            ))}
          </ul>
          <p className="gr-note">
            Baromètre France Num 2026{effectif ? `, ${effectif} entreprises interrogées` : ""}.
          </p>
          <p className="gr-act gr-act--baro">
            <Link className="p27-btn btn-p gr-btn" href={`/fr${BAROMETRE_PATH}`} prefetch={false}>
              Lire le baromètre <Picto2027 nom="fleche" />
            </Link>
          </p>
        </Section>
      ) : null}

      <Section fond="sable" id="toutes" etiquette="t-tout">
        <Titre niveau={2} texte={{ avant: "Toutes les ", accent: "ressources" }} id="t-tout" />
        <ul className="gr-toutes">
          {TOUTES_2027.map((t) => (
            <li key={t.href}>
              <Link href={t.href} prefetch={false}>
                <span className={`gr-pt ${t.teinte}`}>
                  <Picto2027 nom={t.picto} />
                </span>
                <span>{t.titre}</span>
                {t.nb ? <small>{t.nb}</small> : null}
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="recentes" etiquette="t-rec">
        <Titre niveau={2} texte={{ avant: "Les dernières ", accent: "publications" }} id="t-rec" />
        {entries.length === 0 ? (
          <p>Aucune ressource publiée pour l’instant.</p>
        ) : (
          <ul
            className="gr-flux"
            tabIndex={0}

            aria-label="Les dernières publications"
          >
            {entries.slice(0, NB_CARTES_RECENTES).map((e) => (
              <li key={e.entryId}>
                <span className="gr-meta">
                  <span className="gr-typ">
                    {LIBELLE_TYPE[e.type] ?? getKbTypeMeta(e.type).labelFr}
                  </span>
                  {e.publishedAt ? (
                    <time dateTime={e.publishedAt.toISOString().slice(0, 10)}>
                      {dateLisible(e.publishedAt.toISOString())}
                    </time>
                  ) : null}
                </span>
                <h3>
                  <Link href={`/fr${e.url}`} prefetch={false}>
                    {e.title}
                  </Link>
                </h3>
                {e.excerpt ? <p>{e.excerpt}</p> : null}
              </li>
            ))}
          </ul>
        )}
        {entries.length > NB_CARTES_RECENTES ? (
          <details className="gr-suite">
            <summary>Toutes les publications ({entries.length})</summary>
            <ul className="gr-suite-liste">
              {entries.slice(NB_CARTES_RECENTES).map((e) => (
                <li key={e.entryId}>
                  <Link href={`/fr${e.url}`} prefetch={false}>
                    {e.title}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        <p className="gr-rss">
          <Link className="gr-lf" href="/fr/ressources/feed.json" prefetch={false}>
            <Picto2027 nom="rss" /> Flux JSON
          </Link>
        </p>
        <p className="gr-rss">
          <Link className="gr-lf" href="/fr/journee-ia" prefetch={false}>
            Pour agir : la Journée IA, dans vos locaux
          </Link>
        </p>
      </Section>

      <NuitFinale2027
        depuis="ressources"
        appui="Les ressources expliquent ; la Journée IA agit dans votre entreprise. Un échange, en visio ou par téléphone, gratuit et sans engagement."
      />
    </CadrePage2027>
  );
}
