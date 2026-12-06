import { describe, expect, it, vi } from 'vitest';

import {
  DIMMED_OPACITY,
  DIMMED_SCALE,
  documentFeatures,
  documentLayers,
  featureStyle,
  toGeoJson,
} from './map-documents';

import type { C2cDocument } from '@/js/vue-plugins/document-utils';

// the icons are registered by the font-awesome plugin, not installed here
vi.mock('@/js/icon-svg', () => ({
  default: ({ iconName }: { iconName: string }) => `<svg data-icon="${iconName}" fill="currentColor"></svg>`,
}));

describe('documentLayers', () => {
  it('draws the highlighted points last, out of the layers of their group', () => {
    const { documents, waypoints } = documentLayers('documents');
    const ids = [...documents, ...waypoints].map((layer) => layer.id);

    // the icon of a neighbour, in the icon layer of its group, would be drawn on the circle of the highlighted point
    expect(ids.slice(-2)).toEqual(['highlighted-circle', 'highlighted-icon']);
    const filterOf = (id: string) =>
      JSON.stringify((waypoints.find((layer) => layer.id === id) as { filter: unknown }).filter);
    expect(filterOf('waypoints-circle')).toContain('["!",["has","highlight"]]');
    expect(filterOf('highlighted-icon')).toContain('["has","highlight"]');
    expect(filterOf('highlighted-icon')).not.toContain('"group"');
  });

  it('draws the markers smaller zoomed out, their discs translucent, not the other points', () => {
    const { waypoints } = documentLayers('documents');
    type Layer = { paint?: Record<string, unknown>; layout: Record<string, unknown> };
    const layer = (id: string) => waypoints.find((layer) => layer.id === id) as unknown as Layer;
    const circle = layer('waypoints-circle').paint!;
    const marker = (value: unknown) => ['case', ['has', 'zoomScaled'], ['*', 9 / 14, value], value];

    // a radius of 9 px up to zoom 11 of OpenLayers (10 of MapLibre), the whole one (14 px) from zoom 13 (12)
    expect(circle['circle-radius']).toEqual([
      'interpolate',
      ['linear'],
      ['zoom'],
      10,
      marker(['get', 'circleRadius']),
      12,
      ['get', 'circleRadius'],
    ]);
    expect(layer('waypoints-icon').layout['icon-size']).toEqual([
      'interpolate',
      ['linear'],
      ['zoom'],
      10,
      marker(1),
      12,
      1,
    ]);
    expect(circle['circle-opacity']).toEqual([
      '*',
      ['case', ['has', 'zoomScaled'], 0.65, 1],
      ['coalesce', ['get', 'opacity'], 1],
    ]);
    expect(layer('waypoints-icon').paint).toEqual({ 'icon-opacity': ['coalesce', ['get', 'opacity'], 1] });
  });
});

describe('the waypoints of the "Waypoints" overlay', () => {
  const waypoint = {
    document_id: 1,
    type: 'w',
    waypoint_type: 'hut',
    geometry: { geom: '{"type":"Point","coordinates":[700000,5700000]}' },
  } as unknown as C2cDocument;

  it('are drawn in their own layers, under the documents of the page', () => {
    const { documents } = documentLayers('documents');
    const ids = documents.map((layer) => layer.id);
    expect(ids.slice(0, 2)).toEqual(['nearby-circle', 'nearby-icon']);
    expect(ids.indexOf('nearby-icon')).toBeLessThan(ids.indexOf('documents-circle'));
  });

  it('are smaller markers, more translucent but when highlighted', () => {
    const [feature] = documentFeatures(waypoint, 'nearby');
    const [own] = documentFeatures(waypoint, 'waypoints');
    const dimmed = featureStyle(feature, 'Hut', false).style!;
    const marker = featureStyle(own, 'Hut', false).style!;
    const highlighted = featureStyle(feature, 'Hut', true).style!;

    expect(dimmed.opacity).toBe(DIMMED_OPACITY);
    expect(dimmed.circleRadius).toBeCloseTo(marker.circleRadius! * DIMMED_SCALE);
    expect(highlighted.opacity).toBeUndefined();
    expect(highlighted.circleRadius).toBeGreaterThan(marker.circleRadius!);
    expect(featureStyle(feature, 'Hut', true).label?.text).toBe('Hut');
    expect(toGeoJson(feature, dimmed).properties).toMatchObject({ group: 'nearby', opacity: DIMMED_OPACITY });
  });
});
