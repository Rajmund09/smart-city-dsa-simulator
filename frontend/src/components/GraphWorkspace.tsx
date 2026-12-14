import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useAppSelector, useAppDispatch } from '../store/store';
import { selectNode, addNodeDb, deleteNodeDb } from '../store/workspaceSlice';
import { setStartNode, setEndNode } from '../store/simulatorSlice';
import { Cpu } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { CanvasLegend } from './CanvasLegend';
import { playTechBlip, playSuccessChime } from '../utils/audio';

type MapLayerMode = 'satellite' | 'hybrid3d' | 'streets';

// Build zero-API-key MapLibre styles (Esri World Imagery Satellite, OpenFreeMap 3D, Carto Streets)
const getMapStyle = (mode: MapLayerMode, isDark: boolean): StyleSpecification | string => {
  if (mode === 'satellite') {
    return {
      version: 8,
      sources: {
        'esri-satellite': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 19,
        },
        'esri-labels': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 19,
        },
      },
      layers: [
        {
          id: 'satellite-base',
          type: 'raster',
          source: 'esri-satellite',
          paint: {
            'raster-contrast': 0.08,
            'raster-saturation': 0.06,
            'raster-brightness-max': isDark ? 0.92 : 1,
          },
        },
        {
          id: 'satellite-labels',
          type: 'raster',
          source: 'esri-labels',
          paint: { 'raster-opacity': 0.85 },
        },
      ],
    };
  }

  if (mode === 'hybrid3d') {
    // Verified zero-API-key Google Earth 3D style: Esri World Imagery satellite ground + real OpenFreeMap 3D buildings
    return {
      version: 8,
      sources: {
        'esri-sat-3d': {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          ],
          tileSize: 256,
          maxzoom: 19,
        },
        openmaptiles: {
          type: 'vector',
          url: 'https://tiles.openfreemap.org/planet',
        },
      },
      layers: [
        {
          id: 'city-base-bg',
          type: 'background',
          paint: {
            'background-color': '#101B18',
          },
        },
        {
          id: 'city-sat-raster',
          type: 'raster',
          source: 'esri-sat-3d',
          paint: {
            'raster-contrast': 0.1,
            'raster-brightness-max': isDark ? 0.78 : 0.94,
            'raster-saturation': -0.05,
          },
        },
        {
          id: 'city-3d-buildings',
          source: 'openmaptiles',
          'source-layer': 'building',
          type: 'fill-extrusion',
          minzoom: 12,
          paint: {
            // Height-graded architectural 3D building extrusions (slate-teal -> sage -> pearl)
            'fill-extrusion-color': [
              'interpolate',
              ['linear'],
              ['coalesce', ['get', 'render_height'], 12],
              0,
              isDark ? '#1D2F2D' : '#CAD9D5',
              30,
              isDark ? '#2E4E4A' : '#A4C1BA',
              90,
              isDark ? '#49746E' : '#7FA99F',
              180,
              isDark ? '#78A89B' : '#5E8C82',
            ],
            'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 14],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-opacity': 0.82,
          },
        },
      ],
    };
  }

  // Verified zero-API-key Esri street basemap (Dark Gray Base / World Street Map)
  const streetTiles = isDark
    ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
    : 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';

  return {
    version: 8,
    sources: {
      'esri-streets': {
        type: 'raster',
        tiles: [streetTiles],
        tileSize: 256,
        maxzoom: 16,
      },
      'esri-street-labels': {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        ],
        tileSize: 256,
        maxzoom: 16,
      },
    },
    layers: [
      {
        id: 'streets-base',
        type: 'raster',
        source: 'esri-streets',
      },
      ...(isDark
        ? [
            {
              id: 'streets-labels',
              type: 'raster' as const,
              source: 'esri-street-labels',
              paint: { 'raster-opacity': 0.9 },
            },
          ]
        : []),
    ],
  };
};

