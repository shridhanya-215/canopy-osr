/**
 * CanopyOSR — Animated Full-Bleed 120-Station Western Ghats Living Observatory Map
 * Real-time spatial visualization of all 120 monitoring stations across NORTH, CENTRAL & SOUTH:
 *  - Animated topographic ridge contours & gentle living acoustic radar ripples
 *  - Live W0 -> W1 -> W2 -> W3 wave playback & scrubber
 *  - Instant morph between "Raw Naive Sensors" vs "Bias-Corrected AI Reality"
 *  - Glowing 30-Unit Optimal Expedition Route overlay connecting the 21 DP-selected BLIND stations
 *  - Click ANY of the 120 stations directly on the map to inspect its live 10x4 occupancy matrix!
 */

window.CanopyObservatoryMap = (() => {
  let animId = null;
  let renderedNodes = [];
  let stateRef = {
    occData: null,
    waveIdx: 3, // 0..3 (W0..W3)
    mode: 'truth', // 'naive' | 'truth'
    showRoute: true,
    splitFilter: 'ALL', // 'ALL' | 'BLIND' | 'CAL'
    selectedSiteId: null,
    hoveredSiteId: null,
    missionCartIds: null, // Set of siteIds in active interactive mission cart
    livePingSiteId: null,
    livePingTime: 0,
  };

  function lerpColor(a, b, t) {
    const c = Math.max(0, Math.min(1, t));
    return [
      Math.round(a[0] + (b[0] - a[0]) * c),
      Math.round(a[1] + (b[1] - a[1]) * c),
      Math.round(a[2] + (b[2] - a[2]) * c),
    ];
  }

  function occColor(val) {
    // Low occupancy = terracotta crimson -> mid = warm ochre -> high = luminous botanical emerald
    if (val < 0.48) {
      const [r, g, b] = lerpColor([225, 76, 56], [234, 179, 8], (val - 0.15) / 0.33);
      return `rgb(${r},${g},${b})`;
    }
    const [r, g, b] = lerpColor([234, 179, 8], [52, 211, 153], (val - 0.48) / 0.37);
    return `rgb(${r},${g},${b})`;
  }

  function drawFrame(canvas, timeMs) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const { occData, waveIdx, mode, showRoute, splitFilter, selectedSiteId, hoveredSiteId } = stateRef;

    ctx.clearRect(0, 0, W, H);

    // Deep cartographic forest-night gradient backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a1c16');
    bg.addColorStop(0.5, '#0c231b');
    bg.addColorStop(1, '#081712');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle regional horizontal topographic zone bands (NORTH / CENTRAL / SOUTH)
    const bands = [
      { id: 'NORTH', y0: 0, y1: H * 0.333, label: 'NORTH RIDGE · 40 STATIONS', sub: mode === 'naive' ? 'Naive: -16.5% Crash' : 'Corrected: Coverage Collapse (16.9% Outages)' },
      { id: 'CENTRAL', y0: H * 0.333, y1: H * 0.666, label: 'CENTRAL SHOLA · 40 STATIONS', sub: mode === 'naive' ? 'Naive: -6.0% Mild Dip' : 'Corrected: GENUINE EXTINCTION (-19.7% Canopy!)' },
      { id: 'SOUTH', y0: H * 0.666, y1: H, label: 'SOUTH CORRIDOR · 40 STATIONS', sub: mode === 'naive' ? 'Naive: +11.5% Boom!' : 'Corrected: Firmware F2 Mirage (-4.2% Real)' },
    ];

    bands.forEach((b, bi) => {
      // Subtle band tint in Truth mode to highlight Central Extinction & South Mirage
      if (mode === 'truth' && b.id === 'CENTRAL' && waveIdx >= 2) {
        ctx.fillStyle = 'rgba(225, 76, 56, 0.065)';
        ctx.fillRect(0, b.y0, W, b.y1 - b.y0);
      } else if (mode === 'truth' && b.id === 'SOUTH' && waveIdx >= 2) {
        ctx.fillStyle = 'rgba(234, 179, 8, 0.05)';
        ctx.fillRect(0, b.y0, W, b.y1 - b.y0);
      } else if (mode === 'naive' && b.id === 'SOUTH' && waveIdx >= 2) {
        ctx.fillStyle = 'rgba(52, 211, 153, 0.06)';
        ctx.fillRect(0, b.y0, W, b.y1 - b.y0);
      }

      if (bi > 0) {
        ctx.strokeStyle = 'rgba(130, 185, 160, 0.14)';
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(0, b.y0);
        ctx.lineTo(W, b.y0);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Topographic contour ellipses inside each zone
      ctx.strokeStyle = 'rgba(72, 140, 110, 0.10)';
      ctx.lineWidth = 1;
      for (let r = 1; r <= 4; r++) {
        ctx.beginPath();
        ctx.ellipse(W * (0.28 + bi * 0.22), (b.y0 + b.y1) / 2, r * 95, r * 26, (bi - 1) * 0.15, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Zone editorial tag on left edge
      ctx.fillStyle = 'rgba(236, 247, 242, 0.85)';
      ctx.font = 'bold 11px "JetBrains Mono", Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(b.label, 18, b.y0 + 22);
      ctx.fillStyle =
        mode === 'truth' && b.id === 'CENTRAL'
          ? '#ff8570'
          : mode === 'truth' && b.id === 'SOUTH'
          ? '#fde047'
          : mode === 'naive' && b.id === 'SOUTH'
          ? '#6ee7b7'
          : '#8fb3a4';
      ctx.font = '11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(b.sub, 18, b.y0 + 38);
    });

    if (!occData?.stationMapData) return;

    const selectedSet = stateRef.missionCartIds || new Set((occData.optimizer?.selectedSites || []).map((s) => s.siteId));
    const stations = occData.stationMapData;

    // 1. Draw Glowing 30-Unit Optimal Expedition Route connecting selected BLIND stations per region
    if (showRoute) {
      ['NORTH', 'CENTRAL', 'SOUTH'].forEach((reg) => {
        const picked = stations
          .filter((s) => s.region === reg && selectedSet.has(s.siteId))
          .sort((a, b) => a.xNorm - b.xNorm);
        if (picked.length > 1) {
          ctx.save();
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.42)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          picked.forEach((s, i) => {
            const px = s.xNorm * W;
            const py = s.yNorm * H;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      });
    }

    // 2. Render all 120 Real Stations!
    renderedNodes = [];
    const pulsePhase = (timeMs * 0.0022) % 1;

    stations.forEach((st) => {
      if (splitFilter !== 'ALL' && st.split !== splitFilter) return;

      const px = st.xNorm * W;
      const py = st.yNorm * H;
      const wData = st.waves[waveIdx] || st.waves[3];
      const metricVal = mode === 'naive' ? wData.naiveOcc : wData.trueOcc;
      const isSelectedOpt = selectedSet.has(st.siteId);
      const isActive = st.siteId === selectedSiteId || st.siteId === hoveredSiteId;

      // Live incoming telemetry ping burst!
      if (stateRef.livePingSiteId === st.siteId && timeMs - stateRef.livePingTime < 2200) {
        const p = (timeMs - stateRef.livePingTime) / 2200;
        ctx.beginPath();
        ctx.arc(px, py, 8 + p * 34, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(52, 211, 153, ${(1 - p) * 0.9})`;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }

      // Living acoustic radar ripple on optimal BLIND priority stations
      if (isSelectedOpt && showRoute) {
        const rippleR = 8 + pulsePhase * 15;
        ctx.beginPath();
        ctx.arc(px, py, rippleR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(250, 204, 21, ${(1 - pulsePhase) * 0.45})`;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }

      // Station outage cross-halo if >=3 dead sensors in this wave
      if (wData.outages >= 3 && mode === 'truth') {
        ctx.beginPath();
        ctx.arc(px, py, 10, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Core node dot (sized slightly larger if optimal verification pick or hovered)
      const rad = isActive ? 8.5 : isSelectedOpt ? 6.2 : 4.4;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fillStyle = occColor(metricVal);
      ctx.fill();

      ctx.strokeStyle = isActive ? '#ffffff' : isSelectedOpt ? '#fde047' : 'rgba(6, 18, 14, 0.85)';
      ctx.lineWidth = isActive ? 2.4 : isSelectedOpt ? 1.8 : 1.2;
      ctx.stroke();

      // Label selected/hovered station directly on map
      if (isActive) {
        const tag = `${st.siteId} · ${Math.round(metricVal * 100)}%`;
        ctx.font = 'bold 10.5px Menlo, monospace';
        const tw = ctx.measureText(tag).width + 12;
        const bx = Math.min(W - tw - 8, px + 11);
        const by = Math.max(8, py - 11);
        ctx.fillStyle = 'rgba(7, 19, 15, 0.94)';
        ctx.fillRect(bx, by, tw, 20);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, tw, 20);
        ctx.fillStyle = '#fffdf8';
        ctx.textAlign = 'left';
        ctx.fillText(tag, bx + 6, by + 13);
      }

      renderedNodes.push({ px, py, r: rad + 6, station: st, wData });
    });
  }

  function start(canvas, initial) {
    Object.assign(stateRef, initial);
    if (animId) cancelAnimationFrame(animId);
    function loop(ts) {
      drawFrame(canvas, ts);
      animId = requestAnimationFrame(loop);
    }
    animId = requestAnimationFrame(loop);
  }

  function update(patch) {
    Object.assign(stateRef, patch);
  }

  function findStationAt(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left) * (canvas.width / rect.width);
    const y = (clientY - rect.top) * (canvas.height / rect.height);
    let best = null;
    let bestD = Infinity;
    for (const n of renderedNodes) {
      const d = Math.hypot(n.px - x, n.py - y);
      if (d <= n.r && d < bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  }

  return { start, update, findStationAt };
})();
