/**
 * La peau du nouveau dessin : charge la feuille de style et pose la classe `.console-dessin`.
 * À poser par chaque layout hors `/apporteurs` qui passe au nouveau dessin (candidats, annonces…),
 * SEULEMENT quand `consoleDessinActif()` est vrai.
 */
import "../console-dessin.css";

export function PeauConsole({
  className,
  children,
}: {
  /** Classes de la peau actuelle, gardées. */
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className={className ? `${className} console-dessin` : "console-dessin"}>{children}</div>
  );
}
