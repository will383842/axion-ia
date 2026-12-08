import { T_H3, T_PETIT } from "@/components/recrutement/rejoindre/echelle";
import { FOUNDER } from "@/lib/brand";

/** Positions de Williams (3 au plus), affichées seulement si elles ont été fournies. */
export function CeQueJeRefuse({ refus }: { refus: ReadonlyArray<string> }) {
  return (
    <div data-bloc="refus" className="mt-5">
      <h3 className={`mb-2 font-serif ${T_H3} font-semibold`}>
        Ce que {FOUNDER.fullName} refuse de faire
      </h3>
      <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-3">
        {refus.map((r) => (
          <li
            key={r}
            className={`rounded-xl border border-white/20 bg-white/10 px-4 py-3 ${T_PETIT}`}
          >
            {r}
          </li>
        ))}
      </ul>
    </div>
  );
}
