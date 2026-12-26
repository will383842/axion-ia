"use client";
// use-client: décompte à l'heure, bouton d'envoi (useFormStatus) et focus du bandeau ; seul îlot de la carte « appel réel ».
// Sans JavaScript, la carte et les formulaires fonctionnent : l'îlot ne fait que les rendre plus sûrs.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

import { TEXTES_ILOT as T } from "./textes-appel";

// Même règle que `dureeCourte` (format.ts), espaces insécables : « 45 min », « 2 h », « 2 h 10 », « 3 jours » au-delà de 36 h.
export const duree = (min: number) =>
  min < 60
    ? min + "\u00a0min"
    : min > 2160
      ? Math.round(min / 1440) + "\u00a0jours"
      : ((min / 60) | 0) + "\u00a0h" + (min % 60 ? "\u00a0" + ("0" + (min % 60)).slice(-2) : "");

/**
 * Une feuille est-elle ouverte ? (`:popover-open`.) Un navigateur qui ne le connaît pas affiche les feuilles dans la page :
 * elle compte comme ouverte quand la saisie y est en cours (focus dedans).
 */
function feuilleOuverte(): boolean {
  try {
    return document.querySelector("[popover]:popover-open") !== null;
  } catch {
    return !!document.activeElement?.closest("[popover]");
  }
}

/**
 * `finMs` : heure limite (l'échéance). `etapeMs` : heure où la carte change sans que les boutons disparaissent
 * (ex. le deuxième essai devient possible), ou `null`. `maintenantServeurMs` : l'heure du serveur au rendu, pour
 * ne pas dépendre de l'horloge de l'appareil. À l'heure : retire les boutons, annonce « Trop tard », puis UN seul
 * `router.refresh()` 1 s après. Feuille ouverte à l'heure : rien ne bouge, la saisie reste.
 */
export function Echeance({
  finMs,
  etapeMs,
  maintenantServeurMs,
  texteInitial,
  children,
}: {
  finMs: number;
  etapeMs: number | null;
  maintenantServeurMs: number;
  texteInitial: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const routeur = useRef(router);
  useEffect(() => void (routeur.current = router));
  const [texte, setTexte] = useState(texteInitial);
  const [etat, setEtat] = useState<"" | "tard" | "fini">("");
  const zone = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const decalage = maintenantServeurMs - Date.now();
    let finFait = false;
    let etapeFaite = false;
    let minuteur: ReturnType<typeof setTimeout>;
    let suivant: ReturnType<typeof setTimeout>;
    const rafraichir = () => {
      minuteur = setTimeout(() => routeur.current.refresh(), 1000);
    };
    const verifier = () => {
      clearTimeout(suivant);
      const t = Date.now() + decalage;
      if (t >= finMs) {
        setTexte("");
        if (feuilleOuverte()) setEtat("tard");
        else if (!finFait) {
          finFait = true;
          // Hauteur gardée : « Trop tard » prend la place des boutons, rien ne saute (CLS 0).
          const z = zone.current!.style;
          z.minHeight = zone.current!.offsetHeight + "px";
          setEtat("fini");
          rafraichir();
        }
        return;
      }
      if (etapeMs && t >= etapeMs && !etapeFaite) {
        etapeFaite = true;
        rafraichir();
      }
      setTexte(T.dans + duree(Math.ceil((finMs - t) / 60_000)));
      const versEtape = etapeMs && !etapeFaite ? etapeMs - t : Infinity;
      suivant = setTimeout(verifier, Math.min(finMs - t, versEtape, 60_000) + 9);
    };
    verifier();
    // Retour d'onglet, retour arrière du navigateur (pageshow), fermeture d'une feuille (toggle).
    const evenements = ["visibilitychange", "pageshow", "toggle"];
    for (const e of evenements) addEventListener(e, verifier, true);
    return () => {
      clearTimeout(suivant);
      clearTimeout(minuteur);
      for (const e of evenements) removeEventListener(e, verifier, true);
    };
  }, [finMs, etapeMs, maintenantServeurMs]);

  return (
    <div className="font-bold">
      <p>{texte}</p>
      <div ref={zone}>
        {etat === "fini" ? null : children}
        <p role="status">{etat === "fini" ? T.tropTard : etat === "tard" ? T.heurePassee : null}</p>
      </div>
    </div>
  );
}

/** Bouton d'envoi de 56 px : bloqué pendant l'envoi ; hors connexion, rien n'est envoyé et la saisie reste. */
export function BoutonEnvoi({ libelle, enCours }: { libelle: string; enCours: string }) {
  const { pending } = useFormStatus();
  const [hors, setHors] = useState(false);
  return (
    <div>
      <button
        type="submit"
        disabled={pending}
        onClick={(e) => {
          const coupe = !navigator.onLine;
          setHors(coupe);
          if (coupe) e.preventDefault();
        }}
        className="bg-terracotta focus-visible:outline-mocha min-h-[56px] w-full rounded-xl text-[18px] font-bold text-white focus-visible:outline-2 disabled:opacity-70"
      >
        {pending ? enCours : libelle}
      </button>
      {hors ? <p role="alert">{T.horsLigne}</p> : null}
    </div>
  );
}

/** Pose le focus sur le bandeau de résultat dès qu'il apparaît (retour d'une action). */
export function FocusBandeau({ cible }: { cible: string }) {
  useEffect(() => {
    document.getElementById(cible)?.focus();
  }, [cible]);
  return null;
}
