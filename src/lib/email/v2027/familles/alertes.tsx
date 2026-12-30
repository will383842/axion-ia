/**
 * Habillage de la famille « alertes » (lot E7 ; maquette `31-emails/maquettes/07-alertes.html`).
 *
 * Alertes INTERNES, destinataire = l'équipe : compactes, une carte de faits quand la charge en porte,
 * le bouton du gabarit (« Ouvrir … » vers la console), puis la raison de la réception. Le châssis tient
 * déjà : ni salutation, ni lien d'opposition, ni réseau (`regles.ts`). Les objets ne changent pas.
 *
 * Le lot ne touche ni le châssis, ni un gabarit : il LIT la charge (`alertes-recap.ts`) et ajoute deux blocs.
 */
import type { ReactElement } from "react";
import { Recapitulatif } from "../blocs";
import { COULEURS, POLICE_TEXTE, TAILLES } from "../jetons";
import type { Habillage } from "../habillage";
import { lignesRecapAlerte, TITRE_RECAP_ALERTE } from "./alertes-recap";

/** Pastille quand le gabarit n'en pose pas (maquette 07). */
export const PASTILLE_ALERTE = "Alerte interne";

/** Phrase des maquettes (décision du plan § 5.2, point 4 : retenue). Absente du code avant ce lot. */
export const PHRASE_RECEPTION_ALERTE =
  "Vous recevez ce message car vous faites partie de l’équipe Axion-IA.com.";

export const HABILLAGE_ALERTES: Habillage = {
  pastille: (c) => c.layout.eyebrow ?? PASTILLE_ALERTE,
  avantCorps: (c): ReactElement | null => {
    const lignes = lignesRecapAlerte(c.nom, c.payload);
    return lignes.length === 0 ? null : (
      <Recapitulatif titre={TITRE_RECAP_ALERTE} lignes={lignes} locale={c.locale} />
    );
  },
  apresAction: (): ReactElement => (
    <p
      className="ax-muted"
      data-bloc="raison-reception"
      style={{
        margin: "22px 0 0 0",
        fontFamily: POLICE_TEXTE,
        fontSize: `${TAILLES.note}px`,
        lineHeight: 1.55,
        color: COULEURS.texteDoux,
      }}
    >
      {PHRASE_RECEPTION_ALERTE}
    </p>
  ),
};
