// « Où en est-on ? » : l'anneau des sites faits et les cinq tuiles, qui filtrent par l'adresse.

import Link from "next/link";
import { Archive, CircleCheck, Hourglass, Lightbulb, RotateCcw } from "lucide-react";

import { Anneau, Carte } from "@/components/admin/ui/console";
import { cn } from "@/lib/utils";
import { CASES, type CaseSite } from "./filtrer";
import { accorder, motCase } from "./mots";

const ICONE = {
  fait: CircleCheck,
  "en-cours": Hourglass,
  "a-refaire": RotateCcw,
  idee: Lightbulb,
  "mis-de-cote": Archive,
} as const;

function AnneauFaits({ nombres }: { nombres: Record<CaseSite, number> }): React.ReactElement {
  const faits = nombres.fait;
  const commences = faits + nombres["en-cours"] + nombres["a-refaire"];
  const phrase =
    commences === 0
      ? "Aucun site commencé"
      : `${faits} ${accorder(faits, "site fait", "sites faits")} sur ${commences} ${accorder(commences, "commencé", "commencés")}`;
  return (
    <div className="flex items-center gap-4 lg:w-[150px] lg:shrink-0 lg:flex-col lg:text-center">
      <Anneau valeur={faits} max={commences} dit={phrase} taille={112} couleur="var(--cd-vert)">
        <span className="grand text-[30px]">{faits}</span>
      </Anneau>
      <p className="text-[15px] font-semibold">{phrase}</p>
    </div>
  );
}

export function Resume({
  nombres,
  choisie,
  lien,
  anneau,
}: {
  nombres: Record<CaseSite, number>;
  choisie: CaseSite | null;
  /** L'adresse de la liste d'une case ; `null` retire la case. */
  lien: (c: CaseSite | null) => string;
  /** Absent sur la vue filtrée : les tuiles restent seules. */
  anneau: boolean;
}): React.ReactElement {
  const tuiles = (
    <ul className="grid flex-1 grid-cols-2 gap-3 md:grid-cols-5">
      {CASES.map((c) => {
        const Icone = ICONE[c];
        const active = choisie === c;
        return (
          <li key={c} className="grid max-md:last:col-span-2">
            <Link
              href={lien(active ? null : c)}
              {...(active ? { "aria-current": "page" as const } : {})}
              className={cn(
                "carte touche flex min-h-[72px] flex-col items-start gap-1 border-2! p-3",
                active
                  ? "border-[color:var(--cd-brique)]!"
                  : "border-transparent! hover:border-[color:var(--cd-brique)]!",
              )}
            >
              <Icone size={20} aria-hidden="true" className="text-[color:var(--cd-brique-fonce)]" />
              <span className="grand text-[30px]">{nombres[c]}</span>
              <span className="text-[15px] leading-tight font-semibold">
                {motCase(c, nombres[c])}
              </span>
              {/* La ligne est réservée partout : choisir une tuile ne décale rien. */}
              <span className="text-[14px] text-[color:var(--cd-brique-fonce)]">
                {active ? "Affiché" : "\u00a0"}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
  if (!anneau) return tuiles;
  return (
    <section aria-labelledby="bl-resume" className="flex flex-col gap-3">
      <h2 id="bl-resume">Où en est-on ?</h2>
      <Carte comme="div" className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <AnneauFaits nombres={nombres} />
        {tuiles}
      </Carte>
    </section>
  );
}
