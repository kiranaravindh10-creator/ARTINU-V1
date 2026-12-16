import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import * as React from 'react';
import { cn } from '@/lib/utils';

const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const BENGALURU = { lat: 12.9716, lng: 77.5946 };

const pin = L.divIcon({
  className: 'artinu-marker',
  html: '<div class="artinu-place"><div class="artinu-place__badge" style="width:30px;height:30px;border-width:3px"></div></div>',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

/** Click the map, or drag the pin, to set a location's exact coordinates. */
export function MapPicker({
  value,
  onChange,
  className,
}: {
  value: { lat: number; lng: number } | null;
  onChange: (value: { lat: number; lng: number }) => void;
  className?: string;
}) {
  const container = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<L.Map | null>(null);
  const markerRef = React.useRef<L.Marker | null>(null);
  const changeRef = React.useRef(onChange);
  changeRef.current = onChange;

  React.useEffect(() => {
    if (!container.current || mapRef.current) return;
    const start = value ?? BENGALURU;
    const map = L.map(container.current, { zoomControl: true }).setView([start.lat, start.lng], value ? 16 : 11);
    L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19, subdomains: 'abc' }).addTo(map);
    const place = (at: L.LatLng) => {
      const rounded = { lat: Number(at.lat.toFixed(6)), lng: Number(at.lng.toFixed(6)) };
      if (!markerRef.current) {
        markerRef.current = L.marker(at, { icon: pin, draggable: true, keyboard: true, title: 'Drag to the exact entrance' }).addTo(map);
        markerRef.current.on('dragend', () => {
          const moved = markerRef.current!.getLatLng();
          changeRef.current({ lat: Number(moved.lat.toFixed(6)), lng: Number(moved.lng.toFixed(6)) });
        });
      } else {
        markerRef.current.setLatLng(at);
      }
      changeRef.current(rounded);
    };
    if (value) {
      markerRef.current = L.marker([value.lat, value.lng], { icon: pin, draggable: true, keyboard: true }).addTo(map);
      markerRef.current.on('dragend', () => {
        const moved = markerRef.current!.getLatLng();
        changeRef.current({ lat: Number(moved.lat.toFixed(6)), lng: Number(moved.lng.toFixed(6)) });
      });
    }
    map.on('click', (event: L.LeafletMouseEvent) => place(event.latlng));
    mapRef.current = map;
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Follow coordinates set from outside - a geocoded address, a typed value.
  React.useEffect(() => {
    const map = mapRef.current;
    if (!map || !value) return;
    const current = markerRef.current?.getLatLng();
    if (current && Math.abs(current.lat - value.lat) < 1e-7 && Math.abs(current.lng - value.lng) < 1e-7) return;
    if (!markerRef.current) {
      markerRef.current = L.marker([value.lat, value.lng], { icon: pin, draggable: true, keyboard: true }).addTo(map);
      markerRef.current.on('dragend', () => {
        const moved = markerRef.current!.getLatLng();
        changeRef.current({ lat: Number(moved.lat.toFixed(6)), lng: Number(moved.lng.toFixed(6)) });
      });
    } else {
      markerRef.current.setLatLng([value.lat, value.lng]);
    }
    map.flyTo([value.lat, value.lng], Math.max(map.getZoom(), 16), { duration: 0.6 });
  }, [value?.lat, value?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={container} className={cn('artinu-map overflow-hidden rounded-xl border border-line', className)} aria-label="Pick the location on the map" />;
}
