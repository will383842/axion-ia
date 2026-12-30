import type { DeclarationVue } from "@/features/apporteurs-reseau/declaration-entreprise";
import type { EtatDeclaration } from "@/features/apporteurs-reseau/declaration-regles";
import type { CommissionDeLaPresentation } from "@/features/apporteurs-reseau/prestation-presentation";
import { TEXTES_VERIFICATION } from "@/features/apporteurs-reseau/textes-verification";

import { BlocLienReservation } from "../../BlocLienReservation";
import { SEUIL_PASTILLE_ORANGE_JOURS, TEXTES_DECLARATION } from "../../textes-declaration";
import { texteEtatAvecResteV10 } from "../textes-v10/etats";
import { DateCalendrier } from "../blocs/DateCalendrier";
import { BoutonDeclarer } from "../declarer/BoutonDeclarer";
import type { Fond } from "../blocs/Bloc";
import { Facade } from "../blocs/dessins";
import { initiales } from "../blocs/PastilleInitiales";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_ENTREPRISES as T } from "../textes-v10/entreprises";
import type { FiltreEntreprises } from "./BandeResume";

/** La forme de l'état (icône) : le mot est toujours écrit à côté, la couleur ne porte jamais seule. */
const FORME: Record<EtatDeclaration, NomIcone | null> = {
  a_l_etude: "horloge",
  sans_reponse: "horloge",
  en_attente: "horloge",
  reservee: "cadenas",
  confirmee: "cadenas",
  expiree: "coche",
  terminee: "coche",
  validee: "cadenas",
  non_disponible: null,
};

const date = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

/** « 9 » et « décembre 2026 », pour la feuille de calendrier. */
const jourEtMois = (d: Date) => {
  const [jour = "", ...reste] = date(d).split(" ");
  return { jour, mois: reste.join(" ") };
};

/** Un montant ENREGISTRÉ (en centimes) écrit en euros : une mise en forme, jamais un calcul. */
const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/**
 * Une carte de « Mes entreprises » : pastille d'initiales, nom, état en mot et en forme, repère de fin,
 * puis le détail dans un `<details>` (aucun JavaScript). « Terminées » : les commissions enregistrées,
 * telles quelles ; « Pas disponible » : grisée, sans cause. Serveur.
 */
