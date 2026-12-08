import Link from "next/link";
import { T_CORPS, T_H3 } from "@/components/recrutement/rejoindre/echelle";
import { FONDATEUR_V8 } from "@/content/equipe/fondateur-v8";
import { CLASSE_H2, Carte, Icone, SectionFondateur, type NomIcone } from "./briques";

const ICONES: ReadonlyArray<NomIcone> = ["diplome", "soleil"];

/**
 * Formations et Journée IA, après l'offre (aplat terracotta). Garantie de la Journée IA : ABSENTE
 * tant que Williams n'a pas tranché (question Q4 du plan) ; si elle revient, elle s'importe mot
 * pour mot de `journee-ia-commun.ts`, jamais retapée.
 */
export function Offre() {
  const b = FONDATEUR_V8.offre;
  return (
    <SectionFondateur titreId="t-offre" fond="terracotta" bloc="offre">
      <h2 id="t-offre" className={CLASSE_H2}>
        {b.titre}
      </h2>
      <div className="mt-3.5 grid gap-3.5 sm:grid-cols-2">
        {b.cartes.map((c, i) => (
          <Carte key={c.titre} sombre>
            <span className="text-pep-fondateur-or mb-1.5 block">
              <Icone nom={ICONES[i] ?? "diplome"} />
            </span>
            <h3 className={`font-serif ${T_H3} font-semibold`}>
              <Link href={c.href} className="text-white">
                {c.titre}
              </Link>
            </h3>
            <p className={`m-0 ${T_CORPS} text-white/90`}>{c.texte}</p>
          </Carte>
        ))}
      </div>
    </SectionFondateur>
  );
}
