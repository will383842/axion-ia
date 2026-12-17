/**
 * Lot L7 : écran « Suivi des gardes ». Composant SERVEUR, zéro JavaScript client : onglets et filtres sont des liens,
 * les gestes sont des formulaires, le motif s'ouvre dans un <details> (clavier : Entrée ou Espace sur le résumé).
 * Couleur ET forme ET mot : jamais la couleur seule. La jauge est en CSS, avec son texte équivalent.
 */
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminCard } from "@/components/admin/ui/AdminCard";
import { gesteSuiviForm } from "@/server/actions/equipe/suivi-demandes";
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

const TON_CATEGORIE: Record<FiltreEnCours, "destructive" | "warning" | "neutral" | "success"> = {
  a_appeler: "destructive",
  a_verifier: "warning",
  essayons: "warning",
  gardee: "neutral",
  reservee_jour: "success",
};

const LIBELLE_ETAT: Record<FiltreEnCours, string> = {
  a_appeler: "À appeler par nous",
  a_verifier: "À vérifier",
  essayons: "Nous essayons aussi",
  gardee: "Gardée",
  reservee_jour: "Réservée",
};

const QUAND_TON: Record<FiltreAVenir, "neutral" | "warning" | "info"> = {
  rappel_1h: "neutral",
  heure_limite: "warning",
  second_essai: "warning",
  reservation_expire: "info",
  blocage_fin: "info",
  absence: "neutral",
};

const LIBELLE_TYPE: Record<FiltreAVenir, string> = {
  rappel_1h: "Rappel 1 h avant",
  heure_limite: "Heure limite",
  second_essai: "2e essai attendu",
  reservation_expire: "Réservation qui expire",
  blocage_fin: "Blocage qui se termine",
  absence: "Absence",
};

interface Props {
  onglet: Onglet;
  filtre: string | null;
  base: string;
  /** Adresse de cette page, sans paramètre (retour des gestes). */
  retour: string;
  superAdmin: boolean;
  resultat: "ok" | "refus" | null;
  enCours: SuiviEnCours | null;
  aVenir: SuiviAVenir | null;
  maintenant: Date;
}

function Motif({
  demandeId,
  geste,
  retour,
  libelle,
  bouton,
}: {
  demandeId: string;
  geste: "deroger" | "rien" | "fausse" | "lever";
  retour: string;
  libelle: string;
  bouton: string;
}) {
  const champ = `motif-${geste}-${demandeId}`;
  return (
    <details className="inline-block align-top">
      <summary className="min-h-11 cursor-pointer content-center rounded border px-3 font-medium focus-visible:outline-2">
        {libelle}
      </summary>
      <form action={gesteSuiviForm} className="mt-2 max-w-xs space-y-2">
        <input type="hidden" name="demandeId" value={demandeId} />
        <input type="hidden" name="geste" value={geste} />
        <input type="hidden" name="retour" value={retour} />
        <label htmlFor={champ} className="block text-sm">
          Motif (15 caractères au moins, sans nom ni coordonnée)
        </label>
        <textarea
          id={champ}
          name="motif"
          required
          minLength={15}
          maxLength={500}
          rows={3}
          className="w-full rounded border px-2 py-1"
        />
        <button type="submit" className="min-h-11 rounded border px-4 font-semibold">
          {bouton}
        </button>
      </form>
    </details>
  );
}

