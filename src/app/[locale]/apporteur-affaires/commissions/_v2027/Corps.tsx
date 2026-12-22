/**
 * `/fr/apporteur-affaires/commissions` v2027 : la grille reste RÉSERVÉE aux apporteurs (décision de Will du
 * 09/10/2026). Idée visuelle : « la grille sous clé », un registre dont toutes les lignes sont masquées, fermé par
 * un cachet à cadenas. AUCUN chiffre, aucun pourcentage, aucun montant dans le texte (test). Textes : `GRILLE_RESERVEE`.
 * Composant SERVEUR, aucun JavaScript client. CSS : `public/refonte/pages/apporteur-commissions.css`.
 */
import Link from "next/link";

import { Titre } from "@/components/pages-2027/socle/Titre";
import { GRILLE_RESERVEE } from "@/features/apporteurs-reseau/grille-reservee";

import { CoquilleTunnel2027 } from "../../_v2027/Coquille";
import { CheminDeLaCle, RegistreSousCle } from "./visuels";

const CLE = "apporteur-commissions" as const;
/** Le titre du registre, coupé autour de son mot fort (un seul mot d'accent par titre, charte § 7). */
const MOT = "réservée";
const [AVANT = "", APRES = ""] = GRILLE_RESERVEE.titre.split(MOT);
/** Le bouton dessine sa flèche : celle du libellé d'origine est retirée. */
const LIBELLE_LIEN = GRILLE_RESERVEE.lien.replace(/\s*→\s*$/, "");

export function CorpsCommissions2027({ locale }: { locale: string }) {
  return (
    <CoquilleTunnel2027 cle={CLE} sousTitre="Apporteurs d'affaires">
      {/* Bloc B1 adapté (charte § 8 bis) : héros en deux zones, le registre masqué tient lieu d'aplat. */}
      <section className="acm-hero" aria-labelledby="acm-h1">
        <div className="p27-in acm-g">
          <div className="acm-t">
            <p className="acm-kick">Grille de référence</p>
            <Titre
              niveau={1}
              id="acm-h1"
              texte={
                GRILLE_RESERVEE.titre.includes(MOT)
                  ? { avant: AVANT, accent: MOT, apres: APRES }
                  : GRILLE_RESERVEE.titre
              }
            />
            <p className="acm-lead">{GRILLE_RESERVEE.texte}</p>
            <div className="acm-actions">
              <Link className="p27-btn" href={`/${locale}/apporteur-affaires`} prefetch={false}>
                {LIBELLE_LIEN}
              </Link>
            </div>
          </div>
          <RegistreSousCle />
        </div>
      </section>

      {/* Bloc B13 (schéma de parcours) : comment la grille s'ouvre, en trois haltes. */}
      <section className="acm-suite" aria-label="Comment la grille s'ouvre">
        <div className="p27-in">
          <CheminDeLaCle />
        </div>
      </section>
    </CoquilleTunnel2027>
  );
}
