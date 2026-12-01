import { useEffect, useState } from 'react';
import { geocodeAddress, type GeocodedLocation } from '../services/admin-service.ts';
import { Icon } from './Icon.tsx';
import { Badge } from './ui.tsx';

interface AddressLocationPickerProps {
  stationName?: string;
  address: string;
  lat: number;
  lng: number;
  onChange: (next: { address: string; lat: number; lng: number }) => void;
}

function latLngToTilePixel(lat: number, lng: number, zoom: number) {
  const scale = Math.pow(2, zoom);
  const worldX = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const worldY =
    (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  const tileX = Math.floor(worldX);
  const tileY = Math.floor(worldY);
  const offsetX = Math.round((worldX - tileX) * 256);
  const offsetY = Math.round((worldY - tileY) * 256);
  return { tileX, tileY, offsetX, offsetY, worldX, worldY };
}

function pixelDeltaToLatLng(
  centerLat: number,
  centerLng: number,
  deltaX: number,
  deltaY: number,
  zoom: number,
) {
  const scale = Math.pow(2, zoom) * 256;
  const worldX = ((centerLng + 180) / 360) * scale + deltaX;
  const sinLat = Math.sin((centerLat * Math.PI) / 180);
  const worldY =
    (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale + deltaY;

  const lng = (worldX / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * worldY) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));

  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

export function AddressLocationPicker({
  stationName,
  address,
  lat,
  lng,
  onChange,
}: AddressLocationPickerProps) {
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<GeocodedLocation[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [zoom, setZoom] = useState(15);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Posição sincronizada no mapa',
  );

  // Auto-geocode when address changes
  useEffect(() => {
    const trimmed = address.trim();
    if (trimmed.length < 4) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const results = await geocodeAddress(trimmed);
        setSuggestions(results);
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [address]);

  async function handleSearchClick() {
    if (!address.trim()) return;
    setSearching(true);
    try {
      const results = await geocodeAddress(address.trim());
      setSuggestions(results);
      const best = results[0];
      if (best) {
        onChange({
          address: address.trim(),
          lat: best.lat,
          lng: best.lng,
        });
        setStatusMessage(`Endereço localizado: ${best.address}`);
        setShowSuggestions(true);
      }
    } finally {
      setSearching(false);
    }
  }

  function handleSelectSuggestion(loc: GeocodedLocation) {
    onChange({
      address: loc.address,
      lat: loc.lat,
      lng: loc.lng,
    });
    setStatusMessage(`Localização confirmada: ${loc.address}`);
    setShowSuggestions(false);
  }

  function handleMapClick(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const deltaX = clickX - rect.width / 2;
    const deltaY = clickY - rect.height / 2;
    const nextCoords = pixelDeltaToLatLng(lat, lng, deltaX, deltaY, zoom);
    onChange({
      address,
      lat: nextCoords.lat,
      lng: nextCoords.lng,
    });
    setStatusMessage(
      `Pino ajustado manualmente no mapa (${nextCoords.lat.toFixed(4)}, ${nextCoords.lng.toFixed(4)})`,
    );
  }

  const { tileX, tileY, offsetX, offsetY } = latLngToTilePixel(lat, lng, zoom);
  const gridOffsetsX = [-2, -1, 0, 1, 2];
  const gridOffsetsY = [-1, 0, 1];

  return (
    <div className="address-picker-card">
      <div className="address-picker-header">
        <div>
          <label className="form-label" htmlFor="station-address-input">
            Endereço completo do posto
          </label>
          <p className="address-picker-hint">
            Digite o endereço ou rodovia para posicionar automaticamente no mapa ou clique no mapa para ajustar o pino exato.
          </p>
        </div>
        <Badge tone="green">Mapa interativo</Badge>
      </div>

      <div className="address-input-row">
        <div className="search-field" style={{ flex: 1 }}>
          <Icon name="mapPin" size={18} />
          <input
            id="station-address-input"
            type="text"
            required
            placeholder="Ex: Rodovia Fernão Dias, Km 45 - Betim/MG"
            value={address}
            onFocus={() => setShowSuggestions(true)}
            onChange={(e) => {
              const nextAddress = e.target.value;
              // Atualização imediata do endereço + busca dinâmica
              onChange({ address: nextAddress, lat, lng });
              setShowSuggestions(true);
            }}
          />
        </div>
        <button
          type="button"
          className="button button-secondary"
          onClick={handleSearchClick}
          disabled={searching || !address.trim()}
        >
          <Icon name="search" size={16} />
          {searching ? 'Localizando...' : 'Localizar no mapa'}
        </button>
      </div>

      {showSuggestions && suggestions.length > 0 && (
        <div className="address-suggestions" role="listbox" aria-label="Sugestões de endereço">
          <div className="address-suggestions-header">
            <span>Sugestões de localização encontradas (clique para aplicar):</span>
            <button
              type="button"
              className="text-button"
              onClick={() => setShowSuggestions(false)}
            >
              Fechar
            </button>
          </div>
          {suggestions.map((loc, idx) => (
            <button
              key={`${loc.lat}-${loc.lng}-${idx}`}
              type="button"
              className="address-suggestion-item"
              onClick={() => handleSelectSuggestion(loc)}
            >
              <Icon name="mapPin" size={16} />
              <div>
                <strong>{loc.address}</strong>
                <small>
                  {loc.label} · ({loc.lat.toFixed(4)}, {loc.lng.toFixed(4)})
                </small>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Visual Map Preview with Interactive Pin */}
      <div
        className="interactive-map-container"
        onClick={handleMapClick}
        role="region"
        aria-label="Mapa visual de localização do posto"
      >
        {/* OpenStreetMap Tile Layer */}
        <div
          className="osm-tile-canvas"
          style={{
            transform: `translate(calc(-50% + ${128 - offsetX}px), calc(-50% + ${128 - offsetY}px))`,
          }}
        >
          {gridOffsetsY.map((dy) =>
            gridOffsetsX.map((dx) => {
              const x = tileX + dx;
              const y = tileY + dy;
              return (
                <img
                  key={`${zoom}-${x}-${y}`}
                  src={`https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`}
                  alt=""
                  draggable={false}
                  className="osm-tile-img"
                  style={{
                    left: `${(dx + 2) * 256}px`,
                    top: `${(dy + 1) * 256}px`,
                  }}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.opacity = '0';
                  }}
                />
              );
            }),
          )}
        </div>

        {/* Center Marker Pin */}
        <div className="map-pin-marker" aria-hidden="true">
          <div className="map-pin-tooltip">
            <strong>{stationName?.trim() || 'Local do Posto'}</strong>
            <span>{address.trim() || 'Endereço não informado'}</span>
          </div>
          <div className="map-pin-icon">
            <Icon name="mapPin" size={24} />
          </div>
          <div className="map-pin-pulse" />
        </div>

        {/* Zoom Controls */}
        <div
          className="map-zoom-controls"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="map-zoom-btn"
            aria-label="Aumentar zoom do mapa"
            onClick={() => setZoom((z) => Math.min(18, z + 1))}
          >
            +
          </button>
          <button
            type="button"
            className="map-zoom-btn"
            aria-label="Diminuir zoom do mapa"
            onClick={() => setZoom((z) => Math.max(10, z - 1))}
          >
            −
          </button>
        </div>

        <div className="map-overlay-instruction">
          Clique em qualquer ponto do mapa para ajustar a posição exata do posto
        </div>
      </div>

      {/* Coordinates & Status Footer */}
      <div className="address-picker-footer">
        <div className="address-status-pill" role="status">
          <span className="status-light" style={{ background: '#22c55e' }} />
          <span>{statusMessage}</span>
        </div>
        <div className="coords-inputs">
          <label>
            <span>Latitude</span>
            <input
              type="number"
              step="0.0001"
              aria-label="Latitude do posto"
              value={lat}
              onChange={(e) => {
                const v = Number.parseFloat(e.target.value);
                if (!Number.isNaN(v)) onChange({ address, lat: v, lng });
              }}
            />
          </label>
          <label>
            <span>Longitude</span>
            <input
              type="number"
              step="0.0001"
              aria-label="Longitude do posto"
              value={lng}
              onChange={(e) => {
                const v = Number.parseFloat(e.target.value);
                if (!Number.isNaN(v)) onChange({ address, lat, lng: v });
              }}
            />
          </label>
        </div>
      </div>
    </div>
  );
}
