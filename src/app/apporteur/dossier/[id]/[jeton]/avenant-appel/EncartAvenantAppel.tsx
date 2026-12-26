// L'encart de l'avenant « option d'appel » dans l'espace (accueil et page des demandes).
//
// Interrupteur `equipe.avenant_appel` éteint, aucune proposition, proposition refusée ou retirée, lecture en
// panne : RIEN n'est rendu (la page s'affiche sans l'encart, jamais une erreur). Proposition en attente : un
// encart court, un seul bouton vers `/avenant-appel`. Avenant accepté : un lien discret « Relire mon accord ».
// Composant SERVEUR, zéro JavaScript client. Aucune donnée d'apporteur n'est écrite dans les journaux.

import { lireAvenantPage } from "@/features/apporteurs-reseau/avenant-page/depot";
import { avenantAppelActif } from "@/features/apporteurs-reseau/avenant-page/proposition-appel";
import { VERSION_AVENANT_APPEL } from "@/features/apporteurs-reseau/avenant-page/texte-option-appel";

export type EtatEncartAvenantAppel = "attend" | "accepte" | null;

export const TEXTES_ENCART_AVENANT_APPEL = {
  titre: "Une nouvelle proposition vous attend",
  ligne: "Elle est facultative : sans réponse de votre part, rien ne change pour vous.",
  bouton: "Lire et répondre",
  relire: "Relire mon accord",
} as const;

/** Lecture tolérante : toute panne vaut « rien à afficher ». */
export async function lireEtatEncartAvenantAppel(
  apporteurId: string,
): Promise<EtatEncartAvenantAppel> {
  try {
    if (!(await avenantAppelActif())) return null;
    const ligne = await lireAvenantPage(apporteurId, VERSION_AVENANT_APPEL);
    if (ligne?.statut === "propose") return "attend";
    if (ligne?.statut === "accepte") return "accepte";
    return null;
  } catch {
    return null;
  }
}

export function EncartAvenantAppel({
  etat,
  base,
  corps18 = false,
}: {
  etat: EtatEncartAvenantAppel;
  base: string;
  /** Nouvel espace : texte en 18 px au minimum. L'espace actuel ne la passe pas. */
  corps18?: boolean;
}) {
  if (etat === null) return null;
  const corps = corps18 ? "text-[18px]" : "text-[16px]";
  const href = `${base}/avenant-appel`;
  if (etat === "accepte") {
    return (
      <p className={`mt-4 ${corps}`} data-encart-avenant-appel="accepte">
        <a
          href={href}
          className="text-terracotta-deep inline-flex min-h-[44px] items-center underline underline-offset-4"
        >
          {TEXTES_ENCART_AVENANT_APPEL.relire}
        </a>
      </p>
    );
  }
  return (
    <section
      aria-labelledby="encart-avenant-appel"
      data-encart-avenant-appel="attend"
      className="bg-paper border-border mt-4 min-w-0 rounded-2xl border p-4"
    >
      <h2 id="encart-avenant-appel" className="text-[19px] font-bold break-words">
        {TEXTES_ENCART_AVENANT_APPEL.titre}
      </h2>
      <p className={`text-fg-soft mt-1 ${corps} leading-relaxed`}>
        {TEXTES_ENCART_AVENANT_APPEL.ligne}
      </p>
      <a
        href={href}
        className={`bg-terracotta text-paper focus-visible:outline-terracotta mt-3 inline-flex min-h-[48px] items-center rounded-full px-6 ${corps} font-bold focus-visible:outline-2 focus-visible:outline-offset-2`}
      >
        {TEXTES_ENCART_AVENANT_APPEL.bouton}
      </a>
    </section>
  );
}
