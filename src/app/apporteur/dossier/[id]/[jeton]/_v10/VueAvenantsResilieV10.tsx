// AC-B11 : contrat terminé, l'apporteur retrouve AUSSI ses avenants acceptés (et le contrat qui en découle),
// pas seulement le contrat d'origine. Serveur ; une panne n'affiche rien de plus.

import { avenantActif } from "@/features/apporteurs-reseau/avenant/depot";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";

import { TEXTES_COMPTE_V10 as T } from "./textes-v10/compte";
import { lireAvenantsV10, type AvenantsCompte } from "./compte/lireAvenantsV10";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

async function lire(dossierId: string, espace: string): Promise<AvenantsCompte["items"]> {
  try {
    const actif = await avenantActif(dossierId);
    const lus = await lireAvenantsV10(dossierId, {
      espace,
      enConsole: false,
      versionActive: actif?.versionCible,
    });
    return lus.items;
  } catch (e) {
    signalerErreurReseau("contrat terminé : avenants illisibles", e);
    return [];
  }
}

export async function VueAvenantsResilieV10({
  dossierId,
  espace,
}: {
  dossierId: string;
  espace: string;
}) {
  const items = await lire(dossierId, espace);
  if (items.length === 0) return null;
  return (
    <ul className="mt-3 grid gap-2" data-avenants-resilie="">
      {items.map(({ id, version, vue, lienContrat }) => (
        <li key={id} className="grid gap-1">
          <p className="text-fg text-[18px] font-bold">{vue.titre}</p>
          {vue.href ? (
            <a href={vue.href} target="_blank" rel="noopener" className={LIEN}>
              {T.avenants.ouvrir(version)}
            </a>
          ) : (
            <p className="text-fg-soft text-[18px]">{T.avenants.indisponible}</p>
          )}
          {lienContrat ? (
            <a href={lienContrat} target="_blank" rel="noopener" className={LIEN}>
              {T.avenants.ouvrirContrat(version)}
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
