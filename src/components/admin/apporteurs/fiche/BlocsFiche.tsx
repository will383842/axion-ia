"use client";
// use-client: formulaires de la fiche (état local, useTransition + Server Actions)

// Fiche apporteur : envoyer le contrat et les documents, rattacher un parrain, note interne,
// et ouvrir un dossier à la main.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import {
  apercuLienAction,
  apercuRenvoiContratSigneAction,
  enregistrerNoteAction,
  envoyerLienAction,
  ouvrirDossierManuelAction,
  rattacherParrainAction,
  rechercherCandidatsApporteursAction,
  renvoyerContratSigneAction,
  revoquerEtRenvoyerLienAction,
  type CandidatTrouve,
} from "@/features/apporteurs-reseau/actions-apporteurs";
import { appelSur } from "@/features/apporteurs-reseau/appel-sur";

import { useConfirmation } from "@/components/admin/ui/useConfirmation";
import type { PiecesApercu } from "@/features/apporteurs-reseau/pieces-apercu";

import { ApercuEmail, MessageRetour, PiecesQuiPartent, type EmailApercu } from "./ApercuEmail";

/** Un envoi du suivi, tel que la page le passe (dates déjà lues au journal des e-mails). */
export interface EnvoiSuivi {
  le: Date;
  /** Ligne du journal, pour « Voir l'e-mail envoyé » ; `null` juste après un envoi local. */
  emailLogId: string | null;
  /** Pièces réellement jointes, nommées (« le livret »), lues au journal : `[]` = aucune ; absent = inconnu. */
  pieces?: readonly string[];
}

/**
 * Le suivi d'envoi affiché EN PERMANENCE dans le bloc « Contrat et documents » : ce qui est
 * parti, quand, et les relances déjà envoyées (voir `lireSuiviEnvoiContrat`).
 */
export interface SuiviEnvoi {
  /** Dernier envoi du contrat ET des documents annexes. */
  envoiDossier: EnvoiSuivi | null;
  /** Envoi engagé mais pas encore parti : « En cours d'envoi » (jamais de date). */
  envoiDossierEnCours?: boolean;
  /** Dernier envoi du lien de son espace (dossier signé). */
  envoiEspace: EnvoiSuivi | null;
  /** Relances déjà parties, en jours (3 et/ou 7). */
  relances: readonly number[];
}

export const SUIVI_VIDE: SuiviEnvoi = { envoiDossier: null, envoiEspace: null, relances: [] };

/** « 02/10/2026 à 11:30 », heure de Paris — le fuseau de toute la fiche. */
export function dateHeureCourte(d: Date): string {
  const jour = d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Paris",
  });
  const heure = d.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });
  return `${jour} à ${heure}`;
}

/**
 * L'envoi que le bloc met en avant : celui de l'espace quand c'est lui qui part, sinon le
 * contrat et ses documents. Un dossier signé garde donc la trace de son envoi de contrat
 * tant qu'aucun lien d'espace n'est parti.
 */
export function envoiMisEnAvant(
  suivi: SuiviEnvoi,
  lienEspace: boolean,
): (EnvoiSuivi & { espace: boolean }) | null {
  if (lienEspace && suivi.envoiEspace) return { ...suivi.envoiEspace, espace: true };
  if (suivi.envoiDossier) return { ...suivi.envoiDossier, espace: false };
  if (suivi.envoiEspace) return { ...suivi.envoiEspace, espace: true };
  return null;
}

/** « la fiche des commissions, le livret et le guide » : les pièces réellement jointes. */
function listePiecesJointes(libelles: readonly string[]): string {
  return libelles.length <= 1
    ? libelles.join("")
    : `${libelles.slice(0, -1).join(", ")} et ${libelles.at(-1)}`;
}

/** Ce qui a réellement quitté en pièce jointe, d'après le journal ; rien si on l'ignore. */
function piecesDeLEnvoi(pieces: readonly string[] | undefined): string {
  if (!pieces) return "";
  if (pieces.length === 0) return ", sans pièce jointe";
  return `, avec en pièces jointes : ${listePiecesJointes(pieces)}`;
}

