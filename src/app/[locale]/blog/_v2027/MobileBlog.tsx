"use client";
// use-client: accordéons, carrousels et barre d'appel mobile

import { useEffect } from "react";

/**
 * Comportements du téléphone de la maquette du blog (hub et article), sans rien rendre :
 * accordéons `details[data-m]` (ouverts à l'ordinateur, repliés au téléphone sauf le premier),
 * carrousels `.m-car` (points repères), bouton « Tout lire », barre « Réserver un appel » collante.
 * Sans JavaScript, tout reste ouvert et lisible.
 */
export function MobileBlog() {
  useEffect(() => {
    const d = document;
    const mq = matchMedia("(max-width:767px)");
    const details = Array.from(d.querySelectorAll<HTMLDetailsElement>("details[data-m]"));
    const cars = Array.from(d.querySelectorAll<HTMLElement>(".m-car"));
    const etat = new Map(details.map((x) => [x, { o: x.open, f: x.hasAttribute("data-first") }]));
    const points: HTMLElement[] = [];
    const maj = new Map<HTMLElement, () => void>();

    function pts(c: HTMLElement) {
      if (maj.has(c) || c.children.length < 2) return;
      const n = c.children.length;
      const e = d.createElement("div");
      e.className = "m-pts";
      e.setAttribute("aria-hidden", "true");
      for (let i = 0; i < n; i++) e.appendChild(d.createElement("span"));
      c.insertAdjacentElement("afterend", e);
      points.push(e);
      const u = () => {
        const w = c.scrollWidth - c.clientWidth;
        const k = w > 0 ? Math.round((c.scrollLeft / w) * (n - 1)) : 0;
        e.style.display = w > 0 ? "" : "none";
        Array.from(e.children).forEach((s, j) => {
          s.className = j === k ? "on" : "";
        });
      };
      c.addEventListener("scroll", u, { passive: true });
      maj.set(c, u);
      u();
    }

    function a() {
      details.forEach((x) => {
        const s = etat.get(x);
        x.open = mq.matches ? (s?.f ?? false) : (s?.o ?? true);
      });
      cars.forEach((c) => {
        const sc = c.scrollWidth > c.clientWidth + 2;
        if (mq.matches && sc) {
          c.setAttribute("tabindex", "0");
          if (c.children.length <= 8) {
            pts(c);
            maj.get(c)?.();
          }
        } else c.removeAttribute("tabindex");
      });
    }

    const tout = d.getElementById("b-tout");
    const clicTout = () => {
      if (!tout) return;
      const o = tout.getAttribute("aria-pressed") !== "true";
      tout.setAttribute("aria-pressed", o ? "true" : "false");
      const s = tout.querySelector("span");
      if (s) s.textContent = o ? "Replier" : "Tout lire";
      details.forEach((x) => {
        x.open = o;
      });
    };
    tout?.addEventListener("click", clicTout);

    const barre = d.getElementById("b-barre");
    const fin = d.getElementById("appel-final");
    const haut = d.querySelector(".b-hero,.a-top");
    const obs: IntersectionObserver[] = [];
    if (barre && fin && "IntersectionObserver" in window) {
      let vis = false;
      let fini = false;
      const m = () => {
        barre.hidden = !(vis && !fini);
      };
      const o1 = new IntersectionObserver((es) => {
        es.forEach((x) => {
          fini = x.isIntersecting || x.boundingClientRect.top < 0;
        });
        m();
      });
      o1.observe(fin);
      obs.push(o1);
      if (haut) {
        const o2 = new IntersectionObserver((es) => {
          es.forEach((x) => {
            vis = !x.isIntersecting;
          });
          m();
        });
        o2.observe(haut);
        obs.push(o2);
      }
    }

    a();
    mq.addEventListener("change", a);
    return () => {
      mq.removeEventListener("change", a);
      tout?.removeEventListener("click", clicTout);
      obs.forEach((o) => o.disconnect());
      points.forEach((p) => p.remove());
    };
  }, []);
  return null;
}
