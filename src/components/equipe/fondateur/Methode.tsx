import Link from "next/link";
import { T_CHIFFRE } from "@/components/recrutement/rejoindre/echelle";
import { FONDATEUR_V8 } from "@/content/equipe/fondateur-v8";
import { CLASSE_H2, SectionFondateur } from "./briques";

/** « Chiffrer, Essayer, Trancher » en liste ordonnée numérotée (sur nuit). */
export function Methode() {
  const b = FONDATEUR_V8.methode;
  return (
    <SectionFondateur titreId="t-methode" fond="nuit" bloc="methode">
      <h2 id="t-methode" className={CLASSE_H2}>
        {b.titre}
      </h2>
      <ol className="mt-3.5 grid list-none gap-3.5 p-0 sm:grid-cols-3">
        {b.etapes.map((e, i) => (
          <li
            key={e}
            className="flex items-center gap-3 rounded-xl border border-white/20 bg-white/10 px-4 py-3 font-bold"
          >
            <span
              aria-hidden="true"
              className={`text-pep-fondateur-or font-serif ${T_CHIFFRE} leading-none`}
            >
              {i + 1}
            </span>
            {e}
          </li>
        ))}
      </ol>
      <p className="mt-3">
        {b.phrase}{" "}
        <Link href={b.lien.href} className="text-pep-fondateur-or">
          {b.lien.libelle}
        </Link>
      </p>
    </SectionFondateur>
  );
}
