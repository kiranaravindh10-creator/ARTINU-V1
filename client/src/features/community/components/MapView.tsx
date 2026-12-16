import type { MapPhoto, PublicLocation } from '@artinu/shared';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { monogram } from '@/features/community/monogram';

/*
  The Explore map, on Leaflet with OpenStreetMap tiles - no key, nothing to
  sign up for. A different tile provider is two environment variables
  (NEXT_PUBLIC_MAP_TILE_URL, NEXT_PUBLIC_MAP_ATTRIBUTION; the VITE_ names still work); the attribution must travel with it.

  Markers are ARTINU's own rather than stock pins: a photograph is a framed
  thumbnail, nearby photographs gather into a stack with a count, and an ARTINU
  space is its logo (or a monogram) in a bronze ring with its name beneath.
  Clustering is a screen-space grid recomputed on every move - enough for the
  hundreds of pins ARTINU has, without another dependency.
*/

const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const CELL = 76;

export interface MapFocus {
  lat: number;
  lng: number;
  zoom?: number;
  /** Changes on every request, so asking for the same place twice still flies there. */
  key: number;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

function photoIcon(photo: MapPhoto, selected: boolean) {
  return L.divIcon({
    className: 'artinu-marker',
    html: `<div class="artinu-pin${selected ? ' is-selected' : ''}"><img src="${escapeHtml(photo.thumbnailUrl)}" alt="" loading="lazy" decoding="async"></div>`,
    iconSize: [46, 56],
    iconAnchor: [23, 56],
  });
}

function clusterIcon(group: MapPhoto[]) {
  const stack = group
    .slice(0, 3)
    .map((photo, index) => `<img src="${escapeHtml(photo.thumbnailUrl)}" alt="" style="--i:${index}" loading="lazy" decoding="async">`)
    .join('');
  return L.divIcon({
    className: 'artinu-marker',
    html: `<div class="artinu-cluster">${stack}<span>${group.length}</span></div>`,
    iconSize: [62, 62],
    iconAnchor: [31, 31],
  });
}

function placeIcon(location: PublicLocation, selected: boolean) {
  const badge = location.logoUrl
    ? `<img src="${escapeHtml(location.logoUrl)}" alt="">`
    : `<span>${escapeHtml(monogram(location.name))}</span>`;
  return L.divIcon({
    className: 'artinu-marker',
    html: `<div class="artinu-place${selected ? ' is-selected' : ''}"><div class="artinu-place__badge">${badge}</div><div class="artinu-place__label">${escapeHtml(location.name)}</div></div>`,
    iconSize: [160, 78],
    iconAnchor: [80, 30],
  });
}

export function MapView({
  photos,
  locations,
  selectedId,
  focus,
  onPhoto,
  onLocation,
  className,
}: {
  photos: MapPhoto[];
  locations: PublicLocation[];
  selectedId?: string | null;
  focus?: MapFocus | null;
  onPhoto: (photo: MapPhoto) => void;
  onLocation: (location: PublicLocation) => void;
  className?: string;
}) {
  const container = React.useRef<HTMLDivElement>(null);
  const mapRef = React.useRef<L.Map | null>(null);
  const layerRef = React.useRef<L.LayerGroup | null>(null);
  const fitted = React.useRef(false);
  const latest = React.useRef({ photos, locations, selectedId, onPhoto, onLocation });
  latest.current = { photos, locations, selectedId, onPhoto, onLocation };

  const draw = React.useCallback(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    // Names only once spaces are far enough apart to read; the badges stay at every zoom.
    container.current?.classList.toggle('is-far', map.getZoom() <= 10);
    const { photos: points, locations: places, selectedId: selected, onPhoto: openPhoto, onLocation: openPlace } = latest.current;
    const view = map.getBounds().pad(0.35);
    const buckets = new Map<string, MapPhoto[]>();
    for (const photo of points) {
      const at = L.latLng(photo.latitude, photo.longitude);
      if (!view.contains(at)) continue;
      const point = map.latLngToLayerPoint(at);
      const key = `${Math.floor(point.x / CELL)}:${Math.floor(point.y / CELL)}`;
      const bucket = buckets.get(key) ?? [];
      bucket.push(photo);
      buckets.set(key, bucket);
    }
    for (const group of buckets.values()) {
      if (group.length === 1 || map.getZoom() >= 17) {
        for (const photo of group) {
          const marker = L.marker([photo.latitude, photo.longitude], {
            icon: photoIcon(photo, photo.id === selected),
            title: `${photo.title} - ${photo.artist.name}`,
            alt: photo.title,
            keyboard: true,
            riseOnHover: true,
            zIndexOffset: photo.id === selected ? 900 : 0,
          });
          marker.on('click keypress', () => openPhoto(photo));
          layer.addLayer(marker);
        }
      } else {
        const center = L.latLngBounds(group.map((photo) => [photo.latitude, photo.longitude] as L.LatLngTuple)).getCenter();
        const marker = L.marker(center, { icon: clusterIcon(group), title: `${group.length} photographs here`, keyboard: true, riseOnHover: true });
        marker.on('click keypress', () => {
          const bounds = L.latLngBounds(group.map((photo) => [photo.latitude, photo.longitude] as L.LatLngTuple));
          map.flyToBounds(bounds.pad(0.5), { maxZoom: Math.min(map.getZoom() + 4, 17), duration: 0.6 });
        });
        layer.addLayer(marker);
      }
    }
    for (const place of places) {
      const marker = L.marker([place.latitude, place.longitude], {
        icon: placeIcon(place, place.id === selected),
        title: place.name,
        alt: place.name,
        keyboard: true,
        zIndexOffset: 1000,
      });
      marker.on('click keypress', () => openPlace(place));
      layer.addLayer(marker);
    }
  }, []);

