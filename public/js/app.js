/**
 * CanopyOSR — Main Frontend Controller
 * Connects live REST API (/api/state, /api/evaluate) with Interactive Spectrogram,
 * Camera-Trap Inspector, UMAP/HDBSCAN Cluster Map, Ecological Charts & Stress-Test Lab.
 */

(() => {
  const appState = {
    data: null,
    selectedObsId: null,
    activeObsOverride: null, // Holds live stress-tested or uploaded observation
    filterState: 'ALL',
    oodThreshold: 5.6,
    phase2: false,
    selectedClusterId: null,
  };

  const $ = (id) => document.getElementById(id);

  function shortStateLabel(state) {
    switch (state) {
      case 'KNOWN_SPECIES': return 'KNOWN SPECIES';
      case 'POTENTIALLY_UNFAMILIAR_BIOLOGICAL': return 'UNFAMILIAR BIO';
      case 'ENVIRONMENTAL_NOISE_ARTEFACT': return 'NOISE ARTEFACT';
      case 'AMBIGUOUS_LOW_CONFIDENCE': return 'AMBIGUOUS';
      default: return state;
    }
  }

  function sipsClass(score) {
    if (score >= 70) return 'sips-high';
    if (score >= 40) return 'sips-med';
    return 'sips-low';
  }

  async function fetchPipelineState() {
    const url = `/api/state?oodThreshold=${appState.oodThreshold}&phase2=${appState.phase2}`;
    const res = await fetch(url);
    appState.data = await res.json();

    // Update download link to include Phase 2 toggle
    $('btnExportJsonl').href = `/api/export/jsonl?phase2=${appState.phase2}`;

    // Keep selection or default to highest-SIPS observation
    const exists = appState.data.observations.some((o) => o.observationId === appState.selectedObsId);
    if (!exists && appState.data.observations.length > 0) {
      appState.selectedObsId = appState.data.observations[0].observationId;
    }
    appState.activeObsOverride = null;
    resetStressCheckboxes();
    renderAll();
  }

  function getSelectedBaseObservation() {
    if (!appState.data) return null;
    return (
      appState.data.observations.find((o) => o.observationId === appState.selectedObsId) ||
      appState.data.observations[0]
    );
  }

  function getActiveObservation() {
    return appState.activeObsOverride || getSelectedBaseObservation();
  }

  function renderKPIs() {
    const c = appState.data.counts;
    $('kpiTotal').textContent = c.total;
    $('kpiKnown').textContent = c.known;
    $('kpiUnfamiliar').textContent = c.unfamiliar;
    $('kpiNoise').textContent = c.noise;
    $('kpiAmbiguous').textContent = c.ambiguous;
    $('kpiClusters').textContent = c.noveltyClusters;
    $('kpiCrossModal').textContent = `${c.crossModalClusters} cross-modal corroborated`;
    $('kpiPhaseLabel').textContent = appState.phase2 ? 'Phase 1 + Phase 2 Live' : 'Phase 1 Baseline';
  }

  function renderQueue() {
    const list = $('observationList');
    const obsList = appState.data.observations.filter(
      (o) => appState.filterState === 'ALL' || o.computed.decisionState === appState.filterState
    );

    list.innerHTML = obsList
      .map((obs) => {
        const c = obs.computed;
        const selected = obs.observationId === appState.selectedObsId ? 'selected' : '';
        const modLabel =
          c.modalityStatus === 'MULTIMODAL_FULL'
            ? 'AUDIO+CAM'
            : c.modalityStatus === 'AUDIO_ONLY_DEGRADED'
            ? 'AUDIO-ONLY'
            : 'CAM-ONLY';
        const phaseTag = obs.phase === 2 ? ' · P2' : '';

        return `
          <div class="obs-item ${selected}" data-id="${obs.observationId}">
            <div class="obs-item-top">
              <span class="obs-id">${obs.observationId}${phaseTag}</span>
              <span class="sips-chip ${sipsClass(c.scientificPriorityScore)}">SIPS ${c.scientificPriorityScore}</span>
            </div>
            <div class="obs-item-title">${obs.title}</div>
            <div class="obs-item-foot">
              <span class="state-badge st-${c.decisionState}">${shortStateLabel(c.decisionState)}</span>
              <span class="mod-tag">${modLabel} · ${obs.context.elevationM}m</span>
            </div>
          </div>
        `;
      })
      .join('');

    list.querySelectorAll('.obs-item').forEach((el) => {
      el.addEventListener('click', () => {
        appState.selectedObsId = el.dataset.id;
        appState.activeObsOverride = null;
        resetStressCheckboxes();
        renderQueue();
        renderInspector();
      });
    });
  }

  function renderInspector() {
    const obs = getActiveObservation();
    if (!obs) return;
    const c = obs.computed;

    $('obsMetaLine').textContent = `${obs.observationId} · ${obs.context.siteName} (${obs.context.elevationM}m · ${obs.context.habitatType} · ${obs.context.dielPhase})`;
    $('obsTitle').textContent = obs.title;
    $('obsSips').textContent = c.scientificPriorityScore;

    const badge = $('obsStateBadge');
    badge.className = `state-badge st-${c.decisionState}`;
    badge.textContent = c.decisionState;

    if (c.decisionState === 'KNOWN_SPECIES') {
      $('obsSpeciesText').textContent = `${c.assignedSpeciesName} (${c.assignedScientificName})`;
    } else if (c.decisionState === 'POTENTIALLY_UNFAMILIAR_BIOLOGICAL') {
      $('obsSpeciesText').textContent = `Abstained (assigned_species = null) → Cluster ${c.noveltyClusterId || 'NOVELTY_QUEUE'}`;
    } else if (c.decisionState === 'ENVIRONMENTAL_NOISE_ARTEFACT') {
      $('obsSpeciesText').textContent = 'Filtered Abiotic Interference / False Detection (assigned_species = null)';
    } else {
      $('obsSpeciesText').textContent = 'High Epistemic Uncertainty / Modality Conflict (assigned_species = null)';
    }

    $('mConf').textContent = `${Math.round(c.calibratedConfidence * 100)}%`;
    $('mOod').textContent = `${c.effectiveOod.toFixed(2)} (τ=${appState.oodThreshold})`;
    $('mConflict').textContent = c.conflictK.toFixed(2);
    $('mEco').textContent = `${Math.round(c.ecologicalPlausibility.score * 100)}%`;
    $('mMode').textContent = c.modalityStatus.replace('_DEGRADED', '');

    // Render Spectrogram & Camera Frame
    const stressNoise = $('chkInjectNoise').checked;
    const stressBlur = $('chkInjectBlur').checked;

    window.CanopySpectrogram.renderSpectrogram($('spectrogramCanvas'), obs.acoustic, {
      showSaliency: $('chkAudioSaliency').checked,
      stressNoise,
    });

    window.CanopyVisual.renderCameraFrame($('cameraCanvas'), obs.visual, obs.context, {
      showBbox: $('chkVisualBbox').checked,
      showSaliency: $('chkVisualSaliency').checked,
      stressBlur,
    });

    // Audio Stats
    if (obs.acoustic && !obs.acoustic.missing) {
      $('audioSubtitle').textContent = `${obs.acoustic.clipId} · ${obs.acoustic.spectralSummary}`;
      $('audioStats').innerHTML = `
        <div class="stat-box"><span>SNR</span><strong>${obs.acoustic.snrDb} dB</strong></div>
        <div class="stat-box"><span>Bio-Gate Prob</span><strong>${Math.round(obs.acoustic.bioSignalProb * 100)}%</strong></div>
        <div class="stat-box"><span>Overlap Sources</span><strong>${obs.acoustic.overlappingSourcesCount}</strong></div>
      `;
    } else {
      $('audioSubtitle').textContent = 'No acoustic recording available — resilient single-sensor mode';
      $('audioStats').innerHTML = `
        <div class="stat-box"><span>Sensor</span><strong>OFFLINE</strong></div>
        <div class="stat-box"><span>Audio Weight</span><strong>0.00</strong></div>
        <div class="stat-box"><span>Fallback</span><strong>Visual + Eco</strong></div>
      `;
    }

    // Visual Stats
    if (obs.visual && !obs.visual.missing) {
      $('visualSubtitle').textContent = `${obs.visual.imageId} · ${obs.visual.visualNotes}`;
      $('visualStats').innerHTML = `
        <div class="stat-box"><span>Sharpness</span><strong>${Math.round(obs.visual.blurScore * 100)}%</strong></div>
        <div class="stat-box"><span>Occlusion</span><strong>${Math.round(obs.visual.occlusionRatio * 100)}%</strong></div>
        <div class="stat-box"><span>Animals Detected</span><strong>${obs.visual.animalDetectionsCount}</strong></div>
      `;
    } else {
      $('visualSubtitle').textContent = 'No camera-trap frame available — resilient single-sensor mode';
      $('visualStats').innerHTML = `
        <div class="stat-box"><span>Sensor</span><strong>OFFLINE</strong></div>
        <div class="stat-box"><span>Visual Weight</span><strong>0.00</strong></div>
        <div class="stat-box"><span>Fallback</span><strong>Audio + Eco</strong></div>
      `;
    }

    // Fusion Breakdown
    const posteriorEntries = Object.entries(c.fusedPosterior || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const taxMap = Object.fromEntries(appState.data.taxonomy.map((t) => [t.id, t]));

    let fusionHtml = `
      <div class="fusion-row">
        <div class="fusion-row-head">
          <span>Precision Modality Weights</span>
          <strong>Audio ${Math.round(c.modalityWeights.acoustic * 100)}% · Visual ${Math.round(c.modalityWeights.visual * 100)}%</strong>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width:${Math.round(c.modalityWeights.acoustic * 100)}%"></div>
        </div>
      </div>
      <div class="fusion-row">
        <div class="fusion-row-head">
          <span>Open-Set Mahalanobis OOD Score (Gate τ=${appState.oodThreshold})</span>
          <strong>${c.effectiveOod.toFixed(2)} / 10.0</strong>
        </div>
        <div class="bar-track">
          <div class="bar-fill ${c.effectiveOod >= appState.oodThreshold ? 'coral' : ''}" style="width:${Math.min(100, c.effectiveOod * 10)}%"></div>
        </div>
      </div>
    `;

    if (posteriorEntries.length > 0) {
      fusionHtml += '<div style="margin-top:10px;font-size:11px;color:#8fb0a1;margin-bottom:6px;">TOP KNOWN-SPECIES POSTERIOR CANDIDATES (NON-FORCED):</div>';
      posteriorEntries.forEach(([spId, prob]) => {
        const spName = taxMap[spId]?.commonName || spId;
        fusionHtml += `
          <div class="fusion-row">
            <div class="fusion-row-head">
              <span>${spName}</span>
              <strong>${(prob * 100).toFixed(1)}%</strong>
            </div>
            <div class="bar-track">
              <div class="bar-fill ${c.decisionState === 'POTENTIALLY_UNFAMILIAR_BIOLOGICAL' ? 'gold' : ''}" style="width:${Math.min(100, prob * 100)}%"></div>
            </div>
          </div>
        `;
      });
    } else {
      fusionHtml += '<p class="panel-sub" style="margin-top:8px;">No biological species hypotheses passed sensor gates.</p>';
    }

    const ecoAnomaly = c.ecologicalPlausibility.isAnomaly;
    fusionHtml += `
      <div class="eco-flag-box ${ecoAnomaly ? 'anomaly' : ''}">
        <strong>Ecological Plausibility (${Math.round(c.ecologicalPlausibility.score * 100)}%):</strong>
        ${c.ecologicalPlausibility.flags.join(' · ')}
      </div>
    `;
    $('fusionBreakdown').innerHTML = fusionHtml;

    // Adaption Labs Reasoning Trace
    $('adaptionEngineTag').textContent = obs.reasoning.engine;
    $('reasoningSteps').innerHTML = obs.reasoning.reasoningSteps
      .map((s) => `<div class="r-step">${s}</div>`)
      .join('');
    $('verdictJsonPre').textContent = JSON.stringify(
      { verdict: obs.reasoning.verdictJson, input_packet: obs.reasoning.promptPacket },
      null,
      2
    );
  }

  function renderClustersView() {
    window.CanopyClusterViz.render($('umapCanvas'), appState.data, appState.selectedClusterId);

    const enrolled = appState.data.enrolledTaxonomy || [];
    const banner = $('enrolledBanner');
    const resetBtn = $('btnResetEnrolled');
    if (enrolled.length > 0) {
      banner.classList.remove('hidden');
      resetBtn.classList.remove('hidden');
      banner.innerHTML = `<strong>Continual Learning Active (${enrolled.length} Newly Enrolled Taxon Prototype${enrolled.length > 1 ? 's' : ''}):</strong> ${enrolled
        .map((e) => `${e.commonName} (from ${e.enrolledFromCluster})`)
        .join(', ')} — automatically reclassified as KNOWN_SPECIES on the UMAP manifold!`;
    } else {
      banner.classList.add('hidden');
      resetBtn.classList.add('hidden');
    }

    const list = $('clusterCardList');
    if (appState.data.clusters.length === 0) {
      list.innerHTML = '<p class="panel-sub">All discovered unknown clusters have been enrolled (or none exceed current &tau;). Click "Reset Enrolled" or load Phase 2 Update to discover new unknown clusters.</p>';
      return;
    }

    list.innerHTML = appState.data.clusters
      .map(
        (cl) => `
      <div class="cluster-card" data-cluster="${cl.clusterId}">
        <div class="cluster-card-head">
          <span class="cluster-id-tag">${cl.clusterId} · SIPS ${cl.avgPriorityScore}</span>
          ${cl.crossModalCorroborated ? '<span class="cross-badge">CROSS-MODAL LINKED</span>' : '<span class="mod-tag">SINGLE-MODALITY</span>'}
        </div>
        <div style="font-weight:700;font-size:13px;margin-bottom:4px;">${cl.label}</div>
        <div class="cluster-meta-grid">
          <div>Members: <strong>${cl.memberCount}</strong></div>
          <div>Sites: <strong>${cl.distinctSites.length}</strong></div>
          <div>Elev: <strong>${cl.avgElevationM}m</strong></div>
          <div>OOD: <strong>${cl.avgMahalanobisOod}</strong></div>
          <div>Diel: <strong>${cl.dielPhases.join('/')}</strong></div>
          <div>Coherence: <strong>${Math.round(cl.biologicalCoherence * 100)}%</strong></div>
        </div>
        <div class="cluster-action">${cl.recommendedAction}</div>
        <div class="cluster-enroll-row">
          <span class="mod-tag">Click card to inspect · Double-click to open</span>
          <button class="btn btn-xs btn-emerald btn-enroll-cluster" data-cluster="${cl.clusterId}" data-label="${cl.label.replace(/"/g, '&quot;')}">
            + Enroll as New Taxon Prototype
          </button>
        </div>
      </div>
    `
      )
      .join('');

    list.querySelectorAll('.cluster-card').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('.btn-enroll-cluster')) return;
        appState.selectedClusterId = el.dataset.cluster;
        const cl = appState.data.clusters.find((c) => c.clusterId === appState.selectedClusterId);
        window.CanopyClusterViz.render($('umapCanvas'), appState.data, appState.selectedClusterId);
        if (cl && cl.memberIds.length) {
          $('umapHoverInfo').textContent = `Highlighted ${cl.clusterId} (${cl.label}) — Members: ${cl.memberIds.join(', ')}. Double-click to inspect in Multimodal Lab.`;
        }
      });
      el.addEventListener('dblclick', (e) => {
        if (e.target.closest('.btn-enroll-cluster')) return;
        const cl = appState.data.clusters.find((c) => c.clusterId === el.dataset.cluster);
        if (cl && cl.memberIds[0]) {
          jumpToObservation(cl.memberIds[0]);
        }
      });
    });

    list.querySelectorAll('.btn-enroll-cluster').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const clusterId = btn.dataset.cluster;
        const defaultName = btn.dataset.label.replace(/^Candidate |^Phase-2 Novelty: /i, '');
        const res = await fetch('/api/enroll-cluster', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clusterId,
            commonName: defaultName,
            scientificName: `Nilgiriensis ${clusterId.toLowerCase()} sp. nov.`,
            includePhase2: appState.phase2,
            oodThreshold: appState.oodThreshold,
          }),
        });
        if (res.ok) {
          await fetchPipelineState();
        }
      });
    });
  }

  function renderBenchmarksView() {
    const b = appState.data.benchmarks;
    const audit = appState.data.preprocessingAudit;
    if (!b) return;

    $('bAcc').textContent = `${b.overallAccuracy}%`;
    $('bF1').textContent = `${b.macroF1}%`;
    $('bAuroc').textContent = b.auroc.toFixed(3);
    $('bViolations').textContent = b.forcedViolations;
    $('bSilhouette').textContent = b.clusterSilhouette.toFixed(3);

    window.CanopyEvalCharts.renderRocCurve($('rocCanvas'), b, appState.oodThreshold);
    window.CanopyEvalCharts.renderAblations($('ablationCanvas'), b);

    // 4x4 Confusion Matrix table
    const shortCols = {
      KNOWN_SPECIES: 'KNOWN',
      POTENTIALLY_UNFAMILIAR_BIOLOGICAL: 'UNFAMILIAR',
      ENVIRONMENTAL_NOISE_ARTEFACT: 'NOISE',
      AMBIGUOUS_LOW_CONFIDENCE: 'AMBIGUOUS',
    };

    let html = `<table class="data-table"><thead><tr><th>Ground Truth \\ Pred</th>`;
    b.statesOrder.forEach((st) => {
      html += `<th style="text-align:center;">${shortCols[st]}</th>`;
    });
    html += `<th>Recall</th><th>F1</th></tr></thead><tbody>`;

    b.statesOrder.forEach((gt) => {
      html += `<tr><td><span class="state-badge st-${gt}">${shortCols[gt]}</span></td>`;
      b.statesOrder.forEach((pred) => {
        const val = b.confusionMatrix[gt][pred] || 0;
        const cls = val === 0 ? 'cm-cell-zero' : gt === pred ? 'cm-cell-diag' : 'cm-cell-err';
        html += `<td class="${cls}">${val}</td>`;
      });
      const pc = b.perClass[gt];
      html += `<td style="font-family:var(--font-mono);">${pc.recall}%</td><td style="font-family:var(--font-mono);color:var(--emerald);">${pc.f1}%</td></tr>`;
    });
    html += `</tbody></table>`;
    $('confusionMatrixWrap').innerHTML = html;

    // Preprocessing Audit stats & log
    if (audit) {
      $('preprocessStats').innerHTML = `
        <div class="stat-box"><span>Duplicates Removed</span><strong>${audit.duplicatesRemoved}</strong></div>
        <div class="stat-box"><span>Labels Canonicalized</span><strong>${audit.inconsistentAnnotationsFixed}</strong></div>
        <div class="stat-box"><span>Missing-Sensor Kept</span><strong>${audit.missingModalityRecordsPreserved}</strong></div>
      `;
      $('preprocessLog').innerHTML = audit.log
        .map((item) => `<div class="r-step"><strong>[${item.type}]</strong> ${item.detail}</div>`)
        .join('');
    }
  }

  function renderEcologyView() {
    window.CanopyEcoCharts.renderNicheMap($('ecoNicheCanvas'), appState.data);
    window.CanopyEcoCharts.renderBreakdown($('ecoBreakdownCanvas'), appState.data);

    const tbody = $('priorityTableBody');
    tbody.innerHTML = appState.data.observations
      .map((obs) => {
        const c = obs.computed;
        const target =
          c.decisionState === 'KNOWN_SPECIES'
            ? c.assignedSpeciesName
            : c.noveltyClusterId
            ? `Cluster ${c.noveltyClusterId}`
            : 'Abstained (null)';
        return `
          <tr data-id="${obs.observationId}">
            <td><span class="sips-chip ${sipsClass(c.scientificPriorityScore)}">${c.scientificPriorityScore}</span></td>
            <td style="font-family:var(--font-mono);">${obs.observationId}</td>
            <td><span class="state-badge st-${c.decisionState}">${shortStateLabel(c.decisionState)}</span></td>
            <td><strong>${target}</strong></td>
            <td>${obs.context.siteName} (${obs.context.elevationM}m)</td>
            <td style="font-family:var(--font-mono);font-size:11px;">${c.modalityStatus.replace('_DEGRADED', '')}</td>
            <td style="font-family:var(--font-mono);">${c.effectiveOod.toFixed(2)}</td>
            <td style="font-family:var(--font-mono);">${Math.round(c.ecologicalPlausibility.score * 100)}%</td>
            <td style="color:var(--text-muted);max-width:300px;">${obs.reasoning.verdictJson.field_scientist_explanation}</td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('tr').forEach((tr) => {
      tr.addEventListener('click', () => jumpToObservation(tr.dataset.id));
    });
  }

  function jumpToObservation(obsId) {
    appState.selectedObsId = obsId;
    appState.activeObsOverride = null;
    resetStressCheckboxes();
    switchTab('workbench');
    renderQueue();
    renderInspector();
  }

  function renderAll() {
    if (!appState.data) return;
    renderKPIs();
    renderQueue();
    renderInspector();
    renderClustersView();
    renderEcologyView();
    renderBenchmarksView();
  }

  function resetStressCheckboxes() {
    $('chkDropAudio').checked = false;
    $('chkDropVisual').checked = false;
    $('chkInjectNoise').checked = false;
    $('chkInjectBlur').checked = false;
  }

  async function applyStressTest() {
    const base = getSelectedBaseObservation();
    if (!base) return;
    const dropAudio = $('chkDropAudio').checked;
    const dropVisual = $('chkDropVisual').checked;
    const injectNoise = $('chkInjectNoise').checked;
    const injectBlur = $('chkInjectBlur').checked;

    if (!dropAudio && !dropVisual && !injectNoise && !injectBlur) {
      appState.activeObsOverride = null;
      renderInspector();
      return;
    }

    const stressed = JSON.parse(JSON.stringify(base));
    if (dropAudio) {
      stressed.acoustic = null;
    } else if (stressed.acoustic && injectNoise) {
      stressed.acoustic.snrDb = Number((stressed.acoustic.snrDb - 14.5).toFixed(1));
      stressed.acoustic.bioSignalProb = Number(Math.max(0.12, stressed.acoustic.bioSignalProb - 0.58).toFixed(2));
    }

    if (dropVisual) {
      stressed.visual = null;
    } else if (stressed.visual && injectBlur) {
      stressed.visual.blurScore = 0.21;
      stressed.visual.occlusionRatio = 0.81;
    }

    const res = await fetch('/api/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        observation: stressed,
        config: { oodThreshold: appState.oodThreshold },
      }),
    });
    appState.activeObsOverride = await res.json();
    renderInspector();
  }

  function switchTab(tabName) {
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });
    if (tabName === 'clusters' && appState.data) renderClustersView();
    if (tabName === 'ecology' && appState.data) renderEcologyView();
    if (tabName === 'benchmarks' && appState.data) renderBenchmarksView();
  }

  $('btnResetEnrolled').addEventListener('click', async () => {
    await fetch('/api/reset-enrolled', { method: 'POST' });
    await fetchPipelineState();
  });

  // === EVENT WIRING ===
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $('stateFilters').querySelectorAll('.pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      $('stateFilters').querySelectorAll('.pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      appState.filterState = pill.dataset.filter;
      renderQueue();
    });
  });

  $('oodSlider').addEventListener('input', (e) => {
    appState.oodThreshold = parseFloat(e.target.value);
    $('oodValue').textContent = appState.oodThreshold.toFixed(1);
    fetchPipelineState();
  });

  $('btnPhase2').addEventListener('click', () => {
    appState.phase2 = !appState.phase2;
    const btn = $('btnPhase2');
    btn.classList.toggle('active-phase', appState.phase2);
    btn.innerHTML = appState.phase2
      ? '<span class="dot-pulse"></span> Phase 2 Active (+4 Shift Records)'
      : '<span class="dot-pulse"></span> Load Phase 2 Update';
    fetchPipelineState();
  });

  ['chkDropAudio', 'chkDropVisual', 'chkInjectNoise', 'chkInjectBlur'].forEach((id) => {
    $(id).addEventListener('change', applyStressTest);
  });

  $('btnResetStress').addEventListener('click', () => {
    resetStressCheckboxes();
    appState.activeObsOverride = null;
    renderInspector();
  });

  ['chkAudioSaliency', 'chkVisualBbox', 'chkVisualSaliency'].forEach((id) => {
    $(id).addEventListener('change', renderInspector);
  });

  $('btnPlayAudio').addEventListener('click', () => {
    const obs = getActiveObservation();
    if (obs && obs.acoustic) {
      window.CanopySpectrogram.playSignal(obs.acoustic);
    }
  });

  // UMAP hover & click interaction
  const umapCanvas = $('umapCanvas');
  umapCanvas.addEventListener('mousemove', (e) => {
    const pt = window.CanopyClusterViz.findPointAt(umapCanvas, e.clientX, e.clientY);
    if (pt) {
      umapCanvas.style.cursor = 'pointer';
      $('umapHoverInfo').textContent = `${pt.observationId}: "${pt.title}" | State=${pt.computed.decisionState} | OOD=${pt.computed.effectiveOod} | SIPS=${pt.computed.scientificPriorityScore} (Click to inspect)`;
    } else {
      umapCanvas.style.cursor = 'default';
    }
  });
  umapCanvas.addEventListener('click', (e) => {
    const pt = window.CanopyClusterViz.findPointAt(umapCanvas, e.clientX, e.clientY);
    if (pt) jumpToObservation(pt.observationId);
  });

  // Custom File Upload Drawer
  $('btnOpenUpload').addEventListener('click', () => $('uploadDrawer').classList.toggle('hidden'));
  $('btnCloseUpload').addEventListener('click', () => $('uploadDrawer').classList.add('hidden'));

  $('btnRunUploadInference').addEventListener('click', async () => {
    const audioFile = $('uploadAudioInput').files[0];
    const imageFile = $('uploadImageInput').files[0];
    if (!audioFile && !imageFile) {
      alert('Please select at least one audio (.wav/.mp3) or camera-trap image (.jpg/.png) file.');
      return;
    }

    const acoustic = audioFile ? await window.CanopySpectrogram.analyzeUploadedAudio(audioFile) : null;
    const visual = imageFile ? await window.CanopyVisual.analyzeUploadedImage(imageFile) : null;
    const elev = parseInt($('uploadElev').value || '2250', 10);
    const diel = $('uploadDiel').value || 'night';

    // Strip non-serializable media objects before POST, re-attach after server evaluates
    const audioPayload = acoustic ? { ...acoustic, realSpectrogram: undefined, audioBuffer: undefined } : null;
    const visualPayload = visual ? { ...visual, uploadedImgElement: undefined } : null;

    const customObs = {
      observationId: `OBS-LIVE-${Math.floor(100 + Math.random() * 899)}`,
      phase: appState.phase2 ? 2 : 1,
      title: `Live Uploaded Observation (${[audioFile?.name, imageFile?.name].filter(Boolean).join(' + ')})`,
      timestampUtc: new Date().toISOString(),
      context: {
        siteId: 'SITE-LIVE-FIELD',
        siteName: 'Live Field Upload',
        lat: 11.40,
        lon: 76.70,
        elevationM: elev,
        habitatType: elev >= 1900 ? 'shola_montane' : 'evergreen_canopy',
        dielPhase: diel,
        weather: 'field_live',
        tempC: 13.5,
      },
      acoustic: audioPayload,
      visual: visualPayload,
      umapCoords: [4.5, 3.2],
    };

    const res = await fetch('/api/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        observation: customObs,
        config: { oodThreshold: appState.oodThreshold },
      }),
    });
    const evaluated = await res.json();
    // Re-attach local canvas buffers for rendering!
    if (evaluated.acoustic && acoustic) {
      evaluated.acoustic.realSpectrogram = acoustic.realSpectrogram;
      evaluated.acoustic.audioBuffer = acoustic.audioBuffer;
    }
    if (evaluated.visual && visual) {
      evaluated.visual.uploadedImgElement = visual.uploadedImgElement;
    }

    appState.activeObsOverride = evaluated;
    $('uploadDrawer').classList.add('hidden');
    renderInspector();
  });

  // Boot!
  fetchPipelineState();
})();
