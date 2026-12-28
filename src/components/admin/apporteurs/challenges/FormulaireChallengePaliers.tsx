"use client";
// use-client: useActionState et liste de niveaux que l'on ajoute ou retire.

// Création d'un challenge à plusieurs niveaux. Le règlement est généré côté serveur puis relu et
// corrigé ici. Rien n'est publié : « Enregistrer » crée un brouillon.

import { useActionState, useEffect, useRef, useState } from "react";

import { AdminFormField } from "@/components/admin/ui/AdminFormField";
import {
  creerChallengePaliersAction,
  modifierChallengePublieAction,
  type EtatFormulairePaliers,
} from "@/features/apporteurs-reseau/actions-challenges-console";

import { ConfirmationModification } from "./ConfirmationModification";
import type { Modification } from "./FormulaireChallenge";

export interface ValeursPaliers {
  textes: Record<string, string>;
  marches: { seuil: string; montant: string; type: string; libelle: string }[];
}

interface Props {
  initial: ValeursPaliers;
  niveaux: { value: string; label: string }[];
  types: { value: string; label: string }[];
  marchesMax: number;
  /** Le brouillon repris, écrit dans l'historique du nouveau. */
  depuis?: string | undefined;
  /** Modifier un challenge existant que personne n'a vu, au lieu d'en créer un. */
  modification?: Modification & { id: string };
}

/** Générer le texte n'écrit rien ; enregistrer modifie CE challenge et garde la saisie si refusé. */
async function modifier(prev: EtatFormulairePaliers, fd: FormData): Promise<EtatFormulairePaliers> {
  if (fd.get("geste") === "generer") return creerChallengePaliersAction(prev, fd);
  const r = await modifierChallengePublieAction({ etat: "initial" }, fd);
  if (r.etat !== "erreur") return prev;
  const tous = (k: string) => fd.getAll(k).map(String);
  const montants = tous("marche_montant");
  const types = tous("marche_type");
  const libelles = tous("marche_libelle");
  return {
    etat: "saisie",
    tour: prev.etat === "saisie" ? prev.tour + 1 : 1,
    message: r.message,
    textes: Object.fromEntries([...fd.entries()].map(([k, x]) => [k, String(x)])) as Extract<
      EtatFormulairePaliers,
      { etat: "saisie" }
    >["textes"],
    marches: tous("marche_seuil").map((seuil, i) => ({
      seuil,
      montant: montants[i] ?? "",
      type: types[i] ?? "",
      libelle: libelles[i] ?? "",
    })),
  };
}

export function FormulaireChallengePaliers(props: Props) {
  const [etat, action, enCours] = useActionState<EtatFormulairePaliers, FormData>(
    props.modification ? modifier : creerChallengePaliersAction,
    { etat: "initial" },
  );
  const annonce = useRef<HTMLParagraphElement>(null);
  const tour = etat.etat === "saisie" ? etat.tour : 0;
  // Après chaque réponse, le formulaire est redessiné : le focus va au message, qui est lu et visible.
  useEffect(() => {
    if (tour > 0) annonce.current?.focus();
  }, [tour]);
  const valeurs: ValeursPaliers = etat.etat === "saisie" ? etat : props.initial;
  return (
    <form action={action} className="flex flex-col gap-[var(--space-admin-4)]">
      {props.depuis ? <input type="hidden" name="depuis" value={props.depuis} /> : null}
      {props.modification ? (
        <>
          <input type="hidden" name="id" value={props.modification.id} />
          <input type="hidden" name="version" value={props.modification.version} />
        </>
      ) : null}
      {etat.etat === "saisie" ? (
        <p
          key={`message-${tour}`}
          ref={annonce}
          tabIndex={-1}
          role={etat.message ? "alert" : "status"}
          className={`admin-alert scroll-mt-32 ${etat.message ? "admin-alert-error" : "admin-alert-success"}`}
        >
          {etat.message ?? "Règlement généré, plus bas. Relisez-le avant d'enregistrer."}
        </p>
      ) : null}
      <Champs key={tour} {...props} valeurs={valeurs} enCours={enCours} />
    </form>
  );
}