  /**
   * The first framing waits for a real size: a map measured mid-animation (the
   * Console's page transition) has none, and fitting to zero pixels zooms out
   * to the wrong place.
   */
  const fitIfReady = React.useCallback(() => {
    const map = mapRef.current;
    if (!map || fitted.current) return;
    const size = map.getSize();
    const { photos: points, locations: places } = latest.current;
    if (size.x < 50 || size.y < 50 || (points.length === 0 && places.length === 0)) return;
    // Open on ARTINU's spaces and the photographs around them; the world is a scroll away.
    const home = places.length ? places : points;
    const bounds = L.latLngBounds(home.map((point) => [point.latitude, point.longitude] as L.LatLngTuple));
    map.fitBounds(bounds.pad(places.length ? 0.6 : 0.15), { maxZoom: places.length === 1 ? 14 : 12, animate: false });
    fitted.current = true;
  }, []);

  React.useEffect(() => {
    if (!container.current || mapRef.current) return;
    const map = L.map(container.current, { zoomControl: false, worldCopyJump: true, minZoom: 2, maxZoom: 18 }).setView([20.6, 78.9], 5);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19, subdomains: 'abc' }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    map.on('zoomend moveend', draw);
    const resize = new ResizeObserver(() => {
      map.invalidateSize();
      fitIfReady();
    });
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      map.off();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      // The next map starts unframed too. Without this, React's development
      // double-mount left the replacement map on the opening view of India.
      fitted.current = false;
    };
  }, [draw]);

  React.useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.invalidateSize();
    fitIfReady();
    draw();
  }, [photos, locations, selectedId, draw, fitIfReady]);

  React.useEffect(() => {
    if (focus && mapRef.current) mapRef.current.flyTo([focus.lat, focus.lng], focus.zoom ?? 13, { duration: 0.8 });
  }, [focus]);

  return <div ref={container} className={cn('artinu-map', className)} role="application" aria-label="Map of ARTINU photographs and spaces" />;
}
