import React from "react";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

function createColoredMarker(color) {
  return L.divIcon({
    className: "custom-marker",
    html: `<div style="
      background-color: ${color || "#808080"};
      width: 20px;
      height: 20px;
      border-radius: 50%;
      border: 2px solid white;
    "></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

const MapComponent = ({ markers = [] }) => {
  const validMarkers = markers.filter(
    (m) => m.lat !== undefined && m.lon !== undefined
  );

  const center =
    validMarkers.length > 0
      ? [validMarkers[0].lat, validMarkers[0].lon]
      : [20.5937, 78.9629];

  return (
    <MapContainer
      center={center}
      zoom={6}
      style={{ height: "500px", width: "100%" }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {validMarkers.map((marker, index) => (
        <Marker
          key={index}
          position={[marker.lat, marker.lon]}
          icon={createColoredMarker(marker.color)}
        >
          <Popup>
            <strong>
              {marker.type} - {marker.location}
            </strong>
            <br />
            Severity: {marker.severity}
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
};

export default MapComponent;
