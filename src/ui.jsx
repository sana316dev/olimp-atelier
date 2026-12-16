import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Mic,
  Square,
  ArrowRight,
  Plus,
  Camera,
  FileText,
} from "lucide-react";
export function Button({
  children,
  onClick,
  variant = "",
  icon: Icon,
  type = "button",
  ...props
}) {
  return (
    <button
      type={type}
      className={"btn " + variant}
      onClick={onClick}
      {...props}
    >
      {Icon && <Icon size={17} aria-hidden="true" />}
      {children}
    </button>
  );
}
/** Date ISO (2026-12-30) écrite en toutes lettres, pour un écran français. */
function dateEnToutesLettres(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return "";
  const date = new Date(value + "T12:00:00");
  if (Number.isNaN(date.getTime())) return "";
  const texte = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}
/** Valeur hors liste d'un menu « libre » : le texte saisi tel quel. */
const AUTRE = "__autre__";

export function Field({
  label,
  value,
  onChange,
  options,
  area,
  libre,
  type = "text",
  ...optionsInput
}) {
  const props = {
    "aria-label": label,
    value: value ?? "",
    onChange: (e) => onChange(e.target.value),
    ...optionsInput,
  };
  const paires = (options || []).map((o) => (Array.isArray(o) ? o : [o, o]));
  const horsListe = libre && value && !paires.some(([v]) => v === value);
  // Menu « libre » : la liste propose, elle n'impose rien. « Autre » ouvre un
  // champ où tout s'écrit ; « Liste » y ramène.
  const [ecrire, setEcrire] = React.useState(Boolean(horsListe));
  return (
    <label className="field">
      <span>{label}</span>
      {options && libre && (ecrire || horsListe) ? (
        <span className="field-libre">
          <input
            type="text"
            {...props}
            autoFocus={ecrire && !horsListe}
            placeholder="Écrivez ce que vous voulez"
          />
          <button
            type="button"
            className="field-libre-liste"
            onClick={() => {
              setEcrire(false);
              onChange(paires[0]?.[0] ?? "");
            }}
          >
            Liste
          </button>
        </span>
      ) : options ? (
        <select
          {...props}
          onChange={(e) => {
            if (libre && e.target.value === AUTRE) {
              setEcrire(true);
              onChange("");
            } else onChange(e.target.value);
          }}
        >
          {paires.map(([v, l]) => (
            <option value={v} key={v}>
              {l}
            </option>
          ))}
          {libre && <option value={AUTRE}>Autre, à écrire…</option>}
        </select>
      ) : area ? (
        <textarea rows="3" {...props} />
      ) : (
        <>
          <input type={type} lang={type === "date" ? "fr-FR" : undefined} {...props} />
          {type === "date" && dateEnToutesLettres(value) && (
            <small className="field-hint">
              {dateEnToutesLettres(value)}
            </small>
          )}
        </>
      )}
    </label>
  );
}
export function Modal({ title, children, close, wide = false, dirty = false }) {
  function dismiss() {
    if (
      !dirty ||
      window.confirm("Quitter sans enregistrer les modifications ?")
    )
      close();
  }
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const ref = useRef();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = old;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? "wide" : ""}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        dismiss();
      }}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <button className="icon" aria-label="Fermer" onClick={dismiss}>
          <X size={21} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Voice({ example, onApply, initialOpen = false, role, apercu }) {
  const [open, setOpen] = useState(initialOpen),
    [text, S] = useState(""),
    [rec, R] = useState(false),
    [msg, M] = useState("");
  const ref = useRef(null);
  useEffect(() => () => ref.current?.abort(), []);
  function start() {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) {
      M("Utilise le micro du clavier ou saisis ta phrase ci-dessous.");
      return;
    }
    const mic = new Speech();
    mic.lang = "fr-FR";
    mic.interimResults = false;
    ref.current = mic;
    mic.onresult = (e) =>
      S((v) =>
        [
          v,
          Array.from(e.results)
            .map((r) => r[0].transcript)
            .join(" "),
        ]
          .filter(Boolean)
          .join(" "),
      );
    mic.onerror = () => M("Micro indisponible. Le champ reste modifiable.");
    mic.onend = () => R(false);
    try {
      mic.start();
      R(true);
    } catch {
      M("Accès au micro indisponible.");
    }
  }
  if (!open)
    return (
      <Button icon={Mic} variant="voice" onClick={() => setOpen(true)}>
        Dicter
      </Button>
    );
  return (
    <div className="voicebox">
      <b>Dictée à relire</b>
      {role && <p className="voice-role">{role}</p>}
      <p>
        Le micro utilise la reconnaissance vocale du navigateur, qui peut
        transmettre l’audio à son fournisseur. Tu peux aussi utiliser le
        clavier.
      </p>
      <Field
        label="Transcription"
        area
        value={text}
        placeholder={example}
        onChange={S}
      />
      {apercu && !!text.trim() && (
        <p className="voice-apercu">{apercu(text.trim())}</p>
      )}
      <div className="actions">
        <Button
          icon={rec ? Square : Mic}
          onClick={() => (rec ? ref.current.stop() : start())}
        >
          {rec ? "Arrêter" : "Activer le micro"}
        </Button>
        <Button
          disabled={!text.trim()}
          onClick={() => {
            ref.current?.abort();
            onApply(text.trim());
            setOpen(false);
            S("");
          }}
        >
          Intégrer la dictée
        </Button>
        <Button
          variant="subtle"
          onClick={() => {
            ref.current?.abort();
            setOpen(false);
          }}
        >
          Fermer la dictée
        </Button>
      </div>
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
export function Empty({ children }) {
  return <p className="empty">{children}</p>;
}
export function Row({ icon: Icon = FileText, title, detail, aside, onClick }) {
  return (
    <button type="button" className="row" onClick={onClick}>
      <span className="row-icon">
        <Icon size={21} />
      </span>
      <span className="row-text">
        <b>{title}</b>
        <small>{detail}</small>
      </span>
      {aside && <span className="amount">{aside}</span>}
      <ArrowRight size={16} />
    </button>
  );
}
export function Section({ title, action, children }) {
  return (
    <section className="panel">
      <header>
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
export function Files({
  label,
  onFiles,
  accept,
  multiple = false,
  capture,
  disabled = false,
}) {
  return (
    <label className="btn upload">
      {accept?.startsWith("image") ? <Camera size={17} /> : <Plus size={17} />}{" "}
      {label}
      <input
        aria-label={label}
        type="file"
        multiple={multiple}
        accept={accept}
        capture={capture}
        disabled={disabled}
        aria-busy={disabled || undefined}
        onChange={async (e) => {
          const files = [...e.target.files];
          e.target.value = "";
          if (files.length) await onFiles(files);
        }}
      />
    </label>
  );
}
export async function readAttachment(file) {
  if (file.size > 16 * 1024 * 1024)
    throw Error("Choisis un fichier de moins de 16 Mo.");
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () =>
      resolve({ id: crypto.randomUUID(), nom: file.name, data: r.result });
    r.onerror = () => reject(Error("Lecture du fichier impossible."));
    r.readAsDataURL(file);
  });
}
