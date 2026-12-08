import { FONDATEUR_V8 } from "@/content/equipe/fondateur-v8";
import { T_CORPS, T_PETIT } from "@/components/recrutement/rejoindre/echelle";
import type { ContenuFondateur } from "@/lib/equipe/fondateur/contenu-provisoire";
import { CLASSE_H2, SectionFondateur, dateLongue } from "./briques";
import { Parcours } from "./Parcours";
import { CeQueJeRefuse } from "./CeQueJeRefuse";

/**
 * « Le fondateur » : une phrase de tête, puis chaque bloc fourni par Williams (déclic, parcours,
 * citations, positions, certifications, médias). Champ vide = bloc ABSENT (jamais « à fournir »).
 */
export function QuiEst({ contenu }: { contenu: ContenuFondateur }) {
  const b = FONDATEUR_V8.fondateur;
  const { declic, parcours, citations, refus, certifications, medias } = contenu;
  return (
    <SectionFondateur titreId="t-fond" fond="nuit" bloc="fondateur">
      <h2 id="t-fond" className={CLASSE_H2}>
        {b.titre}
      </h2>
      <p data-answer className="max-w-[68ch]">
        {b.reponse}
      </p>
      {declic ? (
        <p data-bloc="declic" className="mt-3 max-w-[68ch]">
          {declic}
        </p>
      ) : null}
      {parcours && parcours.length > 0 ? <Parcours etapes={parcours} /> : null}
      {citations && citations.length > 0 ? (
        <div data-bloc="citations" className="mt-5 grid gap-3">
          {citations.map((c) => (
            <figure key={c.texte} className="border-pep-fondateur-or m-0 border-l-4 pl-4">
              <blockquote className={`m-0 ${T_CORPS} italic`}>« {c.texte} »</blockquote>
              <figcaption className={`mt-1 ${T_PETIT} text-white/80`}>
                {c.contexte}, <time dateTime={c.date}>{dateLongue(c.date)}</time>
              </figcaption>
            </figure>
          ))}
        </div>
      ) : null}
      {refus && refus.length > 0 ? <CeQueJeRefuse refus={refus} /> : null}
      {certifications && certifications.length > 0 ? (
        <ul data-bloc="certifications" className="mt-5 flex list-none flex-wrap gap-2 p-0">
          {certifications.map((c) => (
            <li
              key={c.nom}
              className={`border-pep-fondateur-or rounded-full border bg-white/10 px-3.5 py-1 ${T_PETIT} font-semibold`}
            >
              {c.nom}
              {c.statut === "en_cours" ? " (en cours)" : ""}
            </li>
          ))}
        </ul>
      ) : null}
      {medias && medias.length > 0 ? (
        <ul data-bloc="medias" className={`mt-5 list-none p-0 ${T_CORPS}`}>
          {medias.map((m) => (
            <li key={m.url}>
              <a href={m.url} rel="noopener" className="text-pep-fondateur-or">
                {m.titre}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </SectionFondateur>
  );
}
