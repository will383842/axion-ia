interface Props {
  photographerName: string | null | undefined;
  photographerUrl: string | null | undefined;
  className?: string;
}

/**
 * Attribution photographe Unsplash — CGU §6 : citation obligatoire sur toute
 * page commerciale utilisant une photo via l'API Unsplash.
 * Format imposé : "Photo de [Nom] sur Unsplash" avec liens UTM trackés.
 */
export function UnsplashCredit({ photographerName, photographerUrl, className }: Props) {
  if (!photographerName) return null;

  // L'URL stockée porte déjà ses UTM (provider Unsplash) : ne les ajouter que si absents (audit P9).
  const photographerHref = photographerUrl
    ? photographerUrl.includes("utm_source=")
      ? photographerUrl
      : `${photographerUrl}${photographerUrl.includes("?") ? "&" : "?"}utm_source=axion-ia&utm_medium=referral`
    : `https://unsplash.com/?utm_source=axion-ia&utm_medium=referral`;

  return (
    <p
      className={`text-fg-muted mt-1.5 text-xs ${className ?? ""}`}
      aria-label={`Crédit photo : ${photographerName} sur Unsplash`}
    >
      Photo :{" "}
      <a
        href={photographerHref}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="hover:text-fg underline underline-offset-2 transition-colors"
      >
        {photographerName}
      </a>{" "}
      sur{" "}
      <a
        href="https://unsplash.com/?utm_source=axion-ia&utm_medium=referral"
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="hover:text-fg underline underline-offset-2 transition-colors"
      >
        Unsplash
      </a>
    </p>
  );
}

/**
 * Crédit en TEXTE SIMPLE, sans lien : pour une carte déjà cliquable (un lien dans un lien est
 * invalide). Même formulation que `UnsplashCredit` : « Photo : Nom sur Unsplash ». Les liens du
 * crédit complet sont portés par la page de l'article (en-tête et corps).
 */
export function UnsplashCreditTexte({
  photographerName,
  className,
}: {
  photographerName: string | null | undefined;
  className?: string;
}) {
  const nom = (photographerName ?? "").trim();
  if (!nom) return null;
  return <p className={className}>Photo : {nom} sur Unsplash</p>;
}
