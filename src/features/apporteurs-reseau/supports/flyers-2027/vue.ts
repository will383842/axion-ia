import "server-only";

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { urlCarte } from "../../carte-code";
import { flyersPrixActifs } from "../interrupteur-flyers-prix";
import { corpsDe, type CorpsFlyer } from "./corps";
import {
  APERCUS_PUBLICS,
  CHAMPS,
  DOSSIER_PRIVE,
  flyersVisibles,
  nomFlyer,
  telephoneFlyer,
  type FaceFlyer,
  type Flyer2027,
  type ModeleFlyer,
} from "./modele";
import { cheminsQr, type RectQr } from "./rendu/qr";

export interface FlyerPourVue extends Flyer2027 {
  readonly recto: string;
  readonly verso: string;
}

export interface DonneesFlyers {
  readonly flyers: readonly FlyerPourVue[];
  /** `null` : pas de téléphone au dossier, donc ni aperçu à son nom ni PDF. */
  readonly personne:
    (ModeleFlyer & { readonly corps: CorpsFlyer; readonly qr: readonly RectQr[] }) | null;
}

/** L'aperçu d'un flyer à prix n'a pas d'adresse publique : il entre dans la page, réglage allumé seulement. */
function apercu(f: Flyer2027, face: FaceFlyer): string {
  const nom = `${f.cle}-${face}.webp`;
  if (!f.montrePrix) return `${APERCUS_PUBLICS}/${nom}`;
  const octets = readFileSync(join(process.cwd(), DOSSIER_PRIVE, nom));
  return `data:image/webp;base64,${octets.toString("base64")}`;
}

/** La vignette d'un flyer (son recto), comme dans « Mes supports ». */
export const miniatureFlyer = (f: Flyer2027): string => apercu(f, "recto");

/** La couverture du dépliant, pour la vignette du kit : privée, entrée dans la page. */
export function couvertureDepliant(): string {
  const octets = readFileSync(join(process.cwd(), DOSSIER_PRIVE, "depliant-couverture.webp"));
  return `data:image/webp;base64,${octets.toString("base64")}`;
}

export function lireFlyersPourVue(
  dossier: { prenom: string; nom: string; telephone: string | null },
  code: string,
): DonneesFlyers {
  const flyers = flyersVisibles(flyersPrixActifs()).map((f) => ({
    ...f,
    recto: apercu(f, "recto"),
    verso: apercu(f, "verso"),
  }));
  const telephone = telephoneFlyer(dossier.telephone);
  if (!telephone) return { flyers, personne: null };
  const modele = { nom: nomFlyer(dossier.prenom, dossier.nom), telephone, urlQr: urlCarte(code) };
  return {
    flyers,
    personne: {
      ...modele,
      corps: corpsDe(modele),
      qr: cheminsQr(modele.urlQr, CHAMPS.qr.cote),
    },
  };
}
