/**
 * CanopyOSR — Live Western Ghats Biodiversity Observatory Controller
 * Real-time Mac Mic 60fps FFT Scanner, Drag-Drop Photo/Audio Inference,
 * Interactive 30-Unit Mission Cart Builder, Live Streaming Telemetry & Safari Audio!
 */

(() => {
  const appState = {
    data: null,
    occData: null,
    budget: 30,
    mapMode: 'truth',
    waveIdx: 3,
    showRoute: true,
    mapSplit: 'ALL',
    selectedSiteId: 'SITE-114',
    missionCart: new Set(),
    timelineTimer: null,
    liveFeedOn: true,
    liveFeedTimer: null,

    liveUploads: [], // User's real live mic & dropped photo captures!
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
    }, 2900);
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

  function allObservations() {
    return [...appState.liveUploads, ...(appState.data?.observations || [])];
  }

  async function fetchAllData() {
    const [res, occRes] = await Promise.all([
      fetch(`/api/state?oodThreshold=${appState.oodThreshold}&phase2=false`),
      fetch(`/api/occupancy?budget=${appState.budget}&minPerRegion=2`),
    ]);
    appState.data = await res.json();
    appState.occData = await occRes.json();

    // Seed interactive mission cart with DP optimal portfolio initially
    if (appState.missionCart.size === 0 && appState.occData?.optimizer?.selectedSites) {
      appState.occData.optimizer.selectedSites.forEach((s) => appState.missionCart.add(s.siteId));
    }
    if (!allObservations().some((o) => o.observationId === appState.selectedObsId)) {
      appState.selectedObsId = allObservations()[0]?.observationId;
    }
    appState.activeObsOverride = null;
    renderAll();
    startLiveTelemetryTicker();
  }

  async function fetchOccupancyBudget() {
    const res = await fetch(`/api/occupancy?budget=${appState.budget}&minPerRegion=2`);
    appState.occData = await res.json();
    $('btnDlOptSites').href = `/api/export/optimal-sites-csv?budget=${appState.budget}`;
    appState.missionCart = new Set(appState.occData.optimizer.selectedSites.map((s) => s.siteId));
    window.CanopyObservatoryMap.update({ occData: appState.occData, missionCartIds: appState.missionCart });
    renderMissionCartUI();
    renderResearchView();
  }

  // =========================================================================
  // LIVE STREAMING TELEMETRY PING LOOP (MAKES THE OBSERVATORY FEEL ALIVE!)
  // =========================================================================
  function startLiveTelemetryTicker() {
    if (appState.liveFeedTimer) clearInterval(appState.liveFeedTimer);
    appState.liveFeedTimer = setInterval(() => {
      if (!appState.liveFeedOn || !appState.occData?.stationMapData) return;
      const stations = appState.occData.stationMapData;
      const pick = stations[Math.floor(Math.random() * stations.length)];
      const w3 = pick.waves[3];
      window.CanopyObservatoryMap.update({ livePingSiteId: pick.siteId, livePingTime: performance.now() });
      const status =
        w3.outages >= 3
          ? `sensor outage compensated (${w3.outages}/12 dead)`
          : w3.f2Pct >= 80
          ? `F2 false-positive filter active · true occ ${Math.round(w3.trueOcc * 100)}%`
          : `true occupancy ${Math.round(w3.trueOcc * 100)}% · canopy ${Math.round(w3.canopy * 100)}%`;
      $('liveTickerMsg').textContent = `${pick.siteId} (${pick.region} · ${pick.elevationM}m): ${status}`;
    }, 3200);
  }

  // =========================================================================
  // INTERACTIVE 30-UNIT EXPEDITION MISSION CART BUILDER
  // =========================================================================
  function renderMissionCartUI() {
    const occ = appState.occData;
    if (!occ) return;
    const allBlind = occ.optimizer.allBlindSites || [];
    const picked = allBlind.filter((s) => appState.missionCart.has(s.siteId));

    const totalCost = picked.reduce((a, s) => a + s.auditCost, 0);
    const totalVal = picked.reduce((a, s) => a + s.verificationValue, 0);
    const regCounts = { NORTH: 0, CENTRAL: 0, SOUTH: 0 };
    picked.forEach((s) => regCounts[s.region]++);

    const pct = Math.min(100, (totalCost / appState.budget) * 100);
    $('mcBudgetText').textContent = `${totalCost} / ${appState.budget} units · Val ${totalVal.toFixed(1)}`;
    $('mcBudgetText').style.color = totalCost > appState.budget ? '#c84b31' : '#19543c';
    $('mcBudgetFill').style.width = `${pct}%`;
    $('mcBudgetFill').style.background = totalCost > appState.budget ? '#c84b31' : '#19543c';

    $('mcQuotaRow').innerHTML = ['NORTH', 'CENTRAL', 'SOUTH']
      .map((r) => `<span class="mc-q ${regCounts[r] >= 2 ? 'ok' : 'miss'}">${r[0]}: ${regCounts[r]} ${regCounts[r] >= 2 ? '✓' : '(<2)'}</span>`)
      .join('') + `<span class="mc-q">${picked.length} sites</span>`;

    // Update Add/Remove button for currently inspected station
    const btn = $('btnToggleSiteInCart');
    const st = allBlind.find((s) => s.siteId === appState.selectedSiteId);
    if (!st) {
      btn.textContent = 'CAL (Ref)';
      btn.disabled = true;
    } else {
      btn.disabled = false;
      const inCart = appState.missionCart.has(st.siteId);
      btn.textContent = inCart ? `✓ In Plan (-${st.auditCost})` : `+ Plan (+${st.auditCost})`;
      btn.className = `btn btn-xs ${inCart ? 'btn-pine' : 'btn-outline'}`;
    }

    window.CanopyObservatoryMap.update({ missionCartIds: new Set(appState.missionCart) });
  }

  function renderObservatoryPanels() {
    const occ = appState.occData;
    if (!occ) return;

    window.CanopyObservatoryMap.start($('observatoryMapCanvas'), {
      occData: occ,
      waveIdx: appState.waveIdx,
      mode: appState.mapMode,
      showRoute: appState.showRoute,
      splitFilter: appState.mapSplit,
      selectedSiteId: appState.selectedSiteId,
      missionCartIds: new Set(appState.missionCart),
    });

    const sel = $('quickSiteSelect');
    if (sel.options.length === 0 && occ.siteIndex) {
      sel.innerHTML = occ.siteIndex
        .map((s) => `<option value="${s.siteId}">${s.siteId} (${s.split[0]}·${s.region[0]})</option>`)
        .join('');
    }
    sel.value = appState.selectedSiteId;
    renderMissionCartUI();
    loadStationDrawer(appState.selectedSiteId);

    // 3 Regional Discovery Cards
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
            <div class="plot-box"><canvas id="regCanvas-${r.region}" width="360" height="145"></canvas></div>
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
  }

  async function loadStationDrawer(siteId) {
    appState.selectedSiteId = siteId;
    window.CanopyObservatoryMap.update({ selectedSiteId: siteId });
    if ($('quickSiteSelect')) $('quickSiteSelect').value = siteId;
    renderMissionCartUI();

    const res = await fetch(`/api/occupancy/site?siteId=${siteId}`);
    if (!res.ok) return;
    const detail = await res.json();
    const st = detail.site;
    const t0 = detail.waveTelemetry[0];
    const t3 = detail.waveTelemetry[3];

    $('drawerSplitBadge').textContent = `${st.split} STATION · ${appState.missionCart.has(siteId) ? '★ IN EXPEDITION PLAN' : 'CLICK + PLAN TO ADD'}`;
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
  // WORKSPACE 2: LIVE FIELD SCANNER (MIC + DRAG-DROP + 12 UNIQUE CAPTURES)
  // =========================================================================
  function getBaseObs() {
    const list = allObservations();
    return list.find((o) => o.observationId === appState.selectedObsId) || list[0];
  }
  function getActiveObs() {
    return appState.activeObsOverride || getBaseObs();
  }

  function renderFilmstrip() {
    const all = allObservations();
    if (!all.length) return;
    $('kpiUnfamiliar').textContent = all.filter((o) => o.computed.decisionState === 'POTENTIALLY_UNFAMILIAR_BIOLOGICAL').length;
    $('kpiKnown').textContent = all.filter((o) => o.computed.decisionState === 'KNOWN_SPECIES').length;
    $('kpiAmbiguous').textContent = all.filter((o) => o.computed.decisionState === 'AMBIGUOUS_LOW_CONFIDENCE').length;
    $('kpiNoise').textContent = all.filter((o) => o.computed.decisionState === 'ENVIRONMENTAL_NOISE_ARTEFACT').length;

    const list = all.filter(
      (o) => appState.filterState === 'ALL' || o.computed.decisionState === appState.filterState
    );

    $('specimenFilmstrip').innerHTML = list
      .map((obs) => {
        const sel = obs.observationId === appState.selectedObsId ? 'selected' : '';
        const st = obs.computed.decisionState;
        const imgSrc = obs.visual?.uploadedImgElement?.src || obs.visual?.assetUrl || '/assets/cameras/nilgiri_laughingthrush.jpg';
        return `
          <div class="spec-card ${sel}" data-id="${obs.observationId}">
            <img src="${imgSrc}" alt="${obs.title}" />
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

    const nativeEl = $('nativeAudioBar');
    if (obs.acoustic && !obs.acoustic.missing && obs.acoustic.audioUrl) {
      // Use Safari-native AAC .m4a (hardware decoded, 100% reliable in Safari & Chrome!)
      const m4aUrl = obs.acoustic.audioUrl.replace(/\.wav$/i, '.m4a');
      if (!nativeEl.dataset.curUrl || nativeEl.dataset.curUrl !== m4aUrl) {
        nativeEl.dataset.curUrl = m4aUrl;
        nativeEl.src = m4aUrl;
        nativeEl.volume = 1.0;
        nativeEl.muted = false;
        nativeEl.load();
      }
      nativeEl.classList.remove('hidden');
    } else {
      nativeEl.dataset.curUrl = '';
      nativeEl.removeAttribute('src');
      nativeEl.classList.add('hidden');
    }

    if (!window.CanopyLiveMic.isActive()) {
      window.CanopySpectrogram.renderSpectrogram($('spectrogramCanvas'), obs.acoustic, {
        showSaliency: appState.toggles.audioSaliency,
        noiseLevel: appState.chaos.noisePct / 100,
      });
    }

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
        : `<div class="vp-pill"><span>Acoustic Channel</span><strong style="color:#b47b19">OFFLINE</strong></div>`;

    $('visualStats').innerHTML =
      obs.visual && !obs.visual.missing
        ? `<div class="vp-pill"><span>Sharpness</span><strong>${Math.round(obs.visual.blurScore * 100)}%</strong></div>
           <div class="vp-pill"><span>Occlusion</span><strong>${Math.round(obs.visual.occlusionRatio * 100)}%</strong></div>
           <div class="vp-pill"><span>Animals</span><strong>${obs.visual.animalDetectionsCount}</strong></div>`
        : `<div class="vp-pill"><span>Camera Channel</span><strong style="color:#b47b19">OFFLINE</strong></div>`;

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
      </div>`;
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
  // WORKSPACE 3: SPECIES DISCOVERY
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
      list.innerHTML = '<div style="color:var(--ink-3);font-size:12px;">All unknown clusters enrolled! Click ↺ Reset to replay.</div>';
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
      </div>`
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
  // WORKSPACE 4: ANALYTICS & DATA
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

    window.CanopyOccupancyViz.renderSpeciesDivergence($('speciesDivCanvas'), occ.species);
    const opt = occ.optimizer;
    $('quotaStrip').innerHTML = `
      <span class="quota-pill ok">Cost ${opt.totalCost}/${opt.budget}</span>
      <span class="quota-pill ok">NORTH ${opt.regionCounts.NORTH} ✓</span>
      <span class="quota-pill ok">CENTRAL ${opt.regionCounts.CENTRAL} ✓</span>
      <span class="quota-pill ok">SOUTH ${opt.regionCounts.SOUTH} ✓</span>
      <span class="quota-pill">Value ${opt.totalValue}</span>
    `;
    window.CanopyOccupancyViz.renderOptimizerScatter($('optimizerCanvas'), opt);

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
      </div>`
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
  // LIVE FILE DROP / LIVE MIC CLASSIFICATION ENGINE
  // =========================================================================
  async function ingestLiveCapture({ title, acoustic, visual }) {
    const res = await fetch('/api/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        observation: {
          observationId: `LIVE-${String(appState.liveUploads.length + 1).padStart(3, '0')}`,
          phase: 1,
          title,
          timestampUtc: new Date().toISOString(),
          context: {
            siteId: 'SITE-LIVE',
            siteName: 'Live Field Capture',
            lat: 11.4, lon: 76.7, elevationM: 2240,
            habitatType: 'shola_montane', dielPhase: 'night', weather: 'live', tempC: 13.0,
          },
          acoustic: acoustic ? { ...acoustic, realSpectrogram: undefined, audioBuffer: undefined } : null,
          visual: visual ? { ...visual, uploadedImgElement: undefined } : null,
          umapCoords: [4.8, 3.4],
        },
        config: { oodThreshold: appState.oodThreshold },
      }),
    });
    const evaluated = await res.json();
    if (evaluated.acoustic && acoustic) {
      evaluated.acoustic.realSpectrogram = acoustic.realSpectrogram;
      evaluated.acoustic.audioBuffer = acoustic.audioBuffer;
    }
    if (evaluated.visual && visual) {
      evaluated.visual.uploadedImgElement = visual.uploadedImgElement;
    }

    appState.liveUploads.unshift(evaluated);
    appState.selectedObsId = evaluated.observationId;
    appState.activeObsOverride = null;
    resetChaosUi();
    renderFilmstrip();
    renderLabInspector();
    showToast(`Live classified as ${shortStateLabel(evaluated.computed.decisionState)} (Priority ${evaluated.computed.scientificPriorityScore})`, 'toast-sky');
  }

  // =========================================================================
  // EVENT WIRING
  // =========================================================================
  document.querySelectorAll('.nav-tab').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
  $('btnJumpScanner').addEventListener('click', () => switchTab('lab'));

  $('btnLiveStream').addEventListener('click', (e) => {
    appState.liveFeedOn = !appState.liveFeedOn;
    e.currentTarget.classList.toggle('active', appState.liveFeedOn);
    showToast(appState.liveFeedOn ? 'Live station telemetry stream resumed' : 'Live telemetry stream paused');
  });

  // Interactive 30-Unit Mission Builder Buttons
  $('btnToggleSiteInCart').addEventListener('click', () => {
    const id = appState.selectedSiteId;
    if (appState.missionCart.has(id)) {
      appState.missionCart.delete(id);
      showToast(`Removed ${id} from mission plan`);
    } else {
      appState.missionCart.add(id);
      showToast(`Added ${id} to mission plan`, 'toast-sky');
    }
    renderMissionCartUI();
  });

  $('btnAutoOptimize').addEventListener('click', () => {
    if (!appState.occData?.optimizer?.selectedSites) return;
    appState.missionCart = new Set(appState.occData.optimizer.selectedSites.map((s) => s.siteId));
    renderMissionCartUI();
    showToast(`Exact DP selected ${appState.missionCart.size} optimal BLIND sites (${appState.occData.optimizer.totalCost}/${appState.budget} units)!`, 'toast-sky');
  });

  $('btnClearMission').addEventListener('click', () => {
    appState.missionCart.clear();
    renderMissionCartUI();
    showToast('Mission cart cleared — click stations on the map to build your own plan!', 'toast-gold');
  });

  // Live Mac Microphone 60fps Recorder
  $('btnLiveMic').addEventListener('click', async () => {
    const btn = $('btnLiveMic');
    if (window.CanopyLiveMic.isActive()) {
      const acoustic = window.CanopyLiveMic.stopAndAnalyze();
      btn.classList.remove('recording');
      btn.textContent = '🎙️ Start Live Mic';
      $('micLiveStatus').textContent = `Captured ${acoustic.clipId} · Peak ${acoustic.peakFreqKhz[0]}–${acoustic.peakFreqKhz[1]} kHz`;
      $('specCardTitle').textContent = 'BIOACOUSTIC SPECTROGRAM & AUDIO';
      await ingestLiveCapture({ title: `Live Mic Capture (${acoustic.peakFreqKhz[0]}–${acoustic.peakFreqKhz[1]} kHz)`, acoustic, visual: null });
      return;
    }

    stopAudioUi();
    const ok = await window.CanopyLiveMic.startMic($('spectrogramCanvas'), ({ peakKhz }) => {
      $('micLiveStatus').textContent = `● LISTENING LIVE · Dominant frequency: ${peakKhz} kHz — whistle or speak, then click Stop & Classify`;
    });
    if (!ok) {
      showToast('Microphone permission denied — allow mic access in Safari to record live.', 'toast-gold');
      return;
    }
    btn.classList.add('recording');
    btn.textContent = '■ Stop & Classify';
    $('specCardTitle').textContent = '● LIVE MICROPHONE 60FPS FFT WATERFALL';
  });

  // Direct Drag-and-Drop / File Picker Scanner
  async function handleDroppedFiles(files) {
    let audioFile = null, imageFile = null;
    for (const f of files) {
      if (f.type.startsWith('audio/')) audioFile = f;
      else if (f.type.startsWith('image/')) imageFile = f;
    }
    if (!audioFile && !imageFile) { showToast('Drop a .jpg/.png photo or .wav/.mp3 audio file.', 'toast-gold'); return; }
    const acoustic = audioFile ? await window.CanopySpectrogram.analyzeUploadedAudio(audioFile) : null;
    const visual = imageFile ? await window.CanopyVisual.analyzeUploadedImage(imageFile) : null;
    await ingestLiveCapture({
      title: `Live Upload (${[imageFile?.name, audioFile?.name].filter(Boolean).join(' + ')})`,
      acoustic,
      visual,
    });
  }

  const dz = $('quickDropZone');
  $('quickDropInput').addEventListener('change', (e) => handleDroppedFiles(e.target.files));
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('dragover'); handleDroppedFiles(e.dataTransfer.files); });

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
    appState.timelineTimer = setInterval(() => { cur = (cur + 1) % 4; setWave(cur); }, 1150);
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
    if (site) { switchTab('observatory'); loadStationDrawer(site.siteId); }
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

  const specCanvas = $('spectrogramCanvas');
  const nativeEl = $('nativeAudioBar');

  nativeEl.addEventListener('play', () => {
    appState.isPlayingAudio = true;
    $('audioEq')?.classList.add('playing');
    $('btnPlayAudio').textContent = '■ Stop';
    window.CanopySpectrogram.syncPlayheadToAudio(specCanvas, nativeEl);
  });
  nativeEl.addEventListener('pause', () => {
    appState.isPlayingAudio = false;
    $('audioEq')?.classList.remove('playing');
    $('btnPlayAudio').textContent = '▶ Listen';
  });
  nativeEl.addEventListener('ended', () => {
    appState.isPlayingAudio = false;
    $('audioEq')?.classList.remove('playing');
    $('btnPlayAudio').textContent = '▶ Listen';
  });

  const triggerPlay = () => {
    const obs = getActiveObs();
    if (!obs?.acoustic || obs.acoustic.missing) {
      showToast('Audio offline for this capture.', 'toast-gold');
      return;
    }

    // Uploaded/live mic AudioBuffer fallback
    if (obs.acoustic.audioBuffer) {
      if (appState.isPlayingAudio) { stopAudioUi(); return; }
      appState.isPlayingAudio = true;
      $('audioEq')?.classList.add('playing');
      $('btnPlayAudio').textContent = '■ Stop';
      window.CanopySpectrogram.playSignal(obs.acoustic, specCanvas, {
        noiseLevel: appState.chaos.noisePct / 100,
        onEnd: () => stopAudioUi(),
      });
      return;
    }

    // SYNCHRONOUS native HTML5 <audio> .play() directly inside user click gesture (100% Safari-safe!)
    if (!nativeEl.paused) {
      nativeEl.pause();
      nativeEl.currentTime = 0;
      return;
    }
    nativeEl.muted = false;
    nativeEl.volume = 1.0;
    nativeEl.currentTime = 0;
    const playPromise = nativeEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err) => {
        showToast(`Browser blocked audio: ${err.message}. Click ▶ on the audio bar below.`, 'toast-gold');
      });
    }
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

  fetchAllData();
})();
