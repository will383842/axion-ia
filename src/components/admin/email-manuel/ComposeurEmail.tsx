"use client";
// use-client: formulaire, aperçu, envoi de fichiers depuis le navigateur.
//
// Le composeur. Un seul bouton principal à la fois : « Voir l'aperçu », puis « Envoyer ». Le
// destinataire se choisit dans la liste des contacts de la fiche (aucune saisie libre). L'aperçu est
// le rendu FIGÉ que le worker enverra tel quel : toute modification le périme. Une personne bloquée
// (opposition, effacement, rebond) n'a ni aperçu ni bouton « Envoyer ». Le serveur refait tous les
// contrôles : ceci ne fait que les montrer.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { LecteurEmail } from "@/components/admin/ui/LecteurEmail";
import { rendreLiensInertes } from "@/lib/email/apercu-lecteur";
import {
  annoncerPiecesAction,
  apercuAction,
  envoyerAction,
  finaliserPiecesAction,
  ouvrirComposeurAction,
  retirerPieceAction,
} from "@/features/email-manuel/actions";
import type {
  ApercuFige,
  DestinatairePossible,
  PieceMontree,
  VueBrouillon,
} from "@/features/email-manuel/types";
import type { EntiteDestinataire } from "@/server/email-manuel/destinataires";
import { TYPE_ENVOI_PIECE_JOINTE } from "@/lib/contact/pieces-jointes";
import { OBJET_MAX } from "@/lib/email-manuel/composeur";

interface Props {
  entiteType: EntiteDestinataire;
  entiteId: string;
  projetId?: string;
  onFermer: () => void;
}

const champ =
  "w-full rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)] px-3 py-2 text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]";
const etiquette =
  "mb-1 block text-[length:var(--text-admin-xs)] font-medium text-[color:var(--color-admin-fg-muted)]";
const rouge = "text-[color:var(--color-admin-error)]";

const PANNE = "La demande n'a pas abouti. Vérifiez la connexion, puis réessayez.";
const panneEnvoi = (historique: string) =>
  `On ne sait pas si l'envoi a été lancé : regardez l'historique (${historique}) avant de recommencer.`;

/**
 * Ce que l'écran exige d'un destinataire : l'identifiant de l'adresse et le blocage. Pour une
 * personne bloquée, le serveur peut ne rien envoyer d'autre (ni nom, ni adresse, ni salutation).
 */
type Destinataire = Pick<DestinatairePossible, "adresseId" | "blocage"> &
  Partial<Pick<DestinatairePossible, "nom" | "email" | "salutation" | "avertissement">>;

/** Après un de ces refus, le brouillon n'est plus reprenable : le composeur se fige. */
const REFUS_SANS_REPRISE: ReadonlySet<string> = new Set([
  "file",
  "file_incertaine",
  "autre_message",
]);

function libelleDestinataire(d: Destinataire, rang: number): string {
  const connu = [d.nom, d.email].filter(Boolean).join(" — ");
  return connu || `Personne bloquée (${rang})`;
}

