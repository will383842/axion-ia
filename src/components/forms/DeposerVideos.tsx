"use client";
// use-client: sélection de fichier, envoi par morceaux avec progression, relecture de l'état.

// DÉPOSER SES MEILLEURS MONTAGES — page « Tes tarifs » (Will, 2026-09-28).
//
// Mobile d'abord : un seul bouton, une barre de progression par vidéo, l'état
// dit en mots (« analyse antivirus… », « reçue »). L'envoi se fait par morceaux
// de 4 Mo (Cloudflare refuse un corps de plus de 100 Mo, et un morceau perdu sur
// une connexion mobile se renvoie seul, après une attente croissante).
// Le jeton voyage dans l'en-tête `x-jeton`, jamais dans l'URL.

import { useCallback, useEffect, useRef, useState } from "react";

import { trackEventSansRequete } from "@/lib/analytics/plausible-tracker";
import {
  extensionAutorisee,
  nombreDeMorceaux,
  tailleLisible,
  trancheDeTaille,
  VIDEO_ACCEPT,
  VIDEO_OCTETS_MAX,
  VIDEOS_MAX,
  type StatutVideo,
} from "@/lib/careers/videos";

interface VideoListee {
  id: string;
  nomOriginal: string;
  taille: number;
  octetsRecus: number;
  statut: StatutVideo;
  motifRejet: string | null;
  /** Un morceau est arrivé il y a peu (dit par le serveur). */
  actif?: boolean;
}

const LIBELLE: Record<StatutVideo, string> = {
  envoi: "Envoi interrompu",
  analyse: "Analyse antivirus…",
  disponible: "Reçue ✅",
  rejetee: "Refusée",
};

/** Attentes avant chaque nouvel essai : une coupure mobile dure souvent quelques secondes. */
const ATTENTES_MS = [1000, 3000, 6000, 10_000];

const TAILLE_MAX = tailleLisible(VIDEO_OCTETS_MAX);
const ALLEGER =
  "Vidéo trop lourde ? Exportez-la en 1080p plutôt qu'en 4K, ou envoyez un extrait d'une à deux minutes.";

/** Un dépôt arrêté côté page : l'étape, la raison, la tranche de taille. Rien sur la personne ni le fichier. */
function mesurerArret(
  etape: "choix" | "annonce" | "morceau" | "fin",
  raison: string,
  fichier: File,
): void {
  trackEventSansRequete("Depot Video Arrete", {
    etape,
    raison,
    taille: trancheDeTaille(fichier.size),
  });
}

const ILLISIBLE =
  "S'il est dans iCloud ou Google Drive, enregistrez-le d'abord sur votre appareil, puis choisissez-le de nouveau.";

type Appel<T> =
  | { ok: true; corps: T }
  /** `passager` : le même appel, refait plus tard, a une chance d'aboutir. */
  | { ok: false; passager: boolean; message: string; raison: string };