/** La ligne d'état du bloc : « Pas encore envoyé », ou ce qui est parti et quand. */
export function libelleSuiviEnvoi(suivi: SuiviEnvoi, lienEspace: boolean): string {
  const envoi = envoiMisEnAvant(suivi, lienEspace);
  if (!envoi)
    return suivi.envoiDossierEnCours && !lienEspace ? "En cours d'envoi." : "Pas encore envoyé.";
  const quand = dateHeureCourte(envoi.le);
  return envoi.espace
    ? `Lien de son espace envoyé le ${quand}.`
    : `Lien du dossier et du contrat envoyé le ${quand}${piecesDeLEnvoi(envoi.pieces)}.`;
}

/** « Relance J+3 envoyée. » / « Relances J+3 et J+7 envoyées. » ; `null` s'il n'y en a aucune. */
export function libelleRelances(relances: readonly number[]): string | null {
  const jours = [...new Set(relances)].sort((x, y) => x - y);
  if (jours.length === 0) return null;
  const liste = jours.map((j) => `J+${j}`).join(" et ");
  return jours.length === 1 ? `Relance ${liste} envoyée.` : `Relances ${liste} envoyées.`;
}

export function EnvoiLienDossier({
  apporteurId,
  contratSigne = false,
  lienEspace = false,
  apercuDirect = false,
  apresEnvoi,
  suivi = SUIVI_VIDE,
  raisonSansEnvoi = null,
  baseEmailsEnvoyes = null,
}: {
  apporteurId: string;
  /** Vrai quand le contrat contresigné existe : propose de rejouer son e-mail. */
  contratSigne?: boolean;
  /**
   * Vrai pour un dossier signé (à vérifier ou contresigné) : c'est le lien de son ESPACE qui
   * part (gabarit « apporteur-lien-espace », sans mot personnel ni texte à réécrire).
   */
  lienEspace?: boolean;
  /** « Nouvel apporteur » : l'aperçu de l'e-mail s'ouvre d'emblée. */
  apercuDirect?: boolean;
  /** Après un envoi réussi (ex. ouvrir la fiche). */
  apresEnvoi?: () => void;
  /** Le suivi d'envoi lu par la page : affiché sans cliquer. */
  suivi?: SuiviEnvoi;
  /**
   * Pourquoi plus rien ne peut partir (dossier refusé ou terminé, fiche retirée du réseau).
   * `null` = l'envoi est possible, toujours après aperçu et confirmation.
   */
  raisonSansEnvoi?: string | null;
  /** `/fr/<adminPrefix>/emails-envoyes` : « Voir l'e-mail envoyé », si le rôle y a droit. */
  baseEmailsEnvoyes?: string | null;
}) {
  const router = useRouter();
  const [mot, setMot] = useState("");
  const [email, setEmail] = useState<EmailApercu | null>(null);
  // « Déjà envoyé le … » : affiché dans l'aperçu, et le bouton devient « Renvoyer quand même ».
  const [dejaEnvoyeLe, setDejaEnvoyeLe] = useState<string | null>(null);
  // Texte principal réécrit (null = texte d'origine) ; appliqué à l'aperçu ET à l'envoi.
  const [texte, setTexte] = useState<string | null>(null);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  // Envoi qui vient d'aboutir : le suivi se met à jour tout de suite, sans attendre la relecture.
  const [envoiFaitEtat, setEnvoiFait] = useState<{ pour: typeof suivi; le: Date } | null>(null);
  // Valable seulement tant que la fiche n'a pas été relue : un `suivi` neuf l'efface sans effet.
  const envoiFait = envoiFaitEtat && envoiFaitEtat.pour === suivi ? envoiFaitEtat.le : null;
  const [enCours, demarrer] = useTransition();
  const { demander, dialogue } = useConfirmation();
  // Renvoi du contrat signé : la liste « Ce qui part » est montrée AVANT le clic d'envoi.
  const [piecesRenvoi, setPiecesRenvoi] = useState<PiecesApercu | null>(null);
  const apercuDemande = useRef(false);
  const suiviAffiche: SuiviEnvoi = envoiFait
    ? lienEspace
      ? { ...suivi, envoiEspace: { le: envoiFait, emailLogId: null } }
      : { ...suivi, envoiDossier: { le: envoiFait, emailLogId: null } }
    : suivi;
  const envoi = envoiMisEnAvant(suiviAffiche, lienEspace);
  const relances = libelleRelances(suiviAffiche.relances);
  const lienJournal =
    envoi?.emailLogId && baseEmailsEnvoyes ? `${baseEmailsEnvoyes}/${envoi.emailLogId}` : null;
  const libelleBouton = lienEspace
    ? "Envoyer le lien de son espace"
    : "Envoyer le contrat et les documents";
  const libelleEnvoi = dejaEnvoyeLe
    ? "Renvoyer quand même"
    : lienEspace
      ? "Envoyer le lien"
      : "Envoyer le contrat et les documents";
  useEffect(() => {
    if (!apercuDirect || apercuDemande.current) return;
    apercuDemande.current = true;
    demarrer(async () => {
      const r = await appelSur(() => apercuLienAction({ apporteurId, mot: "" }));
      if (r.ok) {
        setDejaEnvoyeLe(r.dejaEnvoyeLe ?? null);
        setEmail(r.email);
      } else setRetour(r);
    });
  }, [apercuDirect, apporteurId]);
  // La fiche relue (`router.refresh`) rend un suivi neuf : c'est LUI qui fait foi, avec la ligne
  // du journal — donc « Voir l'e-mail envoyé ». L'affichage local ne sert qu'entre les deux.
  return (
    <div className="flex flex-col gap-[var(--space-admin-2)]">
      <h3 className="font-semibold">Contrat et documents</h3>
      {/* Le suivi est affiché en permanence, sans cliquer : ce qui est parti, et quand. */}
      <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        {libelleSuiviEnvoi(suiviAffiche, lienEspace)}
      </p>
      {relances ? (
        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          {relances}
        </p>
      ) : null}
      {lienJournal ? (
        <p className="text-[length:var(--text-admin-sm)]">
          <Link href={lienJournal} className="underline">
            Voir l&apos;e-mail envoyé
          </Link>
        </p>
      ) : null}
      {raisonSansEnvoi ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">{raisonSansEnvoi}</p>
      ) : (
        <>
          {!email ? (
            <>
              {lienEspace ? null : (
                <input
                  className="admin-input"
                  aria-label="Un mot personnel (facultatif)"
                  placeholder="Un mot personnel (facultatif)"
                  value={mot}
                  maxLength={500}
                  onChange={(e) => setMot(e.target.value)}
                />
              )}
              <div>
                <button
                  type="button"
                  className="admin-button-secondary"
                  disabled={enCours}
                  onClick={() =>
                    demarrer(async () => {
                      const r = await appelSur(() => apercuLienAction({ apporteurId, mot }));
                      if (r.ok) {
                        setTexte(null);
                        setDejaEnvoyeLe(r.dejaEnvoyeLe ?? null);
                        setEmail(r.email);
                      } else setRetour(r);
                    })
                  }
                >
                  {libelleBouton}
                </button>
              </div>
            </>
          ) : (
            <>
              {dejaEnvoyeLe ? (
                <p role="alert" className="text-[color:var(--color-admin-warning)]">
                  {lienEspace
                    ? `Lien de son espace déjà envoyé le ${dejaEnvoyeLe}. Confirmez seulement si vous voulez le renvoyer.`
                    : `Contrat et documents déjà envoyés le ${dejaEnvoyeLe}. Confirmez seulement si vous voulez les renvoyer.`}
                </p>
              ) : null}
              <ApercuEmail
                email={email}
                libelleEnvoyer={libelleEnvoi}
                occupe={enCours}
                onAnnuler={() => {
                  setEmail(null);
                  setTexte(null);
                }}
                texte={texte}
                onActualiserTexte={(t) =>
                  demarrer(async () => {
                    const r = await appelSur(() =>
                      apercuLienAction({ apporteurId, mot, texte: t }),
                    );
                    if (r.ok) {
                      setTexte(t);
                      setEmail(r.email);
                    } else setRetour(r);
                  })
                }
                onEnvoyer={() =>
                  demarrer(async () => {
                    const r = await appelSur(() =>
                      envoyerLienAction({
                        apporteurId,
                        mot,
                        texte,
                        confirmerRenvoi: dejaEnvoyeLe !== null,
                      }),
                    );
                    setRetour(r);
                    if (r.ok) {
                      setEmail(null);
                      setTexte(null);
                      setDejaEnvoyeLe(null);
                      // Le suivi se met à jour tout de suite, puis la fiche se relit (le
                      // journal des e-mails fait foi : « Voir l'e-mail envoyé » y renvoie).
                      setEnvoiFait({ pour: suivi, le: new Date() });
                      router.refresh();
                      apresEnvoi?.();
                    }
                  })
                }
              />
            </>
          )}
          {contratSigne && !email ? (
            <div className="flex flex-col gap-[var(--space-admin-2)]">
              {piecesRenvoi ? <PiecesQuiPartent pieces={piecesRenvoi} /> : null}
              <div className="flex flex-wrap gap-[var(--space-admin-2)]">
                <button
                  type="button"
                  className="admin-button-secondary"
                  disabled={enCours}
                  onClick={() =>
                    demarrer(async () => {
                      if (!piecesRenvoi) {
                        setRetour(null);
                        const r = await appelSur(() =>
                          apercuRenvoiContratSigneAction({ apporteurId }),
                        );
                        if (r.ok) setPiecesRenvoi(r.pieces);
                        else setRetour(r);
                        return;
                      }
                      setPiecesRenvoi(null);
                      setRetour(await appelSur(() => renvoyerContratSigneAction({ apporteurId })));
                    })
                  }
                >
                  {piecesRenvoi
                    ? "Confirmer le renvoi du contrat signé"
                    : "Renvoyer le contrat signé"}
                </button>
                {piecesRenvoi ? (
                  <button
                    type="button"
                    className="admin-button-secondary"
                    disabled={enCours}
                    onClick={() => setPiecesRenvoi(null)}
                  >
                    Annuler
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
          {lienEspace ? (
            <div>
              <button
                type="button"
                className="admin-button-danger"
                disabled={enCours}
                onClick={() =>
                  demander(
                    {
                      titre: "Révoquer et renvoyer le lien",
                      description:
                        "L'ancien lien cessera de fonctionner immédiatement et un nouveau lien sera envoyé à l'apporteur. Continuer ?",
                      destructif: true,
                      libelleConfirmer: "Révoquer et renvoyer",
                    },
                    () =>
                      demarrer(async () => {
                        setRetour(
                          await appelSur(() => revoquerEtRenvoyerLienAction({ apporteurId })),
                        );
                      }),
                  )
                }
              >
                Révoquer et renvoyer le lien
              </button>
            </div>
          ) : null}
        </>
      )}
      <MessageRetour retour={retour} />
      {dialogue}
    </div>
  );
}

export function ParrainEtNote({
  apporteurId,
  parrainId,
  parrainsPossibles,
  note,
  peutModifier = true,
  contratSigne = false,
}: {
  apporteurId: string;
  /** Le contrat est signé : rattacher un parrain demande de confirmer l'antériorité. */
  contratSigne?: boolean;
  parrainId: string | null;
  parrainsPossibles: { id: string; nom: string }[];
  note: string | null;
  /** R5 : faux, le parrain et la note se lisent sans aucun bouton (le serveur les refuserait). */
  peutModifier?: boolean;
}) {
  const [parrain, setParrain] = useState(parrainId ?? "");
  const [avantSignature, setAvantSignature] = useState(false);
  const [texte, setTexte] = useState(note ?? "");
  // N5 : la note sur laquelle on a écrit. Elle n'avance qu'après un enregistrement réussi.
  const [noteLue, setNoteLue] = useState(note);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [enCours, demarrer] = useTransition();
  if (!peutModifier)
    return (
      <div className="flex flex-col gap-[var(--space-admin-2)]">
        <p>Parrain : {parrainsPossibles.find((p) => p.id === parrainId)?.nom ?? "aucun"}</p>
        <p className="break-words whitespace-pre-wrap">Note interne : {note || "aucune"}</p>
      </div>
    );
  return (
    <div className="flex flex-col gap-[var(--space-admin-3)]">
      <label className="flex flex-col gap-[var(--space-admin-1)]">
        <span className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          Parrain (10 % sur ses commandes signées dans les 6 mois)
        </span>
        <div className="flex flex-wrap gap-[var(--space-admin-2)]">
          <select
            className="admin-select"
            value={parrain}
            onChange={(e) => {
              setParrain(e.target.value);
              // L'attestation vaut pour UN nom : elle ne suit pas vers un autre.
              setAvantSignature(false);
            }}
            disabled={enCours}
          >
            <option value="">Aucun</option>
            {parrainsPossibles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nom}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="admin-button-secondary"
            disabled={enCours || parrain === (parrainId ?? "")}
            onClick={() =>
              demarrer(async () =>
                setRetour(
                  await appelSur(() =>
                    rattacherParrainAction({
                      apporteurId,
                      parrainId: parrain || null,
                      ...(avantSignature ? { presenteAvantSignature: true } : {}),
                    }),
                  ),
                ),
              )
            }
          >
            Enregistrer
          </button>
        </div>
      </label>
      {contratSigne && parrain && parrain !== (parrainId ?? "") ? (
        <label className="flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
          <input
            type="checkbox"
            checked={avantSignature}
            onChange={(e) => setAvantSignature(e.target.checked)}
          />
          Il l&apos;avait présentée avant sa signature
        </label>
      ) : null}
      <label className="flex flex-col gap-[var(--space-admin-1)]">
        <span className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          Note interne
        </span>
        <textarea
          className="admin-textarea min-h-[80px]"
          value={texte}
          maxLength={5000}
          onChange={(e) => setTexte(e.target.value)}
        />
        <div>
          <button
            type="button"
            className="admin-button-secondary"
            disabled={enCours}
            onClick={() =>
              demarrer(async () => {
                const r = await appelSur(() =>
                  enregistrerNoteAction({ apporteurId, note: texte, noteLue }),
                );
                if (r.ok) setNoteLue(texte.slice(0, 5000) || null);
                setRetour(r);
              })
            }
          >
            Enregistrer la note
          </button>
        </div>
      </label>
      <MessageRetour retour={retour} />
    </div>
  );
}

export function NouvelApporteurForm({ base }: { base: string }) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [v, setV] = useState({ prenom: "", nom: "", email: "", telephone: "" });
  // Fiche candidat choisie dans la recherche : le dossier y sera RELIÉ (07/10).
  const [fiche, setFiche] = useState<CandidatTrouve | null>(null);
  const [recherche, setRecherche] = useState("");
  const [trouves, setTrouves] = useState<CandidatTrouve[]>([]);
  // Cochée par défaut : l'aperçu de « Votre contrat d'apporteur, en ligne » s'ouvre aussitôt.
  const [envoyerLien, setEnvoyerLien] = useState(true);
  const [cree, setCree] = useState<string | null>(null);
  const [existant, setExistant] = useState<{ apporteurId: string; message: string } | null>(null);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [enCours, demarrer] = useTransition();
  const [, demarrerRecherche] = useTransition();
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null);
  const derniere = useRef(0);
  function chercher(q: string) {
    setRecherche(q);
    if (minuterie.current) clearTimeout(minuterie.current);
    const numero = ++derniere.current;
    minuterie.current = setTimeout(() => {
      demarrerRecherche(async () => {
        const r = await appelSur(() => rechercherCandidatsApporteursAction(q));
        // Une réponse arrivée après une frappe plus récente est ignorée.
        if (numero === derniere.current) setTrouves(r.ok ? r.candidats : []);
      });
    }, 300);
  }
  if (!ouvert) {
    return (
      <button type="button" className="admin-button" onClick={() => setOuvert(true)}>
        Nouvel apporteur
      </button>
    );
  }
  if (cree) {
    return (
      <div className="flex flex-col gap-[var(--space-admin-2)]">
        <p role="status">Dossier ouvert. Relisez l&apos;e-mail avant de l&apos;envoyer.</p>
        <EnvoiLienDossier
          apporteurId={cree}
          apercuDirect
          apresEnvoi={() => router.push(`${base}/${cree}`)}
        />
        <div>
          <a className="admin-button-secondary" href={`${base}/${cree}`}>
            Ouvrir sa fiche sans envoyer
          </a>
        </div>
      </div>
    );
  }
  const champs = {
    prenom: "Prénom",
    nom: "Nom",
    email: "E-mail",
    telephone: "Téléphone (facultatif)",
  } as const;
  return (
    <form
      className="flex flex-col gap-[var(--space-admin-2)]"
      onSubmit={(e) => {
        e.preventDefault();
        setExistant(null);
        setRetour(null);
        demarrer(async () => {
          const r = await appelSur(() =>
            ouvrirDossierManuelAction({
              ...v,
              telephone: v.telephone || null,
              submissionId: fiche?.submissionId ?? null,
            }),
          );
          if (r.ok) {
            if (envoyerLien) setCree(r.apporteurId);
            else router.push(`${base}/${r.apporteurId}`);
          } else if ("existant" in r && r.existant) {
            setExistant({ apporteurId: r.existant.apporteurId, message: r.message });
          } else setRetour(r);
        });
      }}
    >
      <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        Ouvre le dossier en ligne de l&apos;apporteur (contrat, IBAN, pièces, signature). Aucun
        e-mail ne part sans votre confirmation.
      </p>
      <div className="flex flex-wrap items-end gap-[var(--space-admin-2)]">
        <input
          className="admin-input"
          aria-label="Rechercher une fiche de candidat apporteur"
          placeholder="Rechercher une fiche candidat (nom, e-mail, téléphone)"
          value={recherche}
          onChange={(e) => chercher(e.target.value)}
        />
      </div>
      {trouves.length > 0 && !fiche ? (
        <ul aria-label="Fiches de candidats trouvées" className="flex flex-col gap-1">
          {trouves.map((c) => (
            <li key={c.submissionId}>
              <button
                type="button"
                className="admin-button-secondary"
                onClick={() => {
                  setFiche(c);
                  setV({ prenom: c.prenom, nom: c.nom, email: c.email, telephone: c.telephone });
                }}
              >
                {[c.prenom, c.nom].filter(Boolean).join(" ") || "Sans nom"} · {c.email} · reçue le{" "}
                {c.recueLe}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {fiche ? (
        <p className="text-[length:var(--text-admin-sm)]">
          Le dossier sera relié à la fiche candidat de {fiche.prenom} {fiche.nom}.{" "}
          <button type="button" className="underline" onClick={() => setFiche(null)}>
            Ne pas relier
          </button>
        </p>
      ) : null}
      <div className="flex flex-wrap items-end gap-[var(--space-admin-2)]">
        {(["prenom", "nom", "email", "telephone"] as const).map((k) => (
          <input
            key={k}
            className="admin-input"
            aria-label={champs[k]}
            placeholder={champs[k]}
            type={k === "email" ? "email" : "text"}
            required={k !== "telephone"}
            value={v[k]}
            onChange={(e) => {
              setV({ ...v, [k]: e.target.value });
              // Adresse ou nom modifiés : ce n'est plus la fiche choisie, le lien est défait.
              if (k === "email" || k === "nom" || k === "prenom") setFiche(null);
            }}
          />
        ))}
      </div>
      <label className="flex items-center gap-2 text-[length:var(--text-admin-sm)]">
        <input
          type="checkbox"
          checked={envoyerLien}
          onChange={(e) => setEnvoyerLien(e.target.checked)}
        />
        Envoyer tout de suite le lien du dossier (aperçu de l&apos;e-mail avant l&apos;envoi)
      </label>
      {existant ? (
        <p role="alert" className="text-[color:var(--color-admin-warning)]">
          {existant.message}{" "}
          <a className="underline" href={`${base}/${existant.apporteurId}`}>
            Ouvrir sa fiche
          </a>
        </p>
      ) : null}
      <div className="flex flex-wrap gap-[var(--space-admin-2)]">
        <button type="submit" className="admin-button" disabled={enCours}>
          Ouvrir son dossier
        </button>
        <button type="button" className="admin-button-secondary" onClick={() => setOuvert(false)}>
          Annuler
        </button>
      </div>
      <MessageRetour retour={retour} />
    </form>
  );
}
