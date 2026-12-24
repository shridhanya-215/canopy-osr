/**
 * CanopyOSR — Western Ghats Living Observatory & Acoustic-Visual Lab Controller
 */

(() => {
  const appState = {
    data: null,
    occData: null,
    budget: 30,
    mapMode: 'truth', // 'naive' | 'truth'
    waveIdx: 3, // 0..3
    showRoute: true,
    mapSplit: 'ALL',
    selectedSiteId: 'SITE-114',
    timelineTimer: null,

    selectedObsId: 'OBS-001',
    activeObsOverride: null,
    filterState: 'ALL',
    oodThreshold: 5.6,
    selectedClusterId: null,
    toggles: { audioSaliency: true, visualBbox: true, visualSaliency: false },
    chaos: { dropAudio: false, dropVisual: false, noisePct: 0, blurPct: 0 },
    isPlayingAudio: false,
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
      case 'AMBIGUOUS_LOW_CONFIDENCE': return 'CONFLICT';
      default: return state;
    }
  }

  async function fetchAllData() {
    const [res, occRes] = await Promise.all([
      fetch(`/api/state?oodThreshold=${appState.oodThreshold}&phase2=false`),
      fetch(`/api/occupancy?budget=${appState.budget}&minPerRegion=2`),
    ]);
    appState.data = await res.json();
    appState.occData = await occRes.json();

    if (!appState.data.observations.some((o) => o.observationId === appState.selectedObsId)) {
      appState.selectedObsId = appState.data.observations[0]?.observationId;
    }
    appState.activeObsOverride = null;
    renderAll();
  }

  async function fetchOccupancyBudget() {
    const res = await fetch(`/api/occupancy?budget=${appState.budget}&minPerRegion=2`);
    appState.occData = await res.json();
    $('btnDlOptSites').href = `/api/export/optimal-sites-csv?budget=${appState.budget}`;
    window.CanopyObservatoryMap.update({ occData: appState.occData });
    renderObservatoryPanels();
  }

  // =========================================================================
  // VIEW 1: ANIMATED 120-STATION LIVING OBSERVATORY
  // =========================================================================
  function renderObservatoryPanels() {
    const occ = appState.occData;
    if (!occ) return;

    // Start/Update live animated 120-station canvas
    window.CanopyObservatoryMap.start($('observatoryMapCanvas'), {
      occData: occ,
      waveIdx: appState.waveIdx,
      mode: appState.mapMode,
      showRoute: appState.showRoute,
      splitFilter: appState.mapSplit,
      selectedSiteId: appState.selectedSiteId,
    });

    // Populate quick site selector (all 120 sites)
    const sel = $('quickSiteSelect');
    if (sel.options.length === 0 && occ.siteIndex) {
      sel.innerHTML = occ.siteIndex
        .map((s) => `<option value="${s.siteId}">${s.siteId} (${s.split[0]}·${s.region[0]})</option>`)
        .join('');
    }
    sel.value = appState.selectedSiteId;
    loadStationDrawer(appState.selectedSiteId);

    // 3 Regional Cards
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
              <span class="region-name">${r.region} Region</span>
              <span class="diag-pill ${cls}">${r.badge}</span>
            </div>
            <div class="plot-box"><canvas id="regCanvas-${r.region}" width="360" height="150"></canvas></div>
            <div class="region-stat-strip">
              <div class="vp-pill"><span>True Δ</span><strong>${dTrue}</strong></div>
              <div class="vp-pill"><span>Naive Δ</span><strong style="color:#64748b">${dNaive}</strong></div>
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

    // Species Divergence Butterfly + 30-Unit Optimizer
    window.CanopyOccupancyViz.renderSpeciesDivergence($('speciesDivCanvas'), occ.species);
    const opt = occ.optimizer;
    $('quotaStrip').innerHTML = `
      <span class="quota-pill ok">Cost ${opt.totalCost}/${opt.budget}</span>
      <span class="quota-pill ok">NORTH ${opt.regionCounts.NORTH} (≥2 ✓)</span>
      <span class="quota-pill ok">CENTRAL ${opt.regionCounts.CENTRAL} (≥2 ✓)</span>
      <span class="quota-pill ok">SOUTH ${opt.regionCounts.SOUTH} (≥2 ✓)</span>
      <span class="quota-pill">Value ${opt.totalValue}</span>
    `;
    window.CanopyOccupancyViz.renderOptimizerScatter($('optimizerCanvas'), opt);
  }

  async function loadStationDrawer(siteId) {
    appState.selectedSiteId = siteId;
    window.CanopyObservatoryMap.update({ selectedSiteId: siteId });
    if ($('quickSiteSelect')) $('quickSiteSelect').value = siteId;

    const res = await fetch(`/api/occupancy/site?siteId=${siteId}`);
    if (!res.ok) return;
    const detail = await res.json();
    const st = detail.site;
    const t0 = detail.waveTelemetry[0];
    const t3 = detail.waveTelemetry[3];
    const isOpt = (appState.occData?.optimizer?.selectedSites || []).some((s) => s.siteId === siteId);

    $('drawerSplitBadge').textContent = `${st.split} STATION · ${isOpt ? '★ SELECTED IN 30-UNIT PLAN' : 'MONITORED'}`;
    $('drawerSiteTitle').textContent = `${st.siteId} · ${st.region} (${st.elevationM}m)`;

    $('drawerKpis').innerHTML = `
      <div class="dkpi"><span>Audit Cost</span><strong>${st.auditCost} units</strong></div>
      <div class="dkpi"><span>Canopy W0→W3</span><strong>${Math.round(t0.canopy * 100)}→${Math.round(t3.canopy * 100)}%</strong></div>
      <div class="dkpi"><span>W3 Out / F2</span><strong>${t3.outages}/12 · ${t3.f2Pct}%</strong></div>
    `;

    const isCal = st.split === 'CAL';
    let html = `<table class="mini-table"><thead><tr><th>SP</th><th>W0</th><th>W1</th><th>W2</th><th>W3</th><th>Δ</th></tr></thead><tbody>`;
    detail.matrix.forEach((row) => {
      html += `<tr><td title="${row.guild}">${row.speciesId}</td>`;
      row.cells.forEach((cell) => {
        const pct = Math.round(cell.prob * 100);
        const bg =
          cell.prob >= 0.65 ? 'rgba(25,84,60,0.18)' : cell.prob <= 0.35 ? 'rgba(200,75,49,0.14)' : 'rgba(180,123,25,0.15)';
        const gt = isCal ? `<sup style="color:#64748b">${cell.groundTruth}</sup>` : '';
        html += `<td style="background:${bg}">${pct}%${gt}</td>`;
      });
      const dCol = row.deltaTrue <= -0.15 ? '#c84b31' : row.deltaTrue >= 0.1 ? '#19543c' : '#64748b';
      html += `<td style="color:${dCol};font-weight:700">${row.deltaTrue >= 0 ? '+' : ''}${Math.round(row.deltaTrue * 100)}%</td></tr>`;
    });
    html += `</tbody></table>`;
    $('drawerMatrix').innerHTML = html;
  }

  // =========================================================================
  // VIEW 2: PHOTOGRAPHIC FILMSTRIP + ACOUSTIC-VISUAL LAB
  // =========================================================================
  function getBaseObs() {
    if (!appState.data) return null;
    return appState.data.observations.find((o) => o.observationId === appState.selectedObsId) || appState.data.observations[0];
  }
  function getActiveObs() {
    return appState.activeObsOverride || getBaseObs();
  }

  function renderFilmstrip() {
    if (!appState.data) return;
    const c = appState.data.counts;
    $('kpiUnfamiliar').textContent = c.unfamiliar;
    $('kpiKnown').textContent = c.known;
    $('kpiAmbiguous').textContent = c.ambiguous;
    $('kpiNoise').textContent = c.noise;

    const list = appState.data.observations.filter(
      (o) => appState.filterState === 'ALL' || o.computed.decisionState === appState.filterState
    );

    $('specimenFilmstrip').innerHTML = list
      .map((obs) => {
        const sel = obs.observationId === appState.selectedObsId ? 'selected' : '';
        const st = obs.computed.decisionState;
        return `
          <div class="spec-card ${sel}" data-id="${obs.observationId}">
            <img src="${obs.visual?.assetUrl || '/assets/cameras/monsoon_rain_empty.jpg'}" alt="${obs.title}" />
            <div class="spec-card-meta">
              <div class="spec-card-top">
                <span class="state-badge st-${st}">${shortStateLabel(st)}</span>
                <strong style="color:var(--ink)">${obs.computed.scientificPriorityScore}</strong>
              </div>
              <div class="spec-card-title">${obs.title}</div>
            </div>
          </div>
        `;
      })
      .join('');

    $('specimenFilmstrip').querySelectorAll('.spec-card').forEach((card) => {
      card.addEventListener('click', () => {
        stopAudioUi();
        appState.selectedObsId = card.dataset.id;
        appState.activeObsOverride = null;
        resetChaosUi();
        renderFilmstrip();
        renderLabInspector();
      });
    });
  }

  function stopAudioUi() {
    window.CanopySpectrogram.stopPlayback();
    const nativeEl = $('nativeAudioBar');
    if (nativeEl) { nativeEl.pause(); nativeEl.currentTime = 0; }
    appState.isPlayingAudio = false;
    $('audioEq')?.classList.remove('playing');
    if ($('btnPlayAudio')) $('btnPlayAudio').textContent = '▶ Listen';
  }

  function renderLabInspector() {
    const obs = getActiveObs();
    if (!obs) return;
    const c = obs.computed;

    $('obsMetaLine').textContent = `${obs.observationId} · ${obs.context.siteName} · ${obs.context.elevationM}m · ${obs.context.dielPhase}`;
    $('obsTitle').textContent = obs.title;
    $('obsSips').textContent = c.scientificPriorityScore;

    const ring = $('sipsRingFg');
    if (ring) {
      const circ = 2 * Math.PI * 24;
      ring.style.strokeDashoffset = (circ * (1 - c.scientificPriorityScore / 100)).toFixed(1);
      const col = c.scientificPriorityScore >= 70 ? '#c84b31' : c.scientificPriorityScore >= 40 ? '#b47b19' : '#19543c';
      ring.style.stroke = col;
      $('obsSips').style.color = col;
    }

    const badge = $('obsStateBadge');
    badge.className = `state-badge st-${c.decisionState}`;
    badge.textContent = shortStateLabel(c.decisionState);

    if (c.decisionState === 'KNOWN_SPECIES') {
      $('obsSpeciesText').textContent = `${c.assignedSpeciesName} (${c.assignedScientificName})`;
      $('obsSpeciesText').style.color = '#19543c';
    } else if (c.decisionState === 'POTENTIALLY_UNFAMILIAR_BIOLOGICAL') {
      $('obsSpeciesText').textContent = `Abstained (assigned_species = null) → Cluster ${c.noveltyClusterId || 'NOVEL'}`;
      $('obsSpeciesText').style.color = '#c84b31';
    } else if (c.decisionState === 'ENVIRONMENTAL_NOISE_ARTEFACT') {
      $('obsSpeciesText').textContent = 'Filtered Abiotic Interference (assigned_species = null)';
      $('obsSpeciesText').style.color = '#64748b';
    } else {
      $('obsSpeciesText').textContent = 'Modality Conflict / High Uncertainty (assigned_species = null)';
      $('obsSpeciesText').style.color = '#b47b19';
    }

    // Sync native HTML5 audio player cleanly (guaranteed Safari fallback!)
    const nativeEl = $('nativeAudioBar');
    if (obs.acoustic && !obs.acoustic.missing && obs.acoustic.audioUrl) {
      if (!nativeEl.src.endsWith(obs.acoustic.audioUrl)) {
        nativeEl.src = obs.acoustic.audioUrl;
      }
      nativeEl.classList.remove('hidden');
    } else {
      nativeEl.removeAttribute('src');
      nativeEl.classList.add('hidden');
    }

    window.CanopySpectrogram.renderSpectrogram($('spectrogramCanvas'), obs.acoustic, {
      showSaliency: appState.toggles.audioSaliency,
      noiseLevel: appState.chaos.noisePct / 100,
    });

    window.CanopyVisual.renderCameraFrame($('cameraCanvas'), obs.visual, obs.context, {
      showBbox: appState.toggles.visualBbox,
      showSaliency: appState.toggles.visualSaliency,
      stressBlur: appState.chaos.blurPct >= 45,
    });

    $('audioStats').innerHTML =
      obs.acoustic && !obs.acoustic.missing
        ? `<div class="vp-pill"><span>SNR</span><strong>${obs.acoustic.snrDb} dB</strong></div>
           <div class="vp-pill"><span>Bio Gate</span><strong>${Math.round(obs.acoustic.bioSignalProb * 100)}%</strong></div>
           <div class="vp-pill"><span>Sources</span><strong>${obs.acoustic.overlappingSourcesCount}</strong></div>`
        : `<div class="vp-pill"><span>Acoustic Channel</span><strong style="color:#b47b19">OFFLINE (Marginalized)</strong></div>`;

    $('visualStats').innerHTML =
      obs.visual && !obs.visual.missing
        ? `<div class="vp-pill"><span>Sharpness</span><strong>${Math.round(obs.visual.blurScore * 100)}%</strong></div>
           <div class="vp-pill"><span>Occlusion</span><strong>${Math.round(obs.visual.occlusionRatio * 100)}%</strong></div>
           <div class="vp-pill"><span>Animals</span><strong>${obs.visual.animalDetectionsCount}</strong></div>`
        : `<div class="vp-pill"><span>Camera Channel</span><strong style="color:#b47b19">OFFLINE (Marginalized)</strong></div>`;

    $('mConf').textContent = `${Math.round(c.calibratedConfidence * 100)}%`;
    $('mOod').textContent = c.effectiveOod.toFixed(2);
    $('mConflict').textContent = c.conflictK.toFixed(2);
    $('mEco').textContent = `${Math.round(c.ecologicalPlausibility.score * 100)}%`;

    const taxMap = Object.fromEntries(appState.data.taxonomy.map((t) => [t.id, t]));
    const post = Object.entries(c.fusedPosterior || {}).sort((a, b) => b[1] - a[1]).slice(0, 3);
    let fHtml = `
      <div class="fusion-row">
        <div class="fusion-row-head"><span>Audio / Camera Weight</span><strong>${Math.round(c.modalityWeights.acoustic * 100)}% / ${Math.round(c.modalityWeights.visual * 100)}%</strong></div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.round(c.modalityWeights.acoustic * 100)}%"></div></div>
      </div>
      <div class="fusion-row">
        <div class="fusion-row-head"><span>Mahalanobis OOD (Gate τ=${appState.oodThreshold})</span><strong>${c.effectiveOod.toFixed(2)}</strong></div>
        <div class="bar-track"><div class="bar-fill ${c.effectiveOod >= appState.oodThreshold ? 'coral' : ''}" style="width:${Math.min(100, c.effectiveOod * 10)}%"></div></div>
      </div>
    `;
    post.forEach(([spId, prob]) => {
      fHtml += `
        <div class="fusion-row">
          <div class="fusion-row-head"><span>${taxMap[spId]?.commonName || spId}</span><strong>${(prob * 100).toFixed(0)}%</strong></div>
          <div class="bar-track"><div class="bar-fill ${c.decisionState === 'POTENTIALLY_UNFAMILIAR_BIOLOGICAL' ? 'gold' : ''}" style="width:${Math.min(100, prob * 100)}%"></div></div>
        </div>`;
    });
    $('fusionBreakdown').innerHTML = fHtml;

    const callout = $('fieldActionCallout');
    callout.textContent = obs.reasoning.verdictJson.field_scientist_explanation;
    callout.className = `action-callout ${c.ecologicalPlausibility.isAnomaly || c.conflictK >= 0.62 ? 'warn' : ''}`;
    $('reasoningSteps').innerHTML = obs.reasoning.reasoningSteps.map((s) => `<div class="r-step">${s}</div>`).join('');
    $('verdictJsonPre').textContent = JSON.stringify(obs.reasoning.verdictJson, null, 2);
  }

  // =========================================================================
  // VIEW 3: UNKNOWN DISCOVERY & LIVE PROTOTYPE ENROLLMENT
  // =========================================================================
  function renderClustersView() {
    window.CanopyClusterViz.render($('umapCanvas'), appState.data, appState.selectedClusterId);
    const enrolled = appState.data.enrolledTaxonomy || [];
    $('enrolledBanner').classList.toggle('hidden', enrolled.length === 0);
    $('btnResetEnrolled').classList.toggle('hidden', enrolled.length === 0);
    if (enrolled.length) {
      $('enrolledBanner').innerHTML = `<strong>★ Enrolled (${enrolled.length}):</strong> ${enrolled.map((e) => e.commonName).join(', ')}`;
    }

    const list = $('clusterCardList');
    if (appState.data.clusters.length === 0) {
      list.innerHTML = '<div style="color:var(--ink-3);font-size:12px;">All candidate clusters enrolled! Click ↺ Reset to replay.</div>';
      return;
    }

    list.innerHTML = appState.data.clusters
      .map(
        (cl) => `
      <div class="cluster-card" data-cluster="${cl.clusterId}">
        <div class="cluster-card-head">
          <span class="cluster-id-tag">${cl.clusterId} · SIPS ${cl.avgPriorityScore}</span>
          <span class="cross-badge">${cl.crossModalCorroborated ? 'AUDIO + CAM' : 'SINGLE'}</span>
        </div>
        <div style="font-weight:700;font-size:13px;">${cl.label}</div>
        <div class="cluster-chips">
          <span class="mini-tag">${cl.memberCount} obs</span>
          <span class="mini-tag">${cl.avgElevationM}m</span>
          <span class="mini-tag">OOD ${cl.avgMahalanobisOod}</span>
        </div>
        <button class="btn btn-pine btn-xs btn-full btn-enroll" data-cluster="${cl.clusterId}" data-label="${cl.label.replace(/"/g, '&quot;')}">
          ✦ Enroll as New Known Species
        </button>
      </div>
    `
      )
      .join('');

    list.querySelectorAll('.btn-enroll').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const res = await fetch('/api/enroll-cluster', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clusterId: btn.dataset.cluster,
            commonName: btn.dataset.label.replace(/^Candidate /i, ''),
            scientificName: `Nilgiriensis ${btn.dataset.cluster.toLowerCase()} sp. nov.`,
            includePhase2: false,
            oodThreshold: appState.oodThreshold,
          }),
        });
        if (res.ok) {
          showToast(`Enrolled "${btn.dataset.label}" into live Known Species Prototypes!`, 'toast-sky');
          await fetchAllData();
        }
      });
    });
  }

  // =========================================================================
  // VIEW 4: DATASETS & RESEARCH PROOF
  // =========================================================================
  function renderResearchView() {
    const b = appState.data.benchmarks;
    const occ = appState.occData;
    if (!b || !occ) return;

    $('occAuroc').textContent = occ.cvMetrics.auroc.toFixed(3);
    $('occAcc').textContent = `${occ.cvMetrics.accuracy}%`;
    $('occEce').textContent = occ.cvMetrics.ece.toFixed(4);
    $('occBrier').textContent = `-${occ.cvMetrics.brierReductionPct}%`;
    $('bViolations').textContent = b.forcedViolations;

    // 6-CSV Dataset Transparency Grid
    $('datasetCatalogGrid').innerHTML = (occ.datasetCatalog || [])
      .map(
        (ds) => `
      <div class="cat-card">
        <div class="cat-top">
          <span class="cat-file">${ds.file}</span>
          <span class="cat-rows">${ds.rawRows.toLocaleString()} → ${ds.cleanRows.toLocaleString()}</span>
        </div>
        <div class="cat-role">${ds.role}</div>
        <div class="cat-fixes">${ds.fixes}</div>
        <div class="cat-cols">${ds.columns.join(' · ')}</div>
      </div>
    `
      )
      .join('');

    window.CanopyEvalCharts.renderCalibrationCurve($('calibCanvas'), occ.cvMetrics);
    window.CanopyEvalCharts.renderRocCurve($('rocCanvas'), b, appState.oodThreshold);
    window.CanopyEvalCharts.renderAblations($('ablationCanvas'), b);

    const shortCols = {
      KNOWN_SPECIES: 'KNOWN',
      POTENTIALLY_UNFAMILIAR_BIOLOGICAL: 'UNFAMILIAR',
      ENVIRONMENTAL_NOISE_ARTEFACT: 'NOISE',
      AMBIGUOUS_LOW_CONFIDENCE: 'CONFLICT',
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
      html += `<td style="font-family:var(--mono);color:var(--pine);font-weight:700;">${b.perClass[gt].f1}%</td></tr>`;
    });
    html += `</tbody></table>`;
    $('confusionMatrixWrap').innerHTML = html;
  }

  function renderAll() {
    if (!appState.data || !appState.occData) return;
    renderObservatoryPanels();
    renderFilmstrip();
    renderLabInspector();
    renderClustersView();
    renderResearchView();
  }

  function switchTab(tabName) {
    stopAudioUi();
    document.querySelectorAll('.nav-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabName}`));
    if (tabName === 'observatory' && appState.occData) renderObservatoryPanels();
    if (tabName === 'lab' && appState.data) { renderFilmstrip(); renderLabInspector(); }
    if (tabName === 'clusters' && appState.data) renderClustersView();
    if (tabName === 'research' && appState.data) renderResearchView();
  }

  function resetChaosUi() {
    appState.chaos = { dropAudio: false, dropVisual: false, noisePct: 0, blurPct: 0 };
    $('btnChaosAudio').classList.remove('active');
    $('btnChaosVisual').classList.remove('active');
    $('sliderNoiseMix').value = 0;
    $('sliderBlurMix').value = 0;
    $('lblNoisePct').textContent = '0%';
    $('lblBlurPct').textContent = '0%';
  }

  async function applyChaosMixer() {
    const base = getBaseObs();
    if (!base) return;
    const { dropAudio, dropVisual, noisePct, blurPct } = appState.chaos;
    $('btnChaosAudio').classList.toggle('active', dropAudio);
    $('btnChaosVisual').classList.toggle('active', dropVisual);
    $('lblNoisePct').textContent = `${noisePct}%`;
    $('lblBlurPct').textContent = `${blurPct}%`;

    if (!dropAudio && !dropVisual && noisePct === 0 && blurPct === 0) {
      appState.activeObsOverride = null;
      renderLabInspector();
      return;
    }

    const stressed = JSON.parse(JSON.stringify(base));
    if (dropAudio) stressed.acoustic = null;
    else if (stressed.acoustic && noisePct > 0) {
      stressed.acoustic.snrDb = Number((stressed.acoustic.snrDb - (noisePct / 100) * 18).toFixed(1));
      stressed.acoustic.bioSignalProb = Number(Math.max(0.08, stressed.acoustic.bioSignalProb - (noisePct / 100) * 0.65).toFixed(2));
    }

    if (dropVisual) stressed.visual = null;
    else if (stressed.visual && blurPct > 0) {
      stressed.visual.blurScore = Number(Math.max(0.15, stressed.visual.blurScore - (blurPct / 100) * 0.72).toFixed(2));
      stressed.visual.occlusionRatio = Number(Math.min(0.92, stressed.visual.occlusionRatio + (blurPct / 100) * 0.68).toFixed(2));
    }

    const res = await fetch('/api/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ observation: stressed, config: { oodThreshold: appState.oodThreshold } }),
    });
    appState.activeObsOverride = await res.json();
    renderLabInspector();
  }

  // =========================================================================
  // EVENT WIRING
  // =========================================================================
  document.querySelectorAll('.nav-tab').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

  // Observatory Map Controls
  $('btnMapNaive').addEventListener('click', () => {
    appState.mapMode = 'naive';
    $('btnMapNaive').classList.add('active', 'naive-mode');
    $('btnMapTruth').classList.remove('active');
    window.CanopyObservatoryMap.update({ mode: 'naive' });
  });
  $('btnMapTruth').addEventListener('click', () => {
    appState.mapMode = 'truth';
    $('btnMapTruth').classList.add('active');
    $('btnMapNaive').classList.remove('active', 'naive-mode');
    window.CanopyObservatoryMap.update({ mode: 'truth' });
  });

  function setWave(wi) {
    appState.waveIdx = wi;
    $('wavePills').querySelectorAll('.wave-btn').forEach((b) => b.classList.toggle('active', parseInt(b.dataset.wave, 10) === wi));
    window.CanopyObservatoryMap.update({ waveIdx: wi });
  }
  $('wavePills').querySelectorAll('.wave-btn').forEach((b) => b.addEventListener('click', () => setWave(parseInt(b.dataset.wave, 10))));

  $('btnPlayTimeline').addEventListener('click', () => {
    if (appState.timelineTimer) {
      clearInterval(appState.timelineTimer);
      appState.timelineTimer = null;
      $('btnPlayTimeline').textContent = '▶ Play W0→W3';
      return;
    }
    $('btnPlayTimeline').textContent = '■ Pause';
    let cur = 0;
    setWave(0);
    appState.timelineTimer = setInterval(() => {
      cur = (cur + 1) % 4;
      setWave(cur);
    }, 1150);
  });

  $('btnToggleRoute').addEventListener('click', (e) => {
    appState.showRoute = !appState.showRoute;
    e.target.classList.toggle('active', appState.showRoute);
    window.CanopyObservatoryMap.update({ showRoute: appState.showRoute });
  });
  $('mapSplitSelect').addEventListener('change', (e) => {
    appState.mapSplit = e.target.value;
    window.CanopyObservatoryMap.update({ splitFilter: appState.mapSplit });
  });
  $('quickSiteSelect').addEventListener('change', (e) => loadStationDrawer(e.target.value));

  const mapCanvas = $('observatoryMapCanvas');
  mapCanvas.addEventListener('mousemove', (e) => {
    const hit = window.CanopyObservatoryMap.findStationAt(mapCanvas, e.clientX, e.clientY);
    window.CanopyObservatoryMap.update({ hoveredSiteId: hit ? hit.station.siteId : null });
  });
  mapCanvas.addEventListener('click', (e) => {
    const hit = window.CanopyObservatoryMap.findStationAt(mapCanvas, e.clientX, e.clientY);
    if (hit) {
      loadStationDrawer(hit.station.siteId);
      showToast(`Inspecting ${hit.station.siteId} (${hit.station.region} · ${hit.station.split})`);
    }
  });

  // Optimizer budget slider & click
  $('budgetSlider').addEventListener('input', (e) => {
    appState.budget = parseInt(e.target.value, 10);
    $('budgetVal').textContent = appState.budget;
    fetchOccupancyBudget();
  });
  const optCanvas = $('optimizerCanvas');
  const optTip = $('optTooltip');
  optCanvas.addEventListener('mousemove', (e) => {
    const site = window.CanopyOccupancyViz.findSiteAt(optCanvas, e.clientX, e.clientY);
    if (site) {
      const rect = optCanvas.getBoundingClientRect();
      optTip.classList.remove('hidden');
      optTip.style.left = `${Math.min(rect.width - 230, e.clientX - rect.left + 12)}px`;
      optTip.style.top = `${Math.max(8, e.clientY - rect.top - 10)}px`;
      optTip.innerHTML = `<strong>${site.siteId} (${site.region})</strong> ${site.selected ? '★ SELECTED' : ''}<br/>Cost ${site.auditCost} · Val ${site.verificationValue}`;
    } else optTip.classList.add('hidden');
  });
  optCanvas.addEventListener('mouseleave', () => optTip.classList.add('hidden'));
  optCanvas.addEventListener('click', (e) => {
    const site = window.CanopyOccupancyViz.findSiteAt(optCanvas, e.clientX, e.clientY);
    if (site) loadStationDrawer(site.siteId);
  });

  // Lab controls
  $('stateFilters').querySelectorAll('.chip-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('stateFilters').querySelectorAll('.chip-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      appState.filterState = btn.dataset.filter;
      renderFilmstrip();
    });
  });

  $('oodSlider').addEventListener('input', (e) => {
    appState.oodThreshold = parseFloat(e.target.value);
    $('oodValue').textContent = appState.oodThreshold.toFixed(1);
    fetchAllData();
  });

  // Guaranteed Safari Audio Play Button + Spectrogram Click
  const specCanvas = $('spectrogramCanvas');
  const triggerPlay = () => {
    const obs = getActiveObs();
    if (!obs?.acoustic || obs.acoustic.missing) {
      showToast('Audio sensor offline for this observation.', 'toast-gold');
      return;
    }
    if (appState.isPlayingAudio) {
      stopAudioUi();
      return;
    }
    appState.isPlayingAudio = true;
    $('audioEq')?.classList.add('playing');
    $('btnPlayAudio').textContent = '■ Stop';
    window.CanopySpectrogram.playSignal(obs.acoustic, specCanvas, {
      noiseLevel: appState.chaos.noisePct / 100,
      onEnd: () => stopAudioUi(),
    });
  };
  $('btnPlayAudio').addEventListener('click', triggerPlay);
  specCanvas.addEventListener('click', triggerPlay);
  specCanvas.addEventListener('mousemove', (e) => {
    const rect = specCanvas.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(1, (e.clientX - rect.left - rect.width * 0.08) / (rect.width * 0.9)));
    const yPct = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top - rect.height * 0.06) / (rect.height * 0.82)));
    $('specHoverBadge').classList.remove('hidden');
    $('specHoverBadge').textContent = `${(xPct * 3.2).toFixed(2)}s · ${(yPct * 8.0).toFixed(1)} kHz`;
  });
  specCanvas.addEventListener('mouseleave', () => $('specHoverBadge').classList.add('hidden'));

  // Chaos Mixer continuous sliders & switches
  $('btnChaosAudio').addEventListener('click', () => { appState.chaos.dropAudio = !appState.chaos.dropAudio; applyChaosMixer(); });
  $('btnChaosVisual').addEventListener('click', () => { appState.chaos.dropVisual = !appState.chaos.dropVisual; applyChaosMixer(); });
  $('sliderNoiseMix').addEventListener('input', (e) => { appState.chaos.noisePct = parseInt(e.target.value, 10); applyChaosMixer(); });
  $('sliderBlurMix').addEventListener('input', (e) => { appState.chaos.blurPct = parseInt(e.target.value, 10); applyChaosMixer(); });
  $('btnResetStress').addEventListener('click', () => { resetChaosUi(); appState.activeObsOverride = null; renderLabInspector(); });

  $('btnToggleAudioSal').addEventListener('click', (e) => { appState.toggles.audioSaliency = !appState.toggles.audioSaliency; e.target.classList.toggle('active'); renderLabInspector(); });
  $('btnToggleBbox').addEventListener('click', (e) => { appState.toggles.visualBbox = !appState.toggles.visualBbox; e.target.classList.toggle('active'); renderLabInspector(); });
  $('btnToggleCamSal').addEventListener('click', (e) => { appState.toggles.visualSaliency = !appState.toggles.visualSaliency; e.target.classList.toggle('active'); renderLabInspector(); });

  // Lightbox Zoom
  const openLightbox = () => {
    const obs = getActiveObs();
    const src = obs?.visual?.uploadedImgElement?.src || obs?.visual?.assetUrl;
    if (!src) return;
    $('lightboxTitle').textContent = obs.title;
    $('lightboxMeta').textContent = `${obs.visual.imageId} · ${obs.context.siteName} (${obs.context.elevationM}m)`;
    $('lightboxImg').src = src;
    $('lightboxCaption').textContent = obs.visual.visualNotes || '';
    $('photoLightbox').classList.remove('hidden');
  };
  $('btnZoomPhoto').addEventListener('click', openLightbox);
  $('cameraCanvas').addEventListener('click', openLightbox);
  $('btnCloseLightbox').addEventListener('click', () => $('photoLightbox').classList.add('hidden'));
  $('photoLightbox').addEventListener('click', (e) => { if (e.target === $('photoLightbox')) $('photoLightbox').classList.add('hidden'); });

  // UMAP Tooltip & Click
  const umapCanvas = $('umapCanvas');
  const umapTip = $('umapTooltip');
  umapCanvas.addEventListener('mousemove', (e) => {
    const pt = window.CanopyClusterViz.findPointAt(umapCanvas, e.clientX, e.clientY);
    if (pt) {
      const rect = umapCanvas.getBoundingClientRect();
      umapTip.classList.remove('hidden');
      umapTip.style.left = `${Math.min(rect.width - 240, e.clientX - rect.left + 12)}px`;
      umapTip.style.top = `${Math.max(8, e.clientY - rect.top - 10)}px`;
      umapTip.innerHTML = `<strong>${pt.title}</strong><br/>${shortStateLabel(pt.computed.decisionState)} · OOD ${pt.computed.effectiveOod}`;
    } else umapTip.classList.add('hidden');
  });
  umapCanvas.addEventListener('mouseleave', () => umapTip.classList.add('hidden'));
  umapCanvas.addEventListener('click', (e) => {
    const pt = window.CanopyClusterViz.findPointAt(umapCanvas, e.clientX, e.clientY);
    if (pt) { appState.selectedObsId = pt.observationId; switchTab('lab'); }
  });

  $('btnResetEnrolled').addEventListener('click', async () => {
    await fetch('/api/reset-enrolled', { method: 'POST' });
    showToast('Enrolled species prototypes reset.', 'toast-gold');
    await fetchAllData();
  });

  $('btnCopyJson').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('verdictJsonPre').textContent); showToast('Copied JSON verdict!'); } catch {}
  });

  // Upload Modal
  $('btnOpenUpload').addEventListener('click', () => $('uploadModal').classList.remove('hidden'));
  $('btnCloseUpload').addEventListener('click', () => $('uploadModal').classList.add('hidden'));
  $('uploadModal').addEventListener('click', (e) => { if (e.target === $('uploadModal')) $('uploadModal').classList.add('hidden'); });
  $('btnRunUploadInference').addEventListener('click', async () => {
    const audioFile = $('uploadAudioInput').files[0];
    const imageFile = $('uploadImageInput').files[0];
    if (!audioFile && !imageFile) { showToast('Select an audio file or photo first.', 'toast-gold'); return; }
    const acoustic = audioFile ? await window.CanopySpectrogram.analyzeUploadedAudio(audioFile) : null;
    const visual = imageFile ? await window.CanopyVisual.analyzeUploadedImage(imageFile) : null;
    const elev = parseInt($('uploadElev').value || '2250', 10);
    const diel = $('uploadDiel').value || 'night';

    const res = await fetch('/api/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        observation: {
          observationId: `OBS-LIVE-${Math.floor(100 + Math.random() * 899)}`,
          phase: 1,
          title: `Live Upload (${[audioFile?.name, imageFile?.name].filter(Boolean).join(' + ')})`,
          timestampUtc: new Date().toISOString(),
          context: { siteId: 'SITE-LIVE', siteName: 'Field Upload', lat: 11.4, lon: 76.7, elevationM: elev, habitatType: elev >= 1900 ? 'shola_montane' : 'evergreen_canopy', dielPhase: diel, weather: 'field_live', tempC: 13.5 },
          acoustic: acoustic ? { ...acoustic, realSpectrogram: undefined, audioBuffer: undefined } : null,
          visual: visual ? { ...visual, uploadedImgElement: undefined } : null,
          umapCoords: [4.5, 3.2],
        },
        config: { oodThreshold: appState.oodThreshold },
      }),
    });
    const evaluated = await res.json();
    if (evaluated.acoustic && acoustic) { evaluated.acoustic.realSpectrogram = acoustic.realSpectrogram; evaluated.acoustic.audioBuffer = acoustic.audioBuffer; }
    if (evaluated.visual && visual) evaluated.visual.uploadedImgElement = visual.uploadedImgElement;
    appState.activeObsOverride = evaluated;
    $('uploadModal').classList.add('hidden');
    switchTab('lab');
    showToast(`Analyzed: ${shortStateLabel(evaluated.computed.decisionState)}`, 'toast-sky');
    renderLabInspector();
  });

  fetchAllData();
})();
