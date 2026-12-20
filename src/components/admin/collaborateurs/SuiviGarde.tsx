/**
 * Écran « Suivi des offres de priorité ». Composant SERVEUR, zéro JavaScript client : onglets et filtres sont des
 * liens, le seul geste (« Nous l'avons appelé ») est un formulaire.
 * Couleur ET forme ET mot : jamais la couleur seule. La jauge est en CSS, avec son texte équivalent.
 */
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminCard } from "@/components/admin/ui/AdminCard";
import { noterRappelForm } from "@/server/actions/equipe/demandes";
import { hhMm, jjmm } from "@/server/equipe/demandes/console";
import {
  FILTRES_A_VENIR,
  FILTRES_EN_COURS,
  LIBELLES_A_VENIR,
  LIBELLES_EN_COURS,
  libelleQuand,
  type FiltreAVenir,
  type FiltreEnCours,
  type LigneAVenir,
  type LigneEnCours,
  type SuiviAVenir,
  type SuiviEnCours,
} from "@/server/equipe/demandes/suivi-garde";

export type Onglet = "en-cours" | "a-venir";

const TON_CATEGORIE: Record<FiltreEnCours, "warning" | "neutral" | "success"> = {
  prise_en_charge: "warning",
  offre: "neutral",
  acceptee_jour: "success",
};

const LIBELLE_ETAT: Record<FiltreEnCours, string> = {
  prise_en_charge: "Prise en charge par la Société",
  offre: "Offre en cours",
  acceptee_jour: "Prise par l'apporteur, traitée par la Société",
};

const QUAND_TON: Record<FiltreAVenir, "neutral" | "warning" | "info"> = {
  rappel_1h: "neutral",
  heure_limite: "warning",
  reservation_expire: "info",
};

const LIBELLE_TYPE: Record<FiltreAVenir, string> = {
  rappel_1h: "Rappel 1 h avant",
  heure_limite: "Heure limite de l'offre",
  reservation_expire: "Réservation qui expire",
};

interface Props {
  onglet: Onglet;
  filtre: string | null;
  base: string;
  /** Adresse de cette page, sans paramètre (liens des onglets et des filtres). */
  retour: string;
  enCours: SuiviEnCours | null;
  aVenir: SuiviAVenir | null;
  maintenant: Date;
}

function Actions({ l }: { l: LigneEnCours }) {
  if (l.categorie !== "prise_en_charge") return <span className="text-sm">aucune action</span>;
  return (
    <form action={noterRappelForm}>
      <input type="hidden" name="demandeId" value={l.id} />
      <input type="hidden" name="issue" value="joint" />
      <button type="submit" className="min-h-11 rounded border px-3 font-semibold">
        Nous l&apos;avons appelé
      </button>
    </form>
  );
}

function LigneEnCoursVue({ l, base }: { l: LigneEnCours; base: string }) {
  return (
    <tr className="border-t align-top">
      <td className="p-2">
        {l.avancement !== null ? (
          <span
            aria-hidden
            className="bg-border mr-2 inline-block h-2 w-16 overflow-hidden rounded align-middle"
          >
            <span className="block h-full bg-current" style={{ width: `${l.avancement}%` }} />
          </span>
        ) : null}
        <span>{l.temps}</span>
      </td>
      <td className="p-2">
        {l.apporteurId ? (
          <Link className="underline" href={`${base}/apporteurs/${l.apporteurId}`}>
            {l.apporteur}
          </Link>
        ) : (
          l.apporteur
        )}
      </td>
      <td className="p-2">{l.entreprise}</td>
      <td className="p-2">
        <AdminBadge tone={TON_CATEGORIE[l.categorie]}>{LIBELLE_ETAT[l.categorie]}</AdminBadge>
      </td>
      <td className="p-2">{l.promesse ? `${jjmm(l.promesse)} à ${hhMm(l.promesse)}` : "aucun"}</td>
      <td className="p-2">
        <Actions l={l} />
      </td>
    </tr>
  );
}

function LigneAVenirVue({
  l,
  maintenant,
  base,
}: {
  l: LigneAVenir;
  maintenant: Date;
  base: string;
}) {
  return (
    <tr className="border-t align-top">
      <td className="p-2 font-semibold">{libelleQuand(l.quand, maintenant)}</td>
      <td className="p-2">
        <AdminBadge tone={QUAND_TON[l.type]}>{LIBELLE_TYPE[l.type]}</AdminBadge>
      </td>
      <td className="p-2">
        {l.apporteurId ? (
          <Link className="underline" href={`${base}/apporteurs/${l.apporteurId}`}>
            {l.apporteur}
          </Link>
        ) : (
          l.apporteur
        )}
      </td>
      <td className="p-2">{l.entreprise}</td>
      <td className="p-2">{l.detail}</td>
    </tr>
  );
}

