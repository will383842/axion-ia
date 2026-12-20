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
import { Feuille2027, Heros2027 } from "../../glossaire/_v2027/commun";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FinalRessources2027 } from "./final-2027";
import { Picto2027, VisuelHeros2027 } from "./icones-2027";
import {
  BREF_RESSOURCES_2027,
  DESCRIPTION_RESSOURCES_2027,
  ENTREES_2027,
  TOUTES_2027,
  chiffresBande,
} from "./contenu-2027";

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
        titre={{ avant: "Ressources IA pour ", accent: "décider plus vite" }}
        bref={<p data-en-bref>{BREF_RESSOURCES_2027}</p>}
        bas={
          <p className="gr-act">
            <a className="p27-btn" href="#entrees">
              Par où commencer <Picto2027 nom="fleche" />
            </a>
            <Link className="gr-lien rs-lien-rss" href="/fr/ressources/feed.xml" prefetch={false}>
              <Picto2027 nom="rss" /> Suivre les nouveautés (RSS)
            </Link>
          </p>
        }
        droite={<VisuelHeros2027 />}
        maj={null}
      />

      <Section id="entrees" etiquette="t-ent">
        <Titre niveau={2} texte={{ avant: "Que voulez-vous ", accent: "faire" }} id="t-ent" large />
        <ul className="gr-grille gr-grille--3">
          {entrees.map((e) => (
            <li key={e.href}>
              <Link className={`gr-carte rs-entree ${e.teinte}`} href={e.href} prefetch={false}>
                <span className="rs-picto">
                  <Picto2027 nom={e.picto} />
                </span>
                <b>{e.titre}</b>
                <small>{e.appui}</small>
                <span className="gr-n">{e.n}</span>
                <small className="rs-unite">{e.unite}</small>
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
            large
          />
          <ul className="gr-chiffres">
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
          <p className="gr-act">
            <Link className="p27-btn" href={`/fr${BAROMETRE_PATH}`} prefetch={false}>
              Lire le baromètre <Picto2027 nom="fleche" />
            </Link>
          </p>
        </Section>
      ) : null}

      <Section fond="sable" id="toutes" etiquette="t-tout">
        <Titre niveau={2} texte={{ avant: "Toutes les ", accent: "ressources" }} id="t-tout" />
        <ul className="gr-grille gr-grille--3">
          {TOUTES_2027.map((t) => (
            <li key={t.href}>
              <Link className={`gr-carte rs-porte ${t.teinte}`} href={t.href} prefetch={false}>
                <span className="rs-picto">
                  <Picto2027 nom={t.picto} />
                </span>
                <b>{t.titre}</b>
                {t.nb ? <small>{t.nb}</small> : null}
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="recentes" etiquette="t-rec">
        <Titre
          niveau={2}
          texte={{ avant: "Les dernières ", accent: "publications" }}
          id="t-rec"
          large
        />
        {entries.length === 0 ? (
          <p>Aucune ressource publiée pour l’instant.</p>
        ) : (
          <ul className="gr-grille gr-flux">
            {entries.map((e) => (
              <li key={e.entryId}>
                <div className="gr-carte">
                  <span className="gr-meta">
                    <span>{getKbTypeMeta(e.type).labelFr}</span>
                    {e.publishedAt ? (
                      <time dateTime={e.publishedAt.toISOString()}>
                        {e.publishedAt.toISOString().slice(0, 10)}
                      </time>
                    ) : null}
                  </span>
                  <h3>
                    <Link href={`/fr${e.url}`} prefetch={false}>
                      {e.title}
                    </Link>
                  </h3>
                  {e.excerpt ? <p>{e.excerpt}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="gr-act">
          <Link className="gr-lien rs-lien-rss" href="/fr/ressources/feed.json" prefetch={false}>
            <Picto2027 nom="rss" /> Flux JSON
          </Link>
          <Link className="gr-lien" href="/fr/journee-ia" prefetch={false}>
            Pour agir : la Journée IA, dans vos locaux
          </Link>
        </p>
      </Section>

      <FinalRessources2027
        titre={{
          avant: "Du temps rendu à vos équipes, ",
          accent: "chez vous",
          apres: " ? Parlons-en.",
        }}
        appui="Les ressources expliquent ; la Journée IA agit chez vous."
        depuis="ressources"
      />
    </CadrePage2027>
  );
}
