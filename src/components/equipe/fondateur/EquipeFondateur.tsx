import Link from "next/link";
import { T_CHIFFRE, T_CORPS, T_H3, T_PETIT } from "@/components/recrutement/rejoindre/echelle";
import { FONDATEUR_V8 } from "@/content/equipe/fondateur-v8";
import type { ContenuFondateur } from "@/lib/equipe/fondateur/contenu-provisoire";
import { CLASSE_H2, Carte, Icone, SectionFondateur, type NomIcone } from "./briques";

const ICONES: ReadonlyArray<NomIcone> = ["couronne", "groupe", "rouage"];

/**
 * « Notre équipe » : trois rôles, les domaines, puis les effectifs SEULEMENT s'ils ont été
 * fournis (jamais un chiffre inventé ; aucun point ni chiffre pour Williams).
 */
export function EquipeFondateur({ effectifs }: { effectifs: ContenuFondateur["effectifs"] }) {
  const b = FONDATEUR_V8.equipe;
  const chiffres = [
    { valeur: effectifs?.membres, libelle: "membres" },
    { valeur: effectifs?.roles, libelle: "rôles" },
    { valeur: effectifs?.regions, libelle: "régions" },
  ].filter((c): c is { valeur: number; libelle: string } => typeof c.valeur === "number");
  return (
    <SectionFondateur titreId="t-equipe" fond="ivoire" bloc="equipe">
      <h2 id="t-equipe" className={CLASSE_H2}>
        {b.titre}
      </h2>
      <div className="mt-3.5 grid gap-3.5 sm:grid-cols-3">
        {b.cartes.map((c, i) => (
          <Carte key={c.titre}>
            <span className="text-pep-fondateur-terracotta mb-1.5 block">
              <Icone nom={ICONES[i] ?? "groupe"} />
            </span>
            <h3 className={`font-serif ${T_H3} font-semibold`}>{c.titre}</h3>
            <p className={`text-fg-muted m-0 ${T_CORPS}`}>
              {c.href ? (
                <Link href={c.href} className="text-pep-fondateur-terracotta">
                  {c.texte}
                </Link>
              ) : (
                c.texte
              )}
            </p>
          </Carte>
        ))}
      </div>
      <ul
        aria-label="Domaines d’intervention"
        className="mt-2.5 flex list-none flex-wrap gap-2 p-0"
      >
        {b.domaines.map((d) => (
          <li
            key={d.libelle}
            className={`border-border-strong rounded-full border bg-white px-3.5 py-1 ${T_PETIT} font-semibold`}
          >
            {d.href ? (
              <Link href={d.href} className="text-pep-fondateur-terracotta no-underline">
                {d.libelle}
              </Link>
            ) : (
              d.libelle
            )}
          </li>
        ))}
      </ul>
      {chiffres.length > 0 ? (
        <dl data-bloc="effectifs" className="mt-4 flex flex-wrap gap-6">
          {chiffres.map((c) => (
            <div key={c.libelle} className="flex flex-col-reverse">
              <dt className={`text-fg-muted ${T_PETIT}`}>{c.libelle}</dt>
              <dd className={`text-pep-fondateur-terracotta m-0 font-serif ${T_CHIFFRE} font-bold`}>
                {c.valeur}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </SectionFondateur>
  );
}
