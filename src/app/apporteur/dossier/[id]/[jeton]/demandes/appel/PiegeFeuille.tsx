"use client";
// use-client: garde le clavier DANS la feuille ouverte, rend le focus au bouton d'ouverture, et dit les erreurs de saisie en
// français sous la question (relié par aria-describedby). Posé DANS le panneau par `Feuille` (`piege`). Sans JavaScript, la
// feuille s'ouvre et le formulaire s'envoie comme avant (bulles du navigateur). Îlot à part : `IlotAppel` ne grossit pas.
import { useEffect, useRef } from "react";

const CIBLES = "a[href],button,input,textarea,summary";

export function PiegeFeuille() {
  const ancre = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const p = ancre.current!.closest<HTMLElement>("[popover]")!;
    // Sans `popover`, la feuille est un bloc de la page (voir `Feuille`) : ni modale, ni clavier gardé dedans. Les messages
    // de saisie, eux, restent.
    // Rendue ouverte par le serveur (`data-ouverte`) : même chose, c'est un bloc de la page.
    const enFeuille =
      !p.closest("[data-ouverte]") &&
      (typeof CSS === "undefined" || CSS.supports?.("selector(:popover-open)") !== false);
    if (enFeuille) p.setAttribute("aria-modal", "true");
    const actifs = () =>
      [...p.querySelectorAll<HTMLElement>(CIBLES)].filter(
        (e) => !(e as HTMLButtonElement).disabled && e.offsetParent,
      );
    const touche = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const l = actifs();
      const [debut, fin] = [l[0], l[l.length - 1]];
      if (document.activeElement === (e.shiftKey ? debut : fin)) {
        e.preventDefault();
        (e.shiftKey ? fin : debut)?.focus();
      }
    };
    // Ouverte : le focus est dedans. Fermée (Échap, « Fermer », fond) : il revient au bouton qui l'a ouverte.
    const bascule = (e: Event) => {
      if ((e as Event & { newState?: string }).newState === "open") actifs()[0]?.focus();
      else document.querySelector<HTMLElement>(`[popovertarget="${p.id}"]`)?.focus();
    };
    // `invalid` ne remonte pas : écouté à la descente. Un message par question, affiché une fois, relié à la question.
    const invalide = (e: Event) => {
      e.preventDefault();
      const q = (e.target as HTMLElement).closest<HTMLElement>("[data-champ]");
      const m = q && document.getElementById(q.dataset["champ"]!);
      if (!m || !q) return;
      if (!p.dataset["premier"]) {
        p.dataset["premier"] = "1";
        setTimeout(() => delete p.dataset["premier"]);
        (e.target as HTMLElement).focus();
      }
      m.hidden = false;
      q.setAttribute("aria-describedby", m.id);
    };
    // Une réponse : les messages de la question partent ; « Rien pour l'instant » rend le motif obligatoire.
    // Une date saisie vaut « À un autre moment » : sans cela, « À l'instant », coché d'avance, l'emporte.
    const change = (e: Event) => {
      const c = e.target as HTMLInputElement;
      if (c.name === "quandAt" && c.value)
        p.querySelector<HTMLInputElement>("input[name=quand][value=autre]")!.checked = true;
      const q = (e.target as HTMLElement).closest<HTMLElement>("[data-champ]");
      if (q) {
        document.getElementById(q.dataset["champ"]!)!.hidden = true;
        q.removeAttribute("aria-describedby");
      }
      const rien = p.querySelector<HTMLInputElement>("input[name=souhait][value=rien]")?.checked;
      for (const m of p.querySelectorAll<HTMLInputElement>("input[name=motif]"))
        m.required = !!rien;
    };
    if (enFeuille) {
      p.addEventListener("keydown", touche);
      p.addEventListener("toggle", bascule);
    }
    p.addEventListener("invalid", invalide, true);
    p.addEventListener("change", change);
    return () => {
      p.removeAttribute("aria-modal");
      p.removeEventListener("keydown", touche);
      p.removeEventListener("toggle", bascule);
      p.removeEventListener("invalid", invalide, true);
      p.removeEventListener("change", change);
    };
  }, []);
  return <span ref={ancre} hidden />;
}
