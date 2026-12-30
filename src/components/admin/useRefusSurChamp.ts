"use client";
// use-client: relie un refus du serveur à son champ (aria) et y place le curseur.

import { useEffect, type RefObject } from "react";

/** Le contrôle visible d'un nom (ou d'un id) : case à cocher, éditeur riche, bloc replié compris. */
function cibleDe(form: HTMLFormElement, nom: string): HTMLElement | null {
  const trouve = form.elements.namedItem(nom) ?? form.querySelector(`#${CSS.escape(nom)}`);
  const el = trouve instanceof RadioNodeList ? trouve[0] : trouve;
  if (!(el instanceof HTMLElement)) return null;
  if (el instanceof HTMLInputElement && el.type === "hidden") {
    return el.closest(".tiptap-wrapper")?.querySelector<HTMLElement>('[role="textbox"]') ?? null;
  }
  return el;
}

/**
 * `champs` : noms refusés, séparés par une espace. `idMessage` : id du message ; `{champ}` y est
 * remplacé par le nom. Le premier champ refusé de l'écran reçoit le curseur.
 */
export function useRefusSurChamp(
  ref: RefObject<HTMLFormElement | null>,
  etat: object | null,
  champs: string | undefined,
  idMessage: string,
) {
  useEffect(() => {
    const form = ref.current;
    if (!form || !champs) return;
    const retraits: Array<() => void> = [];
    const cibles = champs.split(" ").flatMap((nom) => {
      const el = cibleDe(form, nom);
      return el ? [{ el, id: idMessage.replace("{champ}", nom) }] : [];
    });
    cibles.sort((a, b) =>
      a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
    for (const { el, id } of cibles) {
      // On n'ajoute que ce qui manque, et on ne retire que ce qu'on a ajouté.
      if (!el.hasAttribute("aria-invalid")) {
        el.setAttribute("aria-invalid", "true");
        retraits.push(() => el.removeAttribute("aria-invalid"));
      }
      const decrit = el.getAttribute("aria-describedby")?.split(" ") ?? [];
      if (!decrit.includes(id)) {
        el.setAttribute("aria-describedby", [...decrit, id].join(" "));
        retraits.push(() => {
          const reste = (el.getAttribute("aria-describedby") ?? "")
            .split(" ")
            .filter((v) => v && v !== id);
          if (reste.length) el.setAttribute("aria-describedby", reste.join(" "));
          else el.removeAttribute("aria-describedby");
        });
      }
    }
    const premier = cibles[0]?.el;
    if (premier) {
      for (
        let bloc = premier.closest("details");
        bloc;
        bloc = bloc.parentElement!.closest("details")
      )
        bloc.open = true;
      premier.focus();
    }
    return () => retraits.forEach((retirer) => retirer());
    // `etat` : une nouvelle réponse replace le curseur, même sur le même champ.
  }, [ref, etat, champs, idMessage]);
}
