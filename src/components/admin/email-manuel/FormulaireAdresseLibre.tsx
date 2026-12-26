"use client";
// use-client: formulaire, puis ouverture du composeur.
//
// « Écrire à une nouvelle adresse » : si l'adresse est connue, on conduit à sa fiche ; sinon le
// serveur crée la fiche prospect et le brouillon, et le composeur (tiré au besoin) l'ouvre. Le
// serveur fait tous les contrôles : ceci ne fait que les montrer.

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import { adresseLibreAction } from "@/features/email-manuel/actions";
import {
  MOTIF_PERSONNELLE_MIN,
  PRECISION_MAX,
  PRECISION_MIN,
  PROVENANCES,
  type Provenance,
} from "@/lib/email-manuel/adresse-libre";
import { natureAdresse } from "@/lib/email/nature-adresse";

const ComposeurEmail = dynamic(() => import("./ComposeurEmail"), { ssr: false });

const champ =
  "admin-input w-full min-w-0 text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]";
const etiquette = "flex flex-col gap-1 text-[length:var(--text-admin-sm)]";

type Resultat = Awaited<ReturnType<typeof adresseLibreAction>>;

const VIDE = {
  adresse: "",
  raisonSociale: "",
  prenom: "",
  nomFamille: "",
  provenance: "" as Provenance | "",
  precision: "",
  demandeExplicite: false,
  motif: "",
};

/** `base` : adresse de la liste des clients, pour le lien vers la fiche créée. */
export function FormulaireAdresseLibre({ base }: { base: string }) {
  const routeur = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState(VIDE);
  const [resultat, setResultat] = useState<Resultat | null>(null);
  const [composeur, setComposeur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  const personnelle = saisie.adresse.includes("@") && natureAdresse(saisie.adresse) === "perso";

  const poser = (valeurs: Partial<typeof VIDE>) => {
    setResultat(null);
    setSaisie((s) => ({ ...s, ...valeurs }));
  };

  const valider = (e: FormEvent) => {
    e.preventDefault();
    const { provenance } = saisie;
    if (provenance === "") return;
    demarrer(async () => {
      try {
        const r = await adresseLibreAction({
          ...saisie,
          provenance,
          cleIdempotence: crypto.randomUUID().replace(/-/g, ""),
        });
        setResultat(r);
        if (r.ok && r.statut === "cree") {
          setComposeur(r.clientId);
          setSaisie(VIDE);
          routeur.refresh();
        }
      } catch {
        setResultat({
          ok: false,
          message: "La demande n'a pas abouti. Vérifiez la connexion, puis réessayez.",
        });
      }
    });
  };

  const texte = (
    nom: "adresse" | "raisonSociale" | "prenom" | "nomFamille" | "precision" | "motif",
    libelle: string,
    attributs: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label className={etiquette}>
      {libelle}
      <input
        {...attributs}
        name={nom}
        className={champ}
        value={saisie[nom]}
        onChange={(e) => poser({ [nom]: e.target.value })}
      />
    </label>
  );

  return (
    <div className="flex flex-col gap-3">
      <div>
        <button
          type="button"
          className="admin-button-secondary"
          aria-expanded={ouvert}
          onClick={() => setOuvert((o) => !o)}
        >
          Écrire à une nouvelle adresse
        </button>
      </div>
      {ouvert ? (
        <form
          onSubmit={valider}
          aria-label="Écrire à une nouvelle adresse"
          className="flex max-w-xl flex-col gap-3 rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-4"
        >
          <fieldset disabled={enCours} className="flex min-w-0 flex-col gap-3">
            {texte("adresse", "Adresse e-mail", { type: "email", required: true, maxLength: 254 })}
            {texte("raisonSociale", "Entreprise ou organisation", {
              required: true,
              minLength: 2,
              maxLength: 200,
            })}
            {texte("prenom", "Prénom (facultatif)", { maxLength: 100 })}
            {texte("nomFamille", "Nom (facultatif)", { maxLength: 100 })}
            <label className={etiquette}>
              D&apos;où vient cette adresse ?
              <select
                name="provenance"
                required
                className={champ}
                value={saisie.provenance}
                onChange={(e) => poser({ provenance: e.target.value as Provenance | "" })}
              >
                <option value="">Choisissez…</option>
                {Object.entries(PROVENANCES).map(([cle, p]) => (
                  <option key={cle} value={cle}>
                    {p.choix}
                  </option>
                ))}
              </select>
            </label>
            {texte("precision", "Précision (la personne la lira)", {
              required: true,
              minLength: PRECISION_MIN,
              maxLength: PRECISION_MAX,
              placeholder: "page Contact, salon d'octobre…",
            })}
            {personnelle ? (
              <>
                <label className="flex items-center gap-2 text-[length:var(--text-admin-sm)]">
                  <input
                    type="checkbox"
                    checked={saisie.demandeExplicite}
                    onChange={(e) => poser({ demandeExplicite: e.target.checked })}
                  />
                  Cette personne m&apos;a demandé de lui écrire
                </label>
                {texte("motif", "Motif, sans nom, ni téléphone, ni adresse", {
                  required: true,
                  minLength: MOTIF_PERSONNELLE_MIN,
                  maxLength: 500,
                })}
              </>
            ) : null}
            <div>
              <button type="submit" className="admin-button">
                {enCours ? "Un instant…" : "Continuer"}
              </button>
            </div>
          </fieldset>

          {resultat && !resultat.ok ? (
            <p role="alert" className="text-[color:var(--color-admin-error)]">
              {resultat.message}
            </p>
          ) : null}
          {resultat?.ok && resultat.statut === "connue" ? (
            <p role="status">Cette adresse est déjà connue : aucune fiche n&apos;a été créée.</p>
          ) : null}
          {resultat?.ok && resultat.statut === "cree" ? (
            <p role="status">
              Fiche prospect créée.{" "}
              <Link className="underline" href={`${base}/${resultat.clientId}`}>
                Ouvrir la fiche
              </Link>
            </p>
          ) : null}
          {resultat && "propositions" in resultat && resultat.propositions ? (
            <ul className="flex flex-col gap-1">
              {resultat.propositions.map((p) => (
                <li key={p.chemin}>
                  <Link className="underline" href={p.chemin}>
                    {p.libelle}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </form>
      ) : null}
      {composeur ? (
        <ComposeurEmail
          entiteType="Client"
          entiteId={composeur}
          onFermer={() => setComposeur(null)}
        />
      ) : null}
    </div>
  );
}