function cleAleatoire(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

export default function ComposeurEmail({ entiteType, entiteId, projetId, onFermer }: Props) {
  const routeur = useRouter();
  // La fiche client range l'historique dans un onglet ; les autres l'affichent sous le bouton.
  const ficheClient = entiteType === "Client" || entiteType === "ClientContact";
  const ou = projetId
    ? "dans l'historique de la prestation"
    : ficheClient
      ? "dans l'onglet E-mails de la fiche"
      : "dans l'historique de la fiche";
  const dialogue = useRef<HTMLDialogElement | null>(null);
  const continuer = useRef<HTMLButtonElement | null>(null);
  const terminer = useRef<HTMLButtonElement | null>(null);
  const zoneApercu = useRef<HTMLElement | null>(null);
  const champFichiers = useRef<HTMLInputElement | null>(null);
  /** Ce qui avait le focus quand la question « perdre le texte ? » s'est ouverte. */
  const avantQuestion = useRef<HTMLElement | null>(null);
  const fichierRetire = useRef(false);
  const zoneErreur = useRef<HTMLParagraphElement | null>(null);
  /** Un aperçu ou un envoi refusé : le bouton actionné disparaît, le focus va sur le message. */
  const focusErreur = useRef(false);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  /**
   * « retrouver » : l'e-mail est dans l'historique ; « autre » : ce texte-ci n'est pas parti ;
   * « perdu » : pas de réponse, la demande a pu ne jamais arriver.
   */
  const [fige, setFige] = useState<"retrouver" | "autre" | "perdu" | null>(null);
  const [cle] = useState(cleAleatoire);
  const [enCours, demarrer] = useTransition();
  const [brouillon, setBrouillon] = useState<VueBrouillon | null>(null);
  const [destinataires, setDestinataires] = useState<ReadonlyArray<Destinataire>>([]);
  const [pieces, setPieces] = useState<ReadonlyArray<PieceMontree>>([]);
  const [adresseId, setAdresseId] = useState("");
  const [objet, setObjet] = useState("");
  const [corps, setCorps] = useState("");
  const [apercu, setApercu] = useState<ApercuFige | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [parti, setParti] = useState(false);
  const [confirmation, setConfirmation] = useState(false);

  const choisi = destinataires.find((d) => d.adresseId === adresseId);
  const blocage = choisi?.blocage ?? null;
  // Le message n'a-t-il encore que ce qui a été posé d'office (une salutation, ou rien) ?
  const intact = [brouillon?.corpsSource, ...destinataires.map((d) => d.salutation)].some(
    (t) => t !== undefined && t.trim() === corps.trim(),
  );
  // Y a-t-il quelque chose à perdre ? La salutation posée d'office ne compte pas.
  const saisie =
    !parti &&
    fige !== "retrouver" &&
    brouillon !== null &&
    (objet.trim() !== "" || pieces.length > 0 || (corps.trim() !== "" && !intact));

  useEffect(() => {
    dialogue.current?.showModal();
    let annule = false;
    ouvrirComposeurAction({
      entiteType,
      entiteId,
      cleIdempotence: cle,
      ...(projetId ? { projetId } : {}),
    })
      .then((r) => {
        if (annule) return;
        if (!r.ok) {
          setErreur(r.message);
          return;
        }
        setBrouillon(r.brouillon);
        setDestinataires(r.destinataires);
        setPieces(r.pieces);
        setAdresseId(
          r.brouillon.adresseId ??
            (r.destinataires.find((d) => d.blocage === null) ?? r.destinataires[0])?.adresseId ??
            "",
        );
        setObjet(r.brouillon.objet);
        setCorps(r.brouillon.corpsSource);
      })
      .catch(() => {
        if (!annule) setErreur(PANNE);
      });
    return () => {
      annule = true;
    };
  }, [entiteType, entiteId, projetId, cle]);

  // Recharger ou quitter la page perdrait aussi le texte.
  useEffect(() => {
    if (!saisie) return;
    const retenir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", retenir);
    return () => window.removeEventListener("beforeunload", retenir);
  }, [saisie]);

  useEffect(() => {
    if (confirmation) continuer.current?.focus();
    else avantQuestion.current?.focus();
  }, [confirmation]);

  // Le bouton actionné est désactivé puis remplacé : sans cela, le focus clavier se perd.
  // L'aperçu reçoit le focus, pas « Envoyer » : un second appui sur Entrée ne doit rien envoyer.
  useEffect(() => {
    if (apercu) zoneApercu.current?.focus();
  }, [apercu]);
  useEffect(() => {
    if (parti) terminer.current?.focus();
  }, [parti]);
  useEffect(() => {
    if (enCours || !fichierRetire.current) return;
    fichierRetire.current = false;
    champFichiers.current?.focus();
  }, [enCours]);
  useEffect(() => {
    if (enCours || !erreur || !focusErreur.current) return;
    focusErreur.current = false;
    zoneErreur.current?.focus();
  }, [enCours, erreur]);

  const demanderFermeture = () => {
    // Fermer ne retient pas un envoi demandé : on ne laisse pas croire le contraire.
    if (envoiEnCours) return;
    if (!saisie) {
      dialogue.current?.close();
      return;
    }
    if (!confirmation) avantQuestion.current = document.activeElement as HTMLElement | null;
    setConfirmation(true);
  };
  // Échap ferme la question si elle est posée, sinon demande la fermeture.
  const echapper = () => {
    if (confirmation) setConfirmation(false);
    else demanderFermeture();
  };

  // Échap est écouté sur le document : quand le bouton actionné est désactivé, le focus retombe hors
  // de la fenêtre, et Chromium fermerait celle-ci au second appui sans rien demander.
  const surEchap = useRef(echapper);
  useEffect(() => {
    surEchap.current = echapper;
  });
  useEffect(() => {
    const ecouter = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      surEchap.current();
    };
    document.addEventListener("keydown", ecouter);
    return () => document.removeEventListener("keydown", ecouter);
  }, []);

  // Tout changement du texte, du destinataire ou des pièces périme l'aperçu.
  const modifie = (action: () => void) => {
    setApercu(null);
    setErreur(null);
    action();
  };

  const changerDestinataire = (suivant: string) =>
    modifie(() => {
      const nouveau = destinataires.find((d) => d.adresseId === suivant);
      // La salutation suit la personne choisie : tout le message s'il n'a qu'elle, sinon la seule
      // première ligne, et seulement si elle est encore une salutation posée d'office.
      const [premiere = "", ...suite] = corps.split("\n");
      if (nouveau?.salutation && intact) {
        setCorps(`${nouveau.salutation}\n\n`);
      } else if (
        nouveau?.salutation &&
        destinataires.some((d) => d.salutation?.trim() === premiere.trim())
      ) {
        setCorps([nouveau.salutation, ...suite].join("\n"));
      }
      setAdresseId(suivant);
    });

  const lancer = (action: () => Promise<void>, panne = PANNE) =>
    demarrer(async () => {
      try {
        await action();
      } catch {
        setErreur(panne);
      }
    });

  const voirApercu = () =>
    lancer(async () => {
      if (!brouillon) return;
      setErreur(null);
      focusErreur.current = true;
      const r = await apercuAction({
        emailManuelId: brouillon.id,
        adresseId,
        objet,
        corpsSource: corps,
      });
      if (!r.ok) {
        setApercu(null);
        setErreur(r.message);
        return;
      }
      focusErreur.current = false;
      setApercu(r);
    });

  const envoyer = () => {
    setConfirmation(false);
    setEnvoiEnCours(true);
    focusErreur.current = true;
    demarrer(async () => {
      try {
        if (!brouillon || !apercu) return;
        const r = await envoyerAction({ emailManuelId: brouillon.id, empreinte: apercu.empreinte });
        // L'historique de la fiche change aussi après un échec (« Réessayer »).
        routeur.refresh();
        if (!r.ok) {
          setApercu(null);
          setErreur(r.message);
          if (r.refus && REFUS_SANS_REPRISE.has(r.refus)) {
            setFige(r.refus === "autre_message" ? "autre" : "retrouver");
          }
          return;
        }
        focusErreur.current = false;
        setParti(true);
      } catch {
        // Réponse perdue : l'envoi a pu avoir lieu, ou non. Jamais de second essai depuis cette
        // fenêtre, et le texte reste protégé à la fermeture.
        setApercu(null);
        setErreur(panneEnvoi(ficheClient ? "onglet E-mails" : "sur cette fiche"));
        setFige("perdu");
        // Hors ligne, Next remplace un rafraîchissement raté par un rechargement de la page : le
        // texte à copier serait perdu.
        if (navigator.onLine) routeur.refresh();
      } finally {
        setEnvoiEnCours(false);
      }
    });
  };

  const ajouterFichiers = (fichiers: ReadonlyArray<File>) =>
    lancer(async () => {
      if (!brouillon || fichiers.length === 0) return;
      setApercu(null);
      setErreur(null);
      const annonce = await annoncerPiecesAction({
        emailManuelId: brouillon.id,
        pieces: fichiers.map((f) => ({ nom: f.name, taille: f.size })),
      });
      if (!annonce.ok) {
        setErreur(annonce.message);
        return;
      }
      // Affichées dès l'annonce : si la suite échoue, on peut encore les retirer.
      setPieces((avant) => [
        ...avant,
        ...annonce.envois.map((e) => ({
          id: e.id,
          nomFichier: e.nomFichier,
          tailleOctets: e.taille,
          prete: false,
        })),
      ]);
      let rate = false;
      for (const [i, envoi] of annonce.envois.entries()) {
        const f = fichiers[i];
        if (!f) continue;
        try {
          const rep = await fetch(envoi.url, {
            method: "PUT",
            // Le type est signé dans l'adresse d'envoi : un autre est refusé par le stockage.
            headers: { "Content-Type": TYPE_ENVOI_PIECE_JOINTE },
            body: f,
          });
          if (!rep.ok) rate = true;
        } catch {
          rate = true;
        }
      }
      // Toujours finaliser : ce qui n'est pas arrivé est noté « non reçu ».
      const fin = await finaliserPiecesAction({
        emailManuelId: brouillon.id,
        jeton: annonce.jeton,
      });
      if (!fin.ok) {
        setErreur(fin.message);
        return;
      }
      setPieces(fin.joignables);
      const refuse = fin.pieces.find((p) => p.statut !== "acceptee" && p.message);
      if (refuse?.message) setErreur(refuse.message);
      else if (rate) setErreur("Un fichier n'a pas pu être envoyé. Réessayez.");
    });

  const retirer = (pieceId: string) =>
    lancer(async () => {
      if (!brouillon) return;
      setApercu(null);
      setErreur(null);
      const r = await retirerPieceAction({ emailManuelId: brouillon.id, pieceId });
      if (!r.ok) {
        setErreur(r.message);
        // Pièce jamais prête et introuvable au serveur : elle ne compte plus, on l'enlève.
        if (r.refus === "inconnu") {
          setPieces((avant) => avant.filter((p) => p.id !== pieceId || p.prete !== false));
        }
        return;
      }
      setPieces(r.joignables);
      fichierRetire.current = true;
    });

  return (
    <dialog
      ref={dialogue}
      aria-labelledby="em-titre"
      onClose={onFermer}
      onCancel={(e) => {
        // « cancel » remonte : fermer le choix de fichiers ne doit pas fermer la fenêtre.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        echapper();
      }}
      className="m-auto w-[min(56rem,96vw)] rounded-[var(--radius-admin-lg)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)] p-0 text-left font-normal text-[color:var(--color-admin-fg)] backdrop:bg-black/40"
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="em-titre" className="text-[length:var(--text-admin-lg)] font-semibold">
            Écrire un e-mail
          </h2>
          <button
            type="button"
            className="admin-button-ghost"
            disabled={envoiEnCours}
            onClick={demanderFermeture}
          >
            Fermer
          </button>
        </div>

        {confirmation ? (
          <div
            role="alertdialog"
            aria-labelledby="em-perte"
            className="flex flex-wrap items-center gap-3 rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] p-3"
          >
            <p id="em-perte" className={rouge}>
              Si vous fermez, ce que vous avez écrit sera perdu.
            </p>
            <button
              ref={continuer}
              type="button"
              className="admin-button"
              onClick={() => setConfirmation(false)}
            >
              Continuer d&apos;écrire
            </button>
            <button
              type="button"
              className="admin-button-ghost"
              onClick={() => dialogue.current?.close()}
            >
              Fermer et perdre le texte
            </button>
          </div>
        ) : null}

        {parti ? (
          <div role="status" className="flex flex-col gap-3">
            <p>
              C&apos;est parti : l&apos;e-mail est en cours d&apos;envoi. Vous le retrouvez {ou}.
            </p>
            <div>
              <button
                ref={terminer}
                type="button"
                className="admin-button"
                onClick={() => dialogue.current?.close()}
              >
                Terminer
              </button>
            </div>
          </div>
        ) : !brouillon ? (
          erreur ? (
            <p role="alert" className={rouge}>
              {erreur}
            </p>
          ) : (
            <p role="status">Ouverture…</p>
          )
        ) : (
          <>
            {/* Figé pendant une demande : l'aperçu reçu est celui de ce qui est à l'écran. */}
            <fieldset disabled={enCours} className="flex min-w-0 flex-col gap-4">
              <div>
                <label className={etiquette} htmlFor="em-destinataire">
                  À qui ?
                </label>
                <select
                  id="em-destinataire"
                  className={champ}
                  value={adresseId}
                  disabled={fige !== null}
                  aria-describedby={blocage !== null ? "em-blocage" : undefined}
                  onChange={(e) => changerDestinataire(e.target.value)}
                >
                  {destinataires.map((d, i) => (
                    <option key={d.adresseId} value={d.adresseId}>
                      {libelleDestinataire(d, i + 1)}
                    </option>
                  ))}
                </select>
                {choisi?.avertissement ? (
                  <p className="mt-1 text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-warning)]">
                    {choisi.avertissement}
                  </p>
                ) : null}
                {blocage !== null ? (
                  <p id="em-blocage" role="alert" className={`mt-1 ${rouge}`}>
                    {blocage}
                  </p>
                ) : null}
              </div>

              <div>
                <label className={etiquette} htmlFor="em-objet">
                  Objet
                </label>
                <input
                  id="em-objet"
                  className={champ}
                  value={objet}
                  readOnly={fige !== null}
                  maxLength={OBJET_MAX}
                  onChange={(e) => modifie(() => setObjet(e.target.value))}
                />
              </div>

              <div>
                <label className={etiquette} htmlFor="em-message">
                  Message
                </label>
                <textarea
                  id="em-message"
                  className={champ}
                  rows={10}
                  value={corps}
                  readOnly={fige !== null}
                  onChange={(e) => modifie(() => setCorps(e.target.value))}
                />
              </div>

              <div>
                <label className={etiquette} htmlFor="em-fichiers">
                  Fichiers joints (5 au plus, 10 Mo en tout)
                </label>
                {pieces.length > 0 ? (
                  <ul className="mb-2 flex flex-col gap-1">
                    {pieces.map((p) => (
                      <li
                        key={p.id}
                        className="flex items-center justify-between gap-2 text-[length:var(--text-admin-sm)]"
                      >
                        <span className="min-w-0 break-all">
                          {p.nomFichier} · {Math.max(1, Math.round(p.tailleOctets / 1024))} Ko
                          {p.prete === false ? (
                            <span className="block break-normal text-[color:var(--color-admin-warning)]">
                              {enCours
                                ? "Vérification en cours…"
                                : "Pas vérifié : retirez-le, puis ajoutez-le à nouveau."}
                            </span>
                          ) : null}
                        </span>
                        <button
                          type="button"
                          className="admin-button-ghost shrink-0"
                          disabled={fige !== null}
                          aria-label={`Retirer ${p.nomFichier}`}
                          onClick={() => retirer(p.id)}
                        >
                          Retirer
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <input
                  ref={champFichiers}
                  id="em-fichiers"
                  type="file"
                  multiple
                  className="max-w-full"
                  disabled={fige !== null}
                  accept=".pdf,.docx,.xlsx,.pptx,.odt,.txt,.csv,.png,.jpg,.jpeg"
                  onChange={(e) => {
                    ajouterFichiers(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
              </div>
            </fieldset>

            {erreur ? (
              <p ref={zoneErreur} tabIndex={-1} role="alert" className={rouge}>
                {erreur}
              </p>
            ) : null}

            {apercu ? (
              <section
                ref={zoneApercu}
                tabIndex={-1}
                aria-label="Aperçu exact"
                className="flex flex-col gap-3"
              >
                <p className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                  Voici l&apos;e-mail qui partira. Les liens personnels sont masqués ici.
                </p>
                <LecteurEmail
                  // Liens retirés du document, pas seulement insensibles à la souris : au clavier,
                  // Entrée ouvrirait sinon le lien d'opposition du destinataire.
                  html={rendreLiensInertes(apercu.html)}
                  objet={apercu.objet}
                  a={choisi?.email}
                  piecesJointes={apercu.pieces.map((p) => p.nomFichier)}
                  titre="Aperçu exact de l'e-mail"
                  liensInertes
                />
              </section>
            ) : null}

            {fige !== null ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p>
                  {fige === "autre"
                    ? `Retrouvez le message parti ${ou}.`
                    : fige === "perdu"
                      ? "S'il n'y est pas dans quelques minutes, il n'est pas parti : copiez votre texte avant de fermer."
                      : `Retrouvez-le ${ou}.`}
                </p>
                <button type="button" className="admin-button" onClick={demanderFermeture}>
                  Terminer
                </button>
              </div>
            ) : blocage === null ? (
              <div className="flex justify-end gap-3">
                {apercu ? (
                  <button
                    type="button"
                    className="admin-button"
                    disabled={enCours}
                    onClick={envoyer}
                  >
                    {enCours ? "Envoi…" : "Envoyer"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="admin-button"
                    disabled={enCours || objet.trim().length < 2 || corps.trim().length < 2}
                    onClick={voirApercu}
                  >
                    {enCours ? "Un instant…" : "Voir l'aperçu"}
                  </button>
                )}
              </div>
            ) : null}
          </>
        )}
      </div>
    </dialog>
  );
}
