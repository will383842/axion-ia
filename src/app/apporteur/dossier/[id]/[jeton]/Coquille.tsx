// Coquille du dossier en ligne de l'apporteur : le composant COMMUN (FAC-10) avec les
// textes des apporteurs. Composants SERVEUR : aucun JavaScript envoyé au navigateur, sauf le
// lien « Besoin d'aide ? » (`LienAide`), qui lit l'adresse de la page.

import {
  COCHE,
  Coquille as CoquilleCommune,
  EcranEtat,
  EcranInvalide as EcranInvalideCommun,
  icone,
} from "@/components/dossier-en-ligne/Coquille";

import { espaceV10Actif } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";

import { LiensLegaux } from "./_communs/LiensLegaux";
import { LienAide } from "./LienAide";
import { ADRESSE_CONTACT, TEXTES } from "./textes";

export { COCHE, EcranEtat, icone };

/** Le conseil « favoris » des pages personnelles (décision de Will, 2026-10-09). */
const ASTUCE =
  "Astuce : ajoutez cette page à vos favoris, ou à l'écran d'accueil de votre téléphone, pour retrouver votre espace en un geste.";

export function Coquille({
  titre,
  sansAide = false,
  styleB,
  children,
}: {
  titre?: string;
  /** La page d'aide elle-même ne renvoie pas vers elle-même. */
  sansAide?: boolean;
  /** Nouvel espace (style B) : absent = l'interrupteur général ; les pages d'un pilote le passent. */
  styleB?: boolean;
  children: React.ReactNode;
}) {
  const pied = (
    <>
      {/* Sur toutes les pages PERSONNELLES (avec un titre), jamais sur un écran neutre. */}
      {titre !== undefined && !sansAide ? <LienAide /> : null}
      {/* Les pages légales, sur les mêmes pages : sans fuite du lien personnel. */}
      {titre !== undefined ? <LiensLegaux className="border-border mt-8 border-t pt-4" /> : null}
    </>
  );
  // Côté client (page d'erreur), la variable n'existe pas : l'habillage vient alors de `body[data-espace-v10]`.
  if (styleB ?? espaceV10Actif()) {
    return (
      <CoquilleB {...(titre !== undefined ? { titre } : {})}>
        {children}
        {pied}
      </CoquilleB>
    );
  }
  return (
    <CoquilleCommune
      textes={{ marque: TEXTES.marque, surtitre: TEXTES.surtitre, astuce: ASTUCE }}
      {...(titre !== undefined ? { titre } : {})}
    >
      {children}
      {pied}
    </CoquilleCommune>
  );
}

/**
 * La coquille au style B : mêmes textes que la coquille commune, mot pour mot ; seul le dessin change
 * (`espace-apporteur.css`, sous `[data-page-b]`).
 */
function CoquilleB({ titre, children }: { titre?: string; children: React.ReactNode }) {
  const mots = titre?.split(" ") ?? [];
  const dernier = mots.length > 1 ? mots.pop() : undefined;
  return (
    <div data-cadre-v10="">
      <header data-page-b-tete="">
        <div className="mx-auto w-full max-w-[760px] px-3 pt-3 sm:px-6">
          <div data-fond="encre" className="rounded-3xl p-5">
            <p className="text-[18px] font-bold">
              {TEXTES.marque} · {TEXTES.surtitre}
            </p>
            {titre ? (
              <p className="sb-titre-page mt-2 font-extrabold break-words">
                {mots.join(" ")}
                {dernier ? (
                  <>
                    {" "}
                    <em data-accent="">{dernier}</em>
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
        </div>
      </header>
      <main data-page-b="" className="mx-auto w-full max-w-[760px] px-3 pt-4 pb-16 sm:px-6">
        {children}
        {titre ? (
          <p className="text-fg-soft border-border mt-10 border-t pt-4 text-[18px]">{ASTUCE}</p>
        ) : null}
      </main>
    </div>
  );
}

/** La page NEUTRE : lien faux, révoqué, inconnu, dossier refusé ou résilié. */
export function EcranInvalide() {
  return <EcranInvalideCommun textes={TEXTES} adresseContact={ADRESSE_CONTACT} />;
}
