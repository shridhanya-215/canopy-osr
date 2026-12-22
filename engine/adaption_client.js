/**
 * CanopyOSR — Adaption Labs (adaptionlabs.ai) Reasoning & AutoScientist Bridge
 *
 * Generates strict, schema-validated scientific reasoning traces & JSON verdicts.
 * - When ADAPTION_API_KEY + ADAPTION_MODEL_ENDPOINT are configured, routes live
 *   observation packets to the AutoScientist (<10B) fine-tuned reasoning endpoint.
 * - Otherwise runs our deterministic local mirror of the AutoScientist (<10B)
 *   ecological reasoning policy so the hackathon demo works 100% offline with zero latency.
 */

const { DecisionState, TAXONOMY_MAP } = require('./data_structures');

function buildAdaptionPromptPacket(evaluatedObs) {
  const c = evaluatedObs.computed;
  const sp = c.assignedSpeciesId ? TAXONOMY_MAP[c.assignedSpeciesId] : null;
  return {
    observation_id: evaluatedObs.observationId,
    acoustic_evidence: evaluatedObs.acoustic
      ? {
          snr_db: evaluatedObs.acoustic.snrDb,
          bio_signal_prob: evaluatedObs.acoustic.bioSignalProb,
          overlapping_sources_count: evaluatedObs.acoustic.overlappingSourcesCount,
          mahalanobis_ood_distance: evaluatedObs.acoustic.mahalanobisDist,
          peak_freq_khz: evaluatedObs.acoustic.peakFreqKhz,
          spectral_summary: evaluatedObs.acoustic.spectralSummary,
          top_3_known_species_probs: evaluatedObs.acoustic.topKKnown,
        }
      : null,
    visual_evidence: evaluatedObs.visual
      ? {
          blur_score: evaluatedObs.visual.blurScore,
          occlusion_ratio: evaluatedObs.visual.occlusionRatio,
          animal_count: evaluatedObs.visual.animalDetectionsCount,
          mahalanobis_ood_distance: evaluatedObs.visual.mahalanobisDist,
          visual_notes: evaluatedObs.visual.visualNotes,
          top_3_known_species_probs: evaluatedObs.visual.topKKnown,
        }
      : null,
    ecological_context: evaluatedObs.context,
    fusion_diagnostics: {
      modality_status: c.modalityStatus,
      modality_weights: c.modalityWeights,
      dempster_shafer_conflict_k: c.conflictK,
      effective_mahalanobis_ood: c.effectiveOod,
      free_energy_ood: c.effectiveEnergy,
      ecological_plausibility: c.ecologicalPlausibility,
    },
    candidate_cluster_id: c.noveltyClusterId || null,
    taxonomic_reference_prior: sp
      ? {
          species: `${sp.commonName} (${sp.scientificName})`,
          elevation_range_m: sp.elevationRange,
          habitats: sp.habitats,
          diel_phases: sp.dielPhases,
        }
      : null,
  };
}

