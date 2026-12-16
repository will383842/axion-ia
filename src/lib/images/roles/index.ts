import type { Role } from "../regles";

import type { Gabarit } from "./commun";
import { article } from "./article";
import { citation } from "./citation";
import { collaborateur } from "./collaborateur";
import { donnees } from "./donnees";
import { evenement } from "./evenement";
import { fondateur } from "./fondateur";
import { hubEquipe } from "./hub-equipe";
import { marque } from "./marque";
import { offre } from "./offre";
import { rejoindre } from "./rejoindre";
import { service } from "./service";
import { ville } from "./ville";

/** Un gabarit par rôle. */
export const GABARITS: { [R in Role]: Gabarit<R> } = {
  marque,
  service,
  article,
  citation,
  donnees,
  ville,
  evenement,
  offre,
  fondateur,
  collaborateur,
  "hub-equipe": hubEquipe,
  rejoindre,
};
