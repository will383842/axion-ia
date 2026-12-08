import Link from "next/link";
import { T_CORPS, T_H3, T_PETIT } from "@/components/recrutement/rejoindre/echelle";
import { FONDATEUR_V8 } from "@/content/equipe/fondateur-v8";
import {
  CLASSE_H2,
  Carte,
  EtiquetteExemple,
  Icone,
  SectionFondateur,
  type NomIcone,
} from "./briques";

const ICONES: ReadonlyArray<NomIcone> = ["liste", "puce", "horloge"];

/** L'offre d'abord : ce que nous prenons en charge, et un schéma avant / après marqué « exemple ». */
export function CeQueFaitAxion() {
  const b = FONDATEUR_V8.ceQueNousFaisons;
  return (
    <SectionFondateur titreId="t-axion" fond="ivoire" bloc="ce-que-nous-faisons">
      <h2 id="t-axion" className={CLASSE_H2}>
        {b.titre}
      </h2>
      <p data-answer className="max-w-[68ch]">
        {b.reponse}
      </p>
      <div className="mt-3.5 grid gap-3.5 sm:grid-cols-3">
        {b.cartes.map((t, i) => (
          <Carte key={t}>
            <span className="text-pep-fondateur-terracotta mb-1.5 block">
              <Icone nom={ICONES[i] ?? "liste"} />
            </span>
            <h3 className={`font-serif ${T_H3} font-semibold`}>{t}</h3>
          </Carte>
        ))}
      </div>
      <ul
        aria-label="Avant, après (exemple)"
        className="mt-3.5 grid max-w-[34rem] list-none gap-2 p-0"
      >
        {b.avantApres.map((l) => (
          <li
            key={l.avant}
            className={`grid grid-cols-[1fr_24px_1fr] items-center gap-2 ${T_PETIT}`}
          >
            <span className="border-border rounded-md border bg-white px-3 py-1.5">{l.avant}</span>
            <span className="text-pep-fondateur-terracotta">
              <Icone nom="fleche" className="size-[22px]" />
            </span>
            <span className="border-pep-fondateur-terracotta rounded-md border bg-white px-3 py-1.5 font-bold">
              {l.apres}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2.5">
        <EtiquetteExemple />{" "}
        <Link href={b.lien.href} className={`text-pep-fondateur-terracotta ${T_CORPS} font-bold`}>
          {b.lien.libelle}
        </Link>
      </p>
    </SectionFondateur>
  );
}
