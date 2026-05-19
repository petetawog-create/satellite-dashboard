import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const WMS_URL =
  "https://services.sentinel-hub.com/ogc/wms/60de79ca-16a7-4afd-bcbd-0261bf0156fa";

function formatDate(date) {
  return date.toISOString().split("T")[0];
}

function daysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return formatDate(d);
}

function dateFromOffset(daysBack) {
  const d = new Date();
  d.setDate(d.getDate() - daysBack);
  return formatDate(d);
}

const baseMaps = {
  osm: {
    name: "OpenStreetMap",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors",
    subdomains: ["a", "b", "c"],
  },
  googleRoad: {
    name: "Google Road",
    url: "https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}",
    attribution: "Google Maps",
    subdomains: ["mt0", "mt1", "mt2", "mt3"],
  },
  googleSatellite: {
    name: "Google Satellite",
    url: "https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}",
    attribution: "Google Satellite",
    subdomains: ["mt0", "mt1", "mt2", "mt3"],
  },
  googleHybrid: {
    name: "Google Hybrid",
    url: "https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}",
    attribution: "Google Hybrid",
    subdomains: ["mt0", "mt1", "mt2", "mt3"],
  },
};

const sentinelLayers = {
  trueColor: {
    name: "True Color",
    layer: "1_TRUE_COLOR",
    description: "Natural satellite image similar to what humans see.",
    legend: [
      { color: "#2E8B57", label: "Vegetation / forest" },
      { color: "#1E90FF", label: "Water" },
      { color: "#C2B280", label: "Agriculture / bare soil" },
      { color: "#808080", label: "Urban / road / building" },
    ],
  },
  ndvi: {
    name: "NDVI",
    layer: "3_NDVI",
    description:
      "NDVI shows vegetation health. High NDVI means healthy green plants. Low NDVI may mean harvested area, bare soil, dry field, or burned land.",
    legend: [
      { color: "#006400", label: "High vegetation / healthy crop" },
      { color: "#32CD32", label: "Medium vegetation" },
      { color: "#FFFF00", label: "Low vegetation / sparse crop" },
      { color: "#8B4513", label: "Bare soil / harvested / burned" },
    ],
  },
  moisture: {
    name: "Moisture Index",
    layer: "5_MOISTURE-INDEX",
    description:
      "Moisture Index helps estimate water content in vegetation and soil. Dry areas can indicate burn risk.",
    legend: [
      { color: "#0000FF", label: "High moisture" },
      { color: "#00BFFF", label: "Medium moisture" },
      { color: "#FFD700", label: "Dry area" },
      { color: "#FF4500", label: "Very dry / burn risk" },
    ],
  },
  swir: {
    name: "SWIR",
    layer: "6_SWIR",
    description:
      "SWIR is useful for detecting dry vegetation, bare soil, burn scars, and burned areas.",
    legend: [
      { color: "#8B0000", label: "Possible burned area" },
      { color: "#FF4500", label: "Dry vegetation / dry soil" },
      { color: "#FFD700", label: "Moderate dryness" },
      { color: "#228B22", label: "Vegetation / wet surface" },
    ],
  },
};

