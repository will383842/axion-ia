// Habille au style B le contenu d'une page déjà posée dans le cadre (ou hors cadre avec `seul`), sans
// changer un mot ni un geste. Éteint : les enfants tels quels, le HTML d'avant.
import type { ReactNode } from "react";

export function CorpsB({
  v10,
  seul = false,
  children,
}: {
  v10: boolean;
  /** Hors du cadre : pose aussi la marque du style B. */
  seul?: boolean;
  children: ReactNode;
}) {
  if (!v10) return <>{children}</>;
  const corps = <div data-page-b="">{children}</div>;
  return seul ? <div data-cadre-v10="">{corps}</div> : corps;
}
