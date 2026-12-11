import type { ReactElement } from "react";

import type { ModeleFiche } from "../modele-fiche";

/**
 * Une page SUR MESURE : la fiche entière (hero, corps, contact, pied) dessinée comme sa maquette de
 * `docs/maquettes-reference/fiches/`. `fp` = fond perdu (mm) de la sortie : 0 en « bureau », 3 en « imprimeur ».
 * La page fait (L + 2·fp) × (H + 2·fp) mm (A4) ou (L5 + 2·fp) × (H5 + 2·fp) (A5), fond compris.
 */
export type PageSurMesure = (p: { m: ModeleFiche; fp: number }) => ReactElement;
