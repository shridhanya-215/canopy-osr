/**
 * CanopyOSR — Ecological Intelligence & Biodiversity Trends Charts
 */

window.CanopyEcoCharts = (() => {
  const DIEL_ORDER = ['dawn', 'day', 'dusk', 'night'];

  function renderNicheMap(canvas, state) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#040d0a';
    ctx.fillRect(0, 0, W, H);

    const padL = 70;
    const padR = 24;
    const padT = 26;
    const padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const elevMin = 800;
    const elevMax = 2600;
    const mapY = (e) => padT + (1 - (e - elevMin) / (elevMax - elevMin)) * plotH;
    const mapX = (diel) => {
      const idx = Math.max(0, DIEL_ORDER.indexOf(diel));
      return padL + ((idx + 0.5) / DIEL_ORDER.length) * plotW;
    };

    // Elevation habitat bands
    const bands = [
      { label: 'Shola Montane & Ridge (2000–2600m)', lo: 2000, hi: 2600, fill: 'rgba(52, 211, 153, 0.06)' },
      { label: 'Evergreen Sub-Montane (1300–2000m)', lo: 1300, hi: 2000, fill: 'rgba(56, 189, 248, 0.05)' },
      { label: 'Moist Deciduous Foothills (800–1300m)', lo: 800, hi: 1300, fill: 'rgba(234, 179, 8, 0.05)' },
    ];

    bands.forEach((b) => {
      const y1 = mapY(b.hi);
      const y2 = mapY(b.lo);
      ctx.fillStyle = b.fill;
      ctx.fillRect(padL, y1, plotW, y2 - y1);
      ctx.strokeStyle = 'rgba(30, 66, 52, 0.55)';
      ctx.strokeRect(padL, y1, plotW, y2 - y1);
      ctx.fillStyle = '#5d7e6f';
      ctx.font = '10px Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(b.label, padL + plotW - 8, y1 + 14);
    });

    // Diel vertical columns
    ctx.fillStyle = '#8fb0a1';
    ctx.font = 'bold 11px Menlo, monospace';
    ctx.textAlign = 'center';
    DIEL_ORDER.forEach((d) => {
      const x = mapX(d);
      ctx.fillText(d.toUpperCase(), x, H - 14);
    });

    // Elevation axis ticks
    ctx.textAlign = 'right';
    ctx.font = '10px Menlo, monospace';
    [900, 1400, 1900, 2400].forEach((e) => {
      ctx.fillText(`${e}m`, padL - 8, mapY(e) + 3);
    });

    // Plot observations with deterministic horizontal jitter inside diel band
    (state.observations || []).forEach((obs, idx) => {
      const baseX = mapX(obs.context.dielPhase);
      const jitter = ((idx % 5) - 2) * 20;
      const x = baseX + jitter;
      const y = mapY(obs.context.elevationM);

      const st = obs.computed.decisionState;
      const isEcoAnomaly = st === 'KNOWN_SPECIES' && obs.computed.ecologicalPlausibility.isAnomaly;
      const col =
        st === 'POTENTIALLY_UNFAMILIAR_BIOLOGICAL'
          ? '#fb7185'
          : isEcoAnomaly
          ? '#fde047'
          : st === 'KNOWN_SPECIES'
          ? '#34d399'
          : st === 'AMBIGUOUS_LOW_CONFIDENCE'
          ? '#eab308'
          : '#94a3b8';

      ctx.beginPath();
      ctx.arc(x, y, isEcoAnomaly || st === 'POTENTIALLY_UNFAMILIAR_BIOLOGICAL' ? 7.5 : 5.5, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = '#040d0a';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      if (isEcoAnomaly) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, 13, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 10px Menlo, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('RANGE SHIFT ANOMALY!', x + 15, y + 3);
      }
    });
  }

  function renderBreakdown(canvas, state) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#040d0a';
    ctx.fillRect(0, 0, W, H);

    const c = state.counts;
    const items = [
      { label: 'Known Species', val: c.known, col: '#34d399' },
      { label: 'Unfamiliar Bio', val: c.unfamiliar, col: '#fb7185' },
      { label: 'Noise Filtered', val: c.noise, col: '#94a3b8' },
      { label: 'Ambiguous/Conflict', val: c.ambiguous, col: '#eab308' },
    ];

    const maxV = Math.max(1, ...items.map((i) => i.val));
    const padL = 135;
    const padR = 44;
    const barW = W - padL - padR;

    ctx.fillStyle = '#8fb0a1';
    ctx.font = 'bold 11.5px Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('4-WAY OPEN-SET DISTRIBUTION', 18, 26);

    items.forEach((item, idx) => {
      const y = 48 + idx * 42;
      ctx.fillStyle = '#e6f2ec';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(item.label, padL - 12, y + 15);

      ctx.fillStyle = '#0c1f18';
      ctx.fillRect(padL, y, barW, 22);
      ctx.fillStyle = item.col;
      ctx.fillRect(padL, y, (item.val / maxV) * barW, 22);

      ctx.fillStyle = '#e6f2ec';
      ctx.font = 'bold 12px Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${item.val}`, padL + (item.val / maxV) * barW + 8, y + 15);
    });

    // Modality completeness summary box
    const yBox = 232;
    ctx.fillStyle = '#0c1f18';
    ctx.strokeStyle = '#1e4234';
    ctx.fillRect(18, yBox, W - 36, 86);
    ctx.strokeRect(18, yBox, W - 36, 86);

    const fullCount = c.total - c.missingModalityCount;
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 11px Menlo, monospace';
    ctx.fillText('MODALITY RESILIENCE TELEMETRY', 30, yBox + 22);

    ctx.fillStyle = '#e6f2ec';
    ctx.font = '12px sans-serif';
    ctx.fillText(`Full Audio + Camera Trap: ${fullCount} observations`, 30, yBox + 46);
    ctx.fillText(`Degraded Single-Sensor (Missing Audio or Camera): ${c.missingModalityCount} handled safely`, 30, yBox + 68);
  }

  return { renderNicheMap, renderBreakdown };
})();
