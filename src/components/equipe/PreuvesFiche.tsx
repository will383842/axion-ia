import { Check } from "lucide-react";
import type { ContenuFiche, FichePublique } from "@/lib/equipe";
import { ChiffresCles } from "./visuels/ChiffresCles";
import { iconeDe } from "./visuels/icones";
import { RepereCollaborateur } from "./RepereCollaborateur";

/** `sprite` : pictogramme de la planche de la fiche (`#i-…`), comme les maquettes ; `href` : la pilule devient un lien. */
type Preuve = { libelle: string; icone?: string; sprite?: string; href?: string };

/**
 * Bandeau défilant sous le héros (maquette v4) : deux rubans de mots, l'un des secteurs et des offres,
 * l'autre des lieux. Décoratif (`aria-hidden`), CSS seul : l'animation ne tourne que sans
 * `prefers-reduced-motion`, les mots répétés pour la boucle (`.d`) ne s'affichent qu'alors.
 * Un ruban de moins de deux mots n'est pas rendu.
 */
export function RubanFiche({
  secteurs,
  lieux,
}: {
  secteurs: readonly string[];
  lieux: readonly string[];
}) {
  const sec = [...secteurs, "Journée IA", "Intégration", "Transformation", "Formation"];
  const rubans = [
    { classe: "b-sol", piste: "piste", mots: sec },
    ...(lieux.length >= 2 ? [{ classe: "b-ter", piste: "piste piste-r", mots: lieux }] : []),
  ];
  if (secteurs.length === 0 && lieux.length < 2) return null;
  return (
    <div className="rubs">
      <div className="rub" aria-hidden="true">
        {rubans.map((r) => (
          <div
            key={r.classe}
            className={`bd ${r.classe}${r.classe === "b-sol" && secteurs.length > 0 ? "\x20dbl" : ""}`}
          >
            <div className={r.piste}>
              {[0, 1].map((k) => (
                <ul key={k}>
                  {r.mots.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                  {r.mots.map((m) => (
                    <li key={`d-${m}`} className="d">
                      {m}
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * « En chiffres » (maquette v4, section 3) : les preuves en pilules, puis de grands chiffres en
 * cartes colorées (chiffres clés de la fiche, sinon les repères tirés des réponses de la personne).
 * Pas de titre H2 : c'est un rang de repères, nommé par `aria-label`.
 */
export function PreuvesFiche({
  fiche,
  contenu,
  preuves,
  chiffres,
}: {
  fiche: FichePublique;
  contenu: ContenuFiche;
  preuves: ReadonlyArray<Preuve>;
  chiffres: ReadonlyArray<{ valeur: string; libelle: string; icone?: string }>;
}) {
  const aDesChiffres = chiffres.length >= 2;
  // Collaborateur (fiche v2) : « en bref » ; le fondateur garde « en chiffres ».
  const titreRang = contenu.v2 && !fiche.estDirigeantPrincipal ? "en bref" : "en chiffres";
  const reperes = contenu.v2 ? (
    <RepereCollaborateur
      v2={contenu.v2}
      accord={fiche.accord}
      anneeReference={Number(contenu.dateMiseAJour.slice(0, 4))}
    />
  ) : null;
  if (preuves.length === 0 && !aDesChiffres && !reperes) return null;
  return (
    <section className="s fond preuves" data-fond="clair" aria-label={`${fiche.nom} ${titreRang}`}>
      <div className="w">
        <p className="h2 rien">
          {fiche.nom} {titreRang}
        </p>
        {preuves.length > 0 ? (
          <ul className="pr">
            {preuves.map((p) => {
              const Icone = p.icone ? iconeDe(p.icone) : Check;
              const contenuPilule = (
                <>
                  {p.sprite ? (
                    <svg
                      viewBox="0 0 20 20"
                      width="32"
                      height="32"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <use href={`#${p.sprite}`} />
                    </svg>
                  ) : (
                    <Icone aria-hidden="true" focusable="false" />
                  )}
                  {p.libelle}
                </>
              );
              return (
                <li key={p.libelle}>
                  {p.href ? (
                    <a className="pil" href={p.href}>
                      {contenuPilule}
                    </a>
                  ) : (
                    <span className="pil">{contenuPilule}</span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
        {aDesChiffres ? <ChiffresCles chiffres={chiffres} /> : null}
        {reperes}
      </div>
    </section>
  );
}
