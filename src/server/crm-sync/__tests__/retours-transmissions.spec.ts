/**
 * Lot 10-E1 : forme des retours du CRM sur un contact transmis. Un retour inconnu est refusé à la
 * lecture : rien n'est écrit (la route rend 422). Données inventées.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { parseInboundPayload } from "@/server/crm-sync/inbound";

const SUJET = "site:transmission:00000000-0000-4000-8000-000000000001";
const opposition = {
  schema_version: 1,
  event_id: "00000000-0000-4000-8000-0000000000e1",
  event_type: "consent_optout",
  person_key: null,
  email_hash: null,
  scope: "business",
  origin: "crm",
  occurred_at: "2026-12-21T10:00:00+00:00",
  subject_ref: SUJET,
};
const accuse = {
  schema_version: 1,
  event_id: "00000000-0000-4000-8000-0000000000e3",
  event_type: "reseau_enrichissement_pris_en_compte",
  subject_ref: SUJET,
  origin: "crm",
  occurred_at: "2026-12-22T05:00:00+00:00",
};

describe("retours du CRM sur un contact transmis", () => {
  it.each(["consent_optout", "erasure"])("%s sans adresse : accepté", (event_type) => {
    expect(parseInboundPayload({ ...opposition, event_type })).toMatchObject({
      email_hash: null,
      subject_ref: SUJET,
    });
  });

  it("accusé neutre : accepté", () => {
    expect(parseInboundPayload(accuse)).toMatchObject({ subject_ref: SUJET, email_hash: null });
  });

  it.each([
    ["sans adresse ni transmission", { ...opposition, subject_ref: undefined }],
    ["référence mal formée", { ...opposition, subject_ref: "site:transmission:abc" }],
    ["opt-in d'un contact transmis", { ...opposition, event_type: "consent_optin" }],
    ["autre portée", { ...opposition, scope: "lettre" }],
    ["adresse illisible", { ...opposition, email_hash: "x" }],
    ["accusé avec un champ de plus", { ...accuse, status: "opposee" }],
    ["accusé d'un autre sujet", { ...accuse, subject_ref: "site:apporteur:x" }],
    ["accusé d'une autre origine", { ...accuse, origin: "site" }],
    ["événement inconnu", { ...accuse, event_type: "reseau_autre" }],
  ])("refusé : %s", (_nom, corps) => {
    expect(parseInboundPayload(corps)).toBeNull();
  });
});
