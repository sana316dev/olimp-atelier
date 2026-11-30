import React, { useEffect, useState } from "react";
import { Calculator, Compass } from "lucide-react";
import { Button, Field, Section } from "./ui";

function PocketCalculator() {
  const [left, setLeft] = useState(""),
    [right, setRight] = useState(""),
    [op, setOp] = useState("×");
  const number = (s) =>
    s.trim() !== "" && /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(s.trim())
      ? Number(s.replace(",", "."))
      : NaN;
  const a = number(left),
    b = number(right);
  const result = { "+": a + b, "−": a - b, "×": a * b, "÷": a / b }[op];
  return (
    <div className="field-tool">
      <div className="calc-inputs">
        <Field
          inputMode="decimal"
          label="Premier nombre"
          value={left}
          onChange={setLeft}
        />
        <Field
          label="Opération"
          value={op}
          options={["+", "−", "×", "÷"]}
          onChange={setOp}
        />
        <Field
          inputMode="decimal"
          label="Second nombre"
          value={right}
          onChange={setRight}
        />
      </div>
      <output aria-live="polite">
        {Number.isFinite(result)
          ? "Résultat · " +
            new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 6 }).format(
              result,
            )
          : op === "÷" && b === 0
            ? "Division par zéro impossible."
            : "Saisis deux nombres."}
      </output>
    </div>
  );
}
function Heading() {
  const [active, setActive] = useState(false),
    [degrees, setDegrees] = useState(null),
    [notice, setNotice] = useState(""),
    [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(
      () =>
        setNotice(
          "Aucun cap absolu reçu. Vérifie les réglages du capteur ou utilise la boussole de ton téléphone.",
        ),
      4000,
    );
    function update(e) {
      const ios =
        Number.isFinite(e.webkitCompassHeading) &&
        e.webkitCompassHeading >= 0 &&
        e.webkitCompassAccuracy !== -1;
      if (
        !ios &&
        !(
          Number.isFinite(e.alpha) &&
          (e.absolute || e.type === "deviceorientationabsolute")
        )
      )
        return;
      const angle = window.screen.orientation?.angle ?? window.orientation ?? 0;
      const value =
        (ios ? e.webkitCompassHeading : 360 - e.alpha) + Number(angle);
      clearTimeout(timer);
      setDegrees(Math.round(((value % 360) + 360) % 360) % 360);
      setNotice("");
    }
    window.addEventListener("deviceorientationabsolute", update);
    window.addEventListener("deviceorientation", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("deviceorientationabsolute", update);
      window.removeEventListener("deviceorientation", update);
    };
  }, [active]);
  async function start() {
    setNotice("");
    setDegrees(null);
    if (!window.isSecureContext || !window.DeviceOrientationEvent) {
      setNotice(
        "La boussole nécessite un téléphone compatible et une connexion HTTPS ou une application installée.",
      );
      return;
    }
    setWaiting(true);
    try {
      const sensor = window.DeviceOrientationEvent;
      if (
        sensor.requestPermission &&
        (await sensor.requestPermission()) !== "granted"
      )
        throw Error();
      setActive(true);
    } catch {
      setNotice(
        "Accès au capteur refusé. Tu peux modifier son autorisation dans le navigateur.",
      );
    } finally {
      setWaiting(false);
    }
  }
  const cardinal = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
  return (
    <div className="field-tool">
      <p>Tiens le téléphone à plat, à distance des pièces métalliques.</p>
      {degrees !== null && (
        <div className="compass-reading">
          <span
            aria-hidden="true"
            style={{ transform: `rotate(${-degrees}deg)` }}
          >
            ↑
          </span>
          <output>
            Cap indicatif · {degrees}° {cardinal[Math.round(degrees / 45) % 8]}
          </output>
        </div>
      )}
      <Button
        disabled={waiting}
        onClick={
          active
            ? () => {
                setActive(false);
                setDegrees(null);
                setNotice("");
              }
            : start
        }
      >
        {active ? "Arrêter la boussole" : "Activer la boussole"}
      </Button>
      <small role="status">
        {notice || (active && degrees === null ? "Recherche du cap…" : "")}
      </small>
    </div>
  );
}
export function FieldTools() {
  const [tool, setTool] = useState("");
  return (
    <Section title="Outils de terrain">
      <div className="actions">
        <Button
          aria-expanded={tool === "calc"}
          icon={Calculator}
          onClick={() => setTool(tool === "calc" ? "" : "calc")}
        >
          Calculatrice
        </Button>
        <Button
          aria-expanded={tool === "cap"}
          icon={Compass}
          onClick={() => setTool(tool === "cap" ? "" : "cap")}
        >
          Boussole
        </Button>
      </div>
      {tool === "calc" && <PocketCalculator />}
      {tool === "cap" && <Heading />}
    </Section>
  );
}
