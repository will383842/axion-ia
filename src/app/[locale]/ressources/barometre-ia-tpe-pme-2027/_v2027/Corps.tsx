import type { CSSProperties } from "react";
import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { buildBarometreJsonLd } from "@/content/barometre-2027/jsonld";
import { payantImpact2027 } from "@/content/contenu-2027/glossaire-ressources";
import {
  AUTRES_ECARTS,
  BAROMETRE_DATE_CONSULTATION,
  BAROMETRE_DATE_MODIFICATION,
  BAROMETRE_DATE_PUBLICATION,
  BAROMETRE_DESCRIPTION,
  BAROMETRE_PATH,
  BAROMETRE_REPONSE,
  BAROMETRE_TITRE,
  CHIFFRES_CLES,
  ELEMENTS_FRANCAIS,
  ENSEIGNEMENTS,
  EUROSTAT,
  EVOLUTION,
  FREINS_LIMITE,
  FREINS_UE27,
  LECTURE_EUROPE,
  LIMITES,
  METHODOLOGIE,
  PAR_SECTEUR,
  PAR_TAILLE,
  SOURCES,
  USAGES,
  VOCABULAIRE,
  type Tableau,
} from "@/content/barometre-2027/donnees";
import { SITE_URL, buildWebPageJsonLd } from "@/lib/seo";
import { FinalRessources2027 } from "../../_v2027/final-2027";
import {
  ECARTS_2027,
  INTRO_AVANCE_2027,
  LIBELLES_CLES_2027,
  LIEN_SOURCE_2027,
  TITRE_EUROPE_2027,
  VOISINS_2027,
} from "./contenu-2027";
import { Feuille2027, Heros2027, dateLisible } from "../../../glossaire/_v2027/commun";

/** Premier nombre d'une cellule (« 18,16 % » → 18.16), ou null. Sert aux barres, jamais à un calcul affiché. */
function nombre(cellule: string | undefined): number | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*%/.exec(cellule ?? "");
  return m?.[1] ? Number(m[1].replace(",", ".")) : null;
}

/** « 46 % (page) / 47 % (rapport) » → la valeur en tête et, à part, la précision qui la suit. */
function valeurEtPrecision(cellule: string): { valeur: string; precision: string } {
  const m = /^\s*(\d+(?:[.,]\d+)?\s*%)\s*(.*)$/.exec(cellule);
  return m?.[1] ? { valeur: m[1], precision: m[2] ?? "" } : { valeur: cellule, precision: "" };
}

/**
 * Tableau accessible (caption, scope) dont les cellules de pourcentage portent leur barre (décorative : la valeur
 * reste écrite). `series` : toutes les colonnes sont des séries comparables, une teinte par colonne ; sinon seule la
 * dernière colonne porte la barre. Au téléphone la feuille empile chaque ligne (`data-l` rappelle l'en-tête de la
 * colonne) : les rôles ARIA sont écrits pour que le tableau reste un tableau quand son affichage change.
 */
