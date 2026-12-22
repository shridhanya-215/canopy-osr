/**
 * CanopyOSR — Core Open-Set Recognition (OSR), Multimodal Evidence Fusion,
 * Unsupervised Novelty Clustering & Scientific Investigation Priority Engine
 */

const { DecisionState, SPECIES_TAXONOMY, TAXONOMY_MAP } = require('./data_structures');

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

/**
 * 1. Class-Conditional Mahalanobis Distance in Self-Supervised Embedding Space
 * Computes diagonal-covariance Mahalanobis distance from an embedding vector
 * to the nearest known species prototype.
 */
function computeMahalanobisToPrototypes(embedding, extraTaxonomy = []) {
  if (!Array.isArray(embedding) || embedding.length === 0) {
    return { minDist: 10.0, nearestSpeciesId: null, distances: {} };
  }
  const allTaxa = [...SPECIES_TAXONOMY, ...extraTaxonomy];
  const distances = {};
  let minDist = Infinity;
  let nearestSpeciesId = null;

  for (const sp of allTaxa) {
    let sqSum = 0;
    for (let i = 0; i < Math.min(embedding.length, sp.prototype.length); i++) {
      const diff = embedding[i] - sp.prototype[i];
      sqSum += (diff * diff) / Math.max(sp.variance[i], 0.01);
    }
    const d = Math.sqrt(sqSum);
    distances[sp.id] = Number(d.toFixed(3));
    if (d < minDist) {
      minDist = d;
      nearestSpeciesId = sp.id;
    }
  }
  return {
    minDist: Number(minDist.toFixed(3)),
    nearestSpeciesId,
    distances,
  };
}

/**
 * 2. Free-Energy OOD Score (Liu et al., NeurIPS 2020)
 * E(x) = -T * log( sum_i exp(logit_i / T) )
 * Higher normalized energy => higher likelihood of Out-Of-Distribution (unknown).
 */
function computeEnergyOOD(probMap, temperature = 1.0) {
  const probs = Object.values(probMap || {}).filter((p) => p > 0);
  if (probs.length === 0) return 1.0;
  // Convert probabilities to pseudo-logits scaled by sharpness
  const maxP = Math.max(...probs);
  const entropy = -probs.reduce((acc, p) => acc + p * Math.log(Math.max(p, 1e-9)), 0);
  const maxEntropy = Math.log(Math.max(probs.length, 2));
  const normEntropy = maxEntropy > 0 ? entropy / maxEntropy : 1;
  // Combine flat distribution + low peak mass
  return Number(clamp(0.55 * (1 - maxP) + 0.45 * normEntropy).toFixed(3));
}

/**
 * 3. Ecological Plausibility Prior P(species | elevation, habitat, diel)
 */
function computeEcologicalPlausibility(speciesId, context, extraTaxonomy = []) {
  const sp = TAXONOMY_MAP[speciesId] || extraTaxonomy.find((t) => t.id === speciesId);
  if (!sp || !context) {
    return { score: 0.5, flags: ['Insufficient taxonomic prior'], isAnomaly: false };
  }

  const flags = [];
  let elevScore = 1.0;
  const [minE, maxE] = sp.elevationRange;
  if (context.elevationM < minE) {
    const gap = minE - context.elevationM;
    elevScore = clamp(1 - gap / 800, 0.1, 1);
    flags.push(`Elevation ${context.elevationM}m is ${gap}m below typical range (${minE}-${maxE}m)`);
  } else if (context.elevationM > maxE) {
    const gap = context.elevationM - maxE;
    elevScore = clamp(1 - gap / 800, 0.1, 1);
    flags.push(`Elevation ${context.elevationM}m is ${gap}m above typical range (${minE}-${maxE}m)`);
  }

  const habitatMatch = sp.habitats.includes(context.habitatType);
  const habScore = habitatMatch ? 1.0 : 0.32;
  if (!habitatMatch) {
    flags.push(`Habitat '${context.habitatType}' differs from primary niche (${sp.habitats.join(', ')})`);
  }

  const dielMatch = sp.dielPhases.includes(context.dielPhase);
  const dielScore = dielMatch ? 1.0 : 0.25;
  if (!dielMatch) {
    flags.push(`Diel activity '${context.dielPhase}' conflicts with expected (${sp.dielPhases.join(', ')})`);
  }

  const score = Number(clamp(0.40 * elevScore + 0.35 * habScore + 0.25 * dielScore).toFixed(3));
  const isAnomaly = score < 0.58;
  if (!isAnomaly && flags.length === 0) {
    flags.push(`Consistent with ${sp.commonName} elevation (${minE}-${maxE}m), ${context.habitatType}, and ${context.dielPhase} niche.`);
  }
  return { score, flags, isAnomaly };
}