function Actions({
  l,
  retour,
  superAdmin,
}: {
  l: LigneEnCours;
  retour: string;
  superAdmin: boolean;
}) {
  const gestes: React.ReactNode[] = [];
  if (l.categorie === "a_appeler") {
    gestes.push(
      <form action={noterRappelForm} key="appele">
        <input type="hidden" name="demandeId" value={l.id} />
        <input type="hidden" name="issue" value="joint" />
        <button type="submit" className="min-h-11 rounded border px-3 font-semibold">
          Nous l&apos;avons appelé
        </button>
      </form>,
    );
    if (superAdmin) {
      gestes.push(
        <Motif
          key="deroger"
          demandeId={l.id}
          geste="deroger"
          retour={retour}
          libelle="Rendre à l'apporteur"
          bouton="Accorder la dérogation"
        />,
      );
    }
  }
  if (l.categorie === "essayons") {
    gestes.push(
      <form action={noterRappelForm} key="appele">
        <input type="hidden" name="demandeId" value={l.id} />
        <input type="hidden" name="issue" value="joint" />
        <button type="submit" className="min-h-11 rounded border px-3 font-semibold">
          Nous l&apos;avons appelé
        </button>
      </form>,
    );
  }
  if (superAdmin && l.categorie === "a_verifier") {
    gestes.push(
      <Motif
        key="rien"
        demandeId={l.id}
        geste="rien"
        retour={retour}
        libelle="Rien à signaler"
        bouton="Confirmer : rien à signaler"
      />,
      <Motif
        key="fausse"
        demandeId={l.id}
        geste="fausse"
        retour={retour}
        libelle="Fausse déclaration"
        bouton="Annuler la réservation"
      />,
    );
  }
  if (superAdmin && l.bloquee) {
    gestes.push(
      <Motif
        key="lever"
        demandeId={l.id}
        geste="lever"
        retour={retour}
        libelle="Lever le blocage"
        bouton="Lever le blocage"
      />,
    );
  }
  if (gestes.length === 0) return <span className="text-sm">aucune action</span>;
  return <div className="flex flex-wrap items-start gap-2">{gestes}</div>;
}

function LigneEnCoursVue({
  l,
  retour,
  superAdmin,
  base,
}: {
  l: LigneEnCours;
  retour: string;
  superAdmin: boolean;
  base: string;
}) {
  return (
    <tr className="border-t align-top">
      <td className="p-2">
        {l.avancement !== null ? (
          <span
            aria-hidden
            className="mr-2 inline-block h-2 w-16 overflow-hidden rounded bg-[var(--color-border,#ddd)] align-middle"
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
        <AdminBadge tone={TON_CATEGORIE[l.categorie]} plein={l.categorie === "a_appeler"}>
          {l.categorie === "a_appeler" ? <AlertTriangle aria-hidden className="size-4" /> : null}
          {LIBELLE_ETAT[l.categorie]}
        </AdminBadge>
      </td>
      <td className="p-2">{l.promesse ? `${jjmm(l.promesse)} à ${hhMm(l.promesse)}` : "aucun"}</td>
      <td className="p-2">
        <Actions l={l} retour={retour} superAdmin={superAdmin} />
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
  const aAppeler = p.enCours?.compteurs.a_appeler ?? 0;

  return (
    <>
      {aAppeler > 0 ? (
        <div role="alert" className="mb-4 rounded border-2 border-current p-3 font-semibold">
          <AlertTriangle aria-hidden className="mr-2 inline size-5 align-text-bottom" />
          {aAppeler === 1
            ? "1 demande est à appeler par nous maintenant."
            : `${aAppeler} demandes sont à appeler par nous maintenant.`}
        </div>
      ) : null}
      {p.resultat === "ok" ? (
        <p role="status" className="mb-3 font-medium">
          C&apos;est fait.
        </p>
      ) : p.resultat === "refus" ? (
        <p role="alert" className="mb-3 font-medium">
          Geste refusé. Vérifiez l&apos;état de la demande et le motif (15 caractères au moins, sans
          nom ni coordonnée), puis recommencez. Seul le super administrateur peut accorder une
          dérogation, trancher une vérification ou lever un blocage.
        </p>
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
                aria-label="Demandes en cours"
              >
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">
                    Demandes en cours, les plus urgentes en haut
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
                      <LigneEnCoursVue
                        key={l.id}
                        l={l}
                        retour={p.retour}
                        superAdmin={p.superAdmin}
                        base={p.base}
                      />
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
