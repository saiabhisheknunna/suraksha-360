import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

const RISK_COLORS = {
  critical: '#B91C1C',
  high: '#C2590A',
  moderate: '#0E6BA8',
  low: '#15803D',
};

export default function LeafletMap({
  reports = [],
  selectedId = null,
  onSelectReport = null,
  pickMode = false,
  pickedLocation = null,
  onPickLocation = null,
  showHeatmap = true,
  heightClass = 'h-[420px]',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [17.3468, 78.5515],
      zoom: 14,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e) => {
      if (pickMode && onPickLocation) {
        onPickLocation(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
      }
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [pickMode, onPickLocation]);

  useEffect(() => {
    const group = layerGroupRef.current;
    const map = mapRef.current;
    if (!group || !map) return;

    group.clearLayers();

    reports.forEach((rep) => {
      if (rep.latitude == null || rep.longitude == null) return;
      const color = RISK_COLORS[rep.risk_level] || '#1B365D';
      const isSelected = rep.id === selectedId;

      if (showHeatmap && rep.status !== 'resolved') {
        L.circle([rep.latitude, rep.longitude], {
          radius: 130 + (rep.recurrence_count || 1) * 45,
          color: color,
          weight: 1,
          opacity: 0.35,
          fillColor: color,
          fillOpacity: 0.16,
        }).addTo(group);
      }

      const marker = L.circleMarker([rep.latitude, rep.longitude], {
        radius: isSelected ? 10 : 7,
        color: '#FFFFFF',
        weight: isSelected ? 3 : 2,
        fillColor: rep.status === 'resolved' ? '#15803D' : color,
        fillOpacity: 0.95,
      }).addTo(group);

      marker.bindTooltip(
        `<div style="font-size:11px;line-height:1.35">
          <strong>${rep.tracking_code}</strong> · Risk ${rep.risk_score}/100<br/>
          ${rep.category}<br/>
          <span style="color:#555">${rep.zone_name}</span>
        </div>`,
        { direction: 'top' }
      );

      marker.on('click', () => {
        if (onSelectReport) onSelectReport(rep);
      });
    });

    if (pickedLocation) {
      L.circleMarker([pickedLocation.lat, pickedLocation.lng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: '#1B365D',
        fillOpacity: 1,
      })
        .bindTooltip('Selected Report Pin', { permanent: true, direction: 'top' })
        .addTo(group);
    }
  }, [reports, selectedId, showHeatmap, pickedLocation, onSelectReport]);

  return (
    <div
      ref={containerRef}
      className={`w-full border border-[#D8D5CC] bg-[#EAE8E1] ${heightClass} ${
        pickMode ? 'cursor-crosshair' : ''
      }`}
    />
  );
}
