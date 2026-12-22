/**
 * CanopyOSR — Quantitative ML Benchmarks & Evaluation Charts
 * Renders:
 *  1. Live Open-Set OOD Detection ROC Curve + AUROC + Active Threshold τ Marker
 *  2. Live Modality Resilience Ablation Study (Full vs Audio-Only vs Camera-Only vs Storm Noise)
 */

window.CanopyEvalCharts = (() => {
  function renderRocCurve(canvas, benchmarks, activeThreshold) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#040d0a';
    ctx.fillRect(0, 0, W, H);

    const padL = 54;
    const padR = 24;
    const padT = 26;
    const padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const mapX = (fpr) => padL + fpr * plotW;
    const mapY = (tpr) => padT + (1 - tpr) * plotH;

    // Grid
    ctx.strokeStyle = 'rgba(30, 66, 52, 0.55)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const v = i * 0.25;
      ctx.beginPath();
      ctx.moveTo(mapX(v), padT);
      ctx.lineTo(mapX(v), padT + plotH);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(padL, mapY(v));
      ctx.lineTo(padL + plotW, mapY(v));
      ctx.stroke();
    }

    // Random diagonal baseline
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(mapX(0), mapY(0));
    ctx.lineTo(mapX(1), mapY(1));
    ctx.stroke();
    ctx.setLineDash([]);

    const pts = benchmarks.rocPoints || [];
    if (pts.length > 0) {
      // Shaded Area Under Curve
      ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
      ctx.beginPath();
      ctx.moveTo(mapX(pts[0].fpr), mapY(0));
      pts.forEach((p) => ctx.lineTo(mapX(p.fpr), mapY(p.tpr)));
      ctx.lineTo(mapX(pts[pts.length - 1].fpr), mapY(0));
      ctx.closePath();
      ctx.fill();

      // Curve line
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      pts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(mapX(p.fpr), mapY(p.tpr));
        else ctx.lineTo(mapX(p.fpr), mapY(p.tpr));
      });
      ctx.stroke();

      // Highlight point closest to active Mahalanobis threshold
      let nearest = pts[0];
      let minDiff = Infinity;
      pts.forEach((p) => {
        const d = Math.abs(p.threshold - activeThreshold);
        if (d < minDiff) {
          minDiff = d;
          nearest = p;
        }
      });

      const ax = mapX(nearest.fpr);
      const ay = mapY(nearest.tpr);
      ctx.beginPath();
      ctx.arc(ax, ay, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#fb7185';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 11px Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`Active τ≈${activeThreshold.toFixed(1)} (TPR=${Math.round(nearest.tpr * 100)}%, FPR=${Math.round(nearest.fpr * 100)}%)`, Math.min(W - 230, ax + 12), Math.max(padT + 14, ay + 4));
    }

    // AUROC badge
    ctx.fillStyle = '#0c1f18';
    ctx.strokeStyle = '#34d399';
    ctx.fillRect(W - 142, H - 82, 114, 34);
    ctx.strokeRect(W - 142, H - 82, 114, 34);
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 12px Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`AUROC = ${benchmarks.auroc.toFixed(3)}`, W - 85, H - 61);

    // Axis ticks & labels
    ctx.fillStyle = '#8fb0a1';
    ctx.font = '10px Menlo, monospace';
    ctx.textAlign = 'center';
    [0, 0.25, 0.5, 0.75, 1.0].forEach((v) => {
      ctx.fillText(v.toFixed(2), mapX(v), H - 24);
    });
    ctx.fillText('False Positive Rate (Known Misflagged as Unknown)', padL + plotW / 2, H - 8);

    ctx.textAlign = 'right';
    [0, 0.25, 0.5, 0.75, 1.0].forEach((v) => {
      ctx.fillText(v.toFixed(2), padL - 8, mapY(v) + 3);
    });
  }

  function renderAblations(canvas, benchmarks) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#040d0a';
    ctx.fillRect(0, 0, W, H);

    const ablations = benchmarks.ablations || [];
    const labels = {
      MULTIMODAL_FULL: { name: 'Full Multimodal', col: '#34d399' },
      AUDIO_ONLY: { name: 'Audio-Only (Cam Off)', col: '#38bdf8' },
      VISUAL_ONLY: { name: 'Camera-Only (Mic Off)', col: '#a78bfa' },
      STORM_NOISE: { name: 'Storm Noise (-6 dB)', col: '#eab308' },
    };

    const padL = 152;
    const padR = 54;
    const barW = W - padL - padR;

    ctx.fillStyle = '#8fb0a1';
    ctx.font = 'bold 11px Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('LIVE MODALITY DEGRADATION & NOISE ABLATION ACCURACY (%)', 16, 24);

    ablations.forEach((ab, idx) => {
      const y = 50 + idx * 54;
      const meta = labels[ab.mode] || { name: ab.mode, col: '#34d399' };

      ctx.fillStyle = '#e6f2ec';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(meta.name, padL - 12, y + 16);

      ctx.fillStyle = '#0c1f18';
      ctx.fillRect(padL, y, barW, 24);
      ctx.fillStyle = meta.col;
      ctx.fillRect(padL, y, (ab.accuracy / 100) * barW, 24);

      ctx.fillStyle = '#e6f2ec';
      ctx.font = 'bold 12px Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${ab.accuracy}%`, padL + (ab.accuracy / 100) * barW + 8, y + 16);

      ctx.fillStyle = '#5d7e6f';
      ctx.font = '10px Menlo, monospace';
      ctx.fillText(`n=${ab.evaluatedCount} tested`, padL, y + 38);
    });
  }

  return { renderRocCurve, renderAblations };
})();
