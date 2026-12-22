/**
 * CanopyOSR — Archival Botanical UMAP Latent Space & HDBSCAN Cluster Visualizer
 */

window.CanopyClusterViz = (() => {
  let renderedPoints = [];

  function stateColor(state) {
    switch (state) {
      case 'KNOWN_SPECIES': return '#1c573f';
      case 'POTENTIALLY_UNFAMILIAR_BIOLOGICAL': return '#c84b31';
      case 'ENVIRONMENTAL_NOISE_ARTEFACT': return '#64748b';
      case 'AMBIGUOUS_LOW_CONFIDENCE': return '#b47b19';
      default: return '#166970';
    }
  }

  function render(canvas, state, selectedClusterId = null) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fbf9f3';
    ctx.fillRect(0, 0, W, H);

    const pad = 48;
    const mapX = (x) => pad + ((x + 8) / 16) * (W - pad * 2);
    const mapY = (y) => H - pad - ((y + 8) / 16) * (H - pad * 2);

    // Fine botanical graph-paper grid
    ctx.strokeStyle = 'rgba(191, 181, 160, 0.45)';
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
    ctx.fillStyle = '#7a8a80';
    ctx.font = '10.5px Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('UMAP Dimension 1 · Self-Supervised Acoustic–Visual Manifold', W / 2, H - 14);
    ctx.save();
    ctx.translate(16, H / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('UMAP Dimension 2', 0, 0);
    ctx.restore();

    // 1. Known Species Prototype Ellipses
    (state.taxonomy || []).forEach((sp) => {
      const px = mapX(sp.umapCenter[0]);
      const py = mapY(sp.umapCenter[1]);
      ctx.save();
      const isNew = Boolean(sp.newlyEnrolled);
      ctx.fillStyle = isNew ? 'rgba(22, 105, 112, 0.14)' : 'rgba(28, 87, 63, 0.06)';
      ctx.strokeStyle = isNew ? '#166970' : 'rgba(28, 87, 63, 0.35)';
      ctx.lineWidth = isNew ? 2 : 1;
      ctx.setLineDash(isNew ? [] : [4, 4]);
      ctx.beginPath();
      ctx.ellipse(px, py, 44, 34, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = isNew ? '#166970' : '#4e6157';
      ctx.font = isNew ? 'bold 10.5px Menlo, monospace' : '10px Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        isNew ? `★ ENROLLED: ${sp.commonName.slice(0, 18)}` : sp.commonName.split(' ').slice(0, 2).join(' '),
        px,
        py - 24
      );
      ctx.restore();
    });

    // 2. Abiotic Environmental Noise Zone
    const nx = mapX(-6.3);
    const ny = mapY(-6.1);
    ctx.save();
    ctx.fillStyle = 'rgba(100, 116, 139, 0.08)';
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.ellipse(nx, ny, 76, 48, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 10px Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ABIOTIC NOISE ZONE (FILTERED)', nx, ny + 60);
    ctx.restore();

    // 3. Discovered HDBSCAN Unknown Biological Clusters
    (state.clusters || []).forEach((cl) => {
      const cx = mapX(cl.centroid[0]);
      const cy = mapY(cl.centroid[1]);
      const isSelected = selectedClusterId === cl.clusterId;

      ctx.save();
      ctx.fillStyle = isSelected ? 'rgba(200, 75, 49, 0.18)' : 'rgba(200, 75, 49, 0.09)';
      ctx.strokeStyle = cl.crossModalCorroborated ? '#166970' : '#c84b31';
      ctx.lineWidth = isSelected ? 2.5 : 1.7;
      ctx.beginPath();
      ctx.arc(cx, cy, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#c84b31';
      ctx.font = 'bold 11px Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${cl.clusterId} (n=${cl.memberCount})`, cx, cy - 52);
      if (cl.crossModalCorroborated) {
        ctx.fillStyle = '#166970';
        ctx.font = 'bold 9.5px Menlo, monospace';
        ctx.fillText('AUDIO + CAMERA LINKED', cx, cy + 59);
      }
      ctx.restore();
    });

    // 4. Individual Observation Points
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
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();

      renderedPoints.push({ px, py, r: r + 5, obs });
    });
  }

  function findPointAt(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left) * (canvas.width / rect.width);
    const y = (clientY - rect.top) * (canvas.height / rect.height);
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