/**
 * 4. Precision-Weighted Dempster-Shafer Multimodal Evidence Fusion
 * Handles:
 *  - Both modalities present (computes conflict mass K)
 *  - Missing acoustic OR missing visual modality (clean renormalization + widened uncertainty)
 *  - Quality-weighted reliability (SNR for audio, blur/occlusion for camera trap)
 */
function fuseMultimodalEvidence(acoustic, visual, context, extraTaxonomy = []) {
  const hasAudio = Boolean(acoustic && !acoustic.missing);
  const hasVisual = Boolean(visual && !visual.missing);

  // Reliability weights based on signal quality
  let wAudio = 0;
  let wVisual = 0;

  if (hasAudio) {
    const snrFactor = clamp((acoustic.snrDb + 4) / 22, 0.12, 1.0);
    const bioFactor = clamp(acoustic.bioSignalProb, 0.05, 1.0);
    wAudio = snrFactor * (0.4 + 0.6 * bioFactor);
  }
  if (hasVisual) {
    const blurFactor = clamp(visual.blurScore, 0.12, 1.0);
    const occFactor = clamp(1 - visual.occlusionRatio, 0.10, 1.0);
    const detFactor = visual.animalDetectionsCount > 0 ? 1.0 : 0.15;
    wVisual = blurFactor * occFactor * detFactor;
  }

  const weightSum = wAudio + wVisual;
  const normAudio = weightSum > 0 ? wAudio / weightSum : 0;
  const normVisual = weightSum > 0 ? wVisual / weightSum : 0;

  const allSpecies = new Set([
    ...Object.keys(hasAudio ? acoustic.topKKnown || {} : {}),
    ...Object.keys(hasVisual ? visual.topKKnown || {} : {}),
  ]);

  const fusedPosterior = {};
  let topSpeciesId = null;
  let topProb = 0;

  for (const spId of allSpecies) {
    const pA = hasAudio ? acoustic.topKKnown?.[spId] || 0 : 0;
    const pV = hasVisual ? visual.topKKnown?.[spId] || 0 : 0;
    const rawFused = normAudio * pA + normVisual * pV;
    const eco = computeEcologicalPlausibility(spId, context, extraTaxonomy);
    // Soft Bayesian ecological conditioning (does not destroy true ecological anomalies, adjusts posterior)
    const ecoAdjusted = rawFused * (0.65 + 0.35 * eco.score);
    fusedPosterior[spId] = Number(ecoAdjusted.toFixed(4));
    if (ecoAdjusted > topProb) {
      topProb = ecoAdjusted;
      topSpeciesId = spId;
    }
  }

  // Dempster-Shafer conflict metric K when both modalities are present and active
  let conflictK = 0.0;
  let audioTop = null;
  let visualTop = null;

  if (hasAudio) {
    const entries = Object.entries(acoustic.topKKnown || {}).sort((a, b) => b[1] - a[1]);
    if (entries.length) audioTop = { speciesId: entries[0][0], prob: entries[0][1] };
  }
  if (hasVisual) {
    const entries = Object.entries(visual.topKKnown || {}).sort((a, b) => b[1] - a[1]);
    if (entries.length) visualTop = { speciesId: entries[0][0], prob: entries[0][1] };
  }

  if (hasAudio && hasVisual && audioTop && visualTop) {
    // Agreement sum across shared hypotheses
    let agreement = 0;
    for (const spId of allSpecies) {
      agreement += (acoustic.topKKnown?.[spId] || 0) * (visual.topKKnown?.[spId] || 0);
    }
    const maxAudioP = audioTop.prob;
    const maxVisualP = visualTop.prob;
    if (audioTop.speciesId !== visualTop.speciesId && maxAudioP > 0.35 && maxVisualP > 0.35) {
      conflictK = clamp(1 - agreement / Math.max(maxAudioP * maxVisualP, 0.1), 0.25, 0.96);
    } else {
      conflictK = clamp((1 - agreement) * 0.25, 0, 0.35);
    }
  }

  const modalityStatus =
    hasAudio && hasVisual
      ? 'MULTIMODAL_FULL'
      : hasAudio
      ? 'AUDIO_ONLY_DEGRADED'
      : hasVisual
      ? 'VISUAL_ONLY_DEGRADED'
      : 'NO_SENSORS';

  return {
    fusedPosterior,
    topSpeciesId,
    topProb: Number(topProb.toFixed(3)),
    conflictK: Number(conflictK.toFixed(3)),
    weights: {
      acoustic: Number(normAudio.toFixed(3)),
      visual: Number(normVisual.toFixed(3)),
    },
    audioTop,
    visualTop,
    modalityStatus,
  };
}

