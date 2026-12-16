"use client";
// use-client: formulaires de la console qui affichent le retour de l'action (useActionState).

import { useActionState } from "react";
import {
  basculerAffichageAvisAction,
  basculerNotificationRefusAction,
  basculerNotificationPublicationAction,
  enregistrerLienGoogleAction,
  type EtatReglagesAvis,
} from "@/server/reviews/actions-interrupteur";

function Retour({ etat }: { etat: EtatReglagesAvis | undefined }): React.ReactElement | null {
  if (!etat) return null;
  return etat.ok ? (
    <p role="status" className="admin-alert admin-alert-success">
      {etat.message}
    </p>
  ) : (
    <p role="alert" className="admin-alert admin-alert-error">
      {etat.error}
    </p>
  );
}

export function BoutonGeneralForm({ actif }: { actif: boolean }): React.ReactElement {
  const [etat, action, enCours] = useActionState(basculerAffichageAvisAction, undefined);
  const mot = actif ? "ÉTEINDRE" : "ALLUMER";
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="actif" value={actif ? "false" : "true"} />
      <label className="block text-sm">
        Pour {actif ? "éteindre" : "allumer"} les avis, tapez <strong>{mot}</strong> :
        <input name="confirmation" autoComplete="off" required className="admin-input mt-1 block" />
      </label>
      <button type="submit" disabled={enCours} className="admin-button">
        {actif ? "Éteindre tous les avis" : "Allumer tous les avis"}
      </button>
      <Retour etat={etat} />
    </form>
  );
}

export function LienGoogleForm({ url }: { url: string }): React.ReactElement {
  const [etat, action, enCours] = useActionState(enregistrerLienGoogleAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <label className="block text-sm">
        Lien d&apos;avis de la fiche Google (laisser vide : pas de bouton)
        <input
          name="url"
          type="url"
          defaultValue={url}
          placeholder="https://"
          className="admin-input mt-1 block"
        />
      </label>
      <button type="submit" disabled={enCours} className="admin-button">
        Enregistrer le lien
      </button>
      <Retour etat={etat} />
    </form>
  );
}

export function NotificationRefusForm({ actif }: { actif: boolean }): React.ReactElement {
  const [etat, action, enCours] = useActionState(basculerNotificationRefusAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="actif" value={actif ? "false" : "true"} />
      <button type="submit" disabled={enCours} className="admin-button">
        {actif ? "Ne plus informer les auteurs" : "Informer les auteurs par e-mail"}
      </button>
      <Retour etat={etat} />
    </form>
  );
}

export function NotificationPublicationForm({ actif }: { actif: boolean }): React.ReactElement {
  const [etat, action, enCours] = useActionState(basculerNotificationPublicationAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="actif" value={actif ? "false" : "true"} />
      <button type="submit" disabled={enCours} className="admin-button">
        {actif ? "Ne plus prévenir les auteurs" : "Prévenir les auteurs à la publication"}
      </button>
      <Retour etat={etat} />
    </form>
  );
}
