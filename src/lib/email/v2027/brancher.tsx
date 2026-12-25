/**
 * Branchement du châssis 2027 sur `renderEmailTemplate` (lot E0).
 *
 * `renderEmailTemplate` appelle `chassisAlternatifPour` UNE fois par rendu. Rendu :
 *   - `undefined` quand le châssis actuel doit servir (interrupteur éteint, aperçu éteint, nom inconnu) :
 *     le HTML et le texte partent alors octet pour octet comme avant ce lot ;
 *   - sinon un composant qui a déjà en main ce que `EmailLayout` ne reçoit pas (nom d'envoi, famille 2027,
 *     charge, objet, données propres au destinataire) et que `_layout.tsx` appelle à la place de lui-même.
 *
 * ⛔ `_layout.tsx` n'importe rien d'ici : le crochet lit un composant INJECTÉ (`chassisAlternatif`). Pas
 * d'import circulaire.
 */
import type { ReactElement } from "react";
import type { DonneesRenduEmail, EmailLayoutProps } from "../templates/_layout";
import { ChassisV2027 } from "./ChassisV2027";
import { chassisPour } from "./choix";
import { famille2027 } from "./familles";
import { HABILLAGES } from "./familles/index";

export function chassisAlternatifPour(
  nom: string,
  contexte: { apercu2027?: boolean },
  rendu: {
    locale: "fr" | "en";
    payload: Record<string, unknown>;
    subject: string;
    donnees: DonneesRenduEmail;
  },
): ((props: EmailLayoutProps) => ReactElement) | undefined {
  if (chassisPour(nom, { apercu: contexte.apercu2027 === true }) !== "v2027") return undefined;
  const famille = famille2027(nom);
  if (famille === null) return undefined;
  const { donnees } = rendu;
  const Branche = (props: EmailLayoutProps): ReactElement => (
    <ChassisV2027
      {...props}
      contexte={{
        nom,
        famille2027: famille,
        objet: rendu.subject,
        payload: rendu.payload,
        donnees,
        habillage: HABILLAGES[famille],
      }}
    />
  );
  Branche.displayName = "ChassisV2027Branche";
  return Branche;
}
