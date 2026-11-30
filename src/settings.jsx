import React, { useState, useEffect } from "react";
import { ShieldCheck, RotateCw, Download, LockKeyhole } from "lucide-react";
import { Section, Field, Button, Files, Modal } from "./ui";
import { download, keyFor, openEnvelope, snapshots } from "./vault";
import { ReviewSettings } from "./review-settings";
import { bankError } from "./document-files";
import { RecoverPhrase, RecoverySettings } from "./member-ui";
import { SEUILS_METEO } from "./weather";
export function Gate({
  existing,
  enter,
  close,
  member,
  remoteExists,
  vaultSalt,
}) {
  const [mode, T] = useState(
      existing ? "unlock" : remoteExists ? "remote" : "create",
    ),
    [password, P] = useState(""),
    [repeat, R] = useState(""),
    [token, K] = useState(""),
    [file, F] = useState(null),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    B(true);
    M("");
    try {
      if (mode === "create" && password !== repeat)
        throw Error("Les phrases de passe diffèrent.");
      await enter(mode, password, token, file);
    } catch (ex) {
      M(ex.message);
    } finally {
      B(false);
    }
  }
  return (
    <Modal
      title={
        existing ? "Déverrouiller mon atelier" : "Ouvrir mon atelier privé"
      }
      close={close}
    >
      <form className="form-body" onSubmit={submit}>
        {!existing && !remoteExists && (
          <Field
            label="Accès"
            options={[
              ["create", "Créer un atelier vide"],
              ["remote", "Relier un deuxième appareil"],
              ["import", "Restaurer une sauvegarde"],
            ]}
            value={mode}
            onChange={T}
          />
        )}
        {member && <p>Compte vérifié · {member.email}</p>}
        {mode === "create" && (
          <p>
            Cette phrase protège les dossiers sur cet appareil ainsi que leurs
            sauvegardes. Conserve-la pour pouvoir les restaurer.
          </p>
        )}
        {mode === "import" && (
          <label className="field">
            Sauvegarde chiffrée
            <input
              type="file"
              required
              accept=".olimp,.json"
              onChange={(e) => F(e.target.files[0])}
            />
          </label>
        )}
        <Field
          label="Phrase de passe"
          type="password"
          autoComplete={mode === "create" ? "new-password" : "current-password"}
          required
          minLength={mode === "create" ? 12 : 1}
          value={password}
          onChange={P}
        />
        {mode === "create" && (
          <Field
            label="Confirmer la phrase de passe"
            type="password"
            autoComplete="new-password"
            required
            value={repeat}
            onChange={R}
          />
        )}
        {!member &&
          (mode === "remote" ||
            (process.env.OLIMP_PRIVATE_ONLY && mode !== "unlock")) && (
            <Field
              label="Clé de liaison du serveur"
              type="password"
              required
              value={token}
              onChange={K}
            />
          )}
        {process.env.OLIMP_HOSTED && member && (existing || remoteExists) && (
          <RecoverPhrase device={member} salt={vaultSalt} onResult={P} />
        )}
        <Button
          icon={ShieldCheck}
          type="submit"
          variant="primary"
          disabled={busy}
        >
          {mode === "create"
            ? "Créer mon atelier"
            : mode === "unlock"
              ? "Déverrouiller"
              : mode === "remote"
                ? "Relier cet appareil"
                : "Restaurer mon atelier"}
        </Button>
        {msg && (
          <p className="notice" role="alert">
            {msg}
          </p>
        )}
      </form>
    </Modal>
  );
}
export function Settings({ s, save, connect, secure, unlink }) {
  const [settings, S] = useState(() => ({
      ...structuredClone(s.data.settings),
      meteo: { ...SEUILS_METEO, ...(s.data.settings.meteo || {}) },
    })),
    [token, K] = useState(s.token || ""),
    [pass, P] = useState(""),
    [file, F] = useState(null),
    [msg, M] = useState(""),
    [copies, C] = useState([]),
    [busy, B] = useState(false);
  useEffect(() => {
    if (!s.demo)
      snapshots()
        .then(C)
        .catch(() => {});
  }, [s.rec?.rev]);
  const go = async (fn) => {
    if (busy) return;
    B(true);
    try {
      M((await fn()) || "Enregistré.");
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  };
  const update = (group, k, v) =>
    S((prev) => ({ ...prev, [group]: { ...prev[group], [k]: v } }));
  return (
    <div className="settings">
      <Section title="Identité et mentions des documents">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go(async () => {
              if (settings.entreprise.iban || settings.entreprise.bic) {
                const err = bankError({ ...settings.entreprise, show: true });
                if (err) throw Error(err);
              }
              await save({
                ...s.data,
                settings: { ...settings, review: s.data.settings.review },
              });
              return "Réglages enregistrés.";
            });
          }}
        >
          <div className="pair">
            {[
              ["entreprise", "nom", "Entreprise"],
              ["entreprise", "siret", "SIRET"],
              ["entreprise", "adresse", "Adresse"],
              ["entreprise", "codePostal", "Code postal"],
              ["entreprise", "ville", "Ville"],
              ["entreprise", "telephone", "Téléphone"],
              ["entreprise", "email", "E-mail"],

              ["assuranceDecennale", "assureur", "Assureur décennal"],
              ["assuranceDecennale", "numeroPolice", "Numéro de police"],
              [
                "assuranceDecennale",
                "couvertureGeographique",
                "Couverture géographique",
              ],
              ["mediateur", "nom", "Médiateur"],
              ["mediateur", "siteWeb", "Site du médiateur"],
              ["tva", "mentionNonApplicable", "Mention si TVA exonérée"],
              [
                "defauts",
                "conditionsPaiement",
                "Conditions de paiement habituelles",
              ],
              ["defauts", "mentionsPiedPage", "Mentions en pied de page"],
              ["defauts", "mentionEscompte", "Mention d’escompte"],
            ].map(([g, k, label]) => (
              <Field
                key={g + k}
                label={label}
                value={settings[g][k]}
                onChange={(v) => update(g, k, v)}
              />
            ))}
          </div>
          <section className="bank-box">
            <h3>Seuils météo de chantier</h3>
            <p>
              Ces valeurs sont des repères d’atelier, pas des seuils
              réglementaires : elles servent à décider de monter ou non et à
              qualifier un relevé de visite.
            </p>
            <div className="pair">
              {[
                ["vent", "Vent soutenu (km/h)"],
                ["rafales", "Rafales soutenues (km/h)"],
                ["ventFort", "Vent fort, arrêt (km/h)"],
                ["rafalesFort", "Rafales fortes, arrêt (km/h)"],
                ["pluie", "Pluie à partir de (mm/h)"],
                ["gel", "Gel en dessous de (°C)"],
                ["humidite", "Humidité à partir de (%)"],
              ].map(([k, label]) => (
                <Field
                  key={k}
                  type="number"
                  label={label}
                  value={settings.meteo[k]}
                  onChange={(v) =>
                    update("meteo", k, v === "" ? "" : Number(v))
                  }
                />
              ))}
            </div>
          </section>
          <section className="bank-box">
            <h3>RIB de l’entreprise</h3>
            <div className="pair">
              <Field
                label="IBAN"
                value={settings.entreprise.iban}
                onChange={(v) => update("entreprise", "iban", v.toUpperCase())}
              />
              <Field
                label="BIC"
                value={settings.entreprise.bic}
                onChange={(v) => update("entreprise", "bic", v.toUpperCase())}
              />
            </div>
          </section>
          <Button variant="primary" type="submit" disabled={busy}>
            Enregistrer les réglages
          </Button>
        </form>
      </Section>
      <aside className="settings-side">
        <ReviewSettings
          stored={s.data.settings.review || ""}
          saveLink={(review) =>
            save({ ...s.data, settings: { ...s.data.settings, review } })
          }
        />
        <Section title="Sauvegarde et appareils">
          {s.demo && !secure ? (
            <p>
              Cette démonstration utilise des dossiers fictifs. Les
              modifications disparaissent au rechargement.
            </p>
          ) : s.demo ? (
            <>
              <p>
                Le coffre privé conserve les clients, documents, modèles,
                originaux et légendes sur cet appareil.
              </p>
              <Button icon={LockKeyhole} onClick={secure}>
                Ouvrir mon atelier privé
              </Button>
            </>
          ) : (
            <>
              <p>
                Une sauvegarde complète comprend les dossiers, les tarifs, les
                modèles, les photos et les annexes.
              </p>
              <Button
                icon={Download}
                onClick={() =>
                  download(
                    JSON.stringify(s.rec.env),
                    "atelier-" +
                      new Date().toISOString().slice(0, 10) +
                      ".olimp",
                    "application/json",
                  )
                }
              >
                Exporter la sauvegarde chiffrée
              </Button>
              <details>
                <summary>Restaurer une sauvegarde</summary>
                <label className="field">
                  Fichier de sauvegarde
                  <input
                    type="file"
                    accept=".olimp,.json"
                    onChange={(e) => F(e.target.files[0])}
                  />
                </label>
                <Field
                  label="Phrase de passe de la sauvegarde"
                  type="password"
                  value={pass}
                  onChange={P}
                />
                <Button
                  disabled={!file || !pass || busy}
                  onClick={() =>
                    go(async () => {
                      const env = JSON.parse(await file.text()),
                        value = await openEnvelope(
                          env,
                          await keyFor(pass, env.salt),
                        );
                      if (
                        !confirm(
                          "Remplacer les dossiers présents sur cet appareil par cette sauvegarde ?",
                        )
                      )
                        return "Restauration annulée.";
                      await save(value);
                      S(value.settings);
                      return "Sauvegarde restaurée.";
                    })
                  }
                >
                  Restaurer le fichier
                </Button>
              </details>
              {copies.length > 0 && (
                <details>
                  <summary>Copies automatiques sur cet appareil</summary>
                  {copies.map((c) => (
                    <Button
                      key={c.id}
                      icon={Download}
                      onClick={() =>
                        download(
                          JSON.stringify(c.env),
                          c.id + ".olimp",
                          "application/json",
                        )
                      }
                    >
                      {new Date(Number(c.id.slice(9))).toLocaleDateString(
                        "fr-FR",
                      )}
                    </Button>
                  ))}
                </details>
              )}
              {process.env.OLIMP_HOSTED && s.member && (
                <RecoverySettings s={s} />
              )}
              <h3>Synchronisation privée</h3>
              <p>
                {s.rec.remote
                  ? "Version partagée " + s.rec.remote + " · "
                  : " "}
                {s.rec.dirty
                  ? "Des changements sont à synchroniser."
                  : "Cet appareil a reçu la dernière synchronisation."}
              </p>
              {!s.member && (
                <Field
                  label="Clé de liaison du serveur"
                  type="password"
                  value={token}
                  onChange={K}
                />
              )}
              <Button
                icon={RotateCw}
                disabled={!token || busy}
                onClick={() =>
                  go(async () => {
                    await connect(token);
                    return "Synchronisation terminée.";
                  })
                }
              >
                Synchroniser maintenant
              </Button>
              {s.token && !s.member && (
                <Button
                  disabled={busy}
                  variant="subtle"
                  onClick={() =>
                    go(async () => {
                      await unlink();
                      K("");
                      return "Liaison oubliée sur cet appareil.";
                    })
                  }
                >
                  Oublier la liaison
                </Button>
              )}
              <details>
                <summary>Résoudre un conflit</summary>
                <p>Exporte d’abord la copie locale que tu veux garder.</p>
                <Button
                  disabled={!token || busy}
                  onClick={() =>
                    go(async () => {
                      if (
                        !confirm(
                          "Remplacer cette copie locale par le coffre du serveur ?",
                        )
                      )
                        return "Opération annulée.";
                      await connect(token, true);
                      return "Version distante récupérée.";
                    })
                  }
                >
                  Reprendre la version distante
                </Button>
              </details>
            </>
          )}
        </Section>
      </aside>
      {msg && (
        <p className="notice" role="status">
          {msg}
        </p>
      )}
    </div>
  );
}