function SmoothSentinelLayer({
  show,
  layerName,
  selectedDate,
  opacity,
  onLoadingChange,
  onFrameReady,
}) {
  const map = useMap();
  const currentLayerRef = useRef(null);
  const loadingLayerRef = useRef(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    return () => {
      if (currentLayerRef.current) {
        map.removeLayer(currentLayerRef.current);
        currentLayerRef.current = null;
      }

      if (loadingLayerRef.current) {
        map.removeLayer(loadingLayerRef.current);
        loadingLayerRef.current = null;
      }
    };
  }, [map]);

  useEffect(() => {
    if (!show) {
      if (currentLayerRef.current) {
        map.removeLayer(currentLayerRef.current);
        currentLayerRef.current = null;
      }

      if (loadingLayerRef.current) {
        map.removeLayer(loadingLayerRef.current);
        loadingLayerRef.current = null;
      }

      onLoadingChange(false);
      return;
    }

    requestIdRef.current += 1;
    const requestId = requestIdRef.current;

    onLoadingChange(true);

    if (loadingLayerRef.current) {
      map.removeLayer(loadingLayerRef.current);
      loadingLayerRef.current = null;
    }

    const nextLayer = L.tileLayer.wms(WMS_URL, {
      layers: layerName,
      format: "image/png",
      transparent: true,
      opacity: 0,
      version: "1.3.0",
      attribution: "Sentinel Hub",
      tileSize: 512,
      detectRetina: true,
      time: selectedDate,
      updateWhenIdle: true,
      keepBuffer: 6,
    });

    loadingLayerRef.current = nextLayer;

    nextLayer.on("load", () => {
      if (requestId !== requestIdRef.current) return;

      nextLayer.setOpacity(opacity);

      if (currentLayerRef.current) {
        map.removeLayer(currentLayerRef.current);
      }

      currentLayerRef.current = nextLayer;
      loadingLayerRef.current = null;

      onLoadingChange(false);
      onFrameReady();
    });

    nextLayer.on("tileerror", () => {
      if (requestId !== requestIdRef.current) return;

      nextLayer.setOpacity(opacity);

      if (currentLayerRef.current) {
        map.removeLayer(currentLayerRef.current);
      }

      currentLayerRef.current = nextLayer;
      loadingLayerRef.current = null;

      onLoadingChange(false);
      onFrameReady();
    });

    nextLayer.addTo(map);
  }, [
    map,
    show,
    layerName,
    selectedDate,
    opacity,
    onLoadingChange,
    onFrameReady,
  ]);

  return null;
}

