/**
 * NOCTIS — Configuration
 * Tune section heights, frame counts, chapter ranges, dismantle callouts, and lineup data here.
 */
window.NOCTIS_CONFIG = {
  brand: {
    name: 'NOCTIS',
    year: 2026,
  },

  breakpoints: {
    mobileFramesWidth: 768,
  },

  canvas: {
    maxDpr: 2,
    scrubLerp: 0.15,
    preloadInitialHero: 40,
    preloadConcurrency: 6,
  },

  grain: {
    tileSize: 128,
    fps: 8,
    opacity: 0.035,
  },

  cursor: {
    lerp: 0.18,
    clickFlashMs: 120,
  },

  sections: {
    hero: {
      height: '600vh',
      frameCount: 550,
      desktopPath: 'assets/frames/hero/',
      mobilePath: 'assets/frames/hero-mobile/',
      filePrefix: 'frame_',
      filePad: 4,
      fileExt: '.webp',
      fadeToBlackStart: 0.95,
      hud: {
        maxSpeedKmh: 118,
        maxDistanceKm: 4.2,
      },
      // Static chapter frames shown when prefers-reduced-motion is enabled (0..1 normalized)
      reducedMotionStops: [0, 0.35, 0.65, 1],
      chapters: [
        {
          id: 'ch-1',
          index: '01/04',
          start: 0.0,
          end: 0.12,
        },
        {
          id: 'ch-2',
          index: '02/04',
          start: 0.22,
          end: 0.40,
        },
        {
          id: 'ch-3',
          index: '03/04',
          start: 0.50,
          end: 0.68,
        },
        {
          id: 'ch-4',
          index: '04/04',
          start: 0.80,
          end: 1.0,
        },
      ],
    },

    dismantle: {
      height: '350vh',
      frameCount: 150,
      desktopPath: 'assets/frames/dismantle/',
      mobilePath: 'assets/frames/dismantle-mobile/',
      filePrefix: 'frame_',
      filePad: 4,
      fileExt: '.webp',
      calloutsStart: 0.70,
      calloutStagger: 0.055,
      // Coordinates are percentages (0..100) relative to the rendered frame image box.
      callouts: [
        {
          id: 'callout-body',
          label: 'BODY',
          text: 'Carbon composite monocoque',
          dotX: 54,
          dotY: 16,
          labelX: 72,
          labelY: 16,
          align: 'left',
        },
        {
          id: 'callout-light',
          label: 'LIGHT',
          text: 'Single-line LED signature',
          dotX: 10.5,
          dotY: 51,
          labelX: 6,
          labelY: 28,
          align: 'left',
        },
        {
          id: 'callout-drive',
          label: 'DRIVE',
          text: 'Dual axial-flux motors, 680 kW',
          dotX: 33,
          dotY: 56,
          labelX: 6,
          labelY: 82,
          align: 'left',
        },
        {
          id: 'callout-battery',
          label: 'BATTERY',
          text: '110 kWh structural pack',
          dotX: 55,
          dotY: 73,
          labelX: 70,
          labelY: 83,
          align: 'left',
        },
      ],
    },
  },

  lineup: {
    hoverDebounceMs: 80,
    defaultOpenId: 'gt-e',
    models: [
      {
        id: 'gt-e',
        number: '01',
        name: 'GT-E',
        tagline: 'The grand tourer.',
        image: 'assets/cars/gt-e.webp',
        alt: 'NOCTIS GT-E matte graphite grand tourer coupe in studio lighting',
        closedFocus: '18% 52%',
        specs: {
          range: '640 KM',
          accel: '3.1 S',
          power: '680 KW',
        },
        swatches: [
          { name: 'Matte Graphite', hex: '#2B2E33' },
          { name: 'Asphalt Black', hex: '#14161A' },
          { name: 'Satin Bone', hex: '#D8D4CC' },
          { name: 'Midnight Slate', hex: '#1B2538' },
        ],
      },
      {
        id: 's',
        number: '02',
        name: 'S',
        tagline: 'Four doors, no compromise.',
        image: 'assets/cars/s.webp',
        alt: 'NOCTIS S satin bone white four-door electric sport sedan in side profile',
        closedFocus: '85% 58%',
        specs: {
          range: '600 KM',
          accel: '3.6 S',
          power: '520 KW',
        },
        swatches: [
          { name: 'Satin Bone', hex: '#DBD7CE' },
          { name: 'Graphite', hex: '#282B30' },
          { name: 'Obsidian', hex: '#121418' },
          { name: 'Ice Silver', hex: '#8F96A0' },
        ],
      },
      {
        id: 'x',
        number: '03',
        name: 'X',
        tagline: 'Higher, never heavier.',
        image: 'assets/cars/x.webp',
        alt: 'NOCTIS X midnight blue electric coupe SUV in side profile',
        closedFocus: '85% 58%',
        specs: {
          range: '560 KM',
          accel: '4.2 S',
          power: '480 KW',
        },
        swatches: [
          { name: 'Midnight Blue', hex: '#17263D' },
          { name: 'Graphite', hex: '#2A2D32' },
          { name: 'Satin Bone', hex: '#D8D4CC' },
          { name: 'Shadow Green', hex: '#182420' },
        ],
      },
      {
        id: 'r',
        number: '04',
        name: 'R',
        tagline: 'Built for the track.',
        image: 'assets/cars/r.webp',
        alt: 'NOCTIS R satin black electric track coupe with fixed rear wing in side profile',
        closedFocus: '85% 58%',
        specs: {
          range: '420 KM',
          accel: '2.4 S',
          power: '900 KW',
        },
        swatches: [
          { name: 'Satin Carbon', hex: '#141518' },
          { name: 'Taillight Trim', hex: '#E1251B' },
          { name: 'Tungsten', hex: '#444850' },
          { name: 'Satin Bone', hex: '#D8D4CC' },
        ],
      },
      {
        id: 'one',
        number: '05',
        name: 'ONE',
        tagline: 'The future, early.',
        image: 'assets/cars/one.webp',
        alt: 'NOCTIS ONE liquid silver electric concept hypercar in side profile',
        closedFocus: '85% 58%',
        specs: {
          range: 'CONCEPT',
          accel: '—',
          power: '—',
        },
        swatches: [
          { name: 'Liquid Silver', hex: '#A5ABB3' },
          { name: 'Graphite', hex: '#2C3036' },
          { name: 'Asphalt', hex: '#121418' },
          { name: 'Xenon Ice', hex: '#CFE3FF' },
        ],
      },
    ],
  },
};
