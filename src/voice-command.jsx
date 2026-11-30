import React, { useEffect, useRef, useState } from "react";
import { Mic, Check, Square, RotateCcw } from "lucide-react";
import { Modal, Button, Field } from "./ui";
import { prepareCommand, matches } from "./commands";
import { normalise } from "./model";
const examples = [
  "Pour la maison des Tilleuls, note infiltration côté cour puis programme une visite demain.",
  "Pour le chantier la maison des Tilleuls, prépare un devis de huit mètres de gouttière et deux descentes.",
  "Crée le client Jean Exemple, ville Montbrison, puis crée un chantier Réparation du garage, adresse 12 rue du Parc.",
  "Lis mes relances.",
];
export function VoiceCommand({ data, save, initialJob, finish, close }) {
  const [text, T] = useState(""),
    [plan, P] = useState(null),
    [listening, L] = useState(false),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  const selections = useRef({ jobId: initialJob }),
    rec = useRef(null),
    live = useRef(true),
    active = useRef(false),
    action = useRef(null),
    utter = useRef(null),
    latest = useRef(null),
    voicePlan = useRef(null),
    source = useRef(""),
    saving = useRef(false);
  latest.current = { data, save, finish, close };
  function halt() {
    active.current = false;
    if (rec.current) {
      rec.current.onend = null;
      rec.current.abort();
      rec.current = null;
    }
    if (utter.current) window.speechSynthesis?.cancel();
    utter.current = null;
  }
  useEffect(() => {
    live.current = true;
    try {
      if (localStorage.getItem("olimp-voice-enabled") === "yes") start();
    } catch {}
    return () => {
      live.current = false;
      halt();
    };
  }, []);
  function say(words, again) {
    if (!active.current) return;
    if (!window.speechSynthesis) {
      if (again) listen();
      return;
    }
    const u = new SpeechSynthesisUtterance(words);
    u.lang = "fr-FR";
    utter.current = u;
    u.onend = () => {
      if (live.current && active.current && again) listen();
    };
    u.onerror = () => {
      if (live.current)
        M("La lecture audio est indisponible. Tu peux relancer le micro.");
    };
    window.speechSynthesis.speak(u);
  }
  function listen() {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) {
      M("Utilise la dictée du clavier ou écris ta commande ci-dessous.");
      return;
    }
    if (rec.current || !live.current) return;
    const mic = new Speech();
    rec.current = mic;
    mic.lang = "fr-FR";
    mic.continuous = false;
    mic.interimResults = false;
    let result = "",
      failure = false;
    mic.onresult = (e) => {
      result = Array.from(e.results)
        .map((r) => r[0].transcript)
        .join(" ");
    };
    mic.onerror = (e) => {
      failure = true;
      if (live.current)
        M(
          e.error === "not-allowed"
            ? "Autorise le micro ou utilise la dictée du clavier."
            : "Micro interrompu. Tu peux réessayer ou écrire.",
        );
    };
    mic.onend = () => {
      rec.current = null;
      if (!live.current) return;
      L(false);
      if (result && !failure && active.current) action.current(result);
    };
    try {
      mic.start();
      L(true);
      M("");
    } catch {
      rec.current = null;
      L(false);
      M("Le navigateur demande une activation du micro.");
    }
  }
  function start() {
    halt();
    active.current = true;
    try {
      localStorage.setItem("olimp-voice-enabled", "yes");
    } catch {}
    listen();
  }
  function stage(phrase) {
    source.current = phrase;
    T(phrase);
    try {
      const planned = prepareCommand(
        phrase,
        latest.current.data,
        selections.current,
      );
      P(planned);
      voicePlan.current = planned;
      M("");
      if (planned.read) say(planned.summary, false);
      else if (planned.choose)
        say(
          planned.summary +
            " " +
            planned.choices
              .slice(0, 5)
              .map((c, i) => i + 1 + ", " + c[1])
              .join(". ") +
            ". Dis le nom ou le numéro.",
          !!planned.choices.length,
        );
      else say(planned.summary + " Dis valider, corriger ou annuler.", true);
    } catch (e) {
      P(null);
      voicePlan.current = null;
      M(e.message);
      say(e.message, true);
    }
  }
  async function confirm() {
    const v = voicePlan.current;
    if (!v || saving.current || v.choose) return;
    saving.current = true;
    B(true);
    try {
      if (v.original && latest.current.data !== v.original) {
        stage(source.current);
        M("Les dossiers ont changé. Vérifie la proposition actualisée.");
        return;
      }
      if (v.next) await latest.current.save(v.next);
      if (live.current) {
        halt();
        latest.current.finish(v);
      }
    } catch (e) {
      M(e.message);
    } finally {
      saving.current = false;
      if (live.current) B(false);
    }
  }
  function choice(id) {
    selections.current = {
      ...selections.current,
      choice: true,
      [voicePlan.current.choose === "job"
        ? "jobId"
        : voicePlan.current.choose === "task"
          ? "taskId"
          : "clientId"]: id,
    };
    stage(source.current);
  }
  function reset() {
    halt();
    L(false);
    P(null);
    voicePlan.current = null;
    selections.current = { jobId: initialJob };
    M("");
  }
  action.current = (words) => {
    const normalized = normalise(words)
      .trim()
      .replace(/[.!?]+$/, "");
    const v = voicePlan.current;
    if (/^(annule|annuler|arrete|stop)$/.test(normalized)) {
      halt();
      latest.current.close();
      return;
    }
    if (/^(corrige|corriger|recommencer)$/.test(normalized)) {
      voicePlan.current = null;
      P(null);
      selections.current = { jobId: initialJob };
      say("Dicte la nouvelle commande.", true);
      return;
    }
    if (v?.choose) {
      const digits = {
        un: 1,
        deux: 2,
        trois: 3,
        quatre: 4,
        cinq: 5,
        premier: 1,
        deuxieme: 2,
      };
      const index =
        Number(normalized) || digits[normalized.replace(/^(le |numero )/, "")];
      const found = matches(words, v.choices, (c) => c[1]);
      const item = Number.isInteger(index)
        ? v.choices[index - 1]
        : found.length === 1
          ? found[0]
          : null;
      if (item) choice(item[0]);
      else say("Précise le nom du dossier ou le numéro proposé.", true);
      return;
    }
    if (v && !v.read) {
      if (
        /^(je valide|valide|valider|confirme|confirmer|oui je valide)$/.test(
          normalized,
        )
      )
        confirm();
      else say("Dis valider, corriger ou annuler.", true);
      return;
    }
    stage(words);
  };
  return (
    <Modal title="Commande vocale" close={close}>
      <div className="form-body">
        <p>
          Dicte une ou plusieurs actions. L’atelier relit sa proposition avant
          de l’enregistrer. Le micro utilise le service vocal du navigateur.
        </p>
        <div className="actions">
          <Button
            variant="primary"
            icon={listening ? Square : Mic}
            disabled={busy}
            onClick={() => {
              if (listening) {
                rec.current?.stop();
              } else start();
            }}
          >
            {listening ? "Terminer la phrase" : "Activer le micro"}
          </Button>
        </div>
        <Field
          label="Ta commande"
          area
          value={text}
          onChange={(v) => {
            reset();
            T(v);
          }}
          placeholder={examples[0]}
        />
        <Button
          disabled={!text.trim() || busy}
          onClick={() => {
            halt();
            stage(text);
          }}
        >
          Interpréter la commande
        </Button>
        {plan && (
          <div className="voice-result">
            <b>{plan.read ? "À écouter" : "Proposition"}</b>
            <p>{plan.summary}</p>
            {plan.choose ? (
              <div className="actions">
                {plan.choices.map(([id, label]) => (
                  <Button key={id} onClick={() => choice(id)}>
                    {label}
                  </Button>
                ))}
              </div>
            ) : (
              <div className="actions">
                <Button
                  variant="primary"
                  disabled={busy}
                  icon={Check}
                  onClick={confirm}
                >
                  {plan.read ? "Ouvrir la rubrique" : "Valider la commande"}
                </Button>
                <Button icon={RotateCcw} onClick={reset}>
                  Corriger
                </Button>
              </div>
            )}
          </div>
        )}
        {msg && (
          <p className="notice" role="status">
            {msg}
          </p>
        )}
        <details>
          <summary>Exemples de commandes</summary>
          {examples.map((x) => (
            <p key={x}>{x}</p>
          ))}
        </details>
      </div>
    </Modal>
  );
}
