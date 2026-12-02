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
  routePath?: Array<[number, number]>;
  zoom: number;
  layer: MapLayerType;
  onZoomChange?: (zoom: number) => void;
}

export const InteractiveMapCanvas: React.FC<InteractiveMapCanvasProps> = ({
  center,
  gpsPoint,
  routePath,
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
  const routePolylineRef = useRef<L.Polyline | null>(null);

  const isMountedRef = useRef<boolean>(false);

  const isMapReady = () =>
    isMountedRef.current &&
    Boolean(mapRef.current) &&
    Boolean((mapRef.current as unknown as { _mapPane?: unknown })?._mapPane) &&
    Boolean(containerRef.current?.isConnected);

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;
    isMountedRef.current = true;

    const map = L.map(el, {
      center: [center.latitude, center.longitude],
      zoom,
      zoomControl: false,
      attributionControl: true,
    });

    map.on('zoomend', () => {
      if (isMapReady() && onZoomChange) {
        onZoomChange(map.getZoom());
      }
    });

    mapRef.current = map;

    let rafId = 0;
    const resizeObserver = new ResizeObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (!isMapReady()) return;
        try {
          map.invalidateSize({ animate: false, pan: false });
        } catch {
          // ignore if tearing down
        }
      });
    });
    resizeObserver.observe(el);

    return () => {
      isMountedRef.current = false;
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      try {
        map.stop();
        map.off();
        map.remove();
      } catch {
        // ignore cleanup race
      }
      mapRef.current = null;
      baseLayerRef.current = null;
      labelOverlayRef.current = null;
      searchMarkerRef.current = null;
      gpsDotRef.current = null;
      gpsAccuracyRef.current = null;
      routePolylineRef.current = null;
    };
  }, []);

  // Switch Base & Hybrid Label Layers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady()) return;

    try {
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
    } catch {
      // ignore layer switch errors on teardown
    }
  }, [layer]);

  // Update center & destination pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady()) return;

    try {
      map.stop();
      map.setView([center.latitude, center.longitude], zoom, { animate: false });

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
    } catch {
      // ignore view update errors if detached
    }
  }, [center.latitude, center.longitude, center.label]);

  // Sync zoom changes triggered by + / - buttons
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady()) return;
    try {
      if (map.getZoom() !== zoom) {
        map.setZoom(zoom, { animate: false });
      }
    } catch {
      // ignore zoom error if detached
    }
  }, [zoom]);

  // Render Live Blue GPS Dot + Accuracy Circle
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady()) return;

    try {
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
    } catch {
      // ignore overlay errors if detached
    }
  }, [gpsPoint?.latitude, gpsPoint?.longitude, gpsPoint?.accuracy, gpsPoint?.label]);

  // Render OSRM Driving Route Polyline
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady()) return;

    try {
      if (routePolylineRef.current) {
        map.removeLayer(routePolylineRef.current);
        routePolylineRef.current = null;
      }
      if (routePath && routePath.length >= 2) {
        routePolylineRef.current = L.polyline(routePath, {
          color: '#059669',
          weight: 5,
          opacity: 0.9,
          lineJoin: 'round',
        }).addTo(map);
        map.fitBounds(routePolylineRef.current.getBounds(), { padding: [36, 36], maxZoom: 16 });
      }
    } catch {
      // ignore polyline render errors if detached
    }
  }, [routePath]);

  return (
    <div
      ref={containerRef}
      className="w-full flex-1 min-h-[360px] z-0 bg-slate-200 dark:bg-slate-800"
    />
  );
};