export function CarteEntreprise({
  declaration: d,
  groupe,
  contratDepuis2_8,
  commissions,
  enExamen = false,
  lienReservation,
  prenomApporteur,
  completer,
  ouverte = false,
  redeclarer,
}: {
  /** L'apporteur lui-même : de quoi poser « Déclarer » sur une entreprise de nouveau disponible. */
  redeclarer?: { id: string; jeton: string } | undefined;
  declaration: DeclarationVue;
  /** Le groupe de la liste qui porte la carte : il donne son fond. */
  groupe?: FiltreEntreprises | "indisponibles";
  contratDepuis2_8: boolean;
  /** Les commissions ENREGISTRÉES de cette déclaration (« Réservées et confirmées », « Terminées »). */
  commissions?: ReadonlyArray<
    Pick<CommissionDeLaPresentation, "montantCents" | "statut" | "suspendue">
  >;
  /** L'équipe examine cette vente : la commission due se montre sans coche, avec la même phrase que « Mes commissions ». */
  enExamen?: boolean;
  /** Lien personnel de réservation (déclaration réservée, interrupteur allumé) : bloc réemployé tel quel. */
  lienReservation?: string | undefined;
  prenomApporteur: string;
  /** Le bloc « Compléter », pour une entreprise qui peut l'être (interrupteur allumé). */
  completer?: React.ReactNode;
  /** Dépliée au rendu : on revient d'un envoi « Compléter ». */
  ouverte?: boolean;
}) {
  const indisponible = d.etat === "non_disponible";
  const forme = FORME[d.etat];
  // La MÊME phrase que « Vos déclarations » de l'espace actuel (jours restants calculés côté serveur).
  // De nouveau disponible (file d'attente, art. 3.5) : la date lue du serveur remplace « En attente ».
  const phrase = d.redeclarableJusquAu
    ? TEXTES_DECLARATION.deNouveauDisponible(date(d.redeclarableJusquAu))
    : texteEtatAvecResteV10(d.etat, d.jusquAu, d.joursRestants, date, d.rendezVousPris);
  const orange =
    d.etat === "reservee" &&
    d.joursRestants != null &&
    d.joursRestants <= SEUIL_PASTILLE_ORANGE_JOURS;
  // Un montant n'est écrit que pour « due » et « versée », distinguées ; tout autre statut est écrit
  // en toutes lettres, sans montant.
  const lignesCommission = (commissions ?? []).flatMap((c) => {
    if (c.suspendue) return [{ texte: T.commissionSuspendue, montant: false, acquis: false }];
    if (c.statut === "due" || c.statut === "versee") {
      if (c.montantCents === null) return [];
      const m = euros(c.montantCents);
      return [
        c.statut === "due"
          ? { texte: T.commissionDue(m), montant: true, acquis: !enExamen }
          : { texte: T.commissionVersee(m), montant: true, acquis: true },
      ];
    }
    const t = T.commissionSansMontant[c.statut];
    return t ? [{ texte: t, montant: false, acquis: false }] : [];
  });
  if (lignesCommission.some((l) => l.montant && !l.acquis))
    lignesCommission.push({
      texte: TEXTES_VERIFICATION.enCoursSansDate,
      montant: false,
      acquis: false,
    });
  // La couleur de la carte suit l'état rendu (maquette B 2) ; rien n'est recalculé.
  const fond: Fond = d.redeclarableJusquAu
    ? "vertdoux"
    : d.etat === "reservee"
      ? d.rendezVousPris
        ? "jaune"
        : d.joursRestants != null && d.joursRestants <= 1
          ? "encre"
          : orange
            ? "terracotta"
            : "peche"
      : d.etat === "sans_reponse"
        ? "peche"
        : groupe === "protegees"
          ? "blanc"
          : "sable";
  const sombre = fond === "encre" || fond === "terracotta";
  const doux = sombre ? "" : "text-fg-soft";
  // Décor seulement (`aria-hidden`) : la phrase de la carte dit déjà la date ou les jours.
  const fin =
    (d.etat === "expiree" || d.etat === "terminee") && d.jusquAu ? jourEtMois(d.jusquAu) : null;
  const jours = d.etat === "reservee" && !d.rendezVousPris ? d.joursRestants : null;
  return (
    <li id={`ent-${d.id}`} data-carte={d.id} className="min-w-0 scroll-mt-[72px] list-none">
      <details
        {...(ouverte ? { open: true } : {})}
        data-fond={fond}
        className={`group h-full rounded-2xl ${indisponible ? "text-fg-soft" : ""}`}
      >
        <summary className="focus-visible:outline-terracotta flex min-h-[48px] cursor-pointer list-none flex-wrap items-start gap-x-3 rounded-2xl p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
          <Facade
            initiales={initiales(d.denomination)}
            ton={groupe === "protegees" ? "vert" : groupe === "suivre" ? "brique" : "neutre"}
          />
          <span className="min-w-0 flex-1">
            <span className="block text-[18px] font-bold break-words">{d.denomination}</span>
            <span className={`${doux} mt-1 flex items-start gap-2 text-[18px] font-semibold`}>
              {forme ? (
                <span className="mt-1 shrink-0">
                  <Icone nom={forme} taille={18} />
                </span>
              ) : null}
              <span
                {...(orange ? { "data-pastille": "orange" } : {})}
                className={`min-w-0 ${orange ? "bg-terracotta-soft text-terracotta-deep rounded-xl px-3 py-1" : ""}`}
              >
                {phrase}
              </span>
            </span>
            {jours != null && jours > 0 ? (
              <span aria-hidden="true" data-jours="" className="sb-jours">
                <b>{jours}</b>
                {T.jours(jours)}
              </span>
            ) : null}
            {fin ? (
              <span aria-hidden="true" className="mt-2 block">
                <DateCalendrier
                  entete={d.etat === "expiree" ? T.expireeLe : T.termineeLe}
                  jour={fin.jour}
                  mois={fin.mois}
                  ton="safran"
                  petite
                />
              </span>
            ) : null}
            {lignesCommission.map((l, i) => (
              <span
                key={i}
                className={`${sombre ? "" : l.acquis ? "text-sage" : "text-fg-soft"} mt-1 flex items-center gap-2 text-[18px] font-bold`}
              >
                {l.acquis ? <Icone nom="coche" taille={18} className="shrink-0" /> : null}
                <span className={l.montant ? "sm:whitespace-nowrap" : undefined}>{l.texte}</span>
              </span>
            ))}
          </span>
          <span
            className={`${sombre ? "" : "text-terracotta-deep"} inline-flex min-h-[48px] w-full shrink-0 items-center justify-end text-[18px] font-bold underline underline-offset-4`}
          >
            {lienReservation ? T.voirLienEtDetail : T.voirDetail}
          </span>
        </summary>
        <div className="bg-paper text-fg-soft space-y-1 rounded-b-2xl px-4 py-3 text-[18px]">
          <p>{T.declareeLe(date(d.recueAt))}</p>
          {d.siret ? (
            <p>
              {T.siret} {d.siret.replace(/^(\d{3})(\d{3})(\d{3})/, "$1 $2 $3 ")}
            </p>
          ) : null}
          {d.prestation && !contratDepuis2_8 && !d.sansRealisation ? (
            <p>
              {d.prestation.etat === "realisee"
                ? TEXTES_DECLARATION.prestationRealisee(date(d.prestation.le))
                : TEXTES_DECLARATION.prestationEnAttente}
            </p>
          ) : null}
          {d.horsGrille ? <p>{TEXTES_DECLARATION.horsGrille}</p> : null}
          {lienReservation ? (
            <div className="text-fg">
              <BlocLienReservation
                uid={d.id}
                prenom=""
                entreprise={d.denomination}
                lien={lienReservation}
                prenomApporteur={prenomApporteur}
              />
            </div>
          ) : null}
          {completer}
        </div>
      </details>
      {d.redeclarableJusquAu && redeclarer && d.siret ? (
        <div className="mt-2">
          <BoutonDeclarer
            id={redeclarer.id}
            jeton={redeclarer.jeton}
            siret={d.siret}
            denomination={d.denomination}
          />
        </div>
      ) : null}
    </li>
  );
}
