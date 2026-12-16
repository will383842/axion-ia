"use client"; // use-client: écoute les saisies du formulaire et envoie le texte (minuteur, aria-live)

// Enregistrement automatique du texte (« Ma page web » v2). Aucun import hors React : l'action et les phrases
// arrivent en propriétés. S'installe sur le formulaire qui le contient ; n'envoie JAMAIS de fichier (photo), ni l'accord.
// 1,5 s après la dernière frappe (ou quand la page passe en arrière-plan), un envoi ; échec : nouvel essai à 5 s.
// Un envoi manuel (« Enregistrer… » ou « Préparer ») coupe l'automatique, pour qu'aucune écriture ne course l'autre.

import { useEffect, useRef, useState } from "react";

export type ResultatAuto = { ok: true; heure: string } | { ok: false };

export const DELAI_ATTENTE_MS = 1500;
export const DELAI_NOUVEL_ESSAI_MS = 5000;
/** Champs jamais envoyés par l'automatique (en plus de tout fichier). */
const CHAMPS_EXCLUS = ["accord", "photo"] as const;

/** Le formulaire sans fichier ni accord : c'est tout ce que l'automatique envoie. */
function donneesTexte(form: HTMLFormElement): FormData {
  const brut = new FormData(form);
  const propre = new FormData();
  brut.forEach((v, k) => {
    if (typeof v !== "string") return;
    if ((CHAMPS_EXCLUS as readonly string[]).includes(k)) return;
    propre.append(k, v);
  });
  return propre;
}

function signature(fd: FormData): string {
  const l: string[] = [];
  fd.forEach((v, k) => l.push(`${k}=${String(v)}`));
  return l.join("\u0001");
}

export function EnregistrementAuto({
  enregistrer,
  enregistre,
  echec,
}: {
  enregistrer: (fd: FormData) => Promise<ResultatAuto>;
  /** Contient « {heure} » : « Enregistré à {heure} ». */
  enregistre: string;
  echec: string;
}) {
  const ancre = useRef<HTMLSpanElement>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const form = ancre.current?.closest("form") ?? null;
    if (!form) return;
    let minuteur: ReturnType<typeof setTimeout> | null = null;
    let coupe = false; // envoi manuel en cours : plus rien d'automatique
    let enCours = false;
    let aRefaire = false;
    let derniere = signature(donneesTexte(form));

    const annuler = () => {
      if (minuteur !== null) clearTimeout(minuteur);
      minuteur = null;
    };
    const planifier = (ms: number) => {
      annuler();
      if (coupe) return;
      minuteur = setTimeout(() => void envoyer(), ms);
    };
    async function envoyer(): Promise<void> {
      annuler();
      if (coupe || !form) return;
      if (enCours) {
        aRefaire = true;
        return;
      }
      const fd = donneesTexte(form);
      const sig = signature(fd);
      if (sig === derniere) return;
      enCours = true;
      let ok = false;
      let heure = "";
      try {
        const r = await enregistrer(fd);
        if (r.ok) {
          ok = true;
          heure = r.heure;
        }
      } catch {
        ok = false;
      }
      enCours = false;
      if (coupe) return;
      if (ok) {
        derniere = sig;
        setMessage(enregistre.replace("{heure}", heure));
        if (aRefaire) {
          aRefaire = false;
          planifier(DELAI_ATTENTE_MS);
        }
      } else {
        aRefaire = false;
        setMessage(echec);
        planifier(DELAI_NOUVEL_ESSAI_MS);
      }
    }

    const surSaisie = () => planifier(DELAI_ATTENTE_MS);
    const surEnvoiManuel = () => {
      coupe = true;
      annuler();
    };
    const surVisibilite = () => {
      if (document.visibilityState === "hidden") void envoyer();
    };
    form.addEventListener("input", surSaisie);
    form.addEventListener("change", surSaisie);
    form.addEventListener("submit", surEnvoiManuel);
    document.addEventListener("visibilitychange", surVisibilite);
    return () => {
      annuler();
      form.removeEventListener("input", surSaisie);
      form.removeEventListener("change", surSaisie);
      form.removeEventListener("submit", surEnvoiManuel);
      document.removeEventListener("visibilitychange", surVisibilite);
    };
  }, [enregistrer, enregistre, echec]);

  return (
    <span ref={ancre} aria-live="polite" role="status" className="text-fg-soft block text-[18px]">
      {message}
    </span>
  );
}