// Facility icon SVG strings for crisp native MapLibre markers
const getFacilityVisual = (type: string) => {
  switch (type) {
    case 'power_station':
      return {
        bg: '#FAF3E3',
        border: '#D4A857',
        color: '#8C6821',
        dot: '#D4A857',
        svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
      };
    case 'water_source':
      return {
        bg: '#E9F2F5',
        border: '#528294',
        color: '#2F6173',
        dot: '#528294',
        svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>`,
      };
    case 'hospital':
      return {
        bg: '#F8ECEF',
        border: '#C46E7D',
        color: '#9E3E4F',
        dot: '#C46E7D',
        svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
      };
    case 'station':
      return {
        bg: '#EBF2EE',
        border: '#5F8D7E',
        color: '#3A6A5B',
        dot: '#5F8D7E',
        svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="16" height="16" x="4" y="3" rx="2"/><path d="M4 11h16"/><path d="M12 3v8"/><path d="m8 19-2 3"/><path d="m18 22-2-3"/></svg>`,
      };
    default:
      return {
        bg: '#F7F3EC',
        border: '#A99C8C',
        color: '#5C5349',
        dot: '#8C8175',
        svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`,
      };
  }
};

export const GraphWorkspace: React.FC = () => {
  const dispatch = useAppDispatch();
  const { nodes: wsNodes, edges: wsEdges, activeCityId, activeCityName, selectedNodeId } =
    useAppSelector((state) => state.workspace);
  const {
    isRunning,
    steps,
    currentStepIndex,
    path: finalPath,
    startNode,
    endNode,
    isComputing,
    algorithm,
  } = useAppSelector((state) => state.simulator);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const styleReadyRef = useRef(false);
  const lastFittedCityRef = useRef<number | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const [layerMode, setLayerMode] = useState<MapLayerMode>('satellite');
  const [is3D, setIs3D] = useState(true);
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'));

  // Observe dark/light class changes on <html>
  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const activeStep = isRunning && steps[currentStepIndex] ? steps[currentStepIndex] : null;
  const activeEdgeSrc =
    activeStep &&
    ['examine_edge', 'update_distance', 'relax_edge', 'mst_add', 'flow_update'].includes(
      activeStep.type
    )
      ? activeStep.sourceId
      : '';
  const activeEdgeDest =
    activeStep &&
    ['examine_edge', 'update_distance', 'relax_edge', 'mst_add', 'flow_update'].includes(
      activeStep.type
    )
      ? activeStep.targetId
      : '';

  // Sound sync during algorithm playback
  const prevStepRef = useRef(currentStepIndex);
  useEffect(() => {
    if (currentStepIndex !== prevStepRef.current) {
      if (activeEdgeSrc && activeEdgeDest) playTechBlip();
      prevStepRef.current = currentStepIndex;
    }
  }, [currentStepIndex, activeEdgeSrc, activeEdgeDest]);

  // Success chime when optimal path is resolved
  const prevPathLenRef = useRef(0);
  useEffect(() => {
    if (finalPath.length > 0 && prevPathLenRef.current === 0) playSuccessChime();
    prevPathLenRef.current = finalPath.length;
  }, [finalPath.length]);

  // Compute visited/queue sets and exact consecutive final-path pairs
  const graphOverlayState = useMemo(() => {
    const visitedSet = new Set<string>();
    const queueSet = new Set<string>();
    let activeNodeId = '';

    if (activeStep) {
      if (activeStep.type === 'visit_node') {
        activeNodeId = activeStep.nodeId;
      } else if (
        ['examine_edge', 'update_distance', 'relax_edge', 'mst_add', 'flow_update'].includes(
          activeStep.type
        )
      ) {
        activeNodeId = activeStep.nodeId;
      }
      activeStep.visited.forEach((id) => visitedSet.add(id));
      activeStep.queueState.forEach((id) => queueSet.add(id));
    }

    const pathSet = new Set(finalPath);
    const pathEdgePairs = new Set<string>();
    for (let i = 0; i < finalPath.length - 1; i++) {
      pathEdgePairs.add(`${finalPath[i]}->${finalPath[i + 1]}`);
      pathEdgePairs.add(`${finalPath[i + 1]}->${finalPath[i]}`);
    }

    return { visitedSet, queueSet, activeNodeId, pathSet, pathEdgePairs };
  }, [activeStep, finalPath]);

  // GeoJSON data helper for all edges & weight labels
  const buildEdgeGeoJSON = useCallback(() => {
    const nodeMap = new Map(wsNodes.map((n) => [n.id, n]));
    const features: GeoJSON.Feature<GeoJSON.LineString>[] = [];
    const labelFeatures: GeoJSON.Feature<GeoJSON.Point>[] = [];

    wsEdges.forEach((e) => {
      const src = nodeMap.get(e.source);
      const dst = nodeMap.get(e.destination);
      if (!src || !dst) return;

      const isPath = graphOverlayState.pathEdgePairs.has(`${e.source}->${e.destination}`);
      const isActive =
        (activeEdgeSrc === e.source && activeEdgeDest === e.destination) ||
        (activeEdgeSrc === e.destination && activeEdgeDest === e.source);
      const isVisited =
        graphOverlayState.visitedSet.has(e.source) && graphOverlayState.visitedSet.has(e.destination);

      const status = isPath ? 'path' : isActive ? 'active' : isVisited ? 'visited' : 'idle';

      features.push({
        type: 'Feature',
        properties: {
          id: `${e.source}-${e.destination}-${e.type}`,
          type: e.type,
          status,
          weight: `${e.weight.toFixed(0)}m`,
        },
        geometry: {
          type: 'LineString',
          coordinates: [
            [src.longitude, src.latitude],
            [dst.longitude, dst.latitude],
          ],
        },
      });

      labelFeatures.push({
        type: 'Feature',
        properties: {
          status,
          weight: `${e.weight.toFixed(0)}m`,
        },
        geometry: {
          type: 'Point',
          coordinates: [(src.longitude + dst.longitude) / 2, (src.latitude + dst.latitude) / 2],
        },
      });
    });

    return {
      lines: { type: 'FeatureCollection', features } as GeoJSON.FeatureCollection,
      labels: { type: 'FeatureCollection', features: labelFeatures } as GeoJSON.FeatureCollection,
    };
  }, [wsNodes, wsEdges, graphOverlayState, activeEdgeSrc, activeEdgeDest]);

  // Add/refresh custom GeoJSON route layers onto the MapLibre map
  const syncGraphLayers = useCallback(
    (map: maplibregl.Map) => {
      const { lines, labels } = buildEdgeGeoJSON();

      // Edges source
      const existingLines = map.getSource('city-edges') as maplibregl.GeoJSONSource | undefined;
      if (existingLines) {
        existingLines.setData(lines);
      } else {
        map.addSource('city-edges', { type: 'geojson', data: lines });

        // Base idle infrastructure links
        map.addLayer({
          id: 'edges-idle',
          type: 'line',
          source: 'city-edges',
          filter: ['==', ['get', 'status'], 'idle'],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': [
              'match',
              ['get', 'type'],
              'power_line',
              '#E5B860',
              'water_pipe',
              '#5FA8BA',
              'railway',
              '#7FB8A0',
              '#FFFFFF',
            ],
            'line-width': 2.2,
            'line-opacity': 0.65,
            'line-dasharray': [2, 1.5],
          },
        });

        // Visited edges during traversal
        map.addLayer({
          id: 'edges-visited',
          type: 'line',
          source: 'city-edges',
          filter: ['==', ['get', 'status'], 'visited'],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#F2C97D',
            'line-width': 3.2,
            'line-opacity': 0.85,
          },
        });

        // Active scanning edge glow casing (Iris-Plum, no orange)
        map.addLayer({
          id: 'edges-active-glow',
          type: 'line',
          source: 'city-edges',
          filter: ['==', ['get', 'status'], 'active'],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#7668A6',
            'line-width': 12,
            'line-opacity': 0.4,
            'line-blur': 4,
          },
        });

        map.addLayer({
          id: 'edges-active',
          type: 'line',
          source: 'city-edges',
          filter: ['==', ['get', 'status'], 'active'],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#A89AD6',
            'line-width': 4.5,
            'line-opacity': 1,
          },
        });

        // Final optimal shortest path glow + crisp core
        map.addLayer({
          id: 'edges-path-glow',
          type: 'line',
          source: 'city-edges',
          filter: ['==', ['get', 'status'], 'path'],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#10B981',
            'line-width': 14,
            'line-opacity': 0.38,
            'line-blur': 5,
          },
        });

        map.addLayer({
          id: 'edges-path',
          type: 'line',
          source: 'city-edges',
          filter: ['==', ['get', 'status'], 'path'],
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#34D399',
            'line-width': 5.2,
            'line-opacity': 1,
          },
        });
      }

      // Distance labels source
      const existingLabels = map.getSource('city-edge-labels') as
        | maplibregl.GeoJSONSource
        | undefined;
      if (existingLabels) {
        existingLabels.setData(labels);
      } else {
        map.addSource('city-edge-labels', { type: 'geojson', data: labels });
        map.addLayer({
          id: 'edge-weight-labels',
          type: 'symbol',
          source: 'city-edge-labels',
          layout: {
            'text-field': ['get', 'weight'],
            'text-size': 10,
            'text-allow-overlap': false,
          },
          paint: {
            'text-color': [
              'match',
              ['get', 'status'],
              'path',
              '#ECFDF5',
              'active',
              '#FFF3EE',
              '#F5F1EB',
            ],
            'text-halo-color': [
              'match',
              ['get', 'status'],
              'path',
              '#047857',
              'active',
              '#4A3C78',
              'rgba(18, 16, 14, 0.85)',
            ],
            'text-halo-width': 2.5,
          },
        });
      }

      // Animated traveling light dot source on the final path
      if (!map.getSource('path-beacon')) {
        map.addSource('path-beacon', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
        });
        map.addLayer({
          id: 'path-beacon-halo',
          type: 'circle',
          source: 'path-beacon',
          paint: {
            'circle-radius': 10,
            'circle-color': '#34D399',
            'circle-opacity': 0.35,
            'circle-blur': 0.6,
          },
        });
        map.addLayer({
          id: 'path-beacon-core',
          type: 'circle',
          source: 'path-beacon',
          paint: {
            'circle-radius': 4.5,
            'circle-color': '#FFFFFF',
            'circle-stroke-width': 2,
            'circle-stroke-color': '#10B981',
          },
        });
      }
    },
    [buildEdgeGeoJSON]
  );

  // Initialize MapLibre 3D map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: getMapStyle('satellite', isDark),
      center: [-74.0035, 40.7175],
      zoom: 15.2,
      pitch: 52,
      bearing: -18,
      canvasContextAttributes: { antialias: true },
      maxPitch: 78,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');

    map.on('style.load', () => {
      styleReadyRef.current = true;
      try {
        syncGraphLayers(map);
      } catch (err) {
        console.warn('Layer sync deferred:', err);
      }
    });

    map.on('idle', () => {
      if (styleReadyRef.current && !map.getSource('city-edges')) {
        try {
          syncGraphLayers(map);
        } catch {
          // Wait for next idle tick
        }
      }
    });

    mapRef.current = map;

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      markersRef.current.forEach((m) => m.remove());
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
      styleReadyRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch map layer style cleanly without losing graph layers
  const prevStyleKeyRef = useRef(`${layerMode}-${isDark}`);
  useEffect(() => {
    const map = mapRef.current;
    const key = `${layerMode}-${isDark}`;
    if (!map || key === prevStyleKeyRef.current) return;
    prevStyleKeyRef.current = key;
    styleReadyRef.current = false;
    map.setStyle(getMapStyle(layerMode, isDark));
  }, [layerMode, isDark]);

  // Smoothly fly camera between 3D pitched view & 2D top-down view
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      pitch: is3D ? 55 : 0,
      bearing: is3D ? -18 : 0,
      duration: 850,
    });
  }, [is3D]);

  // Sync GeoJSON edges whenever graph or algorithm step updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    syncGraphLayers(map);
  }, [syncGraphLayers, wsNodes, wsEdges, graphOverlayState, activeEdgeSrc, activeEdgeDest]);

  // Fly to fit city nodes whenever active city changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || wsNodes.length === 0) return;
    if (lastFittedCityRef.current === activeCityId) return;
    lastFittedCityRef.current = activeCityId;

    const bounds = new maplibregl.LngLatBounds();
    wsNodes.forEach((n) => bounds.extend([n.longitude, n.latitude]));
    map.fitBounds(bounds, {
      padding: { top: 100, bottom: 130, left: 380, right: 100 },
      pitch: is3D ? 52 : 0,
      bearing: is3D ? -18 : 0,
      duration: 1200,
      maxZoom: 16.5,
    });
  }, [activeCityId, wsNodes, is3D]);

  // Animate glowing beacon traveling along the final shortest path
  useEffect(() => {
    const map = mapRef.current;
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);

    if (!map || finalPath.length < 2) {
      const src = map?.getSource('path-beacon') as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData({ type: 'FeatureCollection', features: [] });
      return;
    }

    const nodeMap = new Map(wsNodes.map((n) => [n.id, n]));
    const coords = finalPath
      .map((id) => nodeMap.get(id))
      .filter((n): n is NonNullable<typeof n> => Boolean(n))
      .map((n) => [n.longitude, n.latitude] as [number, number]);

    if (coords.length < 2) return;

    const startTime = performance.now();
    const loopDuration = 3200; // ms per full route glide

    const tick = (now: number) => {
      const src = map.getSource('path-beacon') as maplibregl.GeoJSONSource | undefined;
      if (src && styleReadyRef.current) {
        const t = ((now - startTime) % loopDuration) / loopDuration;
        const scaled = t * (coords.length - 1);
        const segIdx = Math.min(coords.length - 2, Math.floor(scaled));
        const localT = scaled - segIdx;
        const [x1, y1] = coords[segIdx];
        const [x2, y2] = coords[segIdx + 1];
        src.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'Point',
                coordinates: [x1 + (x2 - x1) * localT, y1 + (y2 - y1) * localT],
              },
            },
          ],
        });
      }
      animFrameRef.current = requestAnimationFrame(tick);
    };

    animFrameRef.current = requestAnimationFrame(tick);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [finalPath, wsNodes]);

  // Sync draggable HTML landmark markers pinned to exact GPS coordinates
  const handleNodeClickRef = useRef<(id: string) => void>(() => {});
  handleNodeClickRef.current = (id: string) => {
    dispatch(selectNode(id));
    if (!startNode) {
      dispatch(setStartNode(id));
    } else if (startNode && !endNode && startNode !== id) {
      dispatch(setEndNode(id));
    }
  };

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const currentIds = new Set(wsNodes.map((n) => n.id));
    // Remove stale markers
    markersRef.current.forEach((marker, id) => {
      if (!currentIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    });

    wsNodes.forEach((n) => {
      const vis = getFacilityVisual(n.type);
      const isStart = startNode === n.id;
      const isEnd = endNode === n.id;
      const isPath = graphOverlayState.pathSet.has(n.id);
      const isActive = graphOverlayState.activeNodeId === n.id;
      const isSelected = selectedNodeId === n.id;

      const ringStyle = isStart
        ? 'box-shadow: 0 0 0 3px #5F8D7E, 0 12px 26px rgba(95,141,126,0.55);'
        : isEnd
        ? 'box-shadow: 0 0 0 3px #7668A6, 0 12px 26px rgba(118,104,166,0.55);'
        : isPath
        ? 'box-shadow: 0 0 0 3px #34D399, 0 12px 26px rgba(16,185,129,0.55);'
        : isActive
        ? 'box-shadow: 0 0 0 3px #A89AD6, 0 12px 26px rgba(118,104,166,0.65);'
        : isSelected
        ? 'box-shadow: 0 0 0 3px #4E8A78, 0 10px 24px rgba(0,0,0,0.5);'
        : 'box-shadow: 0 10px 24px rgba(0,0,0,0.45);';

      const flagHtml = isStart
        ? `<span style="position:absolute;top:-11px;left:10px;background:#4E8A78;color:#fff;font-size:8px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;padding:2px 6px;border-radius:999px;box-shadow:0 3px 8px rgba(0,0,0,0.35);">Start</span>`
        : isEnd
        ? `<span style="position:absolute;top:-11px;left:10px;background:#7668A6;color:#fff;font-size:8px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;padding:2px 6px;border-radius:999px;box-shadow:0 3px 8px rgba(0,0,0,0.35);">Target</span>`
        : '';

      const pulseHtml =
        isStart || isEnd || isActive
          ? `<span class="map-pin-pulse-ring" style="position:absolute;left:50%;top:50%;width:44px;height:44px;border-radius:999px;background:${
              isEnd || isActive ? '#7668A6' : '#4E8A78'
            };pointer-events:none;z-index:0;"></span>`
          : '';

      const html = `
        <div style="position:relative;display:flex;flex-direction:column;align-items:center;cursor:pointer;user-select:none;">
          ${pulseHtml}
          <div style="position:relative;z-index:2;display:flex;align-items:center;gap:7px;padding:4px 10px 4px 5px;border-radius:14px;background:rgba(24,22,19,0.92);border:1px solid rgba(255,255,255,0.16);backdrop-filter:blur(10px);${ringStyle}transition:transform 0.2s cubic-bezier(0.22,1,0.36,1);">
            ${flagHtml}
            <div style="width:26px;height:26px;border-radius:9px;background:${vis.bg};border:1px solid ${vis.border};color:${vis.color};display:flex;align-items:center;justify-content:center;flex-shrink:0;">
              ${vis.svg}
            </div>
            <div style="display:flex;flex-direction:column;line-height:1.15;">
              <span style="font-family:'Plus Jakarta Sans',sans-serif;font-size:11px;font-weight:700;color:#FAF7F2;white-space:nowrap;">${n.name}</span>
              <span style="font-family:'Space Mono',monospace;font-size:8.5px;color:#B8B2A8;text-transform:uppercase;">${n.id} · ${n.type.replace(/_/g, ' ')}</span>
            </div>
          </div>
          <div style="width:2px;height:12px;background:${vis.dot};border-radius:999px;opacity:0.9;"></div>
          <div style="width:9px;height:9px;border-radius:999px;background:${vis.dot};border:2px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.6);"></div>
        </div>
      `;

      let marker = markersRef.current.get(n.id);
      if (marker) {
        marker.setLngLat([n.longitude, n.latitude]);
        marker.getElement().innerHTML = html;
      } else {
        const el = document.createElement('div');
        el.innerHTML = html;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          handleNodeClickRef.current(n.id);
        });

        marker = new maplibregl.Marker({ element: el, anchor: 'bottom', draggable: true })
          .setLngLat([n.longitude, n.latitude])
          .addTo(map);

        marker.on('dragend', () => {
          if (!activeCityId || !marker) return;
          const pos = marker.getLngLat();
          dispatch(
            addNodeDb({
              cityId: activeCityId,
              node: { ...n, latitude: pos.lat, longitude: pos.lng },
            })
          );
        });

        markersRef.current.set(n.id, marker);
      }
    });
  }, [wsNodes, startNode, endNode, graphOverlayState, selectedNodeId, activeCityId, dispatch]);

  // Delete key support for removing selected node
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;
        if (activeCityId && selectedNodeId) {
          dispatch(deleteNodeDb({ cityId: activeCityId, nodeId: selectedNodeId }));
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeCityId, selectedNodeId, dispatch]);

  return (
    <div className="w-full h-full relative overflow-hidden bg-[#121614]">
      {/* Real WebGL 3D Satellite Map Container */}
      <div ref={mapContainerRef} className="w-full h-full" />

      {/* Top-Center Floating Cartographic Pill: City Name + Layer Switch + 2D/3D Toggle */}
      <motion.div
        initial={{ y: -16, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="fixed top-5 left-1/2 -translate-x-1/2 z-30 pl-4 pr-2 py-1.5 rounded-full bg-[#181512]/88 border border-white/15 backdrop-blur-xl shadow-[0_16px_38px_-12px_rgba(0,0,0,0.6)] flex items-center gap-2.5 flex-wrap justify-center max-w-[90vw]"
      >
        {activeCityName && (
          <>
            <span className="font-display font-bold text-[15px] tracking-tight text-[#FAF7F2] leading-none">
              {activeCityName}
            </span>
            <span className="h-3.5 w-px bg-white/15" />
          </>
        )}

        {/* Map Layer Switcher */}
        <div className="flex items-center gap-0.5 bg-white/7 p-0.5 rounded-full">
          {(
            [
              { id: 'satellite', label: 'Satellite' },
              { id: 'hybrid3d', label: '3D City' },
              { id: 'streets', label: 'Streets' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setLayerMode(mode.id)}
              className={`relative px-3 py-1 rounded-full text-[10px] font-bold tracking-wide transition-colors cursor-pointer ${
                layerMode === mode.id ? 'text-[#FFF8F4]' : 'text-stone-300/75 hover:text-white'
              }`}
            >
              {layerMode === mode.id && (
                <motion.span
                  layoutId="mapLayerPill"
                  className="absolute inset-0 rounded-full bg-[#4E8A78] shadow-sm"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                />
              )}
              <span className="relative z-10">{mode.label}</span>
            </button>
          ))}
        </div>

        <span className="h-3.5 w-px bg-white/15" />

        {/* 2D / 3D Camera Tilt Button */}
        <button
          type="button"
          onClick={() => setIs3D((prev) => !prev)}
          className={`px-3 py-1 rounded-full text-[10px] font-mono font-bold transition cursor-pointer ${
            is3D
              ? 'bg-[#5F8D7E] text-[#FAF7F2] shadow-sm'
              : 'bg-white/10 text-stone-300 hover:text-white'
          }`}
          title="Toggle 3D camera pitch"
        >
          {is3D ? '3D Tilt' : '2D Flat'}
        </button>
      </motion.div>

      <CanvasLegend />

      {/* Computing Scanner HUD */}
      <AnimatePresence>
        {isComputing && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 flex flex-col items-center pointer-events-none select-none"
          >
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[#4E8A78] to-transparent shadow-[0_0_20px_rgba(78,138,120,0.9)] animate-scan" />
            <motion.div
              initial={{ y: -50, opacity: 0 }}
              animate={{ y: 74, opacity: 1 }}
              exit={{ y: -50, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              className="px-6 py-3 rounded-full bg-[#181512]/90 border border-white/15 backdrop-blur-xl shadow-2xl flex items-center gap-4"
            >
              <div className="relative w-6 h-6 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-2 border-[#4E8A78]/30 border-t-[#7CB8A5] animate-spin" />
                <Cpu className="w-3.5 h-3.5 text-[#A8D5C7]" />
              </div>
              <div className="flex flex-col">
                <h3 className="text-[11px] font-bold text-[#FAF7F2] flex items-center gap-1.5">
                  C++ Compute Engine Active
                </h3>
                <p className="text-[9px] font-mono text-stone-400">
                  Executing {algorithm.toUpperCase()} on live GPS graph...
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