export default function App() {
  const [activeBaseMap, setActiveBaseMap] = useState("googleHybrid");
  const [activeLayer, setActiveLayer] = useState("trueColor");
  const [showSentinel, setShowSentinel] = useState(true);

  const [rangeDays, setRangeDays] = useState(180);
  const [daysBack, setDaysBack] = useState(7);

  const [isPlaying, setIsPlaying] = useState(false);
  const [playDelay, setPlayDelay] = useState(1600);
  const [isSentinelLoading, setIsSentinelLoading] = useState(false);
  const [frameReadyCount, setFrameReadyCount] = useState(0);

  const selectedDate = dateFromOffset(daysBack);
  const currentBase = baseMaps[activeBaseMap];
  const currentLayer = sentinelLayers[activeLayer];

  const handleFrameReady = useCallback(() => {
    setFrameReadyCount((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!isPlaying) return;
    if (isSentinelLoading) return;

    const timer = setTimeout(() => {
      setDaysBack((prev) => {
        if (prev <= 0) return rangeDays;
        return prev - 1;
      });
    }, playDelay);

    return () => clearTimeout(timer);
  }, [frameReadyCount, isPlaying, isSentinelLoading, playDelay, rangeDays]);

  function handleDateInput(value) {
    const selected = new Date(value);
    const today = new Date();
    const diffTime = today - selected;
    const diffDays = Math.max(0, Math.round(diffTime / (1000 * 60 * 60 * 24)));

    setIsPlaying(false);
    setDaysBack(Math.min(diffDays, rangeDays));
  }

  function changeRange(days) {
    setRangeDays(days);
    if (daysBack > days) setDaysBack(days);
  }

  function goPrevDay() {
    setIsPlaying(false);
    setDaysBack(Math.min(rangeDays, daysBack + 1));
  }

  function goNextDay() {
    setIsPlaying(false);
    setDaysBack(Math.max(0, daysBack - 1));
  }

  function resetToStart() {
    setIsPlaying(false);
    setDaysBack(rangeDays);
  }

  function resetToToday() {
    setIsPlaying(false);
    setDaysBack(0);
  }

  function togglePlay() {
    if (daysBack <= 0) {
      setDaysBack(rangeDays);
    }

    setIsPlaying((prev) => !prev);
  }

  return (
    <div
      style={{
        height: "100vh",
        width: "100vw",
        display: "flex",
        overflow: "hidden",
        fontFamily: "Arial, sans-serif",
        fontSize: 12,
      }}
    >
      <aside
        style={{
          width: 330,
          minWidth: 330,
          height: "100vh",
          overflowY: "auto",
          background: "#ffffff",
          borderRight: "1px solid #ddd",
          padding: 12,
        }}
      >
        <h2 style={{ margin: "0 0 4px 0", fontSize: 20 }}>
          Satellite Dashboard
        </h2>

        <div style={{ fontSize: 11, color: "#555", marginBottom: 10 }}>
          Sentinel-2 viewer for agriculture, NDVI, moisture and burn-area
          analysis.
        </div>

        <SectionTitle title="Base Map" />
        <ButtonGrid>
          {Object.entries(baseMaps).map(([key, item]) => (
            <ControlButton
              key={key}
              active={activeBaseMap === key}
              onClick={() => setActiveBaseMap(key)}
            >
              {item.name}
            </ControlButton>
          ))}
        </ButtonGrid>

        <SectionTitle title="Sentinel-2 Layer" />
        <ButtonGrid>
          {Object.entries(sentinelLayers).map(([key, item]) => (
            <ControlButton
              key={key}
              active={activeLayer === key}
              onClick={() => setActiveLayer(key)}
            >
              {item.name}
            </ControlButton>
          ))}
        </ButtonGrid>

        <button
          onClick={() => setShowSentinel(!showSentinel)}
          style={{
            width: "100%",
            marginTop: 10,
            padding: "8px",
            borderRadius: 7,
            border: "1px solid #ccc",
            cursor: "pointer",
            background: showSentinel ? "#16a34a" : "#374151",
            color: "white",
            fontWeight: "bold",
            fontSize: 12,
          }}
        >
          {showSentinel ? "Hide Sentinel Layer" : "Show Sentinel Layer"}
        </button>

        <SectionTitle title="Date / Time-lapse" />

        <input
          type="date"
          value={selectedDate}
          max={formatDate(new Date())}
          min={daysAgo(rangeDays)}
          onChange={(e) => handleDateInput(e.target.value)}
          style={{
            width: "100%",
            padding: 8,
            borderRadius: 7,
            border: "1px solid #ccc",
            fontSize: 12,
          }}
        />

        <div style={{ marginTop: 8, fontSize: 11 }}>
          Showing date: <b>{selectedDate}</b>
          {isSentinelLoading && (
            <span style={{ color: "#2563eb", marginLeft: 6 }}>
              loading next frame...
            </span>
          )}
        </div>

        <input
          type="range"
          min="0"
          max={rangeDays}
          value={rangeDays - daysBack}
          onChange={(e) => {
            setIsPlaying(false);
            setDaysBack(rangeDays - Number(e.target.value));
          }}
          style={{ width: "100%", marginTop: 8 }}
        />

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 10,
            color: "#555",
          }}
        >
          <span>{rangeDays} days ago</span>
          <span>Today</span>
        </div>

        <ButtonGrid>
          <ControlButton active={false} onClick={goPrevDay}>
            Prev Day
          </ControlButton>

          <ControlButton active={false} onClick={goNextDay}>
            Next Day
          </ControlButton>
        </ButtonGrid>

        <SectionTitle title="Playback" />

        <ButtonGrid>
          <ControlButton active={isPlaying} onClick={togglePlay}>
            {isPlaying ? "Pause" : "Play"}
          </ControlButton>

          <ControlButton active={false} onClick={resetToStart}>
            Start
          </ControlButton>

          <ControlButton active={false} onClick={resetToToday}>
            Today
          </ControlButton>

          <ControlButton active={false} onClick={() => setIsPlaying(false)}>
            Stop
          </ControlButton>
        </ButtonGrid>

        <SectionTitle title="Frame Delay" />

        <select
          value={playDelay}
          onChange={(e) => setPlayDelay(Number(e.target.value))}
          style={{
            width: "100%",
            padding: 8,
            borderRadius: 7,
            border: "1px solid #ccc",
            fontSize: 12,
          }}
        >
          <option value={3000}>Slow - 3.0 sec after loaded</option>
          <option value={2000}>Normal - 2.0 sec after loaded</option>
          <option value={1200}>Fast - 1.2 sec after loaded</option>
          <option value={700}>Very Fast - 0.7 sec after loaded</option>
        </select>

        <SectionTitle title="Time Range" />
        <ButtonGrid>
          {[30, 90, 180, 365].map((days) => (
            <ControlButton
              key={days}
              active={rangeDays === days}
              onClick={() => changeRange(days)}
            >
              {days} Days
            </ControlButton>
          ))}
        </ButtonGrid>

        <InfoCard title={currentLayer.name}>{currentLayer.description}</InfoCard>

        <div
          style={{
            marginTop: 10,
            padding: 10,
            borderRadius: 10,
            background: "#ffffff",
            border: "1px solid #e5e7eb",
          }}
        >
          <h3 style={{ margin: "0 0 8px 0", fontSize: 15 }}>
            Color Explanation
          </h3>

          {currentLayer.legend.map((item, index) => (
            <div
              key={index}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 7,
              }}
            >
              <div
                style={{
                  width: 17,
                  height: 17,
                  background: item.color,
                  borderRadius: 4,
                  border: "1px solid #999",
                  flexShrink: 0,
                }}
              />
              <div style={{ fontSize: 12 }}>{item.label}</div>
            </div>
          ))}
        </div>

        <div
          style={{
            marginTop: 10,
            fontSize: 10,
            lineHeight: 1.4,
            color: "#6b7280",
          }}
        >
          Note: The previous Sentinel frame remains visible until the next frame
          finishes downloading.
        </div>
      </aside>

      <main
        style={{
          flex: 1,
          height: "100vh",
          width: "100%",
          minWidth: 0,
          background: "#ffffff",
        }}
      >
        <MapContainer
          center={[16.7, 100.2]}
          zoom={10}
          minZoom={4}
          maxZoom={20}
          scrollWheelZoom={true}
          style={{ height: "100%", width: "100%", background: "#ffffff" }}
        >
          <TileLayer
            key={activeBaseMap}
            url={currentBase.url}
            attribution={currentBase.attribution}
            subdomains={currentBase.subdomains}
            maxZoom={20}
          />

          <SmoothSentinelLayer
            show={showSentinel}
            layerName={currentLayer.layer}
            selectedDate={selectedDate}
            opacity={0.85}
            onLoadingChange={setIsSentinelLoading}
            onFrameReady={handleFrameReady}
          />
        </MapContainer>
      </main>
    </div>
  );
}

function SectionTitle({ title }) {
  return (
    <div
      style={{
        marginTop: 12,
        marginBottom: 6,
        fontWeight: "bold",
        fontSize: 13,
      }}
    >
      {title}
    </div>
  );
}

function ButtonGrid({ children }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: 6,
        marginTop: 6,
      }}
    >
      {children}
    </div>
  );
}

function ControlButton({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "7px 6px",
        borderRadius: 7,
        border: "1px solid #ccc",
        cursor: "pointer",
        background: active ? "#111827" : "#f3f4f6",
        color: active ? "white" : "#111827",
        fontWeight: 600,
        fontSize: 11,
      }}
    >
      {children}
    </button>
  );
}

function InfoCard({ title, children }) {
  return (
    <div
      style={{
        marginTop: 10,
        padding: 10,
        borderRadius: 10,
        background: "#f9fafb",
        border: "1px solid #e5e7eb",
      }}
    >
      <h3 style={{ margin: "0 0 6px 0", fontSize: 15 }}>{title}</h3>
      <p style={{ fontSize: 12, lineHeight: 1.45, color: "#374151" }}>
        {children}
      </p>
    </div>
  );
}