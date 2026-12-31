/**
 * Espace stagiaire v2027 (à faire, formations, documents, supports, compte) : présentation seulement.
 * Les données arrivent déjà chargées par la coquille (`chargerEspaceStagiaire`, jeton, cookie, requêtes inchangés) ;
 * les formulaires existants (questionnaires, adaptation, droits RGPD) sont passés en `children`, tels quels.
 * Serveur seulement, aucun JavaScript client ajouté.
 */
import type { ReactNode } from "react";
import Link from "next/link";

import type { EspaceStagiaire } from "@/server/qualiopi/portail/portail-service";

import { EnTete, Etat, FeuilleDate, Ico, LienEcrire } from "./pieces";

const date = (d: Date) =>
  new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  }).format(d);
const dateCourte = (d: Date) =>
  new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Paris",
  }).format(d);

export function plage(debut: Date, fin: Date | null): string {
  if (!fin || debut.getTime() === fin.getTime()) return date(debut);
  return `Du ${date(debut)} au ${date(fin)}`;
}

/** Jour calendaire à Paris, comparable comme un texte (« 2027-03-11 »). */
const jourParis = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Europe/Paris",
  }).format(d);

/** Où en est une formation d'après ses seules dates (le dernier jour compte encore comme « en cours »). */
function moment(f: { dateDebut: Date; dateFin: Date | null }, maintenant: Date) {
  const jour = jourParis(maintenant);
  if (jourParis(f.dateFin ?? f.dateDebut) < jour) return "finie" as const;
  return jourParis(f.dateDebut) > jour ? ("a-venir" as const) : ("en-cours" as const);
}

const INTERROMPUE = ["abandon", "exclu"];

/**
 * La formation de la carte « Votre formation » : celle en cours, sinon la prochaine, sinon la dernière finie.
 * Une formation interrompue ne sort que s'il n'y en a pas d'autre.
 */
export function formationAMontrer<
  T extends { dateDebut: Date; dateFin: Date | null; statut: string },
>(formations: ReadonlyArray<T>, maintenant: Date = new Date()): T | undefined {
  const suivies = formations.filter((f) => !INTERROMPUE.includes(f.statut));
  const parDebut = [...suivies].sort((a, b) => a.dateDebut.getTime() - b.dateDebut.getTime());
  const a = (m: ReturnType<typeof moment>) => parDebut.filter((f) => moment(f, maintenant) === m);
  return a("en-cours")[0] ?? a("a-venir")[0] ?? a("finie").at(-1) ?? formations[0];
}

/* ───────────── À faire ───────────── */

export interface ActionAFaire {
  id: string;
  titre: string;
  aide: string;
  meta: string;
  /** Le formulaire existant du questionnaire (client), inchangé. */
  formulaire: ReactNode;
}

export function AFaire2027({
  prenom,
  actions,
  prochaine,
  locale,
  reclamation,
}: {
  prenom: string;
  actions: ReadonlyArray<ActionAFaire>;
  prochaine: { titre: string; dateDebut: Date; dateFin: Date | null } | undefined;
  locale: string;
  /** `LienDepotReclamation` existant (rendu seulement si le dépôt en ligne est ouvert). */
  reclamation: ReactNode;
}) {
  const phrase =
    actions.length === 0
      ? "Vous n’avez rien à faire pour le moment."
      : actions.length === 1
        ? "Une chose vous attend."
        : `${actions.length} choses vous attendent.`;
  const cote = (
    <div className="cote">
      {prochaine ? (
        <div className="card seance">
          <p className="surt">Votre formation</p>
          <div className="row">
            <FeuilleDate date={prochaine.dateDebut} />
            <div className="grow">
              <h3>{prochaine.titre}</h3>
              <p className="m">{plage(prochaine.dateDebut, prochaine.dateFin)}</p>
              <p style={{ marginTop: 10 }}>
                <Link
                  className="lnk"
                  href={`/${locale}/portail/mon-espace/formations`}
                  prefetch={false}
                >
                  Voir le détail
                  <Ico n="chev" />
                </Link>
              </p>
            </div>
          </div>
        </div>
      ) : null}
      {reclamation ? <p className="micro">{reclamation}</p> : null}
    </div>
  );
  return (
    <>
      <EnTete
        scene="afaire"
        titre={{ avant: "Bonjour ", accent: prenom }}
        phrase={
          actions.length === 0 ? (
            phrase
          ) : (
            // Les formulaires se remplacent sur place par leur « Merci » : la feuille de style choisit la phrase juste
            // (`:has`), sans rechargement ni JavaScript.
            <>
              <span className="af-avant">{phrase}</span>
              <span className="af-suite">C’est envoyé. Vous pouvez continuer ci-dessous.</span>
              <span className="af-fini">C’est envoyé. Vous êtes à jour.</span>
            </>
          )
        }
      />
      {actions.length === 0 ? (
        <>
          <Etat
            ton="ok"
            icone="ok"
            niveau={2}
            titre="Vous êtes à jour"
            phrase="Vos questionnaires apparaissent ici dès qu’ils sont ouverts."
          >
            <Link
              className="btn s"
              href={`/${locale}/portail/mon-espace/documents`}
              prefetch={false}
            >
              <Ico n="doc" />
              Voir mes documents
            </Link>
          </Etat>
          {prochaine || reclamation ? <div className="grid2 grid2-bas">{cote}</div> : null}
        </>
      ) : (
        <div className="grid2">
          <div>
            {actions.map((a) => (
              <section className="card ouvert" key={a.id} aria-label={a.titre}>
                <div className="row">
                  <span className="pic t-or">
                    <Ico n="pen" />
                  </span>
                  <div className="grow">
                    <h2>{a.titre}</h2>
                    <p className="m">{a.meta}</p>
                    <p className="m">{a.aide}</p>
                  </div>
                </div>
                <div className="reprise formu">{a.formulaire}</div>
              </section>
            ))}
          </div>
          {cote}
        </div>
      )}
    </>
  );
}

/* ───────────── Mes formations ───────────── */

const ETATS: Record<string, { libelle: string; ton: "att" | "neu"; icone: "clock" | "info" }> = {
  planifiee: { libelle: "Inscrit(e)", ton: "neu", icone: "info" },
  presente: { libelle: "En cours", ton: "att", icone: "clock" },
  abandon: { libelle: "Interrompue", ton: "neu", icone: "info" },
  exclu: { libelle: "Interrompue", ton: "neu", icone: "info" },
};
const TERMINEE = { libelle: "Terminée", ton: "ok", icone: "ok" } as const;

export function Formations2027({
  espace,
  maintenant = new Date(),
}: {
  espace: EspaceStagiaire;
  maintenant?: Date;
}) {
  return (
    <>
      <EnTete
        scene="formations"
        titre={{ avant: "Mes ", accent: "formations" }}
        phrase="Les formations auxquelles vous êtes inscrit(e), et leurs dates."
      />
      {espace.formations.length === 0 ? (
        <Etat
          ton="neu"
          icone="cal"
          niveau={2}
          titre="Aucune formation enregistrée"
          phrase="Dès que votre inscription sera enregistrée, votre formation apparaîtra ici avec ses dates."
        />
      ) : (
        <ul className="liste">
          {espace.formations.map((f, i) => {
            // « Présent(e) » reste le statut de l'inscription après la fin : les dates disent que c'est terminé.
            const e =
              f.statut === "presente" && moment(f, maintenant) === "finie"
                ? TERMINEE
                : (ETATS[f.statut] ?? {
                    libelle: f.statut,
                    ton: "neu" as const,
                    icone: "info" as const,
                  });
            return (
              <li className="card" key={`${f.titre}-${i}`}>
                <div className="item">
                  <div className="row grow">
                    <FeuilleDate date={f.dateDebut} />
                    <div className="grow">
                      <h2>{f.titre}</h2>
                      <p className="m">{plage(f.dateDebut, f.dateFin)}</p>
                    </div>
                  </div>
                  <span className={`tag ${e.ton}`}>
                    <Ico n={e.icone} />
                    {e.libelle}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* ───────────── Mes documents ───────────── */

const LIBELLES_ATTESTATION: Record<string, string> = {
  attestation: "Attestation de formation",
  attestation_partielle: "Attestation de suivi partiel",
  certificat_realisation: "Certificat de réalisation",
};
const LIBELLES_PIECE: Record<string, string> = {
  programme: "Programme de la formation",
  reglement_interieur: "Règlement intérieur",
  livret_accueil: "Livret d’accueil",
  convocation: "Convocation",
};

function Segment({
  locale,
  actif,
  supportsOuverts,
}: {
  locale: string;
  actif: "documents" | "supports";
  supportsOuverts: boolean;
}) {
  if (!supportsOuverts) return null;
  const c = (k: string) => (k === actif ? ({ "aria-current": "page" } as const) : {});
  return (
    <nav className="seg" aria-label="Documents et supports">
      <a href={`/${locale}/portail/mon-espace/documents`} {...c("documents")}>
        Documents
      </a>
      <a href={`/${locale}/portail/mon-espace/supports`} {...c("supports")}>
        Supports
      </a>
    </nav>
  );
}

export function Documents2027({
  espace,
  locale,
  supportsOuverts,
  lienPiece,
}: {
  espace: EspaceStagiaire;
  locale: string;
  supportsOuverts: boolean;
  /** Même fonction que l'ancienne page (route tracée ou URL signée) : l'adresse du lien n'est pas recalculée ici. */
  lienPiece: (piece: { pdfUrl: string | null; ouvertureId?: string }) => string;
}) {
  const rien = espace.attestations.length === 0 && espace.pieces.length === 0;
  const groupes: { titre: string; pieces: typeof espace.pieces }[] = [];
  for (const piece of espace.pieces) {
    const g = groupes.find((x) => x.titre === piece.sessionTitre);
    if (g) g.pieces.push(piece);
    else groupes.push({ titre: piece.sessionTitre, pieces: [piece] });
  }
  const Dl = ({ href }: { href: string }) => (
    <a className="lnk" href={href} target="_blank" rel="noopener noreferrer">
      <Ico n="dl" />
      Télécharger
    </a>
  );
  return (
    <>
      <Segment locale={locale} actif="documents" supportsOuverts={supportsOuverts} />
      <EnTete
        scene="documents"
        titre={{ avant: "Mes ", accent: "documents" }}
        phrase="Vos attestations et les documents de votre formation."
      />
      {rien ? (
        <Etat
          ton="neu"
          icone="doc"
          niveau={2}
          titre="Aucun document disponible"
          phrase="Vos documents apparaîtront ici au fur et à mesure : le programme avant la formation, votre attestation à l’issue."
        />
      ) : null}
      {espace.attestations.length > 0 ? (
        <>
          <h2 className="surt">Attestations</h2>
          <ul className="liste">
            {espace.attestations.map((a) => (
              <li className="card" key={a.numero}>
                <div className="item">
                  <span className="pic t-vert">
                    <Ico n="shield" />
                  </span>
                  <div className="grow">
                    <b>{LIBELLES_ATTESTATION[a.type] ?? a.type}</b>
                    <span className="mono">{a.numero}</span>
                  </div>
                  <div className="acts">
                    {a.pdfUrl ? <Dl href={lienPiece(a)} /> : null}
                    {a.qrToken ? (
                      <a
                        className="lnk"
                        href={`/${locale}/verifier-attestation/${a.qrToken}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Ico n="shield" />
                        Vérifier
                      </a>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <details className="det" style={{ marginTop: 8 }}>
            <summary>À quoi sert « Vérifier » ?</summary>
            <p>Un employeur contrôle l’authenticité de votre attestation sans nous contacter.</p>
          </details>
        </>
      ) : null}
      {espace.pieces.length > 0 ? (
        <>
          <h2 className="surt" style={{ marginTop: 28 }}>
            {groupes.length > 1 ? "Documents de mes formations" : "Documents de ma formation"}
          </h2>
          {groupes.map((g) => (
            <div className="gr-doc" key={g.titre}>
              {groupes.length > 1 && g.titre !== "" ? <h3 className="surt">{g.titre}</h3> : null}
              <ul className="liste">
                {g.pieces.map((p) => (
                  <li className="card" key={p.numero}>
                    <div className="item">
                      <span className="pic t-mandarine">
                        <Ico n="doc" />
                      </span>
                      <div className="grow">
                        <b>{LIBELLES_PIECE[p.type] ?? p.type}</b>
                        <span className="mono">Remis le {dateCourte(p.remiseLe)}</span>
                      </div>
                      <div className="acts">{p.pdfUrl ? <Dl href={lienPiece(p)} /> : null}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </>
      ) : null}
      <p className="micro">
        <Link className="lnk" href="/fr/reglement-interieur" prefetch={false}>
          Consulter le règlement intérieur en ligne
        </Link>
      </p>
    </>
  );
}

/* ───────────── Mes supports ───────────── */

const LIBELLES_SUPPORT: Record<string, string> = {
  livret_stagiaire: "Livret du stagiaire",
  memo: "Mémo",
  exercices: "Exercices",
  slides_stagiaire: "Support de présentation",
};

export interface SupportAffiche {
  id: string;
  type: string;
  titre: string;
  sessionTitre: string;
  version: number | string;
  remisLe: Date;
  vuLe: Date | null;
}

export function Supports2027({
  supports,
  locale,
}: {
  supports: ReadonlyArray<SupportAffiche>;
  locale: string;
}) {
  return (
    <>
      <Segment locale={locale} actif="supports" supportsOuverts />
      <EnTete
        scene="supports"
        titre={{ avant: "Mes ", accent: "supports" }}
        phrase="Les supports de votre formation, à relire quand vous voulez."
      />
      {supports.length === 0 ? (
        <Etat
          ton="neu"
          icone="book"
          niveau={2}
          titre="Aucun support pour l’instant"
          phrase="Vos supports apparaîtront ici dès qu’ils seront disponibles."
        />
      ) : (
        <ul className="liste">
          {supports.map((s) => (
            <li className="card" key={s.id}>
              <div className="item">
                <div className="row grow">
                  <span className="pic t-vert">
                    <Ico n="book" />
                  </span>
                  <div className="grow">
                    <b style={{ display: "block", fontWeight: 800, color: "var(--mocha)" }}>
                      {LIBELLES_SUPPORT[s.type] ?? s.titre}
                    </b>
                    <span className="m" style={{ color: "var(--fg-soft)", fontSize: ".9375rem" }}>
                      {s.sessionTitre} · version {s.version} · mis à disposition le{" "}
                      {dateCourte(s.remisLe)}
                      {s.vuLe ? ` · ouvert le ${dateCourte(s.vuLe)}` : " · pas encore ouvert"}
                    </span>
                  </div>
                </div>
                <a
                  className="lnk"
                  href={`/${locale}/portail/mon-espace/supports/${s.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Ico n="dl" />
                  Ouvrir
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ───────────── Mon compte ───────────── */

export function Compte2027({
  nom,
  adaptation,
  droits,
}: {
  nom: string;
  /** `DeclarationBesoinAdaptationForm` existant, inchangé. */
  adaptation: ReactNode;
  /** `RgpdActions` existant (copie, suppression), inchangé. */
  droits: ReactNode;
}) {
  return (
    <>
      <EnTete scene="compte" titre={{ avant: "Mon ", accent: "compte" }} phrase={nom} />
      <div className="grid2">
        <div>
          <section className="card t-prune teinte" aria-labelledby="c-adapt">
            <div className="row">
              <span className="pic t-prune">
                <Ico n="access" />
              </span>
              <div className="grow">
                <h2 id="c-adapt">Besoin d’une adaptation ?</h2>
                <p className="m">
                  Salle, rythme, supports, matériel : dites-nous ce qu’il vous faut avant la
                  formation, que ce besoin soit lié ou non à un handicap.
                </p>
              </div>
            </div>
            <div className="reprise formu">{adaptation}</div>
            <p className="micro manque manque-besoin">
              Pour transmettre, choisissez de quoi il s’agit et décrivez ce dont vous avez besoin.
            </p>
          </section>
        </div>
        <section className="card t-vert teinte" aria-labelledby="c-donnees">
          <div className="row">
            <span className="pic t-vert">
              <Ico n="shield" />
            </span>
            <div className="grow">
              <h2 id="c-donnees">Mes données</h2>
              <p className="m">Obtenez une copie de vos données, ou demandez leur suppression.</p>
            </div>
          </div>
          <div className="reprise formu">{droits}</div>
        </section>
      </div>
    </>
  );
}

/* ───────────── Accès refusé ───────────── */

export function AccesRefuse2027({
  message,
  nouveauLien,
}: {
  message: string;
  /** Vrai quand un nouveau lien règle le problème (pas connecté, lien expiré) ; faux : seul un contact peut aider. */
  nouveauLien: boolean;
}) {
  return (
    <Etat ton="att" icone="lock" titre="Accès impossible" phrase={message}>
      {nouveauLien ? (
        <Link className="btn" href="/fr/portail/demander-acces" prefetch={false}>
          <Ico n="mail" />
          Recevoir un nouveau lien
        </Link>
      ) : null}
      <LienEcrire principal={!nouveauLien} />
    </Etat>
  );
}
