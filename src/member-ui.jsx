import React, { useState } from "react";
import { Modal, Field, Button } from "./ui";
import { Gate } from "./settings";
import { download, keyFor, openEnvelope, rememberDevice, local } from "./vault";
import {
  identify,
  identifyOffline,
  verifyMember,
  register,
  makeRecoveryFile,
  recoverPhrase,
} from "./member-access";

function message(ex) {
  if (ex.name === "NotAllowedError" || ex.name === "AbortError")
    return "La vérification a été annulée ou la clé d’accès est indisponible.";
  return ex.message || "Impossible de vérifier l’identité.";
}
export function MemberGate({ existing, enter, close }) {
  const [device, D] = useState(null),
    [remoteSalt, V] = useState(null),
    [enroll, N] = useState(false),
    [registered, R] = useState(false),
    [email, E] = useState(""),
    [invite, I] = useState(""),
    [busy, B] = useState(false),
    [err, M] = useState("");
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    B(true);
    M("");
    try {
      if (enroll) {
        await register(email.trim(), invite.trim());
        I("");
        N(false);
        R(true);
        return;
      }
      let identity;
      if (!navigator.onLine && existing) identity = await identifyOffline();
      else {
        try {
          identity = await identify();
        } catch (e) {
          if (!existing || !(e instanceof TypeError)) throw e;
          identity = await identifyOffline();
        }
      }
      if (!identity.offline) {
        const res = await fetch("/api/coffre", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!res.ok) throw Error("Impossible de vérifier le coffre distant.");
        V((await res.json()).env?.salt || null);
      }
      if (existing) {
        const current = await local();
        if (current) V(current.env.salt);
      }
      D(identity);
    } catch (ex) {
      M(message(ex));
    } finally {
      B(false);
    }
  }
  if (device)
    return (
      <Gate
        existing={existing}
        remoteExists={Boolean(remoteSalt)}
        vaultSalt={remoteSalt}
        member={device}
        enter={(...args) => enter(...args, device)}
        close={close}
      />
    );
  return (
    <Modal title="Accès personnel à l’atelier" close={close}>
      <form className="form-body" onSubmit={submit}>
        {enroll ? (
          <>
            <p>
              Utilise l’invitation qui t’a été remise pour enregistrer ta clé
              d’accès dans ton téléphone, ton ordinateur ou ton gestionnaire de
              mots de passe.
            </p>
            <Field
              label="Adresse e-mail invitée"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={E}
            />
            <Field
              label="Code personnel d’invitation"
              type="password"
              autoComplete="off"
              required
              value={invite}
              onChange={I}
            />
          </>
        ) : (
          <p>
            {registered
              ? "Ta clé d’accès est enregistrée. Vérifie ton identité pour ouvrir l’atelier."
              : "Confirme ton identité avec ta clé d’accès, puis ouvre ton coffre avec sa phrase de passe."}
          </p>
        )}
        <Button variant="primary" type="submit" disabled={busy}>
          {enroll ? "Enregistrer ma clé d’accès" : "Vérifier mon identité"}
        </Button>
        <Button
          type="button"
          disabled={busy}
          onClick={() => {
            N(!enroll);
            M("");
          }}
        >
          {enroll
            ? "J’ai déjà une clé d’accès"
            : "Première connexion avec mon invitation"}
        </Button>
        {err && (
          <p role="alert" className="notice">
            {err}
          </p>
        )}
      </form>
    </Modal>
  );
}
export function RecoverPhrase({ device, salt, onResult }) {
  const [file, F] = useState(null),
    [phrase, P] = useState(""),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  return (
    <details
      onToggle={(e) => {
        if (!e.currentTarget.open) P("");
      }}
    >
      <summary>Phrase de passe oubliée</summary>
      <p>
        Choisis ta fiche de secours préparée dans Réglages. Ta clé d’accès
        personnelle protège la récupération.
      </p>
      <input
        type="file"
        aria-label="Ma fiche de secours"
        accept=".olimp-secours"
        onChange={(e) => {
          F(e.target.files[0]);
          P("");
          M("");
        }}
      />
      <Button
        type="button"
        disabled={!file || busy || device.offline}
        onClick={async () => {
          B(true);
          M("");
          P("");
          try {
            const me = await verifyMember(device.email);
            const value = await recoverPhrase(file, salt, me);
            P(value);
            onResult(value);
          } catch (e) {
            M(message(e));
          } finally {
            B(false);
          }
        }}
      >
        Retrouver ma phrase
      </Button>
      {phrase && (
        <p role="status">
          Ta phrase de passe <strong>{phrase}</strong>
        </p>
      )}
      {msg && <p role="alert">{msg}</p>}
    </details>
  );
}
export function RecoverySettings({ s }) {
  const [pass, P] = useState(""),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  return (
    <div className="form-body">
      <h3>Ma fiche de secours</h3>
      <p>
        Prépare-la maintenant et garde-la dans un endroit privé. En cas d’oubli,
        il te faudra cette fiche et ta clé d’accès personnelle pour retrouver la
        phrase du coffre.
      </p>
      <Field
        label="Phrase actuelle du coffre"
        type="password"
        autoComplete="current-password"
        value={pass}
        onChange={P}
      />
      <Button
        type="button"
        disabled={!pass || busy}
        onClick={async () => {
          B(true);
          M("");
          try {
            await openEnvelope(s.rec.env, await keyFor(pass, s.salt));
            const me = await verifyMember(s.member.email);
            const text = await makeRecoveryFile(pass, s.salt, me);
            await rememberDevice(me);
            download(
              text,
              "secours-" +
                location.hostname +
                "-" +
                me.email +
                ".olimp-secours",
              "application/octet-stream",
            );
            P("");
            M("Fiche personnelle téléchargée.");
          } catch (e) {
            M(message(e));
          } finally {
            B(false);
          }
        }}
      >
        Télécharger ma fiche de secours
      </Button>
      {msg && (
        <p role="status" className="notice">
          {msg}
        </p>
      )}
    </div>
  );
}
