// Formulaire « Nouvelle campagne » (F159) : composant serveur, zéro JavaScript propre.
// `<form method="get">` (pas `next/form`, qui ajouterait du JS client) : « Voir le récapitulatif »
// recharge la page avec les 5 champs dans l'URL, et le serveur calcule le récapitulatif.
// Le sous-champ Région n'apparaît que si Villes est cochée, par CSS (`:has()`).

import {
  THEMES,
  TITRE_GROUPE_THEME,
  NOMBRE_DEFAUT,
  NOMBRE_MAX,
  NOMBRE_MIN,
  RYTHMES,
} from "./nouvelle-pure";
import type { RegionChoisie } from "./lire-nouvelle";
import { ajouteJours } from "../dates-paris";
import { lienConsole } from "../liens";
import "./campagnes.css";

export interface ValeursFormulaire {
  readonly theme: string;
  readonly familles: ReadonlyArray<string>;
  readonly region: string;
  readonly nombre: string;
  readonly rythme: string;
  readonly debut: string;
}

const GROUPES = ["offre", "activite", "secteur", "public"] as const;

export function Nouvelle({
  adminPrefix,
  valeurs,
  regions,
  erreurs,
  aujourdhui,
  saisieGardee = false,
}: {
  adminPrefix: string;
  valeurs: ValeursFormulaire;
  regions: ReadonlyArray<RegionChoisie>;
  erreurs: ReadonlyArray<string>;
  /** Jour de Paris « AAAA-MM-JJ » (bornes du champ de date). */
  aujourdhui: string;
  /** Des titres tapés sont gardés : ils suivent le nouvel envoi du formulaire. */
  saisieGardee?: boolean;
}) {
  const guides = valeurs.familles.length === 0 || valeurs.familles.includes("guides");
  const villes = valeurs.familles.includes("villes");
  return (
    <section className="cc-nv" aria-labelledby="nv-titre">
      <h2 id="nv-titre">Nouvelle campagne</h2>
      {erreurs.length > 0 ? (
        <div role="alert" className="cc-camp-erreur">
          <strong>À corriger.</strong>
          <ul>
            {erreurs.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <form
        method="get"
        action={`${lienConsole(adminPrefix, "campagnes")}#nouvelle`}
        className="cc-nv-form"
      >
        <input type="hidden" name="nouvelle" value="1" />
        <input type="hidden" name="recap" value="1" />
        {saisieGardee ? <input type="hidden" name="saisie" value="1" /> : null}

        <div className="cc-nv-champ">
          <label htmlFor="nv-theme">Thème (obligatoire)</label>
          <select id="nv-theme" name="theme" required defaultValue={valeurs.theme}>
            <option value="">Choisir…</option>
            {GROUPES.map((g) => (
              <optgroup key={g} label={TITRE_GROUPE_THEME[g]}>
                {THEMES.filter((t) => t.groupe === g).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <fieldset className="cc-nv-champ">
          <legend>Familles (au moins une)</legend>
          <label className="cc-nv-choix">
            <input
              type="checkbox"
              name="famille"
              value="guides"
              id="famille-guide"
              defaultChecked={guides}
            />
            Guides
          </label>
          <label className="cc-nv-choix">
            <input
              type="checkbox"
              name="famille"
              value="villes"
              id="famille-ville"
              defaultChecked={villes}
            />
            Villes
          </label>
          <div className="cc-nv-region">
            <label htmlFor="nv-region">Région</label>
            <select id="nv-region" name="region" defaultValue={valeurs.region}>
              <option value="">Toute la France</option>
              {regions.map((r) => (
                <option key={r.slug} value={r.slug}>
                  {r.nom} ({r.villes} ville{r.villes > 1 ? "s" : ""})
                </option>
              ))}
            </select>
          </div>
          <p className="cc-camp-note">
            Actualités : écrites à partir des sources, 5 par semaine au plus, hors campagne.{" "}
            <a href={lienConsole(adminPrefix, "reglages")}>Réglages</a>
          </p>
        </fieldset>

        <div className="cc-nv-champ">
          <label htmlFor="nv-nombre">
            Nombre d&apos;articles ({NOMBRE_MIN} à {NOMBRE_MAX})
          </label>
          <input
            id="nv-nombre"
            name="nombre"
            type="number"
            inputMode="numeric"
            min={NOMBRE_MIN}
            max={NOMBRE_MAX}
            step={1}
            required
            defaultValue={valeurs.nombre || String(NOMBRE_DEFAUT)}
          />
        </div>

        <fieldset className="cc-nv-champ">
          <legend>Rythme</legend>
          {RYTHMES.map((r) => (
            <label key={r} className="cc-nv-choix">
              <input
                type="radio"
                name="rythme"
                value={r}
                defaultChecked={(valeurs.rythme || "1") === String(r)}
              />
              {r === 1 ? "1 par jour" : `${r} par jour`}
            </label>
          ))}
        </fieldset>

        <div className="cc-nv-champ">
          <label htmlFor="nv-debut">Début</label>
          <input
            id="nv-debut"
            name="debut"
            type="date"
            required
            min={aujourdhui}
            max={ajouteJours(aujourdhui, 365)}
            defaultValue={valeurs.debut}
          />
        </div>

        <button type="submit" className="cc-btn cc-btn-p">
          Voir le récapitulatif
        </button>
      </form>
    </section>
  );
}
