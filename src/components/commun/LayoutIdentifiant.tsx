/**
 * Contrôle de forme des identifiants de fiche (Y22, défaut M1).
 *
 * Un identifiant mal formé envoyé à une colonne UUID fait lever la base : la fiche affichait
 * « Une erreur est survenue » (ou un 500) au lieu de « introuvable ». Ce cadre, posé par un
 * `layout.tsx` au niveau du segment `[id]`, arrête la demande AVANT que la page ne lise la base.
 *
 * À ne poser que sur un segment dont l'identifiant est un UUID : certaines tables ont un `cuid`.
 */

import { notFound } from "next/navigation";

import { aFormeUuid } from "@/lib/is-uuid";

/** Noms des paramètres de route qui portent un identifiant UUID. */
const PARAMETRES = ["id", "projetId", "rencontreId"] as const;

export default async function LayoutIdentifiant({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<Record<string, string>>;
}): Promise<React.ReactElement> {
  const valeurs = await params;
  for (const nom of PARAMETRES) {
    const valeur = valeurs[nom];
    if (valeur !== undefined && !aFormeUuid(valeur)) notFound();
  }
  return <>{children}</>;
}
