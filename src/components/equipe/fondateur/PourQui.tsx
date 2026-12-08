import Link from "next/link";
import { T_CORPS, T_H3, T_PETIT } from "@/components/recrutement/rejoindre/echelle";
import { FONDATEUR_V8 } from "@/content/equipe/fondateur-v8";
import type { ContenuFondateur } from "@/lib/equipe/fondateur/contenu-provisoire";
import { CLASSE_H2, Carte, SectionFondateur } from "./briques";

/** Publics en pastilles ; cas concrets SEULEMENT s'ils sont fournis avec l'accord écrit du client. */
export function PourQui({ cas }: { cas: ContenuFondateur["cas"] }) {
  const b = FONDATEUR_V8.pourQui;
  return (
    <SectionFondateur titreId="t-pour-qui" fond="blanc" bloc="pour-qui">
      <h2 id="t-pour-qui" className={CLASSE_H2}>
        {b.titre}
      </h2>
      <ul className="mt-2.5 flex list-none flex-wrap gap-2 p-0">
        {b.publics.map((p) => (
          <li
            key={p}
            className={`border-border-strong rounded-full border bg-white px-3.5 py-1 ${T_PETIT} font-semibold`}
          >
            {p}
          </li>
        ))}
      </ul>
      {cas && cas.length > 0 ? (
        <div data-bloc="cas" className="mt-4 grid gap-3.5 sm:grid-cols-3">
          {cas.map((c) => (
            <Carte key={c.titre}>
              <h3 className={`font-serif ${T_H3} font-semibold`}>{c.titre}</h3>
              <p className={`text-fg-muted m-0 ${T_CORPS}`}>
                <span className="sr-only">Avant : </span>
                {c.avant} → <strong className="text-fg">{c.apres}</strong>
              </p>
            </Carte>
          ))}
        </div>
      ) : null}
      <p className="mt-3">
        <Link href={b.lien.href} className={`text-pep-fondateur-terracotta ${T_CORPS} font-bold`}>
          {b.lien.libelle}
        </Link>
      </p>
    </SectionFondateur>
  );
}
