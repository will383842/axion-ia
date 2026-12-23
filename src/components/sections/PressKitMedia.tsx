import type { PRESS_KIT_MEDIA } from "@/content/press";

interface PressKitMediaProps {
  /** Textes du kit média (FR), fournis par le parent serveur. */
  readonly textes: typeof PRESS_KIT_MEDIA;
}

const TITRE = "text-fg-muted text-[11px] font-semibold tracking-[0.18em] uppercase";
const CARTE = "border-border bg-paper rounded-2xl border p-6 sm:p-8";

// Kit média de /presse : titres, biographie longue, citations proposées et textes
// de présentation. HTML serveur seul, aucun JavaScript client.
export function PressKitMedia({ textes }: PressKitMediaProps) {
  return (
    <div className="mt-12 grid gap-6 lg:grid-cols-2 lg:items-start">
      <div className={CARTE}>
        <h3 className={TITRE}>Titres à utiliser</h3>
        <ul className="mt-4 flex flex-wrap gap-2">
          {textes.titres.map((titre) => (
            <li
              key={titre}
              className="border-border text-fg-soft rounded-full border px-3 py-1 text-sm font-medium"
            >
              {titre}
            </li>
          ))}
        </ul>
        <h3 className={`${TITRE} mt-8`}>Biographie longue</h3>
        {textes.biographieLongue.map((paragraphe) => (
          <p key={paragraphe} className="text-fg-soft mt-4 leading-relaxed">
            {paragraphe}
          </p>
        ))}
      </div>

      <div className="flex flex-col gap-6">
        <div className={CARTE}>
          <h3 className={TITRE}>Autres citations proposées</h3>
          {textes.citations.map((citation) => (
            <blockquote key={citation} className="text-fg mt-4 leading-relaxed">
              « {citation} »
            </blockquote>
          ))}
        </div>
        <div className={CARTE}>
          <h3 className={TITRE}>Textes de présentation</h3>
          {textes.presentations.map((presentation) => (
            <div key={presentation.titre} className="mt-4">
              <h4 className="text-fg font-semibold">{presentation.titre}</h4>
              <p className="text-fg-soft mt-2 leading-relaxed">{presentation.texte}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