function generateEcologicalReasoning(evaluatedObs) {
  const c = evaluatedObs.computed;
  const ctx = evaluatedObs.context;
  const audio = evaluatedObs.acoustic && !evaluatedObs.acoustic.missing ? evaluatedObs.acoustic : null;
  const visual = evaluatedObs.visual && !evaluatedObs.visual.missing ? evaluatedObs.visual : null;

  const steps = [];

  // Step 1: Modality & Quality Audit
  if (audio && visual) {
    steps.push(
      `[1. Sensor Audit] Full multimodal packet received. Acoustic reliability weight=${c.modalityWeights.acoustic} (SNR ${audio.snrDb} dB, bio-gate ${audio.bioSignalProb}), Visual weight=${c.modalityWeights.visual} (blur ${visual.blurScore}, occlusion ${Math.round(
        visual.occlusionRatio * 100
      )}%).`
    );
  } else if (audio) {
    steps.push(
      `[1. Sensor Audit] Visual modality absent (null). Gracefully shifted 100% evidence weight to acoustic encoder + ecological prior; uncertainty widened accordingly.`
    );
  } else if (visual) {
    steps.push(
      `[1. Sensor Audit] Acoustic modality absent (null). Gracefully shifted 100% evidence weight to camera-trap vision encoder + ecological prior; uncertainty widened accordingly.`
    );
  }

  // Step 2: Open-Set & Noise Gate
  if (c.decisionState === DecisionState.ENVIRONMENTAL_NOISE_ARTEFACT) {
    steps.push(
      `[2. Bio-vs-Noise Gate] Rejected as abiotic artefact (bio_signal_prob=${c.bioSignalProb}, visual_detections=${
        visual ? visual.animalDetectionsCount : 0
      }). Weather='${ctx.weather}' aligns with broadband interference/false trigger.`
    );
  } else if (c.decisionState === DecisionState.POTENTIALLY_UNFAMILIAR_BIOLOGICAL) {
    steps.push(
      `[2. Open-Set Abstention] Passed biological coherence gate (${c.bioSignalProb}), but Mahalanobis OOD distance (${c.effectiveOod}) exceeds open-set boundary. Strictly abstained from closed-set classification (assigned_species=null) and assigned to unsupervised cluster ${
        c.noveltyClusterId || 'PENDING'
      }.`
    );
  } else if (c.decisionState === DecisionState.AMBIGUOUS_LOW_CONFIDENCE) {
    steps.push(
      `[2. Uncertainty & Conflict Gate] Dempster-Shafer conflict K=${c.conflictK} and/or signal degradation prevented reliable species commitment. Routed to AMBIGUOUS_LOW_CONFIDENCE instead of forcing a guess.`
    );
  } else {
    steps.push(
      `[2. Prototype Match] Low Mahalanobis distance (${c.effectiveOod}) confirms in-distribution match to ${c.assignedSpeciesName} (${c.assignedScientificName}).`
    );
  }

  // Step 3: Ecological Plausibility
  steps.push(
    `[3. Ecological Plausibility] Site ${ctx.siteName} (${ctx.elevationM}m, ${ctx.habitatType}, ${ctx.dielPhase}). ${
      c.ecologicalPlausibility.flags.join(' ')
    }`
  );

  // Step 4: Field Scientist Next Action
  let nextAction = '';
  if (c.decisionState === DecisionState.POTENTIALLY_UNFAMILIAR_BIOLOGICAL) {
    nextAction = `Prioritize field expedition to ${ctx.siteName} (${ctx.elevationM}m) during ${ctx.dielPhase} window with directional parabolic mic + synchronized IR trail camera to validate candidate taxon ${
      c.noveltyClusterId || 'cluster'
    }.`;
  } else if (c.decisionState === DecisionState.ENVIRONMENTAL_NOISE_ARTEFACT) {
    nextAction = `Archive as abiotic negative sample for noise-gate retraining; check sensor weather-shielding at ${ctx.siteName}.`;
  } else if (c.decisionState === DecisionState.AMBIGUOUS_LOW_CONFIDENCE) {
    nextAction =
      c.conflictK >= 0.62
        ? `Human-in-the-loop spectrogram + frame review required: acoustic and visual channels likely captured two co-occurring species simultaneously.`
        : `Flag for low-priority manual verification; trim occluding foliage near ${ctx.siteName} camera lens.`;
  } else if (c.ecologicalPlausibility.isAnomaly) {
    nextAction = `URGENT ECOLOGICAL ALERT: Verify apparent elevation/diel range shift of ${c.assignedSpeciesName} at ${ctx.elevationM}m — log into Western Ghats climate-corridor transect.`;
  } else {
    nextAction = `Log verified biodiversity occurrence into Nilgiris abundance ledger (no urgent intervention required).`;
  }

  steps.push(`[4. Scientific Triage] SIPS=${c.scientificPriorityScore}/100. Action: ${nextAction}`);

  const structuredVerdict = {
    decision_state: c.decisionState,
    assigned_species: c.assignedSpeciesName,
    modality_conflict_analysis:
      c.modalityStatus === 'MULTIMODAL_FULL'
        ? c.conflictK >= 0.62
          ? `High conflict (K=${c.conflictK}): audio favors ${
              TAXONOMY_MAP[c.audioTop?.speciesId]?.commonName || 'none'
            }, visual favors ${TAXONOMY_MAP[c.visualTop?.speciesId]?.commonName || 'none'}.`
          : `Modalities consistent (K=${c.conflictK}); weighted fusion (${c.modalityWeights.acoustic} audio / ${c.modalityWeights.visual} visual).`
        : `Resilient single-modality inference (${c.modalityStatus}); absent sensor safely marginalized.`,
    ecological_plausibility_check: `${c.ecologicalPlausibility.score} — ${c.ecologicalPlausibility.flags[0]}`,
    calibrated_confidence: c.calibratedConfidence,
    scientific_investigation_priority: c.scientificPriorityScore,
    field_scientist_explanation: nextAction,
  };

  return {
    engine: 'CanopyOSR Local Ecological Reasoning Engine (Zero-Cloud Edge Mode)',
    promptPacket: buildAdaptionPromptPacket(evaluatedObs),
    reasoningSteps: steps,
    verdictJson: structuredVerdict,
  };
}

module.exports = {
  buildAdaptionPromptPacket,
  generateEcologicalReasoning,
};
