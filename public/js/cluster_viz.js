/**
 * CanopyOSR — Interactive 2D Self-Supervised UMAP Latent Space & HDBSCAN Novelty Cluster Visualizer
 */

window.CanopyClusterViz = (() => {
  let renderedPoints = [];

  function stateColor(state) {
    switch (state) {
      case 'KNOWN_SPECIES': return '#34d399';
      case 'POTENTIALLY_UNFAMILIAR_BIOLOGICAL': return '#fb7185';
      case 'ENVIRONMENTAL_NOISE_ARTEFACT': return '#94a3b8';
      case 'AMBIGUOUS_LOW_CONFIDENCE': return '#eab308';
      default: return '#38bdf8';
    }
  }

  function render(canvas, state, selectedClusterId = null) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Subtle scientific grid background
    ctx.fillStyle = '#040d0a';
    ctx.fillRect(0, 0, W, H);

    const pad = 48;
    const mapX = (x) => pad + ((x + 8) / 16) * (W - pad * 2);
    const mapY = (y) => H - pad - ((y + 8) / 16) * (H - pad * 2);

    ctx.strokeStyle = 'rgba(30, 66, 52, 0.45)';
    ctx.lineWidth = 1;
    for (let v = -6; v <= 6; v += 2) {
      ctx.beginPath();
      ctx.moveTo(mapX(v), pad);
      ctx.lineTo(mapX(v), H - pad);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pad, mapY(v));
      ctx.lineTo(W - pad, mapY(v));
      ctx.stroke();
    }

    // Axis labels
    ctx.fillStyle = '#5d7e6f';
    ctx.font = '11px Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('UMAP Dimension 1 (Acoustic-Visual Self-Supervised Manifold)', W / 2, H - 14);
    ctx.save();
    ctx.translate(16, H / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('UMAP Dimension 2', 0, 0);
    ctx.restore();

    // 1. Draw Known Species Prototype Ellipses (including dynamically enrolled new taxa!)
    (state.taxonomy || []).forEach((sp) => {
      const px = mapX(sp.umapCenter[0]);
      const py = mapY(sp.umapCenter[1]);
      ctx.save();
      const isNew = Boolean(sp.newlyEnrolled);
      ctx.fillStyle = isNew ? 'rgba(56, 189, 248, 0.13)' : 'rgba(52, 211, 153, 0.06)';
      ctx.strokeStyle = isNew ? '#38bdf8' : 'rgba(52, 211, 153, 0.28)';
      ctx.lineWidth = isNew ? 2 : 1;
      ctx.setLineDash(isNew ? [] : [4, 4]);
      ctx.beginPath();
      ctx.ellipse(px, py, 44, 34, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // Prototype label
      ctx.fillStyle = isNew ? '#38bdf8' : 'rgba(52, 211, 153, 0.72)';
      ctx.font = isNew ? 'bold 10.5px Menlo, monospace' : '10px Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        isNew ? `★ ENROLLED: ${sp.commonName.slice(0, 18)}` : sp.commonName.split(' ').slice(0, 2).join(' '),
        px,
        py - 24
      );
      ctx.restore();
    });

    // 2. Draw Abiotic Environmental Noise Zone
    const nx = mapX(-6.3);
    const ny = mapY(-6.1);
    ctx.save();
    ctx.fillStyle = 'rgba(148, 163, 184, 0.07)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.ellipse(nx, ny, 76, 48, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ABIOTIC NOISE ZONE (FILTERED)', nx, ny + 60);
    ctx.restore();

    // 3. Draw Discovered HDBSCAN Unknown Biological Clusters + Cross-Modal Halo
    (state.clusters || []).forEach((cl) => {
      const cx = mapX(cl.centroid[0]);
      const cy = mapY(cl.centroid[1]);
      const isSelected = selectedClusterId === cl.clusterId;

      ctx.save();
      ctx.fillStyle = isSelected ? 'rgba(251, 113, 133, 0.22)' : 'rgba(251, 113, 133, 0.11)';
      ctx.strokeStyle = cl.crossModalCorroborated ? '#38bdf8' : '#fb7185';
      ctx.lineWidth = isSelected ? 2.5 : 1.7;
      ctx.beginPath();
      ctx.arc(cx, cy, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cluster Label Badge
      ctx.fillStyle = '#fb7185';
      ctx.font = 'bold 11px Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${cl.clusterId} (n=${cl.memberCount})`, cx, cy - 52);
      if (cl.crossModalCorroborated) {
        ctx.fillStyle = '#38bdf8';
        ctx.font = '10px Menlo, monospace';
        ctx.fillText('CROSS-MODAL LINKED', cx, cy + 59);
      }
      ctx.restore();
    });

    // 4. Draw Individual Observations
    renderedPoints = [];
    (state.observations || []).forEach((obs) => {
      const [ux, uy] = obs.umapCoords || [0, 0];
      const px = mapX(ux);
      const py = mapY(uy);
      const col = stateColor(obs.computed.decisionState);
      const r = obs.computed.decisionState === 'POTENTIALLY_UNFAMILIAR_BIOLOGICAL' ? 7 : 5.5;

      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = obs.phase === 2 ? '#fde047' : '#040d0a';
      ctx.lineWidth = obs.phase === 2 ? 2.2 : 1.5;
      ctx.stroke();
      ctx.restore();

      renderedPoints.push({ px, py, r: r + 5, obs });
    });
  }

  function findPointAt(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;

    let best = null;
    let bestD = Infinity;
    for (const pt of renderedPoints) {
      const d = Math.hypot(pt.px - x, pt.py - y);
      if (d <= pt.r + 6 && d < bestD) {
        best = pt.obs;
        bestD = d;
      }
    }
    return best;
  }

  return { render, findPointAt };
})();
