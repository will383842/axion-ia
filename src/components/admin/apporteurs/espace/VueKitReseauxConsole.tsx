// « Mon kit réseaux » en LECTURE SEULE, pour la console : les visuels (bannières, photos de profil…) tels que
// l'apporteur les reçoit, au nom et avec la photo de sa page. Rendus ICI, côté serveur, en SVG incorporé :
// aucun lien de téléchargement, donc aucun jeton. Un visuel qui exige une photo absente dit « photo manquante ».

import {
  kitDe,
  lirePersonneKit,
  rendreVisuelKit,
} from "@/features/apporteurs-reseau/supports/reseaux";
import type { CleReseau, PersonneKit } from "@/features/apporteurs-reseau/supports/reseaux";
import { visuelExigePhoto } from "@/features/apporteurs-reseau/supports/kit-reseaux-photo";
import { KIT_RESEAUX as T } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";

export type EtatVisuelConsole = "pret" | "photo-manquante" | "indisponible";

/** L'état d'un visuel, sans rien rendre. Pur : testé seul. */
export function etatVisuel(gabarit: string, jetonPhoto: string | null): EtatVisuelConsole {
  return visuelExigePhoto(gabarit) && !jetonPhoto ? "photo-manquante" : "pret";
}

const LIBELLE_ETAT: Readonly<Record<EtatVisuelConsole, string>> = {
  pret: "Prêt",
  "photo-manquante": "Photo manquante : la page de l'apporteur n'a pas de photo publique.",
  indisponible: "Aperçu indisponible pour le moment.",
};

async function apercu(personne: PersonneKit, cle: CleReseau, id: string): Promise<string | null> {
  try {
    const f = await rendreVisuelKit(personne, cle, id, { format: "svg" });
    return f ? `data:image/svg+xml;base64,${f.octets.toString("base64")}` : null;
  } catch (err) {
    console.error(`[console-kit-reseaux] aperçu en échec (${cle}/${id})`, nomErreurNeutre(err));
    return null;
  }
}

export async function VueKitReseauxConsole({
  dossierId,
  prenom,
}: {
  dossierId: string;
  prenom: string;
}): Promise<React.JSX.Element> {
  const etat = await lirePersonneKit(dossierId, prenom).catch(() => null);
  const personne =
    etat && (etat.etat === "pret" || etat.etat === "sans-page") ? etat.personne : null;
  if (!personne) {
    const raison =
      etat && etat.etat !== "pret" && etat.etat !== "sans-page" ? etat.etat : "indisponible";
    return (
      <p className="mt-6 text-[17px]" data-pas-de-kit={raison}>
        {T.pasDeKit[raison]}
      </p>
    );
  }
  const reseaux = kitDe(personne).reseaux;
  const sections = await Promise.all(
    reseaux.map(async (r) => ({
      r,
      visuels: await Promise.all(
        r.visuels.map(async (v) => {
          const e = etatVisuel(v.gabarit, personne.jetonPhoto);
          const src = e === "pret" ? await apercu(personne, r.cle, v.id) : null;
          const final: EtatVisuelConsole = e === "pret" && !src ? "indisponible" : e;
          return { v, etat: final, src };
        }),
      ),
    })),
  );
  return (
    <div data-kit-console="">
      <p className="mt-3 text-[17px]">{T.intro}</p>
      {sections.map(({ r, visuels }) => (
        <section key={r.cle} className="mt-8" aria-label={r.nom}>
          <h2 className="font-serif text-[24px] font-medium">{r.nom}</h2>
          <ul className="mt-3 grid gap-4 sm:grid-cols-2">
            {visuels.map(({ v, etat: e, src }) => (
              <li
                key={v.id}
                className="bg-paper border-border rounded-2xl border p-4"
                data-visuel={v.id}
                data-etat={e}
              >
                <p className="font-bold">{v.libelle}</p>
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={src}
                    alt={`${v.libelle} — ${r.nom}`}
                    width={v.largeur}
                    height={v.hauteur}
                    className="border-border mt-2 h-auto max-w-full rounded-lg border"
                  />
                ) : null}
                <p className="text-fg-soft mt-2 text-[16px]">{LIBELLE_ETAT[e]}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
