// Onglet « Équipe SEO » : liste « Valider la correction » (P-gsc-11). Composant serveur, sans
// JavaScript client. `null` = interrupteur éteint : rien n'est affiché.
import type { VueValiderCorrection } from "@/server/seo-pilotage/ecran/valider-correction";

export function ValiderCorrection({ vue }: { readonly vue: VueValiderCorrection | null }) {
  if (vue === null) return null;
  return (
    <section aria-labelledby="eq-valider" className="space-y-2">
      <h2 id="eq-valider" className="text-base font-semibold">
        Valider la correction (Search Console)
      </h2>
      {vue.etat === "indisponible" ? (
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          La liste : <strong>indisponible</strong> pour l&apos;instant. Ce n&apos;est pas une liste
          vide.
        </p>
      ) : vue.motifs.length === 0 ? (
        <p className="admin-meta-block">
          Aucun motif en nette baisse après une correction enregistrée.
        </p>
      ) : (
        <ul className="text-sm">
          {vue.motifs.map((m) => (
            <li key={m.motif}>
              <a
                className="inline-flex min-h-[44px] items-center underline"
                href={m.lien}
                target="_blank"
                rel="noreferrer"
              >
                Cliquez Valider la correction pour : {m.libelle} (nouvel onglet)
              </a>{" "}
              ({m.avant} → {m.apres} adresses, −{m.baissePct} %)
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
