import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export type MapLayerType = 'street' | 'satellite' | 'terrain';

interface InteractiveMapCanvasProps {
  center: { latitude: number; longitude: number; label: string };
  gpsPoint: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    label?: string;
  } | null;
  zoom: number;
  layer: MapLayerType;
  onZoomChange?: (zoom: number) => void;
}

export const InteractiveMapCanvas: React.FC<InteractiveMapCanvasProps> = ({
  center,
  gpsPoint,
  zoom,
  layer,
  onZoomChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const labelOverlayRef = useRef<L.TileLayer | null>(null);
  const searchMarkerRef = useRef<L.Marker | null>(null);
  const gpsDotRef = useRef<L.CircleMarker | null>(null);
  const gpsAccuracyRef = useRef<L.Circle | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.latitude, center.longitude],
      zoom,
      zoomControl: false,
      attributionControl: true,
    });

    map.on('zoomend', () => {
      if (onZoomChange) {
        onZoomChange(map.getZoom());
      }
    });

    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch Base & Hybrid Label Layers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseLayerRef.current) {
      map.removeLayer(baseLayerRef.current);
      baseLayerRef.current = null;
    }
    if (labelOverlayRef.current) {
      map.removeLayer(labelOverlayRef.current);
      labelOverlayRef.current = null;
    }

    if (layer === 'satellite') {
      baseLayerRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 19,
          attribution: 'Satellite Imagery © Esri',
        }
      ).addTo(map);

      labelOverlayRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 19,
          pane: 'overlayPane',
        }
      ).addTo(map);
    } else if (layer === 'terrain') {
      baseLayerRef.current = L.tileLayer(
        'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
        {
          maxZoom: 17,
          attribution: '© OpenTopoMap',
        }
      ).addTo(map);
    } else {
      baseLayerRef.current = L.tileLayer(
        'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          maxZoom: 19,
          attribution: '© OpenStreetMap',
        }
      ).addTo(map);
    }
  }, [layer]);

  // Update center & destination pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    map.setView([center.latitude, center.longitude], zoom, { animate: true });

    if (searchMarkerRef.current) {
      map.removeLayer(searchMarkerRef.current);
      searchMarkerRef.current = null;
    }

    const pinIcon = L.divIcon({
      className: 'india-map-pin',
      html: `<div style="width:28px;height:28px;border-radius:9999px 9999px 9999px 0;transform:rotate(-45deg);background:#dc2626;border:2.5px solid #ffffff;box-shadow:0 4px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#ffffff;transform:rotate(45deg);"></div></div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 28],
    });

    searchMarkerRef.current = L.marker([center.latitude, center.longitude], {
      icon: pinIcon,
    })
      .addTo(map)
      .bindPopup(`<strong>${center.label.replace(/</g, '&lt;')}</strong>`);
  }, [center.latitude, center.longitude, center.label]);

  // Sync zoom changes triggered by + / - buttons
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (map.getZoom() !== zoom) {
      map.setZoom(zoom);
    }
  }, [zoom]);

  // Render Live Blue GPS Dot + Accuracy Circle
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (gpsDotRef.current) {
      map.removeLayer(gpsDotRef.current);
      gpsDotRef.current = null;
    }
    if (gpsAccuracyRef.current) {
      map.removeLayer(gpsAccuracyRef.current);
      gpsAccuracyRef.current = null;
    }

    if (!gpsPoint) return;

    if (typeof gpsPoint.accuracy === 'number' && gpsPoint.accuracy > 0) {
      gpsAccuracyRef.current = L.circle([gpsPoint.latitude, gpsPoint.longitude], {
        radius: Math.min(gpsPoint.accuracy, 2000),
        color: '#2563eb',
        fillColor: '#3b82f6',
        fillOpacity: 0.14,
        weight: 1,
      }).addTo(map);
    }

    gpsDotRef.current = L.circleMarker([gpsPoint.latitude, gpsPoint.longitude], {
      radius: 7,
      color: '#ffffff',
      weight: 2.5,
      fillColor: '#2563eb',
      fillOpacity: 1,
    })
      .addTo(map)
      .bindPopup(
        `<strong>${(gpsPoint.label || 'Your GPS Location').replace(/</g, '&lt;')}</strong>`
      );
  }, [gpsPoint?.latitude, gpsPoint?.longitude, gpsPoint?.accuracy, gpsPoint?.label]);

  return (
    <div
      ref={containerRef}
      className="w-full flex-1 min-h-[360px] z-0 bg-slate-200 dark:bg-slate-800"
    />
  );
};
