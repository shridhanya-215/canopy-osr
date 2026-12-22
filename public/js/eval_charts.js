/**
 * CanopyOSR — Archival Monograph Scientific Evaluation Charts:
 *  1. Open-Set OOD ROC Curve + Active Threshold Operating Point
 *  2. 10-Bin Reliability / Calibration Curve (5-Fold CAL Occupancy CV)
 *  3. Modality Resilience Ablation Bars
 */

window.CanopyEvalCharts = (() => {
  function renderRocCurve(canvas, benchmarks, activeThreshold) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fbf9f3';
    ctx.fillRect(0, 0, W, H);

    const padL = 52;
    const padR = 24;
    const padT = 24;
    const padB = 40;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const mapX = (fpr) => padL + fpr * plotW;
    const mapY = (tpr) => padT + (1 - tpr) * plotH;

    ctx.strokeStyle = 'rgba(191, 181, 160, 0.55)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const v = i * 0.25;
      ctx.beginPath(); ctx.moveTo(mapX(v), padT); ctx.lineTo(mapX(v), padT + plotH); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(padL, mapY(v)); ctx.lineTo(padL + plotW, mapY(v)); ctx.stroke();
    }

    ctx.strokeStyle = '#94a3b8';
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(mapX(0), mapY(0)); ctx.lineTo(mapX(1), mapY(1)); ctx.stroke();
    ctx.setLineDash([]);

    const pts = benchmarks.rocPoints || [];
    if (pts.length > 0) {
      ctx.fillStyle = 'rgba(28, 87, 63, 0.11)';
      ctx.beginPath();
      ctx.moveTo(mapX(pts[0].fpr), mapY(0));
      pts.forEach((p) => ctx.lineTo(mapX(p.fpr), mapY(p.tpr)));
      ctx.lineTo(mapX(pts[pts.length - 1].fpr), mapY(0));
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#1c573f';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(mapX(p.fpr), mapY(p.tpr)) : ctx.lineTo(mapX(p.fpr), mapY(p.tpr))));
      ctx.stroke();

      let nearest = pts[0];
      let minDiff = Infinity;
      pts.forEach((p) => {
        const d = Math.abs(p.threshold - activeThreshold);
        if (d < minDiff) { minDiff = d; nearest = p; }
      });

      const ax = mapX(nearest.fpr);
      const ay = mapY(nearest.tpr);
      ctx.beginPath(); ctx.arc(ax, ay, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#c84b31'; ctx.fill();
      ctx.strokeStyle = '#fffdf8'; ctx.lineWidth = 2; ctx.stroke();

      ctx.fillStyle = '#c84b31';
      ctx.font = 'bold 11px Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`Active τ=${activeThreshold.toFixed(1)} (TPR ${Math.round(nearest.tpr * 100)}%, FPR ${Math.round(nearest.fpr * 100)}%)`, Math.min(W - 235, ax + 12), Math.max(padT + 14, ay + 4));
    }

    ctx.fillStyle = '#fffdf8';
    ctx.strokeStyle = '#1c573f';
    ctx.fillRect(W - 140, H - 80, 112, 32);
    ctx.strokeRect(W - 140, H - 80, 112, 32);
    ctx.fillStyle = '#1c573f';
    ctx.font = 'bold 12px Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`AUROC ${benchmarks.auroc.toFixed(3)}`, W - 84, H - 60);

    ctx.fillStyle = '#56685e';
    ctx.font = '10px Menlo, monospace';
    ctx.textAlign = 'center';
    [0, 0.25, 0.5, 0.75, 1.0].forEach((v) => ctx.fillText(v.toFixed(2), mapX(v), H - 22));
    ctx.fillText('False Positive Rate (Known Misflagged as Unknown)', padL + plotW / 2, H - 6);
    ctx.textAlign = 'right';
    [0, 0.25, 0.5, 0.75, 1.0].forEach((v) => ctx.fillText(v.toFixed(2), padL - 8, mapY(v) + 3));
  }

  function renderCalibrationCurve(canvas, cvMetrics) {
    if (!canvas || !cvMetrics) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fbf9f3';
    ctx.fillRect(0, 0, W, H);

    const padL = 52;
    const padR = 24;
    const padT = 24;
    const padB = 40;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const mapX = (v) => padL + v * plotW;
    const mapY = (v) => padT + (1 - v) * plotH;

    ctx.strokeStyle = 'rgba(191, 181, 160, 0.55)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const v = i * 0.25;
      ctx.beginPath(); ctx.moveTo(mapX(v), padT); ctx.lineTo(mapX(v), padT + plotH); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(padL, mapY(v)); ctx.lineTo(padL + plotW, mapY(v)); ctx.stroke();
    }

    // Ideal calibration diagonal
    ctx.strokeStyle = '#94a3b8';
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(mapX(0), mapY(0)); ctx.lineTo(mapX(1), mapY(1)); ctx.stroke();
    ctx.setLineDash([]);

    const bins = (cvMetrics.calibrationBins || []).filter((b) => b.count > 0);
    if (bins.length > 0) {
      ctx.strokeStyle = '#166970';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      bins.forEach((b, i) => (i === 0 ? ctx.moveTo(mapX(b.meanPred), mapY(b.actualRate)) : ctx.lineTo(mapX(b.meanPred), mapY(b.actualRate))));
      ctx.stroke();

      bins.forEach((b) => {
        ctx.beginPath();
        ctx.arc(mapX(b.meanPred), mapY(b.actualRate), 5, 0, Math.PI * 2);
        ctx.fillStyle = '#166970';
        ctx.fill();
        ctx.strokeStyle = '#fffdf8';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      });
    }

    ctx.fillStyle = '#fffdf8';
    ctx.strokeStyle = '#166970';
    ctx.fillRect(W - 154, H - 80, 126, 32);
    ctx.strokeRect(W - 154, H - 80, 126, 32);
    ctx.fillStyle = '#166970';
    ctx.font = 'bold 11.5px Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`ECE = ${(cvMetrics.ece || 0).toFixed(3)}`, W - 91, H - 60);

    ctx.fillStyle = '#56685e';
    ctx.font = '10px Menlo, monospace';
    ctx.textAlign = 'center';
    [0, 0.25, 0.5, 0.75, 1.0].forEach((v) => ctx.fillText(v.toFixed(2), mapX(v), H - 22));
    ctx.fillText('Predicted Occupancy Probability (5-Fold Out-of-Sample CAL)', padL + plotW / 2, H - 6);
    ctx.textAlign = 'right';
    [0, 0.25, 0.5, 0.75, 1.0].forEach((v) => ctx.fillText(v.toFixed(2), padL - 8, mapY(v) + 3));
  }

  function renderAblations(canvas, benchmarks) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fbf9f3';
    ctx.fillRect(0, 0, W, H);

    const ablations = benchmarks.ablations || [];
    const labels = {
      MULTIMODAL_FULL: { name: 'Full Multimodal', col: '#1c573f' },
      AUDIO_ONLY: { name: 'Audio-Only (Cam Off)', col: '#166970' },
      VISUAL_ONLY: { name: 'Camera-Only (Mic Off)', col: '#7c3aed' },
      STORM_NOISE: { name: 'Storm Noise (-6 dB)', col: '#b47b19' },
    };

    const padL = 152;
    const padR = 54;
    const barW = W - padL - padR;

    ctx.fillStyle = '#4e6157';
    ctx.font = 'bold 10.5px Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('SENSOR DEGRADATION ABLATION ACCURACY (%)', 16, 22);

    ablations.forEach((ab, idx) => {
      const y = 46 + idx * 54;
      const meta = labels[ab.mode] || { name: ab.mode, col: '#1c573f' };
      ctx.fillStyle = '#15251e';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(meta.name, padL - 12, y + 16);

      ctx.fillStyle = '#efeae0';
      ctx.fillRect(padL, y, barW, 24);
      ctx.fillStyle = meta.col;
      ctx.fillRect(padL, y, (ab.accuracy / 100) * barW, 24);

      ctx.fillStyle = '#15251e';
      ctx.font = 'bold 12px Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${ab.accuracy}%`, padL + (ab.accuracy / 100) * barW + 8, y + 16);
    });
  }

  return { renderRocCurve, renderCalibrationCurve, renderAblations };
})();
