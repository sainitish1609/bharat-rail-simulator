// New Delhi showcase: the Delhi mainline with the origin rebuilt large, the way the
// real New Delhi station feels: nine platform faces, seven yard tracks full of
// trains, blue-and-white ribbed roofs, the big front with its forecourt. Same
// alignment, timetable and traffic as `ndls-gzb`. Opened by the link
// `?scene=newdelhi` or from the route list. A game layout, not a survey.
import ndlsGzb from './ndls-gzb.js';

export default {
  ...ndlsGzb,
  id: 'ndls-real',
  meta: {
    ...ndlsGzb.meta,
    name: 'New Delhi showcase',
    shortName: 'New Delhi Realistic',
    tagline: 'Best looking scene: the big New Delhi station, made for the Realistic look',
    features: ['9 platform faces', 'Realistic look', 'Busy yard'],
    accent: '#e8842c',
  },
  stations: ndlsGzb.stations.map((st) =>
    st.id === 'ndls'
      ? { ...st, layout: 'terminal9', signature: 'newdelhiGrand', category: 'NSG-1', crowd: 1.6, clearLeft: 92, clearLeftFar: 21, frontHalf: 122, clearRight: 104, style: { canopy: '#7f8b94', roof: '#4f7fb0', trim: '#2f7d4f', building: '#d9d4c8' } }
      : { ...st },
  ),
  scenery: { ...ndlsGzb.scenery, biome: 'delhi' },
  parkedTrains: [
    { line: 'ndls-T3', frontS: 430, coaches: 8, livery: 'icfBlue', type: 'icf' },
    { line: 'ndls-T4', frontS: 300, coaches: 9, livery: 'lhb', type: 'lhb' },
    { line: 'ndls-T6', frontS: 425, coaches: 12, livery: 'contrast', type: 'lhb' },
    { line: 'ndls-T7', frontS: 390, coaches: 11, livery: 'icfBlue', type: 'icf' },
    { line: 'ndls-T9', frontS: 435, coaches: 13, livery: 'lhb', type: 'lhb' },
    { line: 'gzb-T4', frontS: 7640, coaches: 8, livery: 'contrast', type: 'lhb' },
  ],
};
