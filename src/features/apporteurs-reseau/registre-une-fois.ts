import "server-only";

import * as React from "react";

import { lireEntrepriseParSiren, lireRegistre, type ResultatRegistre } from "./annuaire";

/**
 * Une lecture du registre public par AFFICHAGE de la fiche : la page, la demande de pièces et le
 * bloc « nom et entreprise » s'en servent tous, la réponse est partagée (cache du rendu serveur).
 * Hors rendu (action serveur, test) le cache n'existe pas : chaque appel lit, comme avant.
 */
const lire = (siren: string | null, siret: string | null): Promise<ResultatRegistre> =>
  siret ? lireRegistre(siret) : lireEntrepriseParSiren(siren ?? "");

type Cache = <A extends unknown[], R>(fn: (...a: A) => R) => (...a: A) => R;
const cacheRendu = (React as unknown as { cache?: Cache }).cache;

export const lireRegistreUneFois: typeof lire = cacheRendu ? cacheRendu(lire) : lire;
