// « Présenter un contact » dans la page « Challenge » du nouvel espace. SERVEUR, pour UN apporteur.
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { challengesCooptationActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-cooptation";
import {
  lienPresentation,
  listerContactsPresentes,
} from "@/features/apporteurs-reseau/presentation-lien";
import { capturerException } from "@/lib/observability/sentry-capture";

import { lireGainsPresentation } from "./lecture-gains-presentation";
import { PresenterUnContact } from "./PresenterUnContact";

async function lire(id: string, base: string, hrefReessayer: string) {
  try {
    const [lien, presentes, lus] = await Promise.all([
      lienPresentation(id),
      listerContactsPresentes(id),
      lireGainsPresentation(id),
    ]);
    // Chargé ici seulement : le rendu du PDF ne sert pas quand le réglage est éteint.
    const { fabriquerCartePresentation } =
      await import("@/features/apporteurs-reseau/supports/rendu/carte-presentation");
    const carte = await fabriquerCartePresentation(lien).catch(() => null);
    if (lus === null) return { lien, carte, presentes };
    const offre = lus === "erreur" ? null : lus.offre;
    const hrefReglement = offre ? `${base}/challenge/reglement/${offre.reglementId}` : null;
    return { lien, carte, presentes, gains: { lus, hrefReessayer, hrefReglement } };
  } catch (err) {
    capturerException(err, { tags: { action: "apporteurs", step: "presentation-section" } });
    return { erreur: true as const, hrefReessayer };
  }
}

export async function SectionPresenterUnContact({ id, base }: { id: string; base: string }) {
  if (!challengesCooptationActifs() || !espaceV10Pour(id)) return null;
  const vu = await lire(id, base, `${base}/challenge#presenter-un-contact`);
  return (
    <div className="mt-8">
      <PresenterUnContact {...vu} />
    </div>
  );
}
