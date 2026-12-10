// Lot 2b « Ma page web » : réponses à CLIQUER (types d'entreprises, qualités, façon de travailler).
// Composant SERVEUR, cases natives dans un `fieldset` : tout marche sans JavaScript, au clavier, au doigt.
// Visible seulement quand l'interrupteur `equipe.redaction_choix` est allumé (le parent décide).

import {
  CHOIX_REDACTION,
  IDS_CHOIX_REDACTION,
  choixCoches,
} from "@/lib/equipe/donnees/choix-redaction";

/** Champ caché : dit à l'enregistrement que ces listes étaient affichées (absent = on garde l'ancien choix). */
export const CHAMP_CHOIX_REDACTION_PRESENT = "choix_redaction_present";

export function ChampsChoixRedaction({ reponses }: { reponses: Record<string, string> }) {
  return (
    <section id="groupe-choix" aria-labelledby="titre-choix" className="grid gap-5">
      <input type="hidden" name={CHAMP_CHOIX_REDACTION_PRESENT} value="oui" />
      <div>
        <h2 id="titre-choix" className="font-serif text-[22px] font-medium">
          En quelques clics
        </h2>
        <p className="text-fg-soft mt-1 text-[18px]">
          Facultatif. Cochez ce qui vous ressemble : Axion-IA.com s&apos;en sert pour rédiger votre
          page, puis la vérifie et la publie.
        </p>
      </div>
      {IDS_CHOIX_REDACTION.map((id) => {
        const { titre, choix } = CHOIX_REDACTION[id];
        const coches = choixCoches(id, reponses[id]);
        return (
          <fieldset key={id} className="border-0 p-0">
            <legend className="text-fg-soft text-[18px] font-semibold">{titre}</legend>
            <div className="mt-2 grid gap-1 sm:grid-cols-2">
              {choix.map((c) => (
                <label key={c} className="flex min-h-[48px] items-center gap-3 text-[18px]">
                  <input
                    type="checkbox"
                    name={`q_${id}`}
                    value={c}
                    defaultChecked={coches.includes(c)}
                    className="size-6 shrink-0"
                  />
                  <span>{c}</span>
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
    </section>
  );
}
