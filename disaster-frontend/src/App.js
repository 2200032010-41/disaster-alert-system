import React, { useState } from "react";
import axios from "axios";
import MapComponent from "./MapComponent";
import "./App.css";

const API_BASE = "https://disaster-alert-system-1-meqt.onrender.com";

function LocationInput({ label, value, setValue }) {
  const [suggestions, setSuggestions] = useState([]);

  const handleChange = async (e) => {
    const text = e.target.value;
    setValue(text);

    if (text.length > 1) {
      try {
        const res = await axios.get(`${API_BASE}/suggest?q=${encodeURIComponent(text)}`);
        setSuggestions(res.data);
      } catch (err) {
        console.error("❌ Suggestion fetch failed:", err);
      }
    } else {
      setSuggestions([]);
    }
  };

  return (
    <div className="location-input">
      <input placeholder={label} value={value} onChange={handleChange} />
      {suggestions.length > 0 && (
        <ul className="suggestion-box">
          {suggestions.map((s, i) => (
            <li
              key={i}
              onClick={() => {
                setValue(s.name);
                setSuggestions([]);
              }}
            >
              {s.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function App() {
  const [source, setSource] = useState("");
  const [destination, setDestination] = useState("");
  const [alerts, setAlerts] = useState([]);
  const [markers, setMarkers] = useState([]);
  const [distance, setDistance] = useState(null);
  const [travelTimes, setTravelTimes] = useState(null);
  const [error, setError] = useState("");

  const fetchAlerts = async () => {
    if (!source || !destination) {
      setError("⚠️ Please enter both source and destination");
      return;
    }

    setError("");

    try {
      const res = await axios.post(`${API_BASE}/check`, {
        source,
        destination,
      });

      const { alerts: disasters, distanceKm, travelTimes: times } = res.data;

      const allMarkers = disasters.map((d) => ({
        lat: d.lat,
        lon: d.lon,
        type: d.type,
        location: d.location,
        disaster: d.disaster,
        severity: d.severity,
        color: d.color,
      }));

      setMarkers(allMarkers);
      setAlerts(disasters);
      setDistance(distanceKm ? Number(distanceKm) : null);

      if (times) {
        setTravelTimes({
          car: Math.round(times.car),
          bike: Math.round(times.bike),
          walk: Math.round(times.walk),
          train: Math.round(times.train),
        });
      } else {
        setTravelTimes(null);
      }
    } catch (err) {
      console.error(err);
      setError("❌ Failed to fetch disaster alerts. Please check backend.");
    }
  };

  return (
    <div className="app">
      <div className="header">
        <h1>🌍 AI Disaster Alert System</h1>
        <div className="input-row">
          <LocationInput
            label="Enter Source Location"
            value={source}
            setValue={setSource}
          />
          <LocationInput
            label="Enter Destination Location"
            value={destination}
            setValue={setDestination}
          />
          <button onClick={fetchAlerts}>🔍 Check Disasters</button>
        </div>
        {error && <p className="error">{error}</p>}
        {distance !== null && (
          <div className="info">
            📏 Distance: {distance.toFixed(2)} km
            {travelTimes && (
              <div className="travel-times">
                🚗 Car: {travelTimes.car} mins |{" "}
                🚲 Bike: {travelTimes.bike} mins |{" "}
                🚶 Walk: {travelTimes.walk} mins |{" "}
                🚆 Train: {travelTimes.train} mins
              </div>
            )}
          </div>
        )}
      </div>
      <div className="map-container">
        <MapComponent markers={markers} />
      </div>
    </div>
  );
}

export default App;
