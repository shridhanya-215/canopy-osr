/**
 * CanopyOSR — Archival Monograph Occupancy Trends, Species Divergence & 30-Unit Optimizer Charts
 */

window.CanopyOccupancyViz = (() => {
  let renderedSites = [];

  function renderRegionTrend(canvas, regionData) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fbf9f3';
    ctx.fillRect(0, 0, W, H);

    const padL = 42;
    const padR = 18;
    const padT = 18;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const mapX = (i) => padL + (i / 3) * plotW;
    const mapY = (v) => padT + (1 - (Math.max(0.25, Math.min(0.90, v)) - 0.25) / 0.65) * plotH;

    ctx.strokeStyle = 'rgba(191, 181, 160, 0.55)';
    ctx.lineWidth = 1;
    [0.3, 0.5, 0.7, 0.85].forEach((v) => {
      const y = mapY(v);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.fillStyle = '#7a8a80';
      ctx.font = '10px Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(v * 100)}%`, padL - 6, y + 3);
    });

    const waves = regionData.waves || [];
    const trueColor =
      regionData.diagnosis === 'GENUINE_ECOLOGICAL_LOSS'
        ? '#c84b31'
        : regionData.diagnosis === 'ILLUSORY_INCREASE_F2_BIAS'
        ? '#b47b19'
        : '#166970';

    if (waves.length === 4) {
      ctx.fillStyle =
        regionData.diagnosis === 'ILLUSORY_INCREASE_F2_BIAS'
          ? 'rgba(180, 123, 25, 0.14)'
          : regionData.diagnosis === 'GENUINE_ECOLOGICAL_LOSS'
          ? 'rgba(200, 75, 49, 0.12)'
          : 'rgba(22, 105, 112, 0.11)';
      ctx.beginPath();
      waves.forEach((w, i) => (i === 0 ? ctx.moveTo(mapX(i), mapY(w.naiveRate)) : ctx.lineTo(mapX(i), mapY(w.naiveRate))));
      for (let i = 3; i >= 0; i--) ctx.lineTo(mapX(i), mapY(waves[i].trueEst));
      ctx.closePath();
      ctx.fill();
    }

    // Dashed Naive
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    waves.forEach((w, i) => (i === 0 ? ctx.moveTo(mapX(i), mapY(w.naiveRate)) : ctx.lineTo(mapX(i), mapY(w.naiveRate))));
    ctx.stroke();
    ctx.setLineDash([]);

    // Solid Bias-Corrected True Occupancy
    ctx.strokeStyle = trueColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    waves.forEach((w, i) => (i === 0 ? ctx.moveTo(mapX(i), mapY(w.trueEst)) : ctx.lineTo(mapX(i), mapY(w.trueEst))));
    ctx.stroke();

    waves.forEach((w, i) => {
      const x = mapX(i);
      ctx.beginPath();
      ctx.arc(x, mapY(w.naiveRate), 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#64748b';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, mapY(w.trueEst), 5, 0, Math.PI * 2);
      ctx.fillStyle = trueColor;
      ctx.fill();
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = '#4e6157';
      ctx.font = 'bold 10.5px Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(w.wave, x, H - 8);
    });
  }

  function renderSpeciesDivergence(canvas, speciesList) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fbf9f3';
    ctx.fillRect(0, 0, W, H);

    const padL = 148;
    const padR = 56;
    const padT = 28;
    const padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const zeroX = padL + plotW * 0.54;
    const scale = plotW * 1.45;

    ctx.strokeStyle = '#bfb5a0';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(zeroX, padT - 6);
    ctx.lineTo(zeroX, H - padB);
    ctx.stroke();

    ctx.fillStyle = '#7a8a80';
    ctx.font = 'bold 10px Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('← GENUINE LOSS (W0→W3)', zeroX - 95, 16);
    ctx.fillText('GAIN / BIAS INFLATION →', zeroX + 95, 16);

    const sorted = [...speciesList].sort((a, b) => a.deltaTrue - b.deltaTrue);
    const rowH = plotH / Math.max(1, sorted.length);

    sorted.forEach((sp, i) => {
      const cy = padT + i * rowH + rowH * 0.5;
      ctx.fillStyle = sp.status === 'GENUINE_LOSS' ? '#c84b31' : '#15251e';
      ctx.font = 'bold 11px Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${sp.speciesId} · ${sp.guild.slice(0, 11)}`, padL - 10, cy + 4);

      const nw = sp.deltaNaive * scale;
      ctx.fillStyle = 'rgba(100, 116, 139, 0.45)';
      ctx.fillRect(nw >= 0 ? zeroX : zeroX + nw, cy - 8, Math.abs(nw), 5);

      const tw = sp.deltaTrue * scale;
      const barCol =
        sp.status === 'GENUINE_LOSS' ? '#c84b31' : sp.status === 'BIAS_DISTORTED' ? '#b47b19' : '#1c573f';
      ctx.fillStyle = barCol;
      ctx.fillRect(tw >= 0 ? zeroX : zeroX + tw, cy - 1, Math.abs(tw), 9);

      ctx.fillStyle = barCol;
      ctx.font = 'bold 10.5px Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${sp.deltaTrue >= 0 ? '+' : ''}${(sp.deltaTrue * 100).toFixed(1)}%`, W - padR + 6, cy + 5);
    });
  }

  function renderOptimizerScatter(canvas, optimizer) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fbf9f3';
    ctx.fillRect(0, 0, W, H);

    const padL = 48;
    const padR = 24;
    const padT = 22;
    const padB = 40;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const sites = optimizer.allBlindSites || [];
    const maxV = Math.max(26, ...sites.map((s) => s.verificationValue)) * 1.08;

    const mapX = (cost, jitter) => padL + ((cost - 0.5) / 5.0) * plotW + jitter;
    const mapY = (val) => padT + (1 - val / maxV) * plotH;

    for (let c = 1; c <= 5; c++) {
      const cx = padL + ((c - 0.5) / 5.0) * plotW;
      ctx.strokeStyle = 'rgba(191, 181, 160, 0.55)';
      ctx.beginPath();
      ctx.moveTo(cx, padT);
      ctx.lineTo(cx, padT + plotH);
      ctx.stroke();

      ctx.fillStyle = '#4e6157';
      ctx.font = 'bold 10.5px Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`Cost ${c}`, cx, H - 17);
    }

    ctx.textAlign = 'right';
    ctx.font = '10px Menlo, monospace';
    ctx.fillStyle = '#7a8a80';
    [0, 8, 16, 24].forEach((v) => {
      if (v <= maxV) ctx.fillText(String(v), padL - 8, mapY(v) + 3);
    });
    ctx.textAlign = 'center';
    ctx.fillText('BLIND Site Audit Cost (Resource Units) · Click any dot to inspect site', padL + plotW / 2, H - 3);

    const regColor = { NORTH: '#166970', CENTRAL: '#c84b31', SOUTH: '#b47b19' };
    renderedSites = [];

    sites.forEach((s, idx) => {
      const regOff = s.region === 'NORTH' ? -18 : s.region === 'CENTRAL' ? 0 : 18;
      const micro = ((idx % 3) - 1) * 5;
      const x = mapX(s.auditCost, regOff + micro);
      const y = mapY(s.verificationValue);

      ctx.save();
      if (s.selected) {
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(28, 87, 63, 0.16)';
        ctx.fill();
        ctx.strokeStyle = '#1c573f';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x, y, s.selected ? 6.2 : 4, 0, Math.PI * 2);
      ctx.fillStyle = s.selected ? regColor[s.region] : 'rgba(100, 116, 139, 0.35)';
      ctx.fill();
      if (s.selected) {
        ctx.strokeStyle = '#fffdf8';
        ctx.lineWidth = 1.4;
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