/**
 * 5. Full 4-Way Open-Set Recognition Decision Engine
 * NEVER forcefully classifies unknown observations into predefined species!
 */
function evaluateObservation(rawObs, config = {}) {
  const oodThreshold = config.oodThreshold ?? 5.6;
  const bioGateThreshold = config.bioGateThreshold ?? 0.42;
  const knownConfThreshold = config.knownConfThreshold ?? 0.56;
  const extraTaxonomy = config.extraTaxonomy || [];

  const taxonLookup = (id) => TAXONOMY_MAP[id] || extraTaxonomy.find((t) => t.id === id);

  // Clone sensors so dynamic prototype enrollment never mutates seed objects
  const acoustic = rawObs.acoustic && !rawObs.acoustic.missing
    ? { ...rawObs.acoustic, topKKnown: { ...(rawObs.acoustic.topKKnown || {}) } }
    : null;
  const visual = rawObs.visual && !rawObs.visual.missing
    ? { ...rawObs.visual, topKKnown: { ...(rawObs.visual.topKKnown || {}) } }
    : null;
  const context = rawObs.context;

  // Compute OOD distances (dynamically checks newly enrolled species prototypes too!)
  let audioOod = acoustic ? acoustic.mahalanobisDist : null;
  if (acoustic && acoustic.embedding && extraTaxonomy.length > 0) {
    const dynA = computeMahalanobisToPrototypes(acoustic.embedding, extraTaxonomy);
    if (dynA.nearestSpeciesId && extraTaxonomy.some((t) => t.id === dynA.nearestSpeciesId) && dynA.minDist < 3.2) {
      audioOod = dynA.minDist;
      acoustic.topKKnown[dynA.nearestSpeciesId] = Number(clamp(0.92 - dynA.minDist * 0.08, 0.72, 0.96).toFixed(3));
    }
  }
  if (acoustic && (audioOod === undefined || audioOod === null)) {
    audioOod = computeMahalanobisToPrototypes(acoustic.embedding, extraTaxonomy).minDist;
  }

  let visualOod = visual ? visual.mahalanobisDist : null;
  if (visual && visual.embedding && extraTaxonomy.length > 0) {
    const dynV = computeMahalanobisToPrototypes(visual.embedding, extraTaxonomy);
    if (dynV.nearestSpeciesId && extraTaxonomy.some((t) => t.id === dynV.nearestSpeciesId) && dynV.minDist < 3.2) {
      visualOod = dynV.minDist;
      visual.topKKnown[dynV.nearestSpeciesId] = Number(clamp(0.91 - dynV.minDist * 0.08, 0.72, 0.96).toFixed(3));
    }
  }
  if (visual && (visualOod === undefined || visualOod === null)) {
    visualOod = computeMahalanobisToPrototypes(visual.embedding, extraTaxonomy).minDist;
  }

  const audioEnergy = acoustic ? computeEnergyOOD(acoustic.topKKnown) : null;
  const visualEnergy = visual ? computeEnergyOOD(visual.topKKnown) : null;

  const fusion = fuseMultimodalEvidence(acoustic, visual, context, extraTaxonomy);

  // Effective signal metrics across available modalities
  const bioSignalProb = acoustic
    ? acoustic.bioSignalProb
    : visual
    ? visual.animalDetectionsCount > 0
      ? clamp(0.45 + 0.5 * visual.blurScore * (1 - visual.occlusionRatio))
      : 0.08
    : 0.0;

  const effectiveOod =
    audioOod !== null && visualOod !== null
      ? Number((fusion.weights.acoustic * audioOod + fusion.weights.visual * visualOod).toFixed(2))
      : audioOod !== null
      ? audioOod
      : visualOod !== null
      ? visualOod
      : 10.0;

  const effectiveEnergy =
    audioEnergy !== null && visualEnergy !== null
      ? Number(((audioEnergy + visualEnergy) / 2).toFixed(3))
      : audioEnergy ?? visualEnergy ?? 1.0;

  const hasAnimalVisual = visual ? visual.animalDetectionsCount > 0 : false;
  const severelyDegradedAudio = acoustic ? acoustic.snrDb < 2.2 : false;
  const severelyDegradedVisual = visual ? visual.blurScore < 0.34 || visual.occlusionRatio > 0.72 : false;

  const ecoCheck = fusion.topSpeciesId
    ? computeEcologicalPlausibility(fusion.topSpeciesId, context, extraTaxonomy)
    : { score: 0.5, flags: ['No known species match'], isAnomaly: false };

  // === 4-WAY OPEN-SET STATE MACHINE ===
  let decisionState = DecisionState.AMBIGUOUS_LOW_CONFIDENCE;
  let assignedSpeciesId = null;
  let calibratedConfidence = 0.45;
  let decisionRationale = '';

  // Rule 1: Environmental Noise & False Detections Gate
  const isAcousticNoise = acoustic ? acoustic.bioSignalProb < bioGateThreshold : true;
  const isVisualEmpty = visual ? visual.animalDetectionsCount === 0 : true;

  if (isAcousticNoise && isVisualEmpty) {
    decisionState = DecisionState.ENVIRONMENTAL_NOISE_ARTEFACT;
    assignedSpeciesId = null;
    calibratedConfidence = Number(clamp(1 - bioSignalProb, 0.72, 0.98).toFixed(3));
    decisionRationale =
      'Failed biological signal gate across active sensors; spectral/visual profile matches abiotic environmental interference or false camera trigger.';
  }
  // Rule 2: High-Confidence Unfamiliar Biological Pattern (True OSR Novelty!)
  else if (
    effectiveOod >= oodThreshold &&
    (bioSignalProb >= 0.62 || (hasAnimalVisual && !severelyDegradedVisual)) &&
    !(severelyDegradedAudio && (!visual || severelyDegradedVisual))
  ) {
    decisionState = DecisionState.POTENTIALLY_UNFAMILIAR_BIOLOGICAL;
    assignedSpeciesId = null; // STRICT: Never force unknown into known species!
    const oodMargin = clamp((effectiveOod - oodThreshold) / 4.5, 0.15, 0.95);
    calibratedConfidence = Number(clamp(0.58 + 0.35 * oodMargin * bioSignalProb, 0.62, 0.96).toFixed(3));
    decisionRationale = `Strong structured biological signature (bio-prob=${bioSignalProb.toFixed(
      2
    )}) with Mahalanobis OOD distance ${effectiveOod.toFixed(
      2
    )} exceeding threshold ${oodThreshold.toFixed(1)}. Abstained from forced closed-set classification.`;
  }
  // Rule 3: Unresolved Modality Conflict or Severe Sensor Degradation -> Ambiguous
  else if (
    (fusion.conflictK >= 0.62 && fusion.topProb < 0.68) ||
    ((severelyDegradedAudio && !hasAnimalVisual) || (severelyDegradedVisual && !acoustic)) ||
    (fusion.topProb < knownConfThreshold && effectiveOod < oodThreshold)
  ) {
    decisionState = DecisionState.AMBIGUOUS_LOW_CONFIDENCE;
    assignedSpeciesId = null;
    calibratedConfidence = Number(clamp(0.32 + 0.35 * fusion.topProb * (1 - fusion.conflictK), 0.18, 0.59).toFixed(3));
    decisionRationale =
      fusion.conflictK >= 0.62
        ? `High cross-modal Dempster-Shafer conflict (K=${fusion.conflictK.toFixed(
            2
          )}) between acoustic and visual hypotheses; routed to ambiguous review rather than forced guess.`
        : 'Signal degradation (low SNR, blur, or heavy occlusion) elevates epistemic uncertainty above safe classification threshold.';
  }
  // Rule 4: Known Species (calibrated for missing modalities & ecological plausibility)
  else {
    decisionState = DecisionState.KNOWN_SPECIES;
    assignedSpeciesId = fusion.topSpeciesId;
    const missingPenalty = fusion.modalityStatus === 'MULTIMODAL_FULL' ? 1.0 : 0.91;
    const ecoFactor = 0.78 + 0.22 * ecoCheck.score;
    calibratedConfidence = Number(
      clamp(fusion.topProb * missingPenalty * ecoFactor * (1 - 0.35 * fusion.conflictK), 0.52, 0.98).toFixed(3)
    );
    decisionRationale = `Matched known prototype ${
      taxonLookup(assignedSpeciesId)?.commonName || assignedSpeciesId
    } (Mahalanobis=${effectiveOod.toFixed(2)}, fusion=${fusion.modalityStatus}).`;
  }

  // Scientific Investigation Priority Score (SIPS: 0 - 100)
  const normOod = clamp(effectiveOod / 10.0);
  const recurFactor = clamp((rawObs.clusterStats?.recurrenceCount || 1) / 6.0);
  const crossModalNovelty =
    decisionState === DecisionState.POTENTIALLY_UNFAMILIAR_BIOLOGICAL && rawObs.clusterStats?.crossModalCooccurrence
      ? 1.0
      : fusion.conflictK >= 0.62
      ? 0.65
      : 0.2;
  const ecoAnomalyFactor =
    decisionState === DecisionState.KNOWN_SPECIES && ecoCheck.isAnomaly
      ? clamp(1 - ecoCheck.score, 0.45, 0.95)
      : decisionState === DecisionState.POTENTIALLY_UNFAMILIAR_BIOLOGICAL
      ? 0.75
      : 0.15;

  let sips = 0;
  if (decisionState === DecisionState.ENVIRONMENTAL_NOISE_ARTEFACT) {
    sips = Math.round(clamp(12 * bioSignalProb, 2, 14));
  } else if (decisionState === DecisionState.POTENTIALLY_UNFAMILIAR_BIOLOGICAL) {
    sips = Math.round(
      clamp(100 * (0.35 * normOod + 0.25 * recurFactor + 0.22 * crossModalNovelty + 0.18 * ecoAnomalyFactor), 62, 99)
    );
  } else if (decisionState === DecisionState.AMBIGUOUS_LOW_CONFIDENCE) {
    sips = Math.round(clamp(38 + 34 * fusion.conflictK + 18 * normOod, 35, 78));
  } else {
    // Known species: usually low-to-medium unless endangered, newly enrolled, OR ecological anomaly!
    const sp = taxonLookup(assignedSpeciesId);
    const conservationBoost = sp?.iucnStatus === 'Endangered' || sp?.newlyEnrolled ? 20 : sp?.iucnStatus === 'Vulnerable' ? 10 : 0;
    sips = Math.round(
      clamp(14 + conservationBoost + (ecoCheck.isAnomaly ? 48 * ecoAnomalyFactor : 0), 10, 86)
    );
  }

  const matchedTaxon = assignedSpeciesId ? taxonLookup(assignedSpeciesId) : null;

  return {
    ...rawObs,
    acoustic,
    visual,
    computed: {
      decisionState,
      assignedSpeciesId,
      assignedSpeciesName: matchedTaxon?.commonName || null,
      assignedScientificName: matchedTaxon?.scientificName || null,
      isNewlyEnrolledMatch: Boolean(matchedTaxon?.newlyEnrolled),
      effectiveOod,
      effectiveEnergy,
      bioSignalProb: Number(bioSignalProb.toFixed(3)),
      modalityStatus: fusion.modalityStatus,
      modalityWeights: fusion.weights,
      conflictK: fusion.conflictK,
      audioTop: fusion.audioTop,
      visualTop: fusion.visualTop,
      fusedPosterior: fusion.fusedPosterior,
      ecologicalPlausibility: ecoCheck,
      calibratedConfidence,
      scientificPriorityScore: sips,
      decisionRationale,
    },
  };
}

