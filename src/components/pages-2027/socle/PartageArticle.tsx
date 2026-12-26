/**
 * Partage de fin d'article (guides, blog 2027) : liens HTML simples (X, LinkedIn, e-mail) et lien LinkedIn de l'auteur,
 * rendus côté serveur, sans JavaScript. Petit, placé en bas de l'article. « Copier le lien » est laissé de côté :
 * l'îlot client de l'ancienne barre embarque une icône et un état, pour un geste que le navigateur offre déjà.
 */
interface PartageArticleProps {
  readonly url: string;
  readonly titre: string;
  readonly auteurNom: string;
  readonly auteurLinkedin: string;
}

/** Largeur tactile : 44 px au moins (la hauteur de 44 px vient de `.p27-partage a`, socle). */
const CIBLE = "min-w-11 justify-center";

export function PartageArticle({ url, titre, auteurNom, auteurLinkedin }: PartageArticleProps) {
  const u = url.trim();
  const t = titre.trim();
  if (u.length === 0 || t.length === 0) return null;
  const eu = encodeURIComponent(u);
  const et = encodeURIComponent(t);
  const rel = "noopener noreferrer nofollow";
  return (
    <aside className="p27-partage" aria-label="Partager cet article">
      <p className="p27-partage-t">Partager cet article</p>
      <ul>
        <li>
          <a
            className={CIBLE}
            href={`https://twitter.com/intent/tweet?url=${eu}&text=${et}`}
            target="_blank"
            rel={rel}
            aria-label="Partager sur X"
          >
            X
          </a>
        </li>
        <li>
          <a
            className={CIBLE}
            href={`https://www.linkedin.com/sharing/share-offsite/?url=${eu}`}
            target="_blank"
            rel={rel}
            aria-label="Partager sur LinkedIn"
          >
            LinkedIn
          </a>
        </li>
        <li>
          <a
            className={CIBLE}
            href={`mailto:?subject=${et}&body=${et}%0A${eu}`}
            aria-label="Partager par e-mail"
          >
            E-mail
          </a>
        </li>
        {auteurLinkedin ? (
          <li>
            <a
              className={CIBLE}
              href={auteurLinkedin}
              target="_blank"
              rel="noopener noreferrer me"
              aria-label={`${auteurNom} sur LinkedIn`}
            >
              {auteurNom} sur LinkedIn
            </a>
          </li>
        ) : null}
      </ul>
    </aside>
  );
}