function Champs({
  valeurs,
  niveaux,
  types,
  marchesMax,
  enCours,
  modification,
}: Props & { valeurs: ValeursPaliers; enCours: boolean }) {
  const [marches, setMarches] = useState(() => valeurs.marches.map((m, i) => ({ ...m, cle: i })));
  const v = (k: string) => valeurs.textes[k] ?? "";
  const changer = (cle: number, champ: string, valeur: string) =>
    setMarches((l) => l.map((m) => (m.cle === cle ? { ...m, [champ]: valeur } : m)));
  const ajouter = () =>
    setMarches((l) => [
      ...l,
      { cle: (l.at(-1)?.cle ?? 0) + 1, seuil: "", montant: "", type: "argent", libelle: "" },
    ]);
  const champ = "w-full min-w-0 rounded border px-2 py-1";
  const [type, setType] = useState(v("niveau") || "mensuel");
  return (
    <>
      <AdminFormField label="Titre" name="titre" type="text" required defaultValue={v("titre")} />
      <div
        className="grid grid-cols-1 gap-[var(--space-admin-4)] md:grid-cols-2 [&>*]:min-w-0"
        // Le choix du type remonte ici : il ouvre les champs propres à ce type.
        onChange={(e) => {
          if (e.target instanceof HTMLSelectElement && e.target.name === "niveau")
            setType(e.target.value);
        }}
      >
        <AdminFormField
          label="Type de challenge"
          name="niveau"
          type="select"
          required
          defaultValue={v("niveau") || "mensuel"}
          options={niveaux}
        />
        <AdminFormField
          label="Premier jour (heure de Paris)"
          name="debutLe"
          type="date"
          required
          defaultValue={v("debutLe")}
        />
        <AdminFormField
          label="Dernier jour (heure de Paris)"
          name="finLe"
          type="date"
          required
          defaultValue={v("finLe")}
        />
        <AdminFormField
          label="Dernier jour de paiement client"
          name="paiementJusquAu"
          type="date"
          defaultValue={v("paiementJusquAu")}
          hint="Obligatoire pour publier."
        />
        {type === "demarrage" ? (
          <>
            <AdminFormField
              label="Durée pour chacun (jours)"
              name="dureeIndividuelleJours"
              type="number"
              required
              defaultValue={v("dureeIndividuelleJours")}
              hint="Le jour du départ ne compte pas dans la durée."
            />
            <AdminFormField
              label="Départ au plus tôt"
              name="departAuPlusTotLe"
              type="date"
              required
              defaultValue={v("departAuPlusTotLe")}
              hint="Le départ des contrats déjà signés ce jour-là."
            />
            <AdminFormField
              label="Dernière signature d'un contrat"
              name="entrantsJusquAu"
              type="date"
              required
              defaultValue={v("entrantsJusquAu")}
              hint="Le dernier jour du challenge laisse sa durée entière à qui signe ce jour-là."
            />
          </>
        ) : null}
        {type === "cooptation" ? (
          <>
            <AdminFormField
              label="Mois pour commander, après la signature"
              name="fenetreMois"
              type="number"
              required
              defaultValue={v("fenetreMois")}
              hint="Le premier et le dernier jour sont ceux de la signature du contrat de la personne présentée."
            />
            <AdminFormField
              label="Personnes présentées au plus, par apporteur"
              name="plafondBeneficiaires"
              type="number"
              required
              defaultValue={v("plafondBeneficiaires")}
              hint="Au-delà, seule la personne présentée reçoit sa prime. Le montant du niveau est celui de chacun des deux."
            />
          </>
        ) : null}
      </div>
      <fieldset className="flex min-w-0 flex-col gap-[var(--space-admin-3)] rounded-lg border p-3">
        <legend className="px-1 font-semibold">Niveaux (le montant est un total)</legend>
        <p className="text-[length:var(--text-admin-sm)]">
          Du plus petit au plus grand. Seul le plus haut niveau atteint est payé, en tout.
        </p>
        {marches.map((m, i) => (
          <div
            key={m.cle}
            className="grid grid-cols-1 gap-2 rounded border p-2 md:grid-cols-[1fr_1fr_1fr_2fr_auto] md:items-end [&>*]:min-w-0"
          >
            <label className="flex flex-col gap-1">
              <span>Niveau {i + 1} : Journées IA</span>
              <input
                name="marche_seuil"
                type="number"
                min={1}
                max={999}
                required
                className={champ}
                value={m.seuil}
                onChange={(e) => changer(m.cle, "seuil", e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>Montant total HT (€)</span>
              <input
                name="marche_montant"
                type="text"
                inputMode="decimal"
                required
                className={champ}
                value={m.montant}
                onChange={(e) => changer(m.cle, "montant", e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>Récompense</span>
              <select
                name="marche_type"
                className={champ}
                value={m.type}
                onChange={(e) => changer(m.cle, "type", e.target.value)}
              >
                {types.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span>Description (facultatif)</span>
              <input
                name="marche_libelle"
                type="text"
                maxLength={200}
                className={champ}
                value={m.libelle}
                onChange={(e) => changer(m.cle, "libelle", e.target.value)}
              />
            </label>
            <button
              type="button"
              className="admin-button"
              aria-label={`Retirer le niveau ${i + 1}`}
              disabled={marches.length === 1}
              onClick={() => setMarches((l) => l.filter((x) => x.cle !== m.cle))}
            >
              Retirer
            </button>
          </div>
        ))}
        <div>
          <button
            type="button"
            className="admin-button"
            disabled={marches.length >= marchesMax}
            onClick={ajouter}
          >
            Ajouter un niveau
          </button>
        </div>
      </fieldset>
      <details className="rounded-lg border p-3">
        <summary className="font-semibold">Présentation (facultatif)</summary>
        <div className="mt-2 grid grid-cols-1 gap-[var(--space-admin-4)] md:grid-cols-2 [&>*]:min-w-0">
          <AdminFormField label="Thème" name="theme" type="text" defaultValue={v("theme")} />
          <AdminFormField label="Saison" name="saison" type="text" defaultValue={v("saison")} />
          <AdminFormField
            label="Famille de couleur"
            name="couleurFamille"
            type="text"
            defaultValue={v("couleurFamille")}
          />
          <AdminFormField
            label="Phrase d'accroche"
            name="accrocheEmail"
            type="text"
            defaultValue={v("accrocheEmail")}
          />
        </div>
      </details>
      <AdminFormField
        label="Règlement"
        name="reglement"
        type="textarea"
        rows={18}
        defaultValue={v("reglement")}
        hint="Générez-le, puis relisez-le. Chaque niveau doit y figurer."
      />
      {modification ? (
        <ConfirmationModification publie={modification.publie} cartes={modification.cartes} />
      ) : null}
      <div className="flex flex-wrap gap-[var(--space-admin-3)]">
        <button
          type="submit"
          name="geste"
          value="generer"
          formNoValidate
          disabled={enCours}
          className="admin-button"
          // La touche Entrée dans un champ passe aussi par ce bouton (le premier du formulaire).
          onClick={(e) => {
            const actuel = e.currentTarget.form?.elements.namedItem("reglement");
            if (
              actuel instanceof HTMLTextAreaElement &&
              actuel.value.trim() !== "" &&
              !window.confirm("Remplacer le règlement affiché ? Vos corrections seront perdues.")
            )
              e.preventDefault();
          }}
        >
          Générer le règlement
        </button>
        <button
          type="submit"
          name="geste"
          value="enregistrer"
          disabled={enCours}
          className="admin-button"
        >
          {enCours
            ? "Un instant…"
            : modification
              ? "Enregistrer les modifications"
              : "Enregistrer le brouillon"}
        </button>
      </div>
    </>
  );
}