function TableauDonnees({ t, series = false }: { t: Tableau; series?: boolean }) {
  const nbCol = t.entetes.length;
  const aBarre = (i: number) => (series ? i > 0 : i === nbCol - 1);
  const max = Math.max(
    ...t.lignes.flatMap((l) => l.map((c, i) => (aBarre(i) ? (nombre(c) ?? 0) : 0))),
    1,
  );
  // Échelle arrondie à la dizaine au-dessus : la plus longue barre ne touche pas la valeur écrite à droite.
  const echelle = Math.ceil((max * 1.1) / 10) * 10;
  return (
    <div className="gr-tab">
      <table className={nbCol > 2 ? "gr-bar gr-bar--multi" : "gr-bar"} role="table">
        <caption>{t.titre}</caption>
        <thead role="rowgroup">
          <tr role="row">
            {t.entetes.map((h) => (
              <th key={h} scope="col" role="columnheader">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {t.lignes.map((ligne) => (
            <tr key={ligne[0]} role="row">
              {ligne.map((cellule, i) => {
                if (i === 0) {
                  return (
                    <th key={cellule} scope="row" role="rowheader">
                      {cellule}
                    </th>
                  );
                }
                const etiquette = nbCol > 2 ? { "data-l": t.entetes[i] } : {};
                const n = nombre(cellule);
                if (!aBarre(i) || n === null) {
                  return (
                    <td key={`${ligne[0]}-${i}`} role="cell" className="gr-t" {...etiquette}>
                      {cellule}
                    </td>
                  );
                }
                const { valeur, precision } = valeurEtPrecision(cellule);
                return (
                  <td key={`${ligne[0]}-${i}`} role="cell" {...etiquette}>
                    <span className={`gr-c gr-c--${series ? nbCol - i : 1}`}>
                      <i style={{ "--w": `${(n / echelle) * 100}%` } as CSSProperties} />
                      <b>
                        {valeur}
                        {precision ? <small> {precision}</small> : null}
                      </b>
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="gr-src">{t.source}</p>
    </div>
  );
}

/** Baromètre v2027 : corps serveur, chiffres lus dans `donnees.ts` (aucun nombre tapé), sources et limites visibles. */
export function CorpsBarometre2027() {
  const jsonLd = buildBarometreJsonLd("fr");
  const pageJsonLd = buildWebPageJsonLd({
    locale: "fr",
    path: BAROMETRE_PATH,
    name: BAROMETRE_TITRE,
    description: BAROMETRE_DESCRIPTION,
    datePublished: BAROMETRE_DATE_PUBLICATION,
    dateModified: BAROMETRE_DATE_MODIFICATION,
    mainEntity: { "@id": `${SITE_URL}/fr${BAROMETRE_PATH}#dataset` },
    speakable: { selectors: ["#hero-heading", "[data-en-bref]"] },
  });
  const premier = CHIFFRES_CLES[0];
  const deb = EVOLUTION.lignes[0];
  const an0 = EVOLUTION.entetes[1];
  const an1 = EVOLUTION.entetes[EVOLUTION.entetes.length - 1];
  const v0 = deb?.[1];
  const v1 = deb?.[deb.length - 1];
  const n0 = nombre(v0) ?? 0;
  const n1 = nombre(v1) ?? 1;
  const pub = BAROMETRE_DATE_PUBLICATION;
  return (
    <CadrePage2027 cle="barometre">
      <Feuille2027 />
      <FeuillePage2027 cle="ressources" />
      <JsonLd graphe={[pageJsonLd, jsonLd.article, jsonLd.dataset]} />
      <Heros2027
        fond="safran"
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Ressources", href: "/ressources" },
          { nom: "Baromètre IA", href: "/ressources/barometre-ia-tpe-pme-2027" },
        ]}
        retour={{ nom: "Ressources", href: "/ressources" }}
        titre={{ avant: "Baromètre : l’IA dans les ", accent: "TPE et PME", apres: " françaises" }}
        brefAttrs={{ "data-aeo": "tldr" }}
        bref={<p data-en-bref>{BAROMETRE_REPONSE}</p>}
        maj={
          <>
            Publié le <time dateTime={pub}>{dateLisible(pub)}</time> · données consultées le{" "}
            {BAROMETRE_DATE_CONSULTATION}
          </>
        }
        droite={
          <>
            <p className="gr-geant">
              <b>{premier?.valeur}</b>
              <span>des TPE et PME françaises utilisent l’IA en {an1}</span>
            </p>
            <div className="gr-vs" role="img" aria-label={`${v0} en ${an0}, ${v1} en ${an1}`}>
              <div>
                <span>{an0}</span>
                <i style={{ "--w": `${(n0 / n1) * 100}%` } as CSSProperties}>{v0}</i>
              </div>
              <div>
                <span>{an1}</span>
                <i style={{ "--w": "100%" } as CSSProperties}>{v1}</i>
              </div>
            </div>
          </>
        }
      />

      <Section id="chiffres-cles" etiquette="t-cles">
        <Titre niveau={2} texte={{ avant: "Les 5 chiffres ", accent: "clés" }} id="t-cles" />
        <ol className="gr-cles" role="list">
          {CHIFFRES_CLES.map((c, i) => (
            <li key={c.valeur}>
              {/* Insécable devant « % » : le nombre et son signe ne se séparent pas en fin de ligne. */}
              <b>{c.valeur.replace(/ %/g, "\u00a0%")}</b>
              {LIBELLES_CLES_2027[i] ? (
                <span className="rs-valeur-label">{LIBELLES_CLES_2027[i]}</span>
              ) : null}
              <p className="gr-long">{c.phrase}</p>
              <details className="gr-det" open>
                <summary>Source</summary>
                <div className="gr-corps">
                  <small>{c.source}.</small>
                </div>
              </details>
            </li>
          ))}
        </ol>
        <details className="gr-det" open>
          <summary>Repères : TPE, PME, périmètres</summary>
          <div className="gr-corps">
            <p>{VOCABULAIRE}</p>
          </div>
        </details>
      </Section>

      <Section fond="sable" id="adoption" etiquette="t-adop">
        <Titre
          niveau={2}
          texte={{ avant: "L’adoption selon la taille et le ", accent: "secteur" }}
          id="t-adop"
          large
        />
        <TableauDonnees t={EVOLUTION} series />
        <TableauDonnees t={PAR_TAILLE} />
        <TableauDonnees t={PAR_SECTEUR} />
        <Titre
          niveau={3}
          texte="Autres écarts relevés par le Baromètre France Num 2026 (rapport p. 54)"
        />
        <ul className="gr-ecarts" tabIndex={0} aria-label="Autres écarts relevés">
          {AUTRES_ECARTS.map((e, i) => {
            const [valeur, contre] = (ECARTS_2027[i]?.valeur ?? "").split(" contre ");
            return (
              <li key={e}>
                {ECARTS_2027[i] ? (
                  <>
                    <b className="rs-grand-nombre">
                      {valeur}
                      {contre ? <small> contre {contre}</small> : null}
                    </b>
                    <span className="rs-valeur-label">{ECARTS_2027[i]?.libelle}</span>
                  </>
                ) : null}
                <p className="gr-long">{e}</p>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section id="usages" etiquette="t-usg">
        <Titre
          niveau={2}
          texte={{ avant: "Les usages les plus ", accent: "fréquents" }}
          id="t-usg"
        />
        <TableauDonnees t={USAGES} />
        <details className="gr-det">
          <summary>Payant ou gratuit, impact ressenti</summary>
          <div className="gr-corps">
            {payantImpact2027().map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        </details>
      </Section>

      <Section fond="sable" id="freins" etiquette="t-frn">
        <Titre niveau={2} texte={{ avant: "Les freins ", accent: "déclarés" }} id="t-frn" />
        <p className="gr-limites">{FREINS_LIMITE}</p>
        <details className="gr-det">
          <summary>Voir le tableau des freins (Eurostat, UE27)</summary>
          <div className="gr-corps">
            <TableauDonnees t={FREINS_UE27} />
          </div>
        </details>
        <Titre niveau={3} texte="Éléments français voisins (Baromètre France Num 2026)" />
        <p className="gr-note">Ils ne sont pas des freins à l’IA au sens strict.</p>
        <ul className="gr-ecarts gr-ecarts--4" tabIndex={0} aria-label="Éléments français voisins">
          {ELEMENTS_FRANCAIS.map((e, i) => (
            <li key={e}>
              {VOISINS_2027[i] ? (
                <>
                  <b className="rs-grand-nombre">{VOISINS_2027[i]?.valeur}</b>
                  <span className="rs-valeur-label">{VOISINS_2027[i]?.libelle}</span>
                </>
              ) : null}
              <p className="gr-long">{e}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="europe" etiquette="t-eur">
        <Titre niveau={2} texte={{ avant: "France et ", accent: "Europe" }} id="t-eur" />
        <details className="gr-det">
          <summary>Voir le tableau France et UE27 (Eurostat)</summary>
          <div className="gr-corps">
            <TableauDonnees t={EUROSTAT} series />
          </div>
        </details>
        <p className="gr-limites">
          <b>{TITRE_EUROPE_2027}</b>
        </p>
        <p className="gr-limites">{LECTURE_EUROPE}</p>
      </Section>

      <Section fond="mocha" id="enseignements" etiquette="t-ens">
        <Titre
          niveau={2}
          texte={{ avant: "Ce que cela change pour votre ", accent: "avance" }}
          id="t-ens"
          large
        />
        <p className="gr-note">{INTRO_AVANCE_2027}</p>
        <ol className="gr-ens" role="list" tabIndex={0} aria-label="Les enseignements">
          {ENSEIGNEMENTS.map((e) => (
            <li key={e.titre}>
              <h3>{e.titre}</h3>
              <p>{e.texte}</p>
            </li>
          ))}
        </ol>
        <p className="rs-plus">
          Pour aller plus loin :{" "}
          <Link href="/fr/glossaire/ia-generative" prefetch={false}>
            IA générative
          </Link>
          ,{" "}
          <Link href="/fr/glossaire/maitrise-ia-article-4" prefetch={false}>
            maîtrise de l’IA (article 4)
          </Link>
          ,{" "}
          <Link href="/fr/faq" prefetch={false}>
            questions fréquentes
          </Link>
          ,{" "}
          <Link href="/fr/journee-ia" prefetch={false}>
            La Journée IA
          </Link>
          .
        </p>
      </Section>

      <Section id="methodologie" etiquette="t-met">
        <Titre niveau={2} texte={{ avant: "La ", accent: "méthode" }} id="t-met" />
        <details className="gr-det">
          <summary>Comment les chiffres ont été réunis</summary>
          <div className="gr-corps">
            <ul className="gr-liste-p">
              {METHODOLOGIE.map((m) => (
                <li key={m.slice(0, 40)}>{m}</li>
              ))}
            </ul>
          </div>
        </details>
      </Section>

      <Section fond="sable" id="sources" etiquette="t-src">
        <Titre niveau={2} texte={{ avant: "Sources et ", accent: "limites" }} id="t-src" />
        <div className="gr-tab">
          <table className="gr-srcs" role="table">
            <caption className="gr-sr">Sources du baromètre</caption>
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">
                  Source
                </th>
                <th scope="col" role="columnheader">
                  Précisions
                </th>
                <th scope="col" role="columnheader">
                  Lien
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {SOURCES.map((s) => (
                <tr key={s.id} role="row">
                  <th scope="row" role="rowheader">
                    {s.nom}
                  </th>
                  <td role="cell">{s.detail}</td>
                  <td role="cell">
                    <a href={s.url} rel="noopener noreferrer" target="_blank">
                      Consulter : {LIEN_SOURCE_2027[s.id] ?? s.nom}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="gr-limites">{LIMITES}</p>
      </Section>

      <FinalRessources2027
        titre={{
          avant: "Du temps rendu à vos équipes, ",
          accent: "dans votre entreprise",
          apres: " ?",
        }}
        depuis="barometre"
      />
    </CadrePage2027>
  );
}
