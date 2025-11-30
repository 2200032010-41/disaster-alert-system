const express = require("express");
const axios = require("axios");
const cors = require("cors");
const mysql = require("mysql2/promise");
const tf = require("@tensorflow/tfjs");
require("dotenv").config();

const app = express();
app.use(cors());
app.use(express.json());

let db;

(async () => {
  try {
    db = await mysql.createConnection({
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      port: 25499,
      ssl: { rejectUnauthorized: false }
    });
    console.log("✅ MySQL Connected");
  } catch (err) {
    console.error("❌ MySQL Connection Error:", err.message);
  }
})();
const disasterColorMap = {
  Flood: "#0000FF",
  Storm: "#8B0000",
  Heatwave: "#FF4500",
  Snowstorm: "#FFFFFF",
  Cloudy: "#708090",
  Clear: "#FFD700",
  Unknown: "#808080",
};
const weatherConditions = ["clear", "cloud", "rain", "storm", "snow", "heat"];
const disasterLabels = [
  "Clear",
  "Cloudy",
  "Flood",
  "Storm",
  "Snowstorm",
  "Heatwave",
];
function encodeCondition(desc) {
  desc = desc.toLowerCase();
  for (let i = 0; i < weatherConditions.length; i++) {
    if (desc.includes(weatherConditions[i])) return i;
  }
  return 0;
}
const xs = tf.tensor2d([[0], [1], [2], [3], [4], [5]]);
const ys = tf.tensor2d([
  [1, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 0],
  [0, 0, 1, 0, 0, 0],
  [0, 0, 0, 1, 0, 0],
  [0, 0, 0, 0, 1, 0],
  [0, 0, 0, 0, 0, 1],
]);
const model = tf.sequential();
model.add(tf.layers.dense({ units: 10, activation: "relu", inputShape: [1] }));
model.add(tf.layers.dense({ units: 6, activation: "softmax" }));
model.compile({
  optimizer: "adam",
  loss: "categoricalCrossentropy",
  metrics: ["accuracy"],
});
(async () => {
  await model.fit(xs, ys, { epochs: 100 });
  console.log("✅ NN Disaster Model trained!");
})();
async function classifyDisasterML(description) {
  const encoded = encodeCondition(description);
  const input = tf.tensor2d([[encoded]]);
  const prediction = model.predict(input);
  const index = prediction.argMax(-1).dataSync()[0];
  console.log(`🔮 NN: ${disasterLabels[index]}`);
  return disasterLabels[index] || "Unknown";
}
function getDisasterColor(disaster) {
  return disasterColorMap[disaster] || "#808080";
}
app.get("/suggest", async (req, res) => {
  const query = req.query.q;
  if (!query) return res.status(400).json({ error: "Query is required" });
  try {
    const response = await axios.get(
      `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(
        query
      )}`
    );
    const suggestions = response.data.map((item) => ({
      name: item.display_name,
      lat: item.lat,
      lon: item.lon,
    }));
    res.json(suggestions);
  } catch (err) {
    console.error("Suggestion API Error:", err.message);
    res.status(500).json({ error: "Failed to fetch suggestions" });
  }
});
app.post("/check", async (req, res) => {
  const { source, destination, mode } = req.body;
  if (!source || !destination) {
    return res
      .status(400)
      .json({ error: "Source and destination are required" });
  }
  try {
    const geo1 = await axios.get(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
        source
      )}`
    );
    const geo2 = await axios.get(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
        destination
      )}`
    );
    if (!geo1.data.length || !geo2.data.length) {
      return res
        .status(404)
        .json({ error: "Could not find one or both locations" });
    }
    const srcCoords = {
      lat: parseFloat(geo1.data[0].lat),
      lon: parseFloat(geo1.data[0].lon),
    };
    const destCoords = {
      lat: parseFloat(geo2.data[0].lat),
      lon: parseFloat(geo2.data[0].lon),
    };
    const orsMode = mode || "driving-car"; 
    const orsKey = process.env.ORS_API_KEY;
    const routeRes = await axios.post(
      `https://api.openrouteservice.org/v2/directions/${orsMode}`,
      {
        coordinates: [
          [srcCoords.lon, srcCoords.lat],
          [destCoords.lon, destCoords.lat],
        ],
      },
      {
        headers: { Authorization: orsKey, "Content-Type": "application/json" },
      }
    );
    const routeData = routeRes.data.routes[0];
    const distanceKm = (routeData.summary.distance / 1000).toFixed(2);
    const durationMin = Math.round(routeData.summary.duration / 60);
    const apiKey = process.env.WEATHER_API_KEY;
    const w1 = await axios.get(
      `https://api.openweathermap.org/data/2.5/weather?lat=${srcCoords.lat}&lon=${srcCoords.lon}&appid=${apiKey}&units=metric`
    );
    const w2 = await axios.get(
      `https://api.openweathermap.org/data/2.5/weather?lat=${destCoords.lat}&lon=${destCoords.lon}&appid=${apiKey}&units=metric`
    );
    const srcDescription = w1.data.weather?.[0]?.description || "Unknown";
    const destDescription = w2.data.weather?.[0]?.description || "Unknown";
    const srcDisaster = await classifyDisasterML(srcDescription);
    const destDisaster = await classifyDisasterML(destDescription);
    const alerts = [
      {
        type: "Source",
        location: source,
        disaster: srcDisaster,
        severity: srcDescription,
        lat: srcCoords.lat,
        lon: srcCoords.lon,
        color: getDisasterColor(srcDisaster),
        timestamp: new Date(),
      },
      {
        type: "Destination",
        location: destination,
        disaster: destDisaster,
        severity: destDescription,
        lat: destCoords.lat,
        lon: destCoords.lon,
        color: getDisasterColor(destDisaster),
        timestamp: new Date(),
      },
    ];
    for (const alert of alerts) {
      await db.execute(
        "INSERT INTO disasters (type, disaster, location, latitude, longitude, severity, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          alert.type,
          alert.disaster,
          alert.location,
          alert.lat,
          alert.lon,
          alert.severity,
          alert.timestamp,
        ]
      );
    }
    res.json({
      alerts,
      distanceKm,
      durationMin,
      mode: orsMode,
      geometry: routeData.geometry, 
    });
  } catch (err) {
    console.error("Backend Error:", err.response?.data || err.message);
    res.status(500).json({ error: "Failed to fetch navigation/alerts." });
  }
});
app.get("/disaster-alerts", async (req, res) => {
  try {
    const [rows] = await db.execute(
      "SELECT * FROM disasters ORDER BY timestamp DESC LIMIT 20"
    );
    res.json(rows);
  } catch (err) {
    console.error("❌ Failed to fetch disaster alerts:", err.message);
    res.status(500).json({ error: "Failed to fetch disaster alerts" });
  }
});
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`✅ Server running on port ${PORT}`));
