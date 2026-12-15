/* Generated from open data; regenerate rather than hand-edit the paths.
 *  streets: (c) OpenStreetMap contributors, ODbL. Ways around JNTU Road, Anantapur (fetched 2026-12-12).
 *  region:  geoBoundaries IND ADM1 (simplified), CC BY 4.0.
 * KM Colony is not mapped in OpenStreetMap, so the marker shows the JNTU Road area named in the address, not a pin
 * on the premises. Replace `area` with verified coordinates of the premises when they are available.
 */
export const STREETS = {
  viewBox: "0 0 1000 1100",
  /** JNTU Road (OSM "JNTUK Road"), highlighted */
  jntu: "M660.6 271.3l2.6 76.9 -3.5 86.2 -6.8 39.3 -27.6 197.2 -4.1 20.5 -3.8 75.9 -5.9 63.5 -30 251.6 -8.5 51.6M482.9 506.4l-16.2 42.6 -5.6 8.3 -7.2 14.7 -7.9 32.9 -6.8 19.7 188.5 28.4M515.9 326.4l-14 89.7 -5.9 56.7 -11.7 32.7 -1.4 0.9 11.4 -35.4 2.6 -37.6 8.4 -63.1 7.4 -44.4",
  jntuLabel: "M493.7 632.0L623.7 652.3",
  /** the JNTU Road area named in the address */
  area: [620.7, 702.6],
  campus: [509.5, 777.7],
  labels: [
  {
    "text": "ANANTAPUR MAIN ROAD",
    "d": "M704.4 357.1L768.8 569.0",
    "len": 218
  },
  {
    "text": "KADIRI ROAD",
    "d": "M551.8 76.4L632.2 180.8",
    "len": 139
  },
  {
    "text": "80 FEET ROAD",
    "d": "M418.2 314.2L566.5 337.6",
    "len": 149
  }
],
} as const;

export const REGION = {
  viewBox: "0 0 1000 1100",
  apLabel: [600.9, 455.6],
  /** straight-line distances from Anantapur, rounded to 10 km */
  cities: [
  {
    "name": "Anantapur",
    "x": 412.9,
    "y": 507.0,
    "km": 0
  },
  {
    "name": "Bengaluru",
    "x": 411.8,
    "y": 660.4,
    "km": 190
  },
  {
    "name": "Hyderabad",
    "x": 490.1,
    "y": 263.8,
    "km": 320
  },
  {
    "name": "Chennai",
    "x": 646.6,
    "y": 650.4,
    "km": 340
  }
],
} as const;
