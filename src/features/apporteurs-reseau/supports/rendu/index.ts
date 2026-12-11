import { PAGE as s02 } from "./s02-services";
import { PAGE as s04 } from "./s04-loi-ia";
import { PAGE as s05 } from "./s05-formation";
import { PAGE as s06 } from "./s06-audit";
import { PAGE as s07 } from "./s07-mise-en-place";
import { PAGE as s08 } from "./s08-dirigeants";
import { PAGE as s09 } from "./s09-sites-web";
import { PAGE as s10 } from "./s10-prochaine-etape";
import { PAGE as s17 } from "./s17-paiement";
import type { PageSurMesure } from "./types";

/** Les fiches dessinées sur mesure d'après leur maquette, par clé du catalogue. Absente : gabarit générique. */
export const PAGES_SUR_MESURE: Readonly<Record<string, PageSurMesure | undefined>> = {
  services: s02,
  "loi-ia": s04,
  formation: s05,
  audit: s06,
  "mise-en-place": s07,
  dirigeants: s08,
  "sites-web": s09,
  "prochaine-etape": s10,
  paiement: s17,
};
