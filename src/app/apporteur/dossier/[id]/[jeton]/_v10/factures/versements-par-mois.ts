// « Factures et relevés » : une carte par mois versé. Module PUR : les dates et les pièces viennent des
// lignes versées de la vue, le total est celui FIGÉ sur le relevé du mois. Rien n'est additionné.
import type { EspaceCommissionsVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import type { ReleveDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";

export interface MoisVerse {
  /** « AAAA-MM », jour de Paris. */
  mois: string;
  /** Jours de virement connus, du plus ancien au plus récent. */
  dates: Date[];
  factures: string[];
  /** Le dernier relevé envoyé pour ce mois, s'il porte un virement. */
  releve: ReleveDeLEspace | null;
}

const jour = (d: Date): string => d.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });

export function versementsParMois(
  vue: Pick<EspaceCommissionsVue, "entreprises" | "horsEntreprise">,
  releves: readonly ReleveDeLEspace[],
): { mois: MoisVerse[]; autresReleves: ReleveDeLEspace[] } {
  const parMois = new Map<string, MoisVerse>();
  const de = (mois: string): MoisVerse => {
    const m = parMois.get(mois) ?? { mois, dates: [], factures: [], releve: null };
    parMois.set(mois, m);
    return m;
  };
  const lignes = [...vue.entreprises.flatMap((e) => e.commissions), ...vue.horsEntreprise];
  for (const c of lignes) {
    if (c.etat !== "versee" || !c.verseeLe) continue;
    const m = de(jour(c.verseeLe).slice(0, 7));
    if (!m.dates.some((d) => jour(d) === jour(c.verseeLe!))) m.dates.push(c.verseeLe);
    if (c.numeroFacture && !m.factures.includes(c.numeroFacture)) m.factures.push(c.numeroFacture);
  }
  // Rectificatifs : le plus haut rang fait foi.
  const retenus = new Map<string, ReleveDeLEspace>();
  for (const r of releves)
    if (r.rang >= (retenus.get(r.periode)?.rang ?? 0)) retenus.set(r.periode, r);
  for (const r of retenus.values()) if ((r.viresTtcCents ?? 0) > 0) de(r.periode).releve = r;
  const places = new Set([...parMois.values()].map((m) => m.releve?.numero));
  for (const m of parMois.values()) m.dates.sort((a, b) => a.getTime() - b.getTime());
  return {
    mois: [...parMois.values()].sort((a, b) => b.mois.localeCompare(a.mois)),
    autresReleves: releves.filter((r) => !places.has(r.numero)),
  };
}
