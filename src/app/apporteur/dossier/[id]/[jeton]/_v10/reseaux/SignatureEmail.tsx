// « Ma signature d'e-mail » : trois lignes à copier (prénom, mention, lien). Le prénom vient de la personne du
// kit ; sans page, rien d'autre que le prénom et l'accueil d'Axion-IA.com. La mention est celle des fiches
// remises aux clients (`mentionApporteur`, lecture seule) ; sans page l'accord n'est jamais lu : mention neutre.
// SERVEUR, zéro JavaScript client.

import { mentionApporteur } from "@/features/apporteurs-reseau/supports/mention";
import type { PersonneKit } from "@/features/apporteurs-reseau/supports/reseaux";

import { TEXTES_RESEAUX as T } from "../textes-v10/reseaux";

/** Le texte de la signature, ligne par ligne (testé sans rendu). */
export function lignesSignature(
  personne: Pick<PersonneKit, "nom" | "accord" | "sansPage" | "url">,
) {
  return [
    personne.nom,
    personne.sansPage ? "Axion-IA.com" : mentionApporteur(personne.accord),
    personne.url,
  ];
}

export function SignatureEmail({
  personne,
}: {
  readonly personne: PersonneKit;
}): React.JSX.Element {
  return (
    <section aria-labelledby="signature-email" data-signature-email="">
      <h2 id="signature-email" className="text-fg text-[24px] leading-tight font-extrabold">
        {T.signatureTitre}
      </h2>
      <p className="text-fg-soft mt-1 text-[18px] leading-relaxed">{T.signatureAide}</p>
      <textarea
        readOnly
        rows={3}
        aria-label={T.signatureEtiquette}
        defaultValue={lignesSignature(personne).join("\n")}
        className="border-border bg-paper text-fg mt-3 block w-full min-w-0 rounded-xl border p-4 text-[18px] leading-relaxed"
      />
    </section>
  );
}
