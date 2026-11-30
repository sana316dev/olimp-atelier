import React, { useEffect, useState } from "react";
import { Calculator, CloudSun, Compass } from "lucide-react";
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
/* Météo de terrain : Open-Meteo, sans clé ni compte. Les repères affichés
   sont ceux de l'atelier ; ils ne remplacent pas le plan de prévention. */
const CARDINAUX = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];
const TEMPS = {
  0: "Ciel dégagé",
  1: "Peu nuageux",
  2: "Partiellement nuageux",
  3: "Couvert",
  45: "Brouillard",
  48: "Brouillard givrant",
  51: "Bruine faible",
  53: "Bruine",
  55: "Bruine dense",
  61: "Pluie faible",
  63: "Pluie",
  65: "Pluie forte",
  71: "Neige faible",
  73: "Neige",
  75: "Neige forte",
  77: "Grains de neige",
  80: "Averses faibles",
  81: "Averses",
  82: "Averses violentes",
  85: "Averses de neige",
  86: "Averses de neige fortes",
  95: "Orage",
  96: "Orage avec grêle",
  99: "Orage violent",
};
const mesure = (valeur, unite, chiffres = 0) =>
  Number.isFinite(valeur)
    ? new Intl.NumberFormat("fr-FR", {
        maximumFractionDigits: chiffres,
      }).format(valeur) +
      " " +
      unite
    : "—";
/* Seuils de prudence de l'atelier, pas des seuils réglementaires. */
function reperesDeTerrain(m) {
  const liste = [];
  if (m.rafales >= 60 || m.vent >= 50)
    liste.push({
      niveau: "stop",
      texte:
        "Vent fort : ne pas monter, rentrer les objets légers et sécuriser l’échafaudage.",
    });
  else if (m.rafales >= 40 || m.vent >= 30)
    liste.push({
      niveau: "warn",
      texte:
        "Vent soutenu : prudence sur les rampants, plaques et tôles à tenir des deux mains.",
    });
  else
    liste.push({
      niveau: "ok",
      texte: "Vent compatible avec un travail en hauteur.",
    });
  if (m.pluie >= 0.2)
    liste.push({
      niveau: "stop",
      texte:
        "Pluie en cours : couverture glissante, déplacements sur le toit à limiter.",
    });
  if (m.temp <= 3)
    liste.push({
      niveau: "warn",
      texte:
        "À 3 °C ou moins : gel possible, colles et scellements à reporter.",
    });
  if (m.humidite >= 85 && m.pluie < 0.2)
    liste.push({
      niveau: "warn",
      texte:
        "Air très humide : séchage lent, démoussage et peinture à vérifier avant de conclure.",
    });
  if (m.visibilite < 2000)
    liste.push({
      niveau: "warn",
      texte: "Visibilité réduite : repérage et photos plus difficiles.",
    });
  return liste;
}
function Meteo() {
  const [etat, setEtat] = useState({ statut: "repos" });
  async function lire() {
    setEtat({ statut: "lecture" });
    let lieu = "Montbrison (par défaut)",
      lat = 45.6075,
      lon = 4.0653;
    try {
      const position = await new Promise((ok, ko) => {
        if (!navigator.geolocation) return ko(Error());
        navigator.geolocation.getCurrentPosition(ok, ko, {
          timeout: 8000,
          maximumAge: 300000,
        });
      });
      lat = position.coords.latitude;
      lon = position.coords.longitude;
      lieu = "Position du téléphone";
    } catch {
      /* Localisation refusée : on reste sur Montbrison. */
    }
    try {
      const champs =
        "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_gusts_10m,wind_direction_10m,visibility";
      const reponse = await fetch(
        "https://api.open-meteo.com/v1/forecast?latitude=" +
          lat +
          "&longitude=" +
          lon +
          "&current=" +
          champs +
          "&timezone=auto",
      );
      if (!reponse.ok) throw Error();
      const c = (await reponse.json()).current;
      setEtat({
        statut: "ok",
        lieu,
        heure: new Date(),
        mesures: {
          temp: c.temperature_2m,
          ressenti: c.apparent_temperature,
          humidite: c.relative_humidity_2m,
          pluie: c.precipitation,
          code: c.weather_code,
          nuages: c.cloud_cover,
          pression: c.pressure_msl,
          vent: c.wind_speed_10m,
          rafales: c.wind_gusts_10m,
          direction: c.wind_direction_10m,
          visibilite: c.visibility,
        },
      });
    } catch {
      setEtat({ statut: "erreur" });
    }
  }
  const m = etat.mesures;
  return (
    <div className="field-tool">
      <p>
        Mesures au moment de la lecture, à l’endroit où tu te trouves. Source :
        Open-Meteo.
      </p>
      <Button onClick={lire} disabled={etat.statut === "lecture"}>
        {etat.statut === "ok"
          ? "Actualiser la météo"
          : etat.statut === "lecture"
            ? "Lecture…"
            : "Lire la météo"}
      </Button>
      {etat.statut === "erreur" && (
        <small role="status">
          Pas de réseau : la météo n’a pas pu être lue. Le reste de l’atelier
          continue de fonctionner hors ligne.
        </small>
      )}
      {etat.statut === "ok" && (
        <>
          <div className="meteo-head">
            <b>{TEMPS[m.code] || "Conditions non renseignées"}</b>
            <small>
              {etat.lieu} ·{" "}
              {etat.heure.toLocaleTimeString("fr-FR", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </small>
          </div>
          <dl className="meteo-grid">
            {[
              ["Température", mesure(m.temp, "°C", 1)],
              ["Ressenti", mesure(m.ressenti, "°C", 1)],
              ["Vent moyen", mesure(m.vent, "km/h")],
              ["Rafales", mesure(m.rafales, "km/h")],
              [
                "Direction",
                Number.isFinite(m.direction)
                  ? mesure(m.direction, "°") +
                    " " +
                    CARDINAUX[Math.round(m.direction / 45) % 8]
                  : "—",
              ],
              ["Pluie", mesure(m.pluie, "mm/h", 1)],
              ["Humidité", mesure(m.humidite, "%")],
              ["Nuages", mesure(m.nuages, "%")],
              ["Visibilité", mesure(m.visibilite / 1000, "km", 1)],
              ["Pression", mesure(m.pression, "hPa")],
            ].map(([label, valeur]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{valeur}</dd>
              </div>
            ))}
          </dl>
          <ul className="meteo-reperes">
            {reperesDeTerrain(m).map((r) => (
              <li key={r.texte} className={r.niveau}>
                {r.texte}
              </li>
            ))}
          </ul>
          <small>
            Repères d’atelier, à confronter au plan de prévention : ce ne sont
            pas des seuils réglementaires.
          </small>
        </>
      )}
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
        <Button
          aria-expanded={tool === "meteo"}
          icon={CloudSun}
          onClick={() => setTool(tool === "meteo" ? "" : "meteo")}
        >
          Météo
        </Button>
      </div>
      {tool === "calc" && <PocketCalculator />}
      {tool === "meteo" && <Meteo />}
      {tool === "cap" && <Heading />}
    </Section>
  );
}
