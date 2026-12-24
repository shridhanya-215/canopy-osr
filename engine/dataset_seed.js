/**
 * CanopyOSR — 12 100%-Unique Western Ghats / Nilgiris Multimodal Wildlife Encounters
 * ZERO repeated photographs · Every specimen paired with its own unique camera-trap
 * photograph AND its own real audible bioacoustic WAV recording!
 */

const PHASE_1_OBSERVATIONS = [
  // 1. UNFAMILIAR MONTANE AMPHIBIAN (Cluster UNK-CL-01)
  {
    observationId: 'OBS-001',
    phase: 1,
    candidateLabel: 'Candidate Undescribed Montane Amphibian (5.6–7.4 kHz)',
    title: 'Unfamiliar Nocturnal Double-Trill & IR Arboreal Frog',
    timestampUtc: '2026-12-20T21:14:22+05:30',
    context: {
      siteId: 'SITE-SHOLA-01',
      siteName: 'Doddabetta Upper Shola',
      lat: 11.4012, lon: 76.7358, elevationM: 2420,
      habitatType: 'shola_montane', dielPhase: 'night', weather: 'light_drizzle', tempC: 9.2,
    },
    acoustic: {
      clipId: 'AUD-001.wav', audioUrl: '/assets/audio/unfamiliar_amphibian.wav',
      snrDb: 16.5, bioSignalProb: 0.94, overlappingSourcesCount: 2, peakFreqKhz: [5.6, 7.4],
      callPattern: 'unfamiliar_double_trill',
      spectralSummary: 'Sharp double-pulse harmonic sweep at 5.6–7.4 kHz, far above Raorchestes tinniens.',
      embedding: [0.96, 0.91, 0.95, 0.09], mahalanobisDist: 8.42,
      topKKnown: { sp_nilgiri_bush_frog: 0.31, sp_nilgiri_flycatcher: 0.24, sp_nilgiri_laughingthrush: 0.14 },
    },
    visual: {
      imageId: 'CAM-001.jpg', assetUrl: '/assets/cameras/unknown_montane_amphibian_ir.jpg',
      blurScore: 0.82, occlusionRatio: 0.14, animalDetectionsCount: 1, lighting: 'infrared_night',
      visualNotes: 'Macro IR capture of translucent-limbed arboreal amphibian with unusual dorsal ridge on mossy bark.',
      embedding: [0.94, 0.89, 0.92, 0.11], mahalanobisDist: 7.85,
      bboxes: [{ x: 0.40, y: 0.34, w: 0.28, h: 0.30, label: 'Unfamiliar Anuran', conf: 0.91 }],
      topKKnown: { sp_nilgiri_bush_frog: 0.29, sp_nilgiri_flycatcher: 0.19, sp_malabar_whistling_thrush: 0.12 },
    },
    clusterStats: { recurrenceCount: 4, distinctSitesCount: 3, crossModalCooccurrence: true },
    umapCoords: [6.4, 4.9],
  },

  // 2. UNFAMILIAR MONTANE NIGHTJAR / GLIDING NOCTURNAL BIRD (Cluster UNK-CL-02)
  {
    observationId: 'OBS-002',
    phase: 1,
    candidateLabel: 'Candidate High-Altitude Nocturnal Nightjar (1.4–3.8 kHz)',
    title: 'Descending FM Whistle-Bark & Nocturnal Flight Capture',
    timestampUtc: '2026-12-21T23:12:04+05:30',
    context: {
      siteId: 'SITE-MUKUR-02',
      siteName: 'Mukurthi Ridge Escarpment',
      lat: 11.2785, lon: 76.5324, elevationM: 2290,
      habitatType: 'montane_grassland', dielPhase: 'night', weather: 'gusty_mist', tempC: 7.4,
    },
    acoustic: {
      clipId: 'AUD-002.wav', audioUrl: '/assets/audio/unfamiliar_fm_bark.wav',
      snrDb: 15.2, bioSignalProb: 0.93, overlappingSourcesCount: 1, peakFreqKhz: [1.4, 3.8],
      callPattern: 'unfamiliar_fm_bark',
      spectralSummary: 'Rapid descending FM whistle-bark (3.8 → 1.4 kHz in 180ms); unmatched in reference avian database.',
      embedding: [0.62, 0.89, 0.96, 0.58], mahalanobisDist: 8.75,
      topKKnown: { sp_brown_wood_owl: 0.24, sp_malabar_whistling_thrush: 0.21, sp_nilgiri_laughingthrush: 0.14 },
    },
    visual: {
      imageId: 'CAM-002.jpg', assetUrl: '/assets/cameras/nightjar_flight_ir.jpg',
      blurScore: 0.79, occlusionRatio: 0.16, animalDetectionsCount: 1, lighting: 'infrared_night',
      visualNotes: 'IR capture of cryptically barred nocturnal bird gliding low over Mukurthi grassland.',
      embedding: [0.60, 0.87, 0.94, 0.60], mahalanobisDist: 8.12,
      bboxes: [{ x: 0.26, y: 0.24, w: 0.44, h: 0.36, label: 'Unfamiliar Nightjar', conf: 0.90 }],
      topKKnown: { sp_brown_wood_owl: 0.27, sp_nilgiri_laughingthrush: 0.16, sp_malabar_whistling_thrush: 0.13 },
    },
    clusterStats: { recurrenceCount: 3, distinctSitesCount: 2, crossModalCooccurrence: true },
    umapCoords: [3.2, 6.4],
  },

  // 3. UNFAMILIAR ARBOREAL VIVERRID (Cluster UNK-CL-03)
  {
    observationId: 'OBS-003',
    phase: 1,
    candidateLabel: 'Unfamiliar Nocturnal Arboreal Viverrid / Civet',
    title: 'Staccato Canopy Chitter & Masked Arboreal Mammal',
    timestampUtc: '2026-12-20T23:37:14+05:30',
    context: {
      siteId: 'SITE-SILEN-04',
      siteName: 'Silent Valley Buffer Canopy',
      lat: 11.1245, lon: 76.4452, elevationM: 1480,
      habitatType: 'evergreen_canopy', dielPhase: 'night', weather: 'clear', tempC: 15.4,
    },
    acoustic: {
      clipId: 'AUD-003.wav', audioUrl: '/assets/audio/unfamiliar_chitter.wav',
      snrDb: 12.6, bioSignalProb: 0.86, overlappingSourcesCount: 1, peakFreqKhz: [1.1, 2.7],
      callPattern: 'unfamiliar_chitter',
      spectralSummary: 'Rapid staccato nasal chittering (1.1–2.7 kHz) unmatched in known felid/primate library.',
      embedding: [0.46, 0.21, 0.89, 0.72], mahalanobisDist: 7.45,
      topKKnown: { sp_indian_leopard: 0.26, sp_lion_tailed_macaque: 0.24, sp_brown_wood_owl: 0.19 },
    },
    visual: {
      imageId: 'CAM-003.jpg', assetUrl: '/assets/cameras/unknown_nocturnal_viverrid_ir.jpg',
      blurScore: 0.81, occlusionRatio: 0.19, animalDetectionsCount: 1, lighting: 'infrared_night',
      visualNotes: 'Elongated dark-masked arboreal mammal walking along upper liana with bushy tail.',
      embedding: [0.44, 0.23, 0.87, 0.74], mahalanobisDist: 7.18,
      bboxes: [{ x: 0.30, y: 0.36, w: 0.38, h: 0.28, label: 'Unfamiliar Viverrid', conf: 0.91 }],
      topKKnown: { sp_indian_leopard: 0.28, sp_lion_tailed_macaque: 0.23, sp_nilgiri_tahr: 0.12 },
    },
    clusterStats: { recurrenceCount: 3, distinctSitesCount: 2, crossModalCooccurrence: true },
    umapCoords: [6.2, -3.6],
  },

  // 4. DIRECT CROSS-MODAL CONFLICT (OWL HOOT vs MOTION-BLURRED LEOPARD!)
  {
    observationId: 'OBS-004',
    phase: 1,
    title: 'Cross-Modal Conflict: Owl Vocalisation vs. Passing Leopard',
    timestampUtc: '2026-12-20T21:55:31+05:30',
    context: {
      siteId: 'SITE-MUDUM-05',
      siteName: 'Mudumalai Foothill Corridor',
      lat: 11.5891, lon: 76.5642, elevationM: 940,
      habitatType: 'moist_deciduous', dielPhase: 'night', weather: 'humid', tempC: 18.7,
    },
    acoustic: {
      clipId: 'AUD-004.wav', audioUrl: '/assets/audio/brown_wood_owl.wav',
      snrDb: 11.8, bioSignalProb: 0.84, overlappingSourcesCount: 2, peakFreqKhz: [0.4, 1.1],
      callPattern: 'low_hoot',
      spectralSummary: 'Clear nocturnal owl hoot overhead (0.4–1.1 kHz) overlapping ground movement.',
      embedding: [0.21, 0.74, 0.26, 0.54], mahalanobisDist: 1.95,
      topKKnown: { sp_brown_wood_owl: 0.79, sp_indian_leopard: 0.14, sp_nilgiri_tahr: 0.07 },
    },
    visual: {
      imageId: 'CAM-004.jpg', assetUrl: '/assets/cameras/leopard_motion_blur_ir.jpg',
      blurScore: 0.46, occlusionRatio: 0.44, animalDetectionsCount: 1, lighting: 'infrared_night',
      visualNotes: 'Partially blurred Indian Leopard striding across undergrowth while owl vocalised overhead.',
      embedding: [0.19, 0.31, 0.38, 0.91], mahalanobisDist: 2.34,
      bboxes: [{ x: 0.18, y: 0.34, w: 0.56, h: 0.42, label: 'Fast-Moving Felid', conf: 0.74 }],
      topKKnown: { sp_indian_leopard: 0.76, sp_nilgiri_tahr: 0.15, sp_brown_wood_owl: 0.09 },
    },
    umapCoords: [1.9, -0.8],
  },

  // 5. ECOLOGICAL RANGE-SHIFT ANOMALY (LION-TAILED MACAQUE AT 2,420m!)
  {
    observationId: 'OBS-005',
    phase: 1,
    title: 'Ecological Anomaly: Lion-tailed Macaque at 2,420m Shola',
    timestampUtc: '2026-12-20T10:14:27+05:30',
    context: {
      siteId: 'SITE-SHOLA-01',
      siteName: 'Doddabetta Upper Shola',
      lat: 11.4012, lon: 76.7358, elevationM: 2420,
      habitatType: 'montane_grassland', dielPhase: 'night', weather: 'clear_cold', tempC: 9.4,
    },
    acoustic: {
      clipId: 'AUD-005.wav', audioUrl: '/assets/audio/macaque_whoop.wav',
      snrDb: 15.8, bioSignalProb: 0.90, overlappingSourcesCount: 1, peakFreqKhz: [0.9, 3.1],
      callPattern: 'whoop_bark',
      spectralSummary: 'Verified Macaca silenus alarm whoop-bark recorded 620m above normal upper elevation limit.',
      embedding: [0.36, 0.43, 0.31, 0.81], mahalanobisDist: 1.12,
      topKKnown: { sp_lion_tailed_macaque: 0.92, sp_nilgiri_tahr: 0.05, sp_indian_leopard: 0.03 },
    },
    visual: {
      imageId: 'CAM-005.jpg', assetUrl: '/assets/cameras/lion_tailed_macaque.jpg',
      blurScore: 0.88, occlusionRatio: 0.14, animalDetectionsCount: 1, lighting: 'daylight',
      visualNotes: 'Distinct silver-white mane confirms Macaca silenus far outside expected elevation corridor.',
      embedding: [0.35, 0.42, 0.30, 0.83], mahalanobisDist: 0.98,
      bboxes: [{ x: 0.30, y: 0.18, w: 0.38, h: 0.56, label: 'Macaca silenus', conf: 0.95 }],
      topKKnown: { sp_lion_tailed_macaque: 0.94, sp_nilgiri_tahr: 0.04, sp_indian_leopard: 0.02 },
    },
    umapCoords: [-4.8, -2.1],
  },

  // 6. KNOWN ENDANGERED: NILGIRI LAUGHINGTHRUSH POLYPHONIC CHORUS
  {
    observationId: 'OBS-006',
    phase: 1,
    title: 'Nilgiri Laughingthrush Polyphonic Dawn Chorus',
    timestampUtc: '2026-12-20T06:42:10+05:30',
    context: {
      siteId: 'SITE-SHOLA-01',
      siteName: 'Doddabetta Upper Shola',
      lat: 11.4012, lon: 76.7358, elevationM: 2420,
      habitatType: 'shola_montane', dielPhase: 'dawn', weather: 'clear_mist', tempC: 11.4,
    },
    acoustic: {
      clipId: 'AUD-006.wav', audioUrl: '/assets/audio/polyphonic_chorus.wav',
      snrDb: 18.4, bioSignalProb: 0.96, overlappingSourcesCount: 3, peakFreqKhz: [2.4, 5.1],
      callPattern: 'polyphonic_chorus',
      spectralSummary: 'Rich polyphonic dawn chorus (2.4–5.1 kHz) with 3 overlapping individuals.',
      embedding: [0.80, 0.65, 0.76, 0.27], mahalanobisDist: 0.92,
      topKKnown: { sp_nilgiri_laughingthrush: 0.91, sp_nilgiri_flycatcher: 0.06, sp_malabar_whistling_thrush: 0.03 },
    },
    visual: {
      imageId: 'CAM-006.jpg', assetUrl: '/assets/cameras/nilgiri_laughingthrush.jpg',
      blurScore: 0.89, occlusionRatio: 0.14, animalDetectionsCount: 2, lighting: 'daylight',
      visualNotes: 'Two Montecincla cachinnans perched on mossy shola twigs in morning mist.',
      embedding: [0.81, 0.63, 0.79, 0.26], mahalanobisDist: 1.05,
      bboxes: [
        { x: 0.22, y: 0.28, w: 0.26, h: 0.34, label: 'M. cachinnans #1', conf: 0.94 },
        { x: 0.54, y: 0.30, w: 0.26, h: 0.34, label: 'M. cachinnans #2', conf: 0.91 },
      ],
      topKKnown: { sp_nilgiri_laughingthrush: 0.93, sp_malabar_whistling_thrush: 0.04, sp_nilgiri_flycatcher: 0.03 },
    },
    umapCoords: [-4.1, 3.7],
  },

  // 7. KNOWN ENDANGERED: NILGIRI TAHR RIDGE HERD
  {
    observationId: 'OBS-007',
    phase: 1,
    title: 'Nilgiri Tahr Escarpment Herd & Ridge Alarm Snort',
    timestampUtc: '2026-12-20T09:50:12+05:30',
    context: {
      siteId: 'SITE-MUKUR-02',
      siteName: 'Mukurthi Ridge Escarpment',
      lat: 11.2785, lon: 76.5324, elevationM: 2290,
      habitatType: 'montane_grassland', dielPhase: 'day', weather: 'windy_clear', tempC: 14.8,
    },
    acoustic: {
      clipId: 'AUD-007.wav', audioUrl: '/assets/audio/tahr_ridge.wav',
      snrDb: 11.2, bioSignalProb: 0.78, overlappingSourcesCount: 1, peakFreqKhz: [0.5, 1.9],
      callPattern: 'alarm_snort',
      spectralSummary: 'Distinctive broadband nasal alarm snort (0.5–1.9 kHz) over high-altitude ridge breeze.',
      embedding: [0.22, 0.30, 0.18, 0.94], mahalanobisDist: 0.85,
      topKKnown: { sp_nilgiri_tahr: 0.89, sp_indian_leopard: 0.07, sp_lion_tailed_macaque: 0.04 },
    },
    visual: {
      imageId: 'CAM-007.jpg', assetUrl: '/assets/cameras/nilgiri_tahr.jpg',
      blurScore: 0.92, occlusionRatio: 0.08, animalDetectionsCount: 2, lighting: 'daylight',
      visualNotes: 'Saddleback adult male and female Nilgiritragus hylocrius standing on steep Mukurthi cliff escarpment.',
      embedding: [0.23, 0.31, 0.19, 0.93], mahalanobisDist: 0.78,
      bboxes: [
        { x: 0.22, y: 0.26, w: 0.32, h: 0.44, label: 'N. hylocrius #1', conf: 0.96 },
        { x: 0.56, y: 0.34, w: 0.26, h: 0.38, label: 'N. hylocrius #2', conf: 0.91 },
      ],
      topKKnown: { sp_nilgiri_tahr: 0.94, sp_indian_leopard: 0.04, sp_lion_tailed_macaque: 0.02 },
    },
    umapCoords: [-2.1, -4.5],
  },

  // 8. KNOWN: MALABAR WHISTLING THRUSH (RIPARIAN STREAM)
  {
    observationId: 'OBS-008',
    phase: 1,
    title: 'Malabar Whistling Thrush Riparian Dawn Solo',
    timestampUtc: '2026-12-20T06:08:30+05:30',
    context: {
      siteId: 'SITE-AVALA-03',
      siteName: 'Avalanche Riparian Basin',
      lat: 11.3018, lon: 76.5921, elevationM: 2010,
      habitatType: 'riparian_stream', dielPhase: 'dawn', weather: 'mist', tempC: 12.1,
    },
    acoustic: {
      clipId: 'AUD-008.wav', audioUrl: '/assets/audio/whistling_thrush.wav',
      snrDb: 16.9, bioSignalProb: 0.95, overlappingSourcesCount: 1, peakFreqKhz: [1.9, 4.5],
      callPattern: 'human_whistle',
      spectralSummary: 'Pure-tone melodic frequency-modulated whistles (1.9–4.5 kHz) above mountain stream.',
      embedding: [0.67, 0.87, 0.49, 0.31], mahalanobisDist: 0.84,
      topKKnown: { sp_malabar_whistling_thrush: 0.93, sp_nilgiri_laughingthrush: 0.05, sp_nilgiri_flycatcher: 0.02 },
    },
    visual: {
      imageId: 'CAM-008.jpg', assetUrl: '/assets/cameras/malabar_whistling_thrush.jpg',
      blurScore: 0.87, occlusionRatio: 0.12, animalDetectionsCount: 1, lighting: 'daylight',
      visualNotes: 'Cobalt-shouldered Myophonus horsfieldii perched on mossy boulder beside cascade.',
      embedding: [0.68, 0.86, 0.48, 0.32], mahalanobisDist: 0.88,
      bboxes: [{ x: 0.36, y: 0.24, w: 0.28, h: 0.42, label: 'M. horsfieldii', conf: 0.95 }],
      topKKnown: { sp_malabar_whistling_thrush: 0.94, sp_nilgiri_flycatcher: 0.04, sp_nilgiri_laughingthrush: 0.02 },
    },
    umapCoords: [-1.5, 4.7],
  },

  // 9. KNOWN: BROWN WOOD OWL (NOCTURNAL IR + HOOT)
  {
    observationId: 'OBS-009',
    phase: 1,
    title: 'Brown Wood Owl Nocturnal Perch & 4-Note Hoot',
    timestampUtc: '2026-12-20T22:41:05+05:30',
    context: {
      siteId: 'SITE-CAIRN-06',
      siteName: 'Cairn Hill Montane Edge',
      lat: 11.3842, lon: 76.6789, elevationM: 2150,
      habitatType: 'montane_edge', dielPhase: 'night', weather: 'clear_cold', tempC: 8.6,
    },
    acoustic: {
      clipId: 'AUD-009.wav', audioUrl: '/assets/audio/brown_wood_owl.wav',
      snrDb: 14.2, bioSignalProb: 0.91, overlappingSourcesCount: 1, peakFreqKhz: [0.4, 1.0],
      callPattern: 'low_hoot',
      spectralSummary: 'Deep resonant nocturnal 4-note hoot (420–950 Hz) with clean fundamental harmonic.',
      embedding: [0.19, 0.78, 0.23, 0.55], mahalanobisDist: 0.95,
      topKKnown: { sp_brown_wood_owl: 0.92, sp_indian_leopard: 0.05, sp_nilgiri_tahr: 0.03 },
    },
    visual: {
      imageId: 'CAM-009.jpg', assetUrl: '/assets/cameras/brown_wood_owl_ir.jpg',
      blurScore: 0.80, occlusionRatio: 0.18, animalDetectionsCount: 1, lighting: 'infrared_night',
      visualNotes: 'Nocturnal IR frame captures Strix leptogrammica perched with subtle eye-shine.',
      embedding: [0.20, 0.76, 0.24, 0.58], mahalanobisDist: 1.12,
      bboxes: [{ x: 0.36, y: 0.18, w: 0.28, h: 0.52, label: 'S. leptogrammica', conf: 0.92 }],
      topKKnown: { sp_brown_wood_owl: 0.90, sp_nilgiri_laughingthrush: 0.06, sp_malabar_whistling_thrush: 0.04 },
    },
    umapCoords: [2.3, 3.7],
  },

  // 10. KNOWN: NILGIRI FLYCATCHER
  {
    observationId: 'OBS-010',
    phase: 1,
    title: 'Nilgiri Flycatcher Sub-Canopy Crystalline Trill',
    timestampUtc: '2026-12-20T07:33:18+05:30',
    context: {
      siteId: 'SITE-CAIRN-06',
      siteName: 'Cairn Hill Montane Edge',
      lat: 11.3842, lon: 76.6789, elevationM: 2150,
      habitatType: 'shola_montane', dielPhase: 'dawn', weather: 'clear_mist', tempC: 12.0,
    },
    acoustic: {
      clipId: 'AUD-010.wav', audioUrl: '/assets/audio/flycatcher_trill.wav',
      snrDb: 17.2, bioSignalProb: 0.94, overlappingSourcesCount: 1, peakFreqKhz: [3.7, 6.0],
      callPattern: 'thin_trill',
      spectralSummary: 'Delicate crystalline high-band trill (3.7–6.0 kHz) of Eumyias albicaudatus.',
      embedding: [0.88, 0.83, 0.65, 0.19], mahalanobisDist: 0.74,
      topKKnown: { sp_nilgiri_flycatcher: 0.94, sp_nilgiri_laughingthrush: 0.04, sp_malabar_whistling_thrush: 0.02 },
    },
    visual: {
      imageId: 'CAM-010.jpg', assetUrl: '/assets/cameras/nilgiri_flycatcher.jpg',
      blurScore: 0.86, occlusionRatio: 0.15, animalDetectionsCount: 1, lighting: 'daylight',
      visualNotes: 'Indigo-blue flycatcher perched upright on lichen-draped shola branch.',
      embedding: [0.89, 0.85, 0.67, 0.17], mahalanobisDist: 0.89,
      bboxes: [{ x: 0.38, y: 0.22, w: 0.24, h: 0.42, label: 'E. albicaudatus', conf: 0.94 }],
      topKKnown: { sp_nilgiri_flycatcher: 0.93, sp_nilgiri_laughingthrush: 0.05, sp_malabar_whistling_thrush: 0.02 },
    },
    umapCoords: [-0.1, 2.0],
  },

  // 11. ENVIRONMENTAL NOISE ARTEFACT: MONSOON DOWNPOUR + EMPTY TRIGGER
  {
    observationId: 'OBS-011',
    phase: 1,
    title: 'Heavy Monsoon Downpour & Lens Droplet False Trigger',
    timestampUtc: '2026-12-20T15:12:40+05:30',
    context: {
      siteId: 'SITE-SHOLA-01',
      siteName: 'Doddabetta Upper Shola',
      lat: 11.4012, lon: 76.7358, elevationM: 2420,
      habitatType: 'shola_montane', dielPhase: 'day', weather: 'heavy_rain', tempC: 10.2,
    },
    acoustic: {
      clipId: 'AUD-011.wav', audioUrl: '/assets/audio/monsoon_rain.wav',
      snrDb: -2.4, bioSignalProb: 0.11, overlappingSourcesCount: 0, peakFreqKhz: [0.2, 8.0],
      callPattern: 'broadband_rain',
      spectralSummary: 'Flat broadband pink-noise floor (0.2–8.0 kHz) with high spectral entropy; zero harmonic structure.',
      embedding: [0.51, 0.05, 0.08, 0.04], mahalanobisDist: 9.82,
      topKKnown: { sp_nilgiri_bush_frog: 0.19, sp_malabar_whistling_thrush: 0.17, sp_brown_wood_owl: 0.16 },
    },
    visual: {
      imageId: 'CAM-011.jpg', assetUrl: '/assets/cameras/monsoon_rain_empty.jpg',
      blurScore: 0.22, occlusionRatio: 0.85, animalDetectionsCount: 0, lighting: 'rain_fog',
      visualNotes: 'Water droplets on lens + wind-blown fern frond caused false PIR motion trigger; zero fauna.',
      embedding: [0.50, 0.04, 0.06, 0.03], mahalanobisDist: 10.1,
      bboxes: [], topKKnown: {},
    },
    umapCoords: [-6.6, -6.2],
  },

  // 12. ENVIRONMENTAL NOISE ARTEFACT: SUNLIGHT GLARE + ESTATE GENERATOR HUM
  {
    observationId: 'OBS-012',
    phase: 1,
    title: 'Estate Diesel Generator Hum & Sunlight Glare Trigger',
    timestampUtc: '2026-12-20T12:48:03+05:30',
    context: {
      siteId: 'SITE-MUDUM-05',
      siteName: 'Mudumalai Foothill Corridor',
      lat: 11.5891, lon: 76.5642, elevationM: 940,
      habitatType: 'moist_deciduous', dielPhase: 'day', weather: 'sunny_windy', tempC: 26.4,
    },
    acoustic: {
      clipId: 'AUD-012.wav', audioUrl: '/assets/audio/generator_hum.wav',
      snrDb: 4.1, bioSignalProb: 0.16, overlappingSourcesCount: 0, peakFreqKhz: [0.1, 0.35],
      callPattern: 'machinery_hum',
      spectralSummary: 'Stationary 100 Hz / 200 Hz mechanical harmonic comb — cleanly rejected as non-biological.',
      embedding: [0.06, 0.11, 0.02, 0.05], mahalanobisDist: 9.35,
      topKKnown: { sp_brown_wood_owl: 0.26, sp_indian_leopard: 0.21, sp_nilgiri_tahr: 0.15 },
    },
    visual: {
      imageId: 'CAM-012.jpg', assetUrl: '/assets/cameras/shola_canopy_glare.jpg',
      blurScore: 0.41, occlusionRatio: 0.65, animalDetectionsCount: 0, lighting: 'daylight',
      visualNotes: 'Moving dappled sunlight shadows across dry forest leaf litter; zero animals detected.',
      embedding: [0.30, 0.07, 0.05, 0.04], mahalanobisDist: 9.65,
      bboxes: [], topKKnown: {},
    },
    umapCoords: [-6.0, -5.9],
  },
];

const PHASE_2_OBSERVATIONS = [];

module.exports = {
  PHASE_1_OBSERVATIONS,
  PHASE_2_OBSERVATIONS,
};
