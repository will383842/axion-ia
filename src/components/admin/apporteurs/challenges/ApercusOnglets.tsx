"use client";
// use-client: bascule locale carte/règlement/e-mail et Ordinateur/Mobile (useState), aperçus rendus par le serveur

// Onglets des aperçus : (carte | règlement | e-mail) × (Ordinateur | Mobile). Les trois aperçus
// sont rendus par le serveur et passés en enfants : cet îlot ne fait que montrer l'un d'eux dans
// un cadre de 390 px ou pleine largeur. Aucun envoi, aucune action.

import { useState } from "react";

type Vue = "carte" | "reglement" | "email";
type Appareil = "ordinateur" | "mobile";

const VUES: ReadonlyArray<{ cle: Vue; libelle: string }> = [
  { cle: "carte", libelle: "Carte de l'accueil" },
  { cle: "reglement", libelle: "Règlement" },
  { cle: "email", libelle: "E-mail d'annonce" },
];

const APPAREILS: ReadonlyArray<{ cle: Appareil; libelle: string }> = [
  { cle: "ordinateur", libelle: "Ordinateur" },
  { cle: "mobile", libelle: "Mobile" },
];

const BOUTON =
  "rounded-full border px-4 py-2 font-semibold aria-pressed:bg-[color:var(--color-admin-accent)] aria-pressed:text-white";

export function ApercusOnglets({
  carte,
  reglement,
  email,
}: {
  carte: React.ReactNode;
  reglement: React.ReactNode;
  email: React.ReactNode;
}): React.JSX.Element {
  const [vue, setVue] = useState<Vue>("carte");
  const [appareil, setAppareil] = useState<Appareil>("ordinateur");
  const contenu = { carte, reglement, email }[vue];
  return (
    <div className="flex flex-col gap-[var(--space-admin-3)]">
      <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
        <div role="group" aria-label="Aperçu" className="flex flex-wrap gap-[var(--space-admin-2)]">
          {VUES.map((v) => (
            <button
              key={v.cle}
              type="button"
              className={BOUTON}
              aria-pressed={vue === v.cle}
              onClick={() => setVue(v.cle)}
            >
              {v.libelle}
            </button>
          ))}
        </div>
        <div
          role="group"
          aria-label="Appareil"
          className="flex flex-wrap gap-[var(--space-admin-2)] sm:ml-auto"
        >
          {APPAREILS.map((a) => (
            <button
              key={a.cle}
              type="button"
              className={BOUTON}
              aria-pressed={appareil === a.cle}
              onClick={() => setAppareil(a.cle)}
            >
              {a.libelle}
            </button>
          ))}
        </div>
      </div>
      <div
        data-appareil={appareil}
        data-testid="cadre-apercu"
        className={`bg-paper mx-auto w-full overflow-auto rounded-2xl border p-4 ${
          appareil === "mobile" ? "max-w-[390px]" : "max-w-[960px]"
        }`}
      >
        {contenu}
      </div>
    </div>
  );
}
