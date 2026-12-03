import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { dateLisible } from "@/lib/date-lisible";
import type { GabaritPage } from "@/lib/blog/photos-repli";

interface HerosArticleProps {
  readonly gabarit: GabaritPage;
  readonly categorie: string;
  readonly titre: { readonly lead: string; readonly em?: string | undefined };
  readonly chapo: string | null;
  readonly auteur: string;
  readonly auteurHref: string;
  readonly publieLe: string | null;
  readonly misAJourLe: string | null;
  readonly tempsLecture: string | null;
  readonly pageUrl: string;
  readonly titreArticle: string;
  /** Texte de la pastille « type » (défaut : celui du gabarit, dans `commun`). */
  readonly surtitreType?: string;
  /**
   * Signe du gabarit (décor `aria-hidden`). Absent : celui de `commun` pour les gabarits à
   * signe fixe (sans chiffre), aucun pour l'actualité ni pour les gabarits dont le chiffre
   * se lit dans le contenu (analyse, guide, sélection : le gabarit le passe, ou `null`).
   * `null` : aucun signe.
   */
  readonly signe?: { readonly grand: string; readonly legende: string } | null;
  /** Date du jour en évidence (actualités) : remplace « Publié le » de la méta. */
  readonly dateUne?: { readonly jour: string; readonly iso: string; readonly lisible: string };
  /** Pastille de source d'origine (actualités), déjà construite et traduite. */
  readonly pastilleSource?: ReactNode;
  /** Date de publication déjà formatée (défaut : `publieLe` mis en forme). */
  readonly publieLisible?: string;
  /** Date de mise à jour déjà formatée (défaut : la valeur brute de `misAJourLe`). */
  readonly misAJourLisible?: string;
}

/**
 * `header.heros.sur-terracotta` (socle, section 07) : le grand titre de l'article, sur
 * l'aplat terracotta de la charte. N'est PAS l'en-tête du site (celui-ci vient du layout,
 * `Header`) : ni `<main>` ni `header[data-tone]` ici. Composant serveur, zéro JS.
 * Pied : partage en liens natifs à gauche, signe du gabarit (décor `aria-hidden`) à droite.
 */
/** Gabarits dont le signe porte un chiffre : jamais écrit en dur, toujours tiré du contenu. */
const SIGNE_SANS_DEFAUT: ReadonlyArray<GabaritPage> = [
  "actualite",
  "analyse",
  "guide",
  "selection",
];

export function HerosArticle({
  gabarit,
  categorie,
  titre,
  chapo,
  auteur,
  auteurHref,
  publieLe,
  misAJourLe,
  tempsLecture,
  pageUrl,
  titreArticle,
  surtitreType,
  signe,
  dateUne,
  pastilleSource,
  publieLisible,
  misAJourLisible,
}: HerosArticleProps) {
  const c = useTranslations("articleGabarits.commun");
  const modifie = misAJourLe && misAJourLe !== publieLe ? misAJourLe : null;
  const signeAffiche =
    signe !== undefined
      ? signe
      : SIGNE_SANS_DEFAUT.includes(gabarit)
        ? null
        : { grand: c(`signe.${gabarit}.grand`), legende: c(`signe.${gabarit}.legende`) };
  // Pas de prop `locale` ici : la langue de la page se lit dans son URL.
  const langue = pageUrl.includes("/en/") ? "en" : "fr";
  const url = encodeURIComponent(pageUrl);
  const partages = [
    {
      id: "linkedin",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
      label: c("partagerSur", { reseau: "LinkedIn" }),
    },
    {
      id: "x",
      href: `https://twitter.com/intent/tweet?url=${url}`,
      label: c("partagerSur", { reseau: "X" }),
    },
    {
      id: "mail",
      href: `mailto:?subject=${encodeURIComponent(titreArticle)}&body=${url}`,
      label: c("partagerMail"),
    },
  ];
  return (
    <header className="heros sur-terracotta">
      {dateUne ? (
        <p className="date-une">
          <span className="date-une__jour" aria-hidden="true">
            {dateUne.jour}
          </span>
          <time dateTime={dateUne.iso}>
            {c("publieLe")} {dateUne.lisible}
          </time>
        </p>
      ) : null}
      <ul className="surtitre" aria-label={c("typeEtCategorie")}>
        <li className="pastille pastille--pleine">{surtitreType ?? c(`surtitre.${gabarit}`)}</li>
        <li className="pastille pastille--contour">{categorie}</li>
        {pastilleSource}
      </ul>
      <h1>
        {titre.lead}
        {titre.em ? (
          <>
            {" "}
            <em>{titre.em}</em>
          </>
        ) : null}
      </h1>
      {chapo ? <p className="chapo">{chapo}</p> : null}
      <ul className="meta">
        <li>
          <span className="avatar" aria-hidden="true">
            {auteur.slice(0, 1).toUpperCase()}
          </span>
          <span>
            {c("par")}{" "}
            <Link href={auteurHref as never} rel="author">
              {auteur}
            </Link>
          </span>
        </li>
        {dateUne || !publieLe ? null : (
          <li>
            <time dateTime={publieLe}>
              {c("publieLe")} {publieLisible ?? dateLisible(publieLe, langue)}
            </time>
          </li>
        )}
        {modifie ? (
          <li data-aeo="freshness">
            <time dateTime={modifie}>
              {c("misAJourLe")} {misAJourLisible ?? dateLisible(modifie, langue)}
            </time>
          </li>
        ) : null}
        {tempsLecture ? <li className="meta__lecture">{tempsLecture}</li> : null}
      </ul>
      <div className="heros__pied">
        <ul className="partage-icones" aria-label={c("partager")}>
          {partages.map((p) => (
            <li key={p.id}>
              <a href={p.href} aria-label={p.label} rel="noopener noreferrer">
                <span aria-hidden="true">{p.id === "mail" ? "@" : p.id === "x" ? "X" : "in"}</span>
              </a>
            </li>
          ))}
        </ul>
        {signeAffiche ? (
          <div className={`heros__signe signe--${gabarit}`} aria-hidden="true">
            <span className="signe__grand">{signeAffiche.grand}</span>
            <span className="signe__legende">{signeAffiche.legende}</span>
          </div>
        ) : null}
      </div>
    </header>
  );
}