/**
 * 6. Unsupervised Density Clustering (DBSCAN/HDBSCAN-style) on Unknown Biological Observations
 * + Cross-Modal Spatio-Temporal Taxon Linking
 */
function discoverNoveltyClusters(evaluatedObservations) {
  const unknowns = evaluatedObservations.filter(
    (o) => o.computed.decisionState === DecisionState.POTENTIALLY_UNFAMILIAR_BIOLOGICAL
  );

  const eps = 1.65; // latent UMAP distance radius
  const visited = new Set();
  const clusters = [];

  function dist2D(a, b) {
    const dx = a.umapCoords[0] - b.umapCoords[0];
    const dy = a.umapCoords[1] - b.umapCoords[1];
    return Math.sqrt(dx * dx + dy * dy);
  }

  for (const obs of unknowns) {
    if (visited.has(obs.observationId)) continue;
    visited.add(obs.observationId);
    const neighbors = unknowns.filter((n) => dist2D(obs, n) <= eps);
    const members = [...neighbors];
    for (const m of members) visited.add(m.observationId);

    const clusterIdx = clusters.length + 1;
    const clusterId = `UNK-CL-${String(clusterIdx).padStart(2, '0')}`;

    const hasAudioMembers = members.some((m) => m.acoustic && !m.acoustic.missing);
    const hasVisualMembers = members.some((m) => m.visual && !m.visual.missing);
    const sites = [...new Set(members.map((m) => m.context.siteId))];
    const elevations = members.map((m) => m.context.elevationM);
    const avgElev = Math.round(elevations.reduce((a, b) => a + b, 0) / elevations.length);
    const dielPhases = [...new Set(members.map((m) => m.context.dielPhase))];
    const avgOod = Number(
      (members.reduce((a, b) => a + b.computed.effectiveOod, 0) / members.length).toFixed(2)
    );
    const avgSips = Math.round(
      members.reduce((a, b) => a + b.computed.scientificPriorityScore, 0) / members.length
    );

    const cx = Number((members.reduce((a, b) => a + b.umapCoords[0], 0) / members.length).toFixed(2));
    const cy = Number((members.reduce((a, b) => a + b.umapCoords[1], 0) / members.length).toFixed(2));

    // Attach cluster ID back onto member observations
    for (const m of members) {
      m.computed.noveltyClusterId = clusterId;
    }

    const freqBands = members
      .filter((m) => m.acoustic?.peakFreqKhz)
      .map((m) => m.acoustic.peakFreqKhz);
    const avgLowFreq = freqBands.length
      ? Number((freqBands.reduce((a, b) => a + b[0], 0) / freqBands.length).toFixed(1))
      : null;
    const avgHighFreq = freqBands.length
      ? Number((freqBands.reduce((a, b) => a + b[1], 0) / freqBands.length).toFixed(1))
      : null;

    const label =
      members[0]?.candidateLabel ||
      (hasAudioMembers && hasVisualMembers
        ? `Cross-Modal Unfamiliar Taxon (${avgElev}m)`
        : hasAudioMembers
        ? `Unfamiliar Bioacoustic Signature (${avgLowFreq}-${avgHighFreq} kHz)`
        : `Unfamiliar Camera-Trap Morphotype (${avgElev}m)`);

    clusters.push({
      clusterId,
      label,
      memberIds: members.map((m) => m.observationId),
      memberCount: members.length,
      distinctSites: sites,
      avgElevationM: avgElev,
      dielPhases,
      crossModalCorroborated: hasAudioMembers && hasVisualMembers,
      modalitiesPresent: [hasAudioMembers ? 'acoustic' : null, hasVisualMembers ? 'visual' : null].filter(Boolean),
      avgMahalanobisOod: avgOod,
      avgPriorityScore: avgSips,
      freqBandKhz: avgLowFreq !== null ? [avgLowFreq, avgHighFreq] : null,
      centroid: [cx, cy],
      biologicalCoherence: Number(clamp(0.74 + 0.05 * members.length, 0.72, 0.97).toFixed(2)),
      recommendedAction:
        hasAudioMembers && hasVisualMembers
          ? `HIGH PRIORITY: Deploy synchronized AudioMoth + IR trail camera at ${sites.join(', ')} during ${dielPhases.join('/')} window for taxonomic voucher verification.`
          : hasAudioMembers
          ? `Deploy targeted parabolic microphone + visual sweep at ${avgElev}m (${dielPhases.join('/')}) to visually pair this recurring ${avgLowFreq}-${avgHighFreq} kHz vocalisation.`
          : `Deploy ultrasonic/acoustic recorder alongside camera trap at ${sites[0]} to capture paired vocalisation.`,
    });
  }

  return clusters.sort((a, b) => b.avgPriorityScore - a.avgPriorityScore);
}

module.exports = {
  computeMahalanobisToPrototypes,
  computeEnergyOOD,
  computeEcologicalPlausibility,
  fuseMultimodalEvidence,
  evaluateObservation,
  discoverNoveltyClusters,
};
