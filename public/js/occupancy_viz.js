/**
 * CanopyOSR — Visual-First Sampling-Bias, Occupancy Trends & Constrained Site Optimizer Canvas Renderer
 */

window.CanopyOccupancyViz = (() => {
  let renderedSites = [];

  /**
   * Draw sleek dual-curve trend sparkline (Dashed Naive Detections vs Solid Bias-Corrected True Occupancy)
   */
  function renderRegionTrend(canvas, regionData) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#030a07';
    ctx.fillRect(0, 0, W, H);

    const padL = 42;
    const padR = 18;
    const padT = 20;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const mapX = (i) => padL + (i / 3) * plotW;
    const mapY = (v) => padT + (1 - Math.max(0.25, Math.min(0.90, v) - 0.25) / 0.65) * plotH;

    // Subtle horizontal guide lines
    ctx.strokeStyle = 'rgba(45, 96, 76, 0.35)';
    ctx.lineWidth = 1;
    [0.3, 0.5, 0.7, 0.85].forEach((v) => {
      const y = mapY(v);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.fillStyle = '#5c7d6e';
      ctx.font = '10px Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(v * 100)}%`, padL - 6, y + 3);
    });

    const waves = regionData.waves || [];

    // Shaded Bias Gap Polygon between Naive and Bias-Corrected curves
    if (waves.length === 4) {
      ctx.fillStyle =
        regionData.diagnosis === 'ILLUSORY_INCREASE_F2_BIAS'
          ? 'rgba(250, 204, 21, 0.11)'
          : regionData.diagnosis === 'GENUINE_ECOLOGICAL_LOSS'
          ? 'rgba(251, 113, 133, 0.12)'
          : 'rgba(56, 189, 248, 0.10)';
      ctx.beginPath();
      waves.forEach((w, i) => (i === 0 ? ctx.moveTo(mapX(i), mapY(w.naiveRate)) : ctx.lineTo(mapX(i), mapY(w.naiveRate))));
      for (let i = 3; i >= 0; i--) ctx.lineTo(mapX(i), mapY(waves[i].trueEst));
      ctx.closePath();
      ctx.fill();
    }

    // 1. Dashed Naive Detection Curve
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    waves.forEach((w, i) => (i === 0 ? ctx.moveTo(mapX(i), mapY(w.naiveRate)) : ctx.lineTo(mapX(i), mapY(w.naiveRate))));
    ctx.stroke();
    ctx.setLineDash([]);

    // 2. Solid Bias-Corrected True Occupancy Curve
    const trueColor =
      regionData.diagnosis === 'GENUINE_ECOLOGICAL_LOSS'
        ? '#fb7185'
        : regionData.diagnosis === 'ILLUSORY_INCREASE_F2_BIAS'
        ? '#facc15'
        : '#38bdf8';

    ctx.strokeStyle = trueColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    waves.forEach((w, i) => (i === 0 ? ctx.moveTo(mapX(i), mapY(w.trueEst)) : ctx.lineTo(mapX(i), mapY(w.trueEst))));
    ctx.stroke();

    // Points & Wave labels
    waves.forEach((w, i) => {
      const x = mapX(i);
      const yN = mapY(w.naiveRate);
      const yT = mapY(w.trueEst);

      ctx.beginPath();
      ctx.arc(x, yN, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#94a3b8';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, yT, 5, 0, Math.PI * 2);
      ctx.fillStyle = trueColor;
      ctx.fill();
      ctx.strokeStyle = '#030a07';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#8fb3a4';
      ctx.font = 'bold 10.5px Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(w.wave, x, H - 9);
    });
  }

  /**
   * Interactive Species Delta Butterfly Chart (Naive Trend vs Bias-Corrected True Occupancy Trend)
   */
  function renderSpeciesDivergence(canvas, speciesList) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#030a07';
    ctx.fillRect(0, 0, W, H);

    const padL = 138;
    const padR = 54;
    const padT = 28;
    const padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const zeroX = padL + plotW * 0.54;
    const scale = plotW * 1.45; // ±0.32 range

    // Zero line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(zeroX, padT - 6);
    ctx.lineTo(zeroX, H - padB);
    ctx.stroke();

    ctx.fillStyle = '#5c7d6e';
    ctx.font = '10px Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('← GENUINE LOSS (W0→W3)', zeroX - 95, 16);
    ctx.fillText('GAIN / BIAS INFLATION →', zeroX + 95, 16);

    const sorted = [...speciesList].sort((a, b) => a.deltaTrue - b.deltaTrue);
    const rowH = plotH / Math.max(1, sorted.length);

    sorted.forEach((sp, i) => {
      const cy = padT + i * rowH + rowH * 0.5;

      // Label
      ctx.fillStyle = sp.status === 'GENUINE_LOSS' ? '#fb7185' : '#ecf7f2';
      ctx.font = 'bold 11px Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${sp.speciesId} · ${sp.guild.slice(0, 11)}`, padL - 10, cy + 4);

      // Naive delta thin bar (upper)
      const nw = sp.deltaNaive * scale;
      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.fillRect(nw >= 0 ? zeroX : zeroX + nw, cy - 8, Math.abs(nw), 5);

      // Bias-corrected True delta solid bar (lower)
      const tw = sp.deltaTrue * scale;
      const barCol =
        sp.status === 'GENUINE_LOSS'
          ? '#fb7185'
          : sp.status === 'BIAS_DISTORTED'
          ? '#facc15'
          : '#34d399';
      ctx.fillStyle = barCol;
      ctx.fillRect(tw >= 0 ? zeroX : zeroX + tw, cy - 1, Math.abs(tw), 9);

      // Value tag
      ctx.fillStyle = barCol;
      ctx.font = 'bold 10.5px Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${sp.deltaTrue >= 0 ? '+' : ''}${(sp.deltaTrue * 100).toFixed(1)}%`, W - padR + 6, cy + 5);
    });
  }

  /**
   * Interactive BLIND Site Verification Frontier Plot (Audit Cost 1-5 vs Verification Value)
   * Highlights the EXACT DP Optimal Portfolio!
   */
  function renderOptimizerScatter(canvas, optimizer) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#030a07';
    ctx.fillRect(0, 0, W, H);

    const padL = 52;
    const padR = 26;
    const padT = 26;
    const padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const sites = optimizer.allBlindSites || [];
    const maxV = Math.max(26, ...sites.map((s) => s.verificationValue)) * 1.08;

    const mapX = (cost, jitter) => padL + ((cost - 0.5) / 5.0) * plotW + jitter;
    const mapY = (val) => padT + (1 - val / maxV) * plotH;

    // Cost columns
    for (let c = 1; c <= 5; c++) {
      const cx = padL + ((c - 0.5) / 5.0) * plotW;
      ctx.strokeStyle = 'rgba(45, 96, 76, 0.28)';
      ctx.beginPath();
      ctx.moveTo(cx, padT);
      ctx.lineTo(cx, padT + plotH);
      ctx.stroke();

      ctx.fillStyle = '#8fb3a4';
      ctx.font = 'bold 11px Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`Cost ${c}`, cx, H - 18);
    }

    // Y ticks
    ctx.textAlign = 'right';
    ctx.font = '10px Menlo, monospace';
    ctx.fillStyle = '#5c7d6e';
    [0, 8, 16, 24].forEach((v) => {
      if (v <= maxV) {
        const y = mapY(v);
        ctx.fillText(String(v), padL - 8, y + 3);
      }
    });
    ctx.textAlign = 'center';
    ctx.fillText('BLIND Site Audit Cost (Resource Units)', padL + plotW / 2, H - 4);

    const regColor = { NORTH: '#38bdf8', CENTRAL: '#fb7185', SOUTH: '#facc15' };
    renderedSites = [];

    sites.forEach((s, idx) => {
      // Deterministic horizontal spread inside each cost column by region
      const regOff = s.region === 'NORTH' ? -18 : s.region === 'CENTRAL' ? 0 : 18;
      const micro = ((idx % 3) - 1) * 5;
      const x = mapX(s.auditCost, regOff + micro);
      const y = mapY(s.verificationValue);

      ctx.save();
      if (s.selected) {
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(52, 211, 153, 0.22)';
        ctx.fill();
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(x, y, s.selected ? 6.5 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = s.selected ? regColor[s.region] : 'rgba(148, 163, 184, 0.35)';
      ctx.fill();
      if (s.selected) {
        ctx.strokeStyle = '#030a07';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();

      renderedSites.push({ x, y, r: s.selected ? 12 : 7, site: s });
    });
  }

  function findSiteAt(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left) * (canvas.width / rect.width);
    const y = (clientY - rect.top) * (canvas.height / rect.height);
    let best = null;
    let bestD = Infinity;
    for (const pt of renderedSites) {
      const d = Math.hypot(pt.x - x, pt.y - y);
      if (d <= pt.r + 4 && d < bestD) {
        best = pt.site;
        bestD = d;
      }
    }
    return best;
  }

  return { renderRegionTrend, renderSpeciesDivergence, renderOptimizerScatter, findSiteAt };
})();