/** Un appel, et la VRAIE raison de son échec : le réseau, le message du serveur, ou son code. */
async function appeler<T>(url: string, init: RequestInit): Promise<Appel<T>> {
  const r = await fetch(url, init).catch(() => null);
  if (!r) {
    return {
      ok: false,
      passager: true,
      message: "La connexion a coupé pendant l'envoi.",
      raison: "coupure",
    };
  }
  const corps = (await r.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null;
  if (r.ok && corps?.ok) return { ok: true, corps };
  return {
    ok: false,
    passager: r.status >= 500 || r.status === 408,
    message:
      corps?.error ??
      `L'envoi a été refusé (erreur ${r.status}). Si cela recommence, répondez à notre e-mail en indiquant ce numéro.`,
    raison: `refus-${r.status}`,
  };
}

/** Réservé aux appels sans effet double : un morceau et la fin se rejouent sans risque. */
async function appelerAvecReprises<T>(url: string, init: RequestInit): Promise<Appel<T>> {
  let r = await appeler<T>(url, init);
  for (const attente of ATTENTES_MS) {
    if (r.ok || !r.passager) return r;
    await new Promise((fini) => setTimeout(fini, attente));
    r = await appeler<T>(url, init);
  }
  return r;
}

/** Un envoi ouvert côté serveur, et le premier morceau qui lui manque. */
interface EnvoiOuvert {
  fichier: File;
  id: string;
  tailleMorceau: number;
  morceau: number;
}

export function DeposerVideos({ jeton }: { jeton: string }) {
  const [videos, setVideos] = useState<VideoListee[]>([]);
  const [progres, setProgres] = useState<{ id: string; pct: number } | null>(null);
  // Le fichier en main, du choix à la fin : un seul envoi à la fois. La référence
  // ferme la porte tout de suite, l'état ne le fait qu'au rendu suivant.
  const [enMain, setEnMain] = useState<string | null>(null);
  const verrou = useRef(false);
  /** Les envois ouverts par CETTE page : elle sait, elle, s'ils sont interrompus. */
  const [ouvertsIci, setOuvertsIci] = useState<string[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [aReprendre, setAReprendre] = useState<EnvoiOuvert | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const entete = { "x-jeton": jeton };

  const relire = useCallback(async () => {
    const r = await fetch("/api/candidature/video", { headers: { "x-jeton": jeton } }).catch(
      () => null,
    );
    const j = (await r?.json().catch(() => null)) as { ok: boolean; videos?: VideoListee[] } | null;
    if (j?.ok && j.videos) setVideos(j.videos);
  }, [jeton]);

  // Chargement initial : l'état n'est posé que dans le callback de la requête
  // (règle react-hooks/set-state-in-effect), et jamais après démontage.
  useEffect(() => {
    let actif = true;
    fetch("/api/candidature/video", { headers: { "x-jeton": jeton } })
      .then((r) => r.json() as Promise<{ ok: boolean; videos?: VideoListee[] }>)
      .then((j) => {
        if (actif && j.ok && j.videos) setVideos(j.videos);
      })
      .catch(() => {});
    return () => {
      actif = false;
    };
  }, [jeton]);

  // Tant qu'une vidéo est en analyse, on relit toutes les 5 s.
  const enAnalyse = videos.some((v) => v.statut === "analyse");
  useEffect(() => {
    if (!enAnalyse) return;
    const t = setInterval(() => void relire(), 5000);
    return () => clearInterval(t);
  }, [enAnalyse, relire]);

  // Un envoi qui avance ailleurs : on relit de temps en temps pour dire sa fin.
  const ailleurs = (v: VideoListee) =>
    v.statut === "envoi" && v.actif === true && !ouvertsIci.includes(v.id);
  const suiviAilleurs = videos.some(ailleurs);
  useEffect(() => {
    if (!suiviAilleurs) return;
    const t = setInterval(() => void relire(), 30_000);
    return () => clearInterval(t);
  }, [suiviAilleurs, relire]);

  const places =
    VIDEOS_MAX - videos.filter((v) => v.statut === "analyse" || v.statut === "disponible").length;

  /** Tient le verrou du choix du fichier jusqu'à la fin, réussie ou non. */
  async function unSeul(fichier: File, envoi: () => Promise<void>) {
    if (verrou.current) return;
    verrou.current = true;
    setEnMain(fichier.name);
    setErreur(null);
    try {
      await envoi();
    } finally {
      verrou.current = false;
      setEnMain(null);
      setProgres(null);
    }
    await relire();
  }

  async function envoyer(fichier: File) {
    const refuser = (raison: string, message: string) => {
      mesurerArret("choix", raison, fichier);
      setErreur(message);
    };
    if (!extensionAutorisee(fichier.name)) {
      return refuser("extension", "Formats acceptés : MP4, MOV ou WebM.");
    }
    if (fichier.size === 0) return refuser("vide", `Ce fichier est vide. ${ILLISIBLE}`);
    if (fichier.size > VIDEO_OCTETS_MAX) {
      return refuser(
        "trop-lourd",
        `Ce fichier pèse ${tailleLisible(fichier.size)} : ${TAILLE_MAX} au maximum par vidéo. ${ALLEGER}`,
      );
    }

    // Pas de reprise automatique ici : chaque annonce ouvre un nouvel envoi.
    const init = await appeler<{ id: string; tailleMorceau: number }>("/api/candidature/video", {
      method: "POST",
      headers: { ...entete, "Content-Type": "application/json" },
      body: JSON.stringify({ nom: fichier.name, taille: fichier.size }),
    });
    if (!init.ok) {
      mesurerArret("annonce", init.raison, fichier);
      return setErreur(init.passager ? `${init.message} Réessayez.` : init.message);
    }
    const { id, tailleMorceau } = init.corps;
    // Le nouvel envoi est ouvert : la reprise du précédent n'est plus proposée. Avant, un fichier
    // refusé l'effaçait aussi.
    setAReprendre(null);
    setOuvertsIci((ids) => [...ids, id]);
    await transferer({ fichier, id, tailleMorceau, morceau: 0 });
  }

  /** Envoie les morceaux manquants puis la fin. Rejouable : rien n'est écrit deux fois. */
  async function transferer(envoi: EnvoiOuvert) {
    const { fichier, id, tailleMorceau } = envoi;
    const n = nombreDeMorceaux(fichier.size);
    const avancer = (faits: number) => setProgres({ id, pct: Math.round((faits / n) * 100) });
    const arreter = (
      etape: "morceau" | "fin",
      raison: string,
      message: string,
      reprise: EnvoiOuvert | null,
    ) => {
      mesurerArret(etape, raison, fichier);
      setAReprendre(reprise);
      setErreur(
        reprise
          ? `${message} Ce qui est déjà arrivé est gardé : appuyez sur « Reprendre l’envoi ».`
          : message,
      );
    };

    avancer(envoi.morceau);
    for (let i = envoi.morceau; i < n; i++) {
      // Lu AVANT l'envoi : un fichier illisible (resté dans le nuage, modifié
      // depuis le choix) ferait échouer `fetch` comme une coupure de réseau.
      const octets = await fichier
        .slice(i * tailleMorceau, (i + 1) * tailleMorceau)
        .arrayBuffer()
        .catch(() => null);
      if (!octets) {
        return arreter(
          "morceau",
          "illisible",
          `Votre appareil ne laisse pas lire ce fichier. ${ILLISIBLE}`,
          null,
        );
      }
      const r = await appelerAvecReprises(`/api/candidature/video/${id}?i=${i}`, {
        method: "PUT",
        headers: { ...entete, "Content-Type": "application/octet-stream" },
        body: octets,
      });
      if (!r.ok) {
        return arreter(
          "morceau",
          r.raison,
          r.message,
          r.passager ? { ...envoi, morceau: i } : null,
        );
      }
      avancer(i + 1);
    }
    const fin = await appelerAvecReprises(`/api/candidature/video/${id}/fin`, {
      method: "POST",
      headers: entete,
    });
    if (!fin.ok) {
      return arreter(
        "fin",
        fin.raison,
        fin.message,
        fin.passager ? { ...envoi, morceau: n } : null,
      );
    }
    setAReprendre(null);
  }

  async function retirer(id: string) {
    if (aReprendre?.id === id) setAReprendre(null);
    await fetch(`/api/candidature/video/${id}`, { method: "DELETE", headers: entete }).catch(
      () => null,
    );
    await relire();
  }

  return (
    <section className="mt-10 space-y-3" aria-labelledby="titre-videos">
      <h2 id="titre-videos" className="text-fg text-base font-semibold">
        Vos meilleurs montages <span className="text-fg-soft font-normal">(facultatif)</span>
      </h2>
      <p className="text-fg-soft text-sm">
        Jusqu’à {VIDEOS_MAX} vidéos (MP4, MOV ou WebM). Elles servent uniquement à évaluer votre
        candidature, sont vérifiées par un antivirus et supprimées avec elle.
      </p>

      {videos.length > 0 ? (
        <ul className="space-y-2">
          {videos.map((v) => (
            <li
              key={v.id}
              className="border-border flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-sm"
            >
              <span className="min-w-24 flex-1 truncate">{v.nomOriginal}</span>
              <span className="text-fg-soft shrink-0">{tailleLisible(v.taille)}</span>
              <span
                className={
                  v.statut === "rejetee"
                    ? "text-accent-red shrink-0 font-medium"
                    : "min-w-0 font-medium"
                }
              >
                {v.id === progres?.id
                  ? "Envoi…"
                  : ailleurs(v)
                    ? "Envoi en cours sur un autre appareil ou onglet"
                    : LIBELLE[v.statut]}
              </span>
              {v.id !== progres?.id && !ailleurs(v) ? (
                <button
                  type="button"
                  onClick={() => void retirer(v.id)}
                  className="text-fg-soft -my-2.5 -mr-2 inline-flex min-h-11 shrink-0 items-center px-2 underline"
                  aria-label={`Retirer ${v.nomOriginal}`}
                >
                  Retirer
                </button>
              ) : null}
              {v.statut === "rejetee" && v.motifRejet ? (
                <span className="text-fg-soft basis-full">{v.motifRejet}</span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {enMain ? (
        <div role="status" aria-live="polite" className="space-y-1">
          <p className="text-fg-soft truncate text-sm">
            {progres ? `Envoi de ${enMain} — ${progres.pct} %` : `Préparation de ${enMain}…`}
          </p>
          <div className="bg-border h-2 w-full overflow-hidden rounded-full">
            <div className="bg-terracotta h-2" style={{ width: `${progres?.pct ?? 0}%` }} />
          </div>
        </div>
      ) : null}

      {erreur ? (
        <p role="alert" className="text-accent-red text-sm font-medium">
          {erreur}
        </p>
      ) : null}

      {aReprendre && !enMain ? (
        <button
          type="button"
          onClick={() => void unSeul(aReprendre.fichier, () => transferer(aReprendre))}
          className="bg-terracotta hover:bg-terracotta-deep w-full rounded-full px-6 py-3.5 text-base font-semibold text-white transition-colors"
        >
          Reprendre l’envoi
        </button>
      ) : null}

      {places > 0 && !enMain ? (
        <>
          <p id="taille-video" className="text-fg text-sm">
            <strong className="font-semibold">{TAILLE_MAX} au maximum par vidéo.</strong> {ALLEGER}
          </p>
          <input
            ref={input}
            type="file"
            accept={VIDEO_ACCEPT}
            className="sr-only"
            id="deposer-video"
            aria-describedby="taille-video"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void unSeul(f, () => envoyer(f));
            }}
          />
          <label
            htmlFor="deposer-video"
            className="border-terracotta text-terracotta block w-full cursor-pointer rounded-full border-2 px-6 py-3.5 text-center text-base font-semibold"
          >
            + Ajouter une vidéo
          </label>
        </>
      ) : null}
    </section>
  );
}