export function SuiviGarde(p: Props) {
  const nbEnCours = p.enCours ? p.enCours.lignes.length : 0;
  const nbAVenir = p.aVenir ? p.aVenir.lignes.length : 0;
  const filtres = (
    p.onglet === "en-cours" ? FILTRES_EN_COURS : FILTRES_A_VENIR
  ) as readonly string[];
  const filtreActif = p.filtre && filtres.includes(p.filtre) ? p.filtre : null;
  const lien = (onglet: Onglet, filtre?: string) =>
    `${p.retour}?onglet=${onglet}${filtre ? `&filtre=${filtre}` : ""}`;
  const priseEnCharge = p.enCours?.compteurs.prise_en_charge ?? 0;

  return (
    <>
      {priseEnCharge > 0 ? (
        <div role="alert" className="mb-4 rounded border-2 border-current p-3 font-semibold">
          <AlertTriangle aria-hidden className="mr-2 inline size-5 align-text-bottom" />
          {priseEnCharge === 1
            ? "1 demande prise en charge par la Société attend notre appel."
            : `${priseEnCharge} demandes prises en charge par la Société attendent notre appel.`}
        </div>
      ) : null}

      <nav aria-label="Onglets du suivi" className="mb-3 flex gap-2 border-b-2">
        <Link
          href={lien("en-cours")}
          aria-current={p.onglet === "en-cours" ? "page" : undefined}
          className={`min-h-11 content-center px-4 ${p.onglet === "en-cours" ? "border-b-4 border-current font-bold" : ""}`}
        >
          En cours · {nbEnCours}
        </Link>
        <Link
          href={lien("a-venir")}
          aria-current={p.onglet === "a-venir" ? "page" : undefined}
          className={`min-h-11 content-center px-4 ${p.onglet === "a-venir" ? "border-b-4 border-current font-bold" : ""}`}
        >
          À venir · {nbAVenir}
        </Link>
      </nav>

      <nav aria-label="Filtres" className="mb-3 flex flex-wrap gap-2">
        <Link
          href={lien(p.onglet)}
          aria-current={filtreActif === null ? "true" : undefined}
          className={`min-h-11 content-center rounded border px-3 ${filtreActif === null ? "font-bold" : ""}`}
        >
          Tout · {p.onglet === "en-cours" ? nbEnCours : nbAVenir}
        </Link>
        {p.onglet === "en-cours"
          ? FILTRES_EN_COURS.map((f) => (
              <Link
                key={f}
                href={lien("en-cours", f)}
                aria-current={filtreActif === f ? "true" : undefined}
                className={`min-h-11 content-center rounded border px-3 ${filtreActif === f ? "font-bold" : ""}`}
              >
                {LIBELLES_EN_COURS[f]} · {p.enCours?.compteurs[f] ?? 0}
              </Link>
            ))
          : FILTRES_A_VENIR.map((f) => (
              <Link
                key={f}
                href={lien("a-venir", f)}
                aria-current={filtreActif === f ? "true" : undefined}
                className={`min-h-11 content-center rounded border px-3 ${filtreActif === f ? "font-bold" : ""}`}
              >
                {LIBELLES_A_VENIR[f]} · {p.aVenir?.compteurs[f] ?? 0}
              </Link>
            ))}
      </nav>

      {p.onglet === "en-cours" ? (
        p.enCours === null ? (
          <p role="alert">Le suivi n&apos;a pas pu être lu. Rechargez la page.</p>
        ) : (
          (() => {
            const lignes = filtreActif
              ? p.enCours.lignes.filter((l) => l.categorie === filtreActif)
              : p.enCours.lignes;
            return lignes.length === 0 ? (
              <AdminCard variant="compact">
                <p>Aucune demande dans cette liste.</p>
              </AdminCard>
            ) : (
              <div
                className="overflow-x-auto"
                tabIndex={0}
                role="region"
                aria-label="Offres et prises en charge en cours"
              >
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">
                    Offres en cours et demandes prises en charge, les plus urgentes en haut
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col" className="p-2">
                        Temps
                      </th>
                      <th scope="col" className="p-2">
                        Apporteur
                      </th>
                      <th scope="col" className="p-2">
                        Entreprise
                      </th>
                      <th scope="col" className="p-2">
                        État
                      </th>
                      <th scope="col" className="p-2">
                        Promis au client
                      </th>
                      <th scope="col" className="p-2">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {lignes.map((l) => (
                      <LigneEnCoursVue key={l.id} l={l} base={p.base} />
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()
        )
      ) : p.aVenir === null ? (
        <p role="alert">Le suivi n&apos;a pas pu être lu. Rechargez la page.</p>
      ) : (
        (() => {
          const lignes = filtreActif
            ? p.aVenir.lignes.filter((l) => l.type === filtreActif)
            : p.aVenir.lignes;
          return lignes.length === 0 ? (
            <AdminCard variant="compact">
              <p>Rien de prévu dans cette liste.</p>
            </AdminCard>
          ) : (
            <div
              className="overflow-x-auto"
              tabIndex={0}
              role="region"
              aria-label="Demandes à venir"
            >
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Échéances à venir, les plus proches en haut</caption>
                <thead>
                  <tr>
                    <th scope="col" className="p-2">
                      Quand
                    </th>
                    <th scope="col" className="p-2">
                      Quoi
                    </th>
                    <th scope="col" className="p-2">
                      Apporteur
                    </th>
                    <th scope="col" className="p-2">
                      Entreprise
                    </th>
                    <th scope="col" className="p-2">
                      Détail
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lignes.map((l) => (
                    <LigneAVenirVue key={l.cle} l={l} maintenant={p.maintenant} base={p.base} />
                  ))}
                </tbody>
              </table>
            </div>
          );
        })()
      )}
    </>
  );
}
