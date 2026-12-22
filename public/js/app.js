/**
 * CanopyOSR — Airy Visual-First Interactive Controller
 */

(() => {
  const appState = {
    data: null,
    occData: null,
    budget: 30,
    selectedObsId: null,
    activeObsOverride: null,
    filterState: 'ALL',
    searchQuery: '',
    oodThreshold: 5.6,
    phase2: true, // Always include full unified observation dataset natively
    selectedClusterId: null,
    toggles: {
      audioSaliency: true,
      visualBbox: true,
      visualSaliency: false,
    },
    chaos: {
      dropAudio: false,
      dropVisual: false,
      injectNoise: false,
      injectBlur: false,
    },
  };

  const $ = (id) => document.getElementById(id);

  function showToast(msg, variant = '') {
    const stack = $('toastStack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast ${variant}`;
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2800);
  }

  function shortStateLabel(state) {
    switch (state) {
      case 'KNOWN_SPECIES': return 'KNOWN';
      case 'POTENTIALLY_UNFAMILIAR_BIOLOGICAL': return 'UNFAMILIAR BIO';
      case 'ENVIRONMENTAL_NOISE_ARTEFACT': return 'NOISE';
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
    const [res, occRes] = await Promise.all([
      fetch(`/api/state?oodThreshold=${appState.oodThreshold}&phase2=${appState.phase2}`),
      fetch(`/api/occupancy?budget=${appState.budget}&minPerRegion=2`),
    ]);
    appState.data = await res.json();
    appState.occData = await occRes.json();
    $('btnExportJsonl').href = `/api/export/jsonl?phase2=${appState.phase2}`;

    const exists = appState.data.observations.some((o) => o.observationId === appState.selectedObsId);
    if (!exists && appState.data.observations.length > 0) {
      appState.selectedObsId = appState.data.observations[0].observationId;
    }
    appState.activeObsOverride = null;
    resetChaosState();
    renderAll();
  }

  async function fetchOccupancyOnly() {
    const res = await fetch(`/api/occupancy?budget=${appState.budget}&minPerRegion=2`);
    appState.occData = await res.json();
    $('btnDlOptSites').href = `/api/export/optimal-sites-csv?budget=${appState.budget}`;
    renderOccupancyView();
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

  function getFilteredObservations() {
    if (!appState.data) return [];
    const q = (appState.searchQuery || '').trim().toLowerCase();
    return appState.data.observations.filter((o) => {
      const stateOk = appState.filterState === 'ALL' || o.computed.decisionState === appState.filterState;
      if (!stateOk) return false;
      if (!q) return true;
      return [
        o.observationId,
        o.title,
        o.context.siteName,
        String(o.context.elevationM),
        o.computed.assignedSpeciesName || '',
        o.computed.noveltyClusterId || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }

  function renderRibbon() {
    const c = appState.data.counts;
    $('kpiTotal').textContent = c.total;
    $('kpiKnown').textContent = c.known;
    $('kpiUnfamiliar').textContent = c.unfamiliar;
    $('kpiNoise').textContent = c.noise;
    $('kpiAmbiguous').textContent = c.ambiguous;
    $('kpiClusters').textContent = c.noveltyClusters;
  }

  function renderQueue() {
    const list = $('observationList');
    const obsList = getFilteredObservations();

    if (obsList.length === 0) {
      list.innerHTML = '<div style="padding:18px 8px;text-align:center;color:var(--dim);font-size:12px;">No matching observations</div>';
      return;
    }

    list.innerHTML = obsList
      .map((obs) => {
        const c = obs.computed;
        const selected = obs.observationId === appState.selectedObsId ? 'selected' : '';
        const p2 = obs.phase === 2 ? ' · P2' : '';
        return `
          <div class="obs-item ${selected}" data-id="${obs.observationId}" data-state="${c.decisionState}">
            <div class="obs-item-top">
              <span class="obs-id">${obs.observationId}${p2}</span>
              <span class="sips-chip ${sipsClass(c.scientificPriorityScore)}">${c.scientificPriorityScore}</span>
            </div>
            <div class="obs-item-title">${obs.title}</div>
          </div>
        `;
      })
      .join('');

    list.querySelectorAll('.obs-item').forEach((el) => {
      el.addEventListener('click', () => {
        appState.selectedObsId = el.dataset.id;
        appState.activeObsOverride = null;
        resetChaosState();
        renderQueue();
        renderInspector();
      });
    });
  }

  function renderInspector() {
    const obs = getActiveObservation();
    if (!obs) return;
    const c = obs.computed;

    $('obsMetaLine').textContent = `${obs.context.siteName} · ${obs.context.elevationM}m · ${obs.context.dielPhase}`;
    $('obsTitle').textContent = obs.title;
    $('obsSips').textContent = c.scientificPriorityScore;

    const ring = $('sipsRingFg');
    if (ring) {
      const circ = 2 * Math.PI * 24;
      ring.style.strokeDashoffset = (circ * (1 - c.scientificPriorityScore / 100)).toFixed(1);
      const col = c.scientificPriorityScore >= 70 ? '#fb7185' : c.scientificPriorityScore >= 40 ? '#facc15' : '#34d399';
      ring.style.stroke = col;
      $('obsSips').style.color = col;
    }

    const badge = $('obsStateBadge');
    badge.className = `state-badge st-${c.decisionState}`;
    badge.textContent = shortStateLabel(c.decisionState);

    if (c.decisionState === 'KNOWN_SPECIES') {
      $('obsSpeciesText').textContent = `${c.assignedSpeciesName} (${c.assignedScientificName})`;
      $('obsSpeciesText').style.color = '#34d399';
    } else if (c.decisionState === 'POTENTIALLY_UNFAMILIAR_BIOLOGICAL') {
      $('obsSpeciesText').textContent = `Abstained (null) → Cluster ${c.noveltyClusterId || 'NOVEL'}`;
      $('obsSpeciesText').style.color = '#fb7185';
    } else if (c.decisionState === 'ENVIRONMENTAL_NOISE_ARTEFACT') {
      $('obsSpeciesText').textContent = 'Filtered Abiotic Interference (null)';
      $('obsSpeciesText').style.color = '#94a3b8';
    } else {
      $('obsSpeciesText').textContent = 'Uncertain / Modality Conflict (null)';
      $('obsSpeciesText').style.color = '#facc15';
    }

    $('mConf').textContent = `${Math.round(c.calibratedConfidence * 100)}%`;
    $('mOod').textContent = c.effectiveOod.toFixed(2);
    $('mConflict').textContent = c.conflictK.toFixed(2);
    $('mEco').textContent = `${Math.round(c.ecologicalPlausibility.score * 100)}%`;

    // Render canvases
    window.CanopySpectrogram.renderSpectrogram($('spectrogramCanvas'), obs.acoustic, {
      showSaliency: appState.toggles.audioSaliency,
      stressNoise: appState.chaos.injectNoise,
    });

    window.CanopyVisual.renderCameraFrame($('cameraCanvas'), obs.visual, obs.context, {
      showBbox: appState.toggles.visualBbox,
      showSaliency: appState.toggles.visualSaliency,
      stressBlur: appState.chaos.injectBlur,
    });

    // Crisp compact footer pills
    $('audioStats').innerHTML =
      obs.acoustic && !obs.acoustic.missing
        ? `
          <div class="vp-pill"><span>SNR</span><strong>${obs.acoustic.snrDb} dB</strong></div>
          <div class="vp-pill"><span>Bio Gate</span><strong>${Math.round(obs.acoustic.bioSignalProb * 100)}%</strong></div>
          <div class="vp-pill"><span>Sources</span><strong>${obs.acoustic.overlappingSourcesCount}</strong></div>
        `
        : `<div class="vp-pill"><span>Status</span><strong style="color:#facc15">OFFLINE (Marginalized)</strong></div>`;

    $('visualStats').innerHTML =
      obs.visual && !obs.visual.missing
        ? `
          <div class="vp-pill"><span>Sharpness</span><strong>${Math.round(obs.visual.blurScore * 100)}%</strong></div>
          <div class="vp-pill"><span>Occlusion</span><strong>${Math.round(obs.visual.occlusionRatio * 100)}%</strong></div>
          <div class="vp-pill"><span>Animals</span><strong>${obs.visual.animalDetectionsCount}</strong></div>
        `
        : `<div class="vp-pill"><span>Status</span><strong style="color:#facc15">OFFLINE (Marginalized)</strong></div>`;

    // Visual Fusion Balance Bars
    const taxMap = Object.fromEntries(appState.data.taxonomy.map((t) => [t.id, t]));
    const posteriorEntries = Object.entries(c.fusedPosterior || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    let fusionHtml = `
      <div class="fusion-row">
        <div class="fusion-row-head">
          <span>Audio vs Camera Weight</span>
          <strong>${Math.round(c.modalityWeights.acoustic * 100)}% / ${Math.round(c.modalityWeights.visual * 100)}%</strong>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width:${Math.round(c.modalityWeights.acoustic * 100)}%"></div>
        </div>
      </div>
      <div class="fusion-row">
        <div class="fusion-row-head">
          <span>Mahalanobis OOD (Gate &tau;=${appState.oodThreshold})</span>
          <strong>${c.effectiveOod.toFixed(2)}</strong>
        </div>
        <div class="bar-track">
          <div class="bar-fill ${c.effectiveOod >= appState.oodThreshold ? 'coral' : ''}" style="width:${Math.min(100, c.effectiveOod * 10)}%"></div>
        </div>
      </div>
    `;

    posteriorEntries.forEach(([spId, prob]) => {
      const spName = taxMap[spId]?.commonName || spId;
      fusionHtml += `
        <div class="fusion-row">
          <div class="fusion-row-head">
            <span>${spName}</span>
            <strong>${(prob * 100).toFixed(0)}%</strong>
          </div>
          <div class="bar-track">
            <div class="bar-fill ${c.decisionState === 'POTENTIALLY_UNFAMILIAR_BIOLOGICAL' ? 'gold' : ''}" style="width:${Math.min(100, prob * 100)}%"></div>
          </div>
        </div>
      `;
    });
    $('fusionBreakdown').innerHTML = fusionHtml;

    // 1-line Field Action Callout
    const callout = $('fieldActionCallout');
    callout.textContent = obs.reasoning.verdictJson.field_scientist_explanation;
    callout.className = `action-callout ${c.ecologicalPlausibility.isAnomaly || c.conflictK >= 0.62 ? 'warn' : ''}`;

    // Collapsible trace + JSON
    $('reasoningSteps').innerHTML = obs.reasoning.reasoningSteps.map((s) => `<div class="r-step">${s}</div>`).join('');
    $('verdictJsonPre').textContent = JSON.stringify(obs.reasoning.verdictJson, null, 2);
  }

  function renderClustersView() {
    window.CanopyClusterViz.render($('umapCanvas'), appState.data, appState.selectedClusterId);

    const enrolled = appState.data.enrolledTaxonomy || [];
    const banner = $('enrolledBanner');
    const resetBtn = $('btnResetEnrolled');
    if (enrolled.length > 0) {
      banner.classList.remove('hidden');
      resetBtn.classList.remove('hidden');
      banner.innerHTML = `<strong>★ Enrolled (${enrolled.length}):</strong> ${enrolled.map((e) => e.commonName).join(', ')}`;
    } else {
      banner.classList.add('hidden');
      resetBtn.classList.add('hidden');
    }

    const list = $('clusterCardList');
    if (appState.data.clusters.length === 0) {
      list.innerHTML = '<div style="color:var(--dim);font-size:12px;padding:12px 0;">All unknown clusters enrolled! Click "Phase 2 Shift" or "Reset Enrolled".</div>';
      return;
    }

    list.innerHTML = appState.data.clusters
      .map(
        (cl) => `
      <div class="cluster-card" data-cluster="${cl.clusterId}">
        <div class="cluster-card-head">
          <span class="cluster-id-tag">${cl.clusterId} · SIPS ${cl.avgPriorityScore}</span>
          ${cl.crossModalCorroborated ? '<span class="cross-badge">AUDIO + CAM</span>' : '<span class="mini-tag">SINGLE</span>'}
        </div>
        <div style="font-weight:700;font-size:13px;">${cl.label}</div>
        <div class="cluster-chips">
          <span class="mini-tag">${cl.memberCount} obs</span>
          <span class="mini-tag">${cl.distinctSites.length} sites</span>
          <span class="mini-tag">${cl.avgElevationM}m</span>
          <span class="mini-tag">OOD ${cl.avgMahalanobisOod}</span>
        </div>
        <button class="btn btn-emerald btn-xs btn-full btn-enroll-cluster" data-cluster="${cl.clusterId}" data-label="${cl.label.replace(/"/g, '&quot;')}">
          ✦ Enroll as New Known Species
        </button>
      </div>
    `
      )
      .join('');

    list.querySelectorAll('.cluster-card').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('.btn-enroll-cluster')) return;
        appState.selectedClusterId = el.dataset.cluster;
        window.CanopyClusterViz.render($('umapCanvas'), appState.data, appState.selectedClusterId);
      });
      el.addEventListener('dblclick', (e) => {
        if (e.target.closest('.btn-enroll-cluster')) return;
        const cl = appState.data.clusters.find((c) => c.clusterId === el.dataset.cluster);
        if (cl?.memberIds[0]) jumpToObservation(cl.memberIds[0]);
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
          showToast(`Enrolled "${defaultName}" into live Known Species Prototypes!`, 'toast-sky');
          await fetchPipelineState();
        }
      });
    });
  }

  function renderOccupancyView() {
    const occ = appState.occData;
    if (!occ) return;

    // 1. 3 Regional Visual Cards (Naive vs Bias-Corrected)
    const grid = $('regionCardsGrid');
    grid.innerHTML = occ.regions
      .map((r) => {
        const cls =
          r.diagnosis === 'GENUINE_ECOLOGICAL_LOSS'
            ? 'diag-loss'
            : r.diagnosis === 'ILLUSORY_INCREASE_F2_BIAS'
            ? 'diag-f2'
            : 'diag-cov';
        const dTrue = `${r.deltaTrue >= 0 ? '+' : ''}${(r.deltaTrue * 100).toFixed(1)}%`;
        const dNaive = `${r.deltaNaive >= 0 ? '+' : ''}${(r.deltaNaive * 100).toFixed(1)}%`;
        return `
          <div class="region-card">
            <div class="region-card-head">
              <span class="region-name">${r.region}</span>
              <span class="diag-pill ${cls}">${r.badge}</span>
            </div>
            <div class="umap-box">
              <canvas id="regCanvas-${r.region}" width="360" height="155"></canvas>
            </div>
            <div class="region-stat-strip">
              <div class="vp-pill"><span>True Δ</span><strong>${dTrue}</strong></div>
              <div class="vp-pill"><span>Naive Δ</span><strong style="color:#94a3b8">${dNaive}</strong></div>
              <div class="vp-pill"><span>F2 / Out</span><strong>${Math.round(r.waves[3].f2Pct)}% / ${Math.round(r.waves[3].outagePct)}%</strong></div>
            </div>
          </div>
        `;
      })
      .join('');

    occ.regions.forEach((r) => {
      const c = document.getElementById(`regCanvas-${r.region}`);
      if (c) window.CanopyOccupancyViz.renderRegionTrend(c, r);
    });

    // 2. Species Divergence Butterfly Chart
    window.CanopyOccupancyViz.renderSpeciesDivergence($('speciesDivCanvas'), occ.species);

    // 3. Constrained 30-Unit Optimizer
    const opt = occ.optimizer;
    $('quotaStrip').innerHTML = `
      <span class="quota-pill ok">Budget ${opt.totalCost}/${opt.budget}</span>
      <span class="quota-pill ok">NORTH ${opt.regionCounts.NORTH} (≥2 ✓)</span>
      <span class="quota-pill ok">CENTRAL ${opt.regionCounts.CENTRAL} (≥2 ✓)</span>
      <span class="quota-pill ok">SOUTH ${opt.regionCounts.SOUTH} (≥2 ✓)</span>
      <span class="quota-pill">Value ${opt.totalValue}</span>
    `;
    $('optPortfolioTitle').textContent = `Optimal BLIND Verification Portfolio (${opt.selectedSites.length} Sites · ${opt.totalCost}/${opt.budget} Units)`;

    window.CanopyOccupancyViz.renderOptimizerScatter($('optimizerCanvas'), opt);

    $('selectedSitesChips').innerHTML = opt.selectedSites
      .map(
        (s) => `
      <div class="site-pick-card reg-${s.region}">
        <div class="site-pick-top">
          <span>${s.siteId}</span>
          <span style="color:var(--emerald)">Cost ${s.auditCost}</span>
        </div>
        <div class="site-pick-sub">${s.region} · Val ${s.verificationValue} · ${s.elevationM}m</div>
        <div class="site-pick-sub">Info ${s.infoGain} · Loss ${s.lossRisk}</div>
      </div>
    `
      )
      .join('');
  }

  function renderBenchmarksView() {
    const b = appState.data.benchmarks;
    const audit = appState.data.preprocessingAudit;
    const occ = appState.occData;
    if (!b) return;

    if (occ) {
      $('occAuroc').textContent = occ.cvMetrics.auroc.toFixed(3);
      $('occAcc').textContent = `${occ.cvMetrics.accuracy}%`;
      $('occBrier').textContent = `-${occ.cvMetrics.brierReductionPct}%`;
      const a = occ.audit;
      $('occAuditPills').innerHTML = `
        <div class="vp-pill"><span>Dups Cut</span><strong>${a.detectorDuplicatesRemoved + a.surveyDuplicatesRemoved + a.habitatDuplicatesRemoved}</strong></div>
        <div class="vp-pill"><span>Outages Isolated</span><strong>${a.zeroActiveOutagesIsolated}</strong></div>
        <div class="vp-pill"><span>% / Bool Fixed</span><strong>${a.percentScoresNormalized + a.boolStringsNormalized}</strong></div>
        <div class="vp-pill"><span>F2 vs F1 FPR</span><strong>${occ.firmwareStats.F2.fpr}% / ${occ.firmwareStats.F1.fpr}%</strong></div>
      `;
    }

    $('bAuroc').textContent = b.auroc.toFixed(3);
    $('bViolations').textContent = b.forcedViolations;

    window.CanopyEvalCharts.renderRocCurve($('rocCanvas'), b, appState.oodThreshold);
    window.CanopyEvalCharts.renderAblations($('ablationCanvas'), b);

    const shortCols = {
      KNOWN_SPECIES: 'KNOWN',
      POTENTIALLY_UNFAMILIAR_BIOLOGICAL: 'UNFAMILIAR',
      ENVIRONMENTAL_NOISE_ARTEFACT: 'NOISE',
      AMBIGUOUS_LOW_CONFIDENCE: 'AMBIGUOUS',
    };

    let html = `<table class="data-table"><thead><tr><th>Actual \\ Pred</th>`;
    b.statesOrder.forEach((st) => (html += `<th style="text-align:center;">${shortCols[st]}</th>`));
    html += `<th>F1</th></tr></thead><tbody>`;
    b.statesOrder.forEach((gt) => {
      html += `<tr><td><span class="state-badge st-${gt}">${shortCols[gt]}</span></td>`;
      b.statesOrder.forEach((pred) => {
        const val = b.confusionMatrix[gt][pred] || 0;
        const cls = val === 0 ? 'cm-cell-zero' : gt === pred ? 'cm-cell-diag' : 'cm-cell-err';
        html += `<td class="${cls}">${val}</td>`;
      });
      html += `<td style="font-family:var(--mono);color:var(--emerald);">${b.perClass[gt].f1}%</td></tr>`;
    });
    html += `</tbody></table>`;
    $('confusionMatrixWrap').innerHTML = html;

    if (audit) {
      $('preprocessStats').innerHTML = `
        <div class="vp-pill"><span>OSR Acc</span><strong>${b.overallAccuracy}%</strong></div>
        <div class="vp-pill"><span>Silhouette</span><strong>${b.clusterSilhouette}</strong></div>
        <div class="vp-pill"><span>Null-Sensor Safe</span><strong>${audit.missingModalityRecordsPreserved}</strong></div>
      `;
    }
  }

  function jumpToObservation(obsId) {
    appState.selectedObsId = obsId;
    appState.activeObsOverride = null;
    resetChaosState();
    switchTab('workbench');
    renderQueue();
    renderInspector();
  }

  function renderAll() {
    if (!appState.data) return;
    renderRibbon();
    renderQueue();
    renderInspector();
    renderClustersView();
    renderOccupancyView();
    renderBenchmarksView();
  }

  function syncChaosButtons() {
    $('btnChaosAudio').classList.toggle('active', appState.chaos.dropAudio);
    $('btnChaosVisual').classList.toggle('active', appState.chaos.dropVisual);
    $('btnChaosNoise').classList.toggle('active', appState.chaos.injectNoise);
    $('btnChaosBlur').classList.toggle('active', appState.chaos.injectBlur);
  }

  function resetChaosState() {
    appState.chaos = { dropAudio: false, dropVisual: false, injectNoise: false, injectBlur: false };
    syncChaosButtons();
  }

  async function applyStressTest() {
    syncChaosButtons();
    const base = getSelectedBaseObservation();
    if (!base) return;
    const { dropAudio, dropVisual, injectNoise, injectBlur } = appState.chaos;

    if (!dropAudio && !dropVisual && !injectNoise && !injectBlur) {
      appState.activeObsOverride = null;
      renderInspector();
      return;
    }

    const stressed = JSON.parse(JSON.stringify(base));
    if (dropAudio) stressed.acoustic = null;
    else if (stressed.acoustic && injectNoise) {
      stressed.acoustic.snrDb = Number((stressed.acoustic.snrDb - 14.5).toFixed(1));
      stressed.acoustic.bioSignalProb = Number(Math.max(0.12, stressed.acoustic.bioSignalProb - 0.58).toFixed(2));
    }

    if (dropVisual) stressed.visual = null;
    else if (stressed.visual && injectBlur) {
      stressed.visual.blurScore = 0.21;
      stressed.visual.occlusionRatio = 0.81;
    }

    const res = await fetch('/api/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ observation: stressed, config: { oodThreshold: appState.oodThreshold } }),
    });
    appState.activeObsOverride = await res.json();
    renderInspector();
  }

  function switchTab(tabName) {
    document.querySelectorAll('.nav-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
    if (tabName === 'clusters' && appState.data) renderClustersView();
    if (tabName === 'occupancy' && appState.occData) renderOccupancyView();
    if (tabName === 'benchmarks' && appState.data) renderBenchmarksView();
  }

  // === EVENTS ===
  document.querySelectorAll('.nav-tab').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
  $('btnJumpClusters').addEventListener('click', () => switchTab('clusters'));

  $('stateFilters').querySelectorAll('.metric-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      $('stateFilters').querySelectorAll('.metric-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      appState.filterState = chip.dataset.filter;
      switchTab('workbench');
      renderQueue();
    });
  });

  $('oodSlider').addEventListener('input', (e) => {
    appState.oodThreshold = parseFloat(e.target.value);
    $('oodValue').textContent = appState.oodThreshold.toFixed(1);
    fetchPipelineState();
  });

  // Interactive Verification Budget Slider (live DP re-solve!)
  $('budgetSlider').addEventListener('input', (e) => {
    appState.budget = parseInt(e.target.value, 10);
    $('budgetVal').textContent = appState.budget;
    fetchOccupancyOnly();
  });

  // Floating tooltip on Optimizer Frontier Scatterplot
  const optCanvas = $('optimizerCanvas');
  const optTip = $('optTooltip');
  optCanvas.addEventListener('mousemove', (e) => {
    const site = window.CanopyOccupancyViz.findSiteAt(optCanvas, e.clientX, e.clientY);
    if (site) {
      optCanvas.style.cursor = 'pointer';
      const rect = optCanvas.getBoundingClientRect();
      optTip.classList.remove('hidden');
      optTip.style.left = `${Math.min(rect.width - 230, e.clientX - rect.left + 12)}px`;
      optTip.style.top = `${Math.max(8, e.clientY - rect.top - 12)}px`;
      optTip.innerHTML = `<strong>${site.siteId} (${site.region})</strong> ${site.selected ? '✓ SELECTED' : ''}<br/><span style="color:var(--muted);font-family:var(--mono);font-size:10.5px;">Cost ${site.auditCost} · Val ${site.verificationValue} · Canopy Δ ${(site.canopyDrop * 100).toFixed(1)}%</span>`;
    } else {
      optCanvas.style.cursor = 'default';
      optTip.classList.add('hidden');
    }
  });
  optCanvas.addEventListener('mouseleave', () => optTip.classList.add('hidden'));

  // Chaos Dock tactile toggles
  $('btnChaosAudio').addEventListener('click', () => { appState.chaos.dropAudio = !appState.chaos.dropAudio; applyStressTest(); });
  $('btnChaosVisual').addEventListener('click', () => { appState.chaos.dropVisual = !appState.chaos.dropVisual; applyStressTest(); });
  $('btnChaosNoise').addEventListener('click', () => { appState.chaos.injectNoise = !appState.chaos.injectNoise; applyStressTest(); });
  $('btnChaosBlur').addEventListener('click', () => { appState.chaos.injectBlur = !appState.chaos.injectBlur; applyStressTest(); });
  $('btnResetStress').addEventListener('click', () => { resetChaosState(); appState.activeObsOverride = null; renderInspector(); });

  // Viewport Overlay toggles
  $('btnToggleAudioSal').addEventListener('click', (e) => {
    appState.toggles.audioSaliency = !appState.toggles.audioSaliency;
    e.target.classList.toggle('active', appState.toggles.audioSaliency);
    renderInspector();
  });
  $('btnToggleBbox').addEventListener('click', (e) => {
    appState.toggles.visualBbox = !appState.toggles.visualBbox;
    e.target.classList.toggle('active', appState.toggles.visualBbox);
    renderInspector();
  });
  $('btnToggleCamSal').addEventListener('click', (e) => {
    appState.toggles.visualSaliency = !appState.toggles.visualSaliency;
    e.target.classList.toggle('active', appState.toggles.visualSaliency);
    renderInspector();
  });

  // Play Audio + Click Spectrogram + Interactive Frequency Hover Crosshair!
  const specCanvas = $('spectrogramCanvas');
  const triggerPlay = () => {
    const obs = getActiveObservation();
    if (obs?.acoustic && !obs.acoustic.missing) {
      window.CanopySpectrogram.playSignal(obs.acoustic, specCanvas);
    }
  };
  $('btnPlayAudio').addEventListener('click', triggerPlay);
  specCanvas.addEventListener('click', triggerPlay);
  specCanvas.addEventListener('mousemove', (e) => {
    const rect = specCanvas.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(1, (e.clientX - rect.left - rect.width * 0.08) / (rect.width * 0.9)));
    const yPct = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top - rect.height * 0.06) / (rect.height * 0.82)));
    const badge = $('specHoverBadge');
    badge.classList.remove('hidden');
    badge.textContent = `${(xPct * 4.0).toFixed(2)}s · ${(yPct * 8.0).toFixed(1)} kHz`;
  });
  specCanvas.addEventListener('mouseleave', () => $('specHoverBadge').classList.add('hidden'));

  // Quick presets & search
  $('queueSearch').addEventListener('input', (e) => { appState.searchQuery = e.target.value; renderQueue(); });
  document.querySelectorAll('.preset-dot-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.filterState = 'ALL';
      appState.searchQuery = '';
      $('queueSearch').value = '';
      $('stateFilters').querySelectorAll('.metric-chip').forEach((c) => c.classList.toggle('active', c.dataset.filter === 'ALL'));
      jumpToObservation(btn.dataset.jump);
    });
  });

  // Floating UMAP Tooltip + Click
  const umapCanvas = $('umapCanvas');
  const umapTip = $('umapTooltip');
  umapCanvas.addEventListener('mousemove', (e) => {
    const pt = window.CanopyClusterViz.findPointAt(umapCanvas, e.clientX, e.clientY);
    if (pt) {
      umapCanvas.style.cursor = 'pointer';
      const rect = umapCanvas.getBoundingClientRect();
      umapTip.classList.remove('hidden');
      umapTip.style.left = `${Math.min(rect.width - 240, e.clientX - rect.left + 14)}px`;
      umapTip.style.top = `${Math.max(10, e.clientY - rect.top - 12)}px`;
      umapTip.innerHTML = `<strong>${pt.title}</strong><br/><span style="color:var(--muted);font-family:var(--mono);font-size:10.5px;">${shortStateLabel(pt.computed.decisionState)} · OOD ${pt.computed.effectiveOod} · SIPS ${pt.computed.scientificPriorityScore}</span>`;
    } else {
      umapCanvas.style.cursor = 'default';
      umapTip.classList.add('hidden');
    }
  });
  umapCanvas.addEventListener('mouseleave', () => umapTip.classList.add('hidden'));
  umapCanvas.addEventListener('click', (e) => {
    const pt = window.CanopyClusterViz.findPointAt(umapCanvas, e.clientX, e.clientY);
    if (pt) jumpToObservation(pt.observationId);
  });

  // Enrolled Reset & Copy JSON
  $('btnResetEnrolled').addEventListener('click', async () => {
    await fetch('/api/reset-enrolled', { method: 'POST' });
    showToast('Enrolled species prototypes reset.', 'toast-gold');
    await fetchPipelineState();
  });

  $('btnCopyJson').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('verdictJsonPre').textContent);
      showToast('Copied JSON verdict!');
    } catch {
      showToast('Copy JSON directly from the block.', 'toast-gold');
    }
  });

  // Upload Modal
  $('btnOpenUpload').addEventListener('click', () => $('uploadModal').classList.remove('hidden'));
  $('btnCloseUpload').addEventListener('click', () => $('uploadModal').classList.add('hidden'));
  $('uploadModal').addEventListener('click', (e) => {
    if (e.target === $('uploadModal')) $('uploadModal').classList.add('hidden');
  });

  $('btnRunUploadInference').addEventListener('click', async () => {
    const audioFile = $('uploadAudioInput').files[0];
    const imageFile = $('uploadImageInput').files[0];
    if (!audioFile && !imageFile) {
      showToast('Select an audio file or camera photo first.', 'toast-gold');
      return;
    }

    const acoustic = audioFile ? await window.CanopySpectrogram.analyzeUploadedAudio(audioFile) : null;
    const visual = imageFile ? await window.CanopyVisual.analyzeUploadedImage(imageFile) : null;
    const elev = parseInt($('uploadElev').value || '2250', 10);
    const diel = $('uploadDiel').value || 'night';

    const customObs = {
      observationId: `OBS-LIVE-${Math.floor(100 + Math.random() * 899)}`,
      phase: appState.phase2 ? 2 : 1,
      title: `Live Upload (${[audioFile?.name, imageFile?.name].filter(Boolean).join(' + ')})`,
      timestampUtc: new Date().toISOString(),
      context: {
        siteId: 'SITE-LIVE',
        siteName: 'Field Upload',
        lat: 11.4,
        lon: 76.7,
        elevationM: elev,
        habitatType: elev >= 1900 ? 'shola_montane' : 'evergreen_canopy',
        dielPhase: diel,
        weather: 'field_live',
        tempC: 13.5,
      },
      acoustic: acoustic ? { ...acoustic, realSpectrogram: undefined, audioBuffer: undefined } : null,
      visual: visual ? { ...visual, uploadedImgElement: undefined } : null,
      umapCoords: [4.5, 3.2],
    };

    const res = await fetch('/api/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ observation: customObs, config: { oodThreshold: appState.oodThreshold } }),
    });
    const evaluated = await res.json();
    if (evaluated.acoustic && acoustic) {
      evaluated.acoustic.realSpectrogram = acoustic.realSpectrogram;
      evaluated.acoustic.audioBuffer = acoustic.audioBuffer;
    }
    if (evaluated.visual && visual) evaluated.visual.uploadedImgElement = visual.uploadedImgElement;

    appState.activeObsOverride = evaluated;
    $('uploadModal').classList.add('hidden');
    switchTab('workbench');
    showToast(`Analyzed: ${shortStateLabel(evaluated.computed.decisionState)} (SIPS ${evaluated.computed.scientificPriorityScore})`, 'toast-sky');
    renderInspector();
  });

  // Keyboard ↑/↓ navigation
  document.addEventListener('keydown', (e) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const list = getFilteredObservations();
    if (!list.length) return;
    const idx = list.findIndex((o) => o.observationId === appState.selectedObsId);
    const nextIdx = e.key === 'ArrowDown' ? Math.min(list.length - 1, idx + 1) : Math.max(0, idx - 1);
    if (nextIdx !== idx && list[nextIdx]) {
      e.preventDefault();
      appState.selectedObsId = list[nextIdx].observationId;
      appState.activeObsOverride = null;
      resetChaosState();
      renderQueue();
      renderInspector();
    }
  });

  fetchPipelineState();
})();
