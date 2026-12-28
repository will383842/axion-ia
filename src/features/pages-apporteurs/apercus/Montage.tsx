/**
 * Le montage du haut de page : pur décor, sans légende, textes en barres. La miniature est celle des services : celle
 * de La Journée IA porte un gain « par an » et un délai (décision D2).
 */
import { ApercuCarte } from "./ApercuCarte";
import { ApercuEspace } from "./ApercuEspace";

export function Montage() {
  return (
    <div className="aa-montage" aria-hidden="true">
      <ApercuEspace compact />
      {/* eslint-disable-next-line @next/next/no-img-element -- pages sans module client : une image simple, déjà légère */}
      <img
        className="aa-montage-fiche"
        src="/images/apporteurs/supports/miniatures/services.webp"
        alt=""
        width={600}
        height={849}
        loading="eager"
        decoding="async"
      />
      <ApercuCarte compact />
    </div>
  );
}
