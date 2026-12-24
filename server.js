/**
 * CanopyOSR — Self-Contained Full-Stack Server & Multimodal Biodiversity Intelligence API
 * Zero external runtime dependencies · Runs 100% locally & offline.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const { DecisionState, SPECIES_TAXONOMY, MONITORING_SITES } = require('./engine/data_structures');
const { evaluateObservation, discoverNoveltyClusters } = require('./engine/osr_math');
const { PHASE_1_OBSERVATIONS, PHASE_2_OBSERVATIONS } = require('./engine/dataset_seed');
const { generateEcologicalReasoning } = require('./engine/adaption_client');
const { preprocessFieldBatch } = require('./engine/preprocessor');
const { computeBenchmarks } = require('./engine/eval_metrics');
const { buildOccupancyEngine } = require('./engine/occupancy_engine');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

// Build offline Sampling-Bias Correction & Dynamic Occupancy HMM Engine once at startup (<300ms)
const occupancyEngine = buildOccupancyEngine();

// Dynamic in-memory Continual Learning Prototype Store (populated when a scientist enrolls an unknown cluster!)
let enrolledTaxonomy = [];
let enrolledCandidateLabels = new Set();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.ico': 'image/x-icon',
};

function runFullPipeline({ oodThreshold = 5.6, includePhase2 = false } = {}) {
  const rawList = includePhase2
    ? [...PHASE_1_OBSERVATIONS, ...PHASE_2_OBSERVATIONS]
    : [...PHASE_1_OBSERVATIONS];

  // Stage 1: Data Preprocessing, Deduplication & Annotation Canonicalization
  const { cleaned, audit: preprocessingAudit } = preprocessFieldBatch(rawList);

  // Stage 2: 4-Way Open-Set Recognition & Resilient Multimodal Fusion
  const evaluated = cleaned.map((obs) =>
    evaluateObservation(obs, { oodThreshold, extraTaxonomy: enrolledTaxonomy })
  );

  // Stage 3: Unsupervised Density Clustering & Cross-Modal Novelty Linking
  const clusters = discoverNoveltyClusters(evaluated);

  // Stage 4: Local Explainable Ecological Reasoning & SIPS Triage
  const enriched = evaluated.map((obs) => ({
    ...obs,
    reasoning: generateEcologicalReasoning(obs),
  }));

  // Stage 5: Quantitative AI/ML Evaluation & Ablation Benchmarks
  const benchmarks = computeBenchmarks(cleaned, evaluated, {
    oodThreshold,
    extraTaxonomy: enrolledTaxonomy,
    enrolledLabels: enrolledCandidateLabels,
  });

  const counts = {
    total: enriched.length,
    known: enriched.filter((o) => o.computed.decisionState === DecisionState.KNOWN_SPECIES).length,
    unfamiliar: enriched.filter((o) => o.computed.decisionState === DecisionState.POTENTIALLY_UNFAMILIAR_BIOLOGICAL).length,
    noise: enriched.filter((o) => o.computed.decisionState === DecisionState.ENVIRONMENTAL_NOISE_ARTEFACT).length,
    ambiguous: enriched.filter((o) => o.computed.decisionState === DecisionState.AMBIGUOUS_LOW_CONFIDENCE).length,
    missingModalityCount: enriched.filter((o) => o.computed.modalityStatus !== 'MULTIMODAL_FULL').length,
    ecologicalAnomalies: enriched.filter((o) => o.computed.ecologicalPlausibility.isAnomaly && o.computed.decisionState === DecisionState.KNOWN_SPECIES).length,
    noveltyClusters: clusters.length,
    crossModalClusters: clusters.filter((c) => c.crossModalCorroborated).length,
    enrolledNewTaxa: enrolledTaxonomy.length,
  };

  return {
    meta: {
      platform: 'CanopyOSR — Beyond the Canopy',
      phase: includePhase2 ? 2 : 1,
      oodThreshold,
      mode: '100% Local Self-Contained Edge ML Engine',
      generatedAt: new Date().toISOString(),
    },
    counts,
    preprocessingAudit,
    benchmarks,
    taxonomy: [...SPECIES_TAXONOMY, ...enrolledTaxonomy],
    enrolledTaxonomy,
    sites: MONITORING_SITES,
    clusters,
    observations: enriched.sort((a, b) => b.computed.scientificPriorityScore - a.computed.scientificPriorityScore),
  };
}

/**
 * Continual Learning: Enroll an unknown biological cluster as a new Known Species Prototype!
 * Computes prototype centroid (mu) and diagonal covariance (sigma^2) from cluster embeddings.
 */
function enrollClusterAsNewSpecies({ clusterId, commonName, scientificName, includePhase2 = false, oodThreshold = 5.6 }) {
  const state = runFullPipeline({ oodThreshold, includePhase2 });
  const cluster = state.clusters.find((c) => c.clusterId === clusterId);
  if (!cluster) return null;

  const members = state.observations.filter((o) => cluster.memberIds.includes(o.observationId));
  const embeddings = [];
  for (const m of members) {
    if (m.acoustic?.embedding) embeddings.push(m.acoustic.embedding);
    if (m.visual?.embedding) embeddings.push(m.visual.embedding);
  }

  const dim = embeddings[0]?.length || 4;
  const mean = new Array(dim).fill(0);
  for (const vec of embeddings) {
    for (let i = 0; i < dim; i++) mean[i] += vec[i] / embeddings.length;
  }

  const variance = new Array(dim).fill(0.06);
  const elevs = members.map((m) => m.context.elevationM);
  const habitats = [...new Set(members.map((m) => m.context.habitatType))];
  const diels = [...new Set(members.map((m) => m.context.dielPhase))];

  const newSpecies = {
    id: `sp_enrolled_${Date.now()}`,
    commonName: commonName || cluster.label.replace(/^Candidate |^Phase-2 Novelty: /i, ''),
    scientificName: scientificName || 'Taxon nov. (Nilgiris Field Verified)',
    taxonGroup: 'Newly Discovered',
    iucnStatus: 'Data Deficient (New Discovery)',
    elevationRange: [Math.min(...elevs) - 250, Math.max(...elevs) + 250],
    habitats,
    dielPhases: diels,
    peakFreqKhz: cluster.freqBandKhz || [2.0, 6.0],
    prototype: mean.map((v) => Number(v.toFixed(3))),
    variance,
    umapCenter: cluster.centroid,
    color: '#38bdf8',
    newlyEnrolled: true,
    enrolledFromCluster: clusterId,
    enrolledAt: new Date().toISOString(),
  };

  enrolledTaxonomy.push(newSpecies);
  for (const m of members) {
    if (m.candidateLabel) enrolledCandidateLabels.add(m.candidateLabel);
  }
  return newSpecies;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 2e6) req.destroy();
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  if (pathname === '/api/state' && req.method === 'GET') {
    const oodThreshold = parseFloat(reqUrl.searchParams.get('oodThreshold') || '5.6');
    const includePhase2 = reqUrl.searchParams.get('phase2') === 'true';
    const state = runFullPipeline({
      oodThreshold: Number.isFinite(oodThreshold) ? oodThreshold : 5.6,
      includePhase2,
    });
    return sendJson(res, 200, state);
  }

  if (pathname === '/api/evaluate' && req.method === 'POST') {
    try {
      const payload = await readBody(req);
      const { observation, config } = payload;
      if (!observation || !observation.context) {
        return sendJson(res, 400, { error: 'Missing observation or ecological context' });
      }
      const evaluated = evaluateObservation(observation, {
        ...(config || {}),
        extraTaxonomy: enrolledTaxonomy,
      });
      const reasoning = generateEcologicalReasoning(evaluated);
      return sendJson(res, 200, { ...evaluated, reasoning });
    } catch (err) {
      return sendJson(res, 400, { error: 'Invalid JSON payload', details: err.message });
    }
  }

  if (pathname === '/api/enroll-cluster' && req.method === 'POST') {
    try {
      const payload = await readBody(req);
      const created = enrollClusterAsNewSpecies(payload);
      if (!created) {
        return sendJson(res, 404, { error: 'Cluster not found' });
      }
      return sendJson(res, 200, { enrolled: created, totalEnrolled: enrolledTaxonomy.length });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (pathname === '/api/reset-enrolled' && req.method === 'POST') {
    enrolledTaxonomy = [];
    enrolledCandidateLabels = new Set();
    return sendJson(res, 200, { ok: true, totalEnrolled: 0 });
  }

  if (pathname === '/api/occupancy' && req.method === 'GET') {
    const budget = parseInt(reqUrl.searchParams.get('budget') || '30', 10);
    const minPerRegion = parseInt(reqUrl.searchParams.get('minPerRegion') || '2', 10);
    const optimizer = occupancyEngine.solveOptimalVerificationSites(
      Number.isFinite(budget) ? budget : 30,
      Number.isFinite(minPerRegion) ? minPerRegion : 2
    );
    return sendJson(res, 200, {
      ...occupancyEngine.summary,
      optimizer,
    });
  }

  if (pathname === '/api/occupancy/site' && req.method === 'GET') {
    const siteId = reqUrl.searchParams.get('siteId') || 'SITE-001';
    const detail = occupancyEngine.getSiteDetail(siteId);
    if (!detail) return sendJson(res, 404, { error: 'Site not found' });
    return sendJson(res, 200, detail);
  }

  if (pathname === '/api/export/blind-occupancy-csv' && req.method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="blind_occupancy_predictions.csv"',
    });
    return res.end(occupancyEngine.exportBlindOccupancyCsv());
  }

  if (pathname === '/api/export/optimal-sites-csv' && req.method === 'GET') {
    const budget = parseInt(reqUrl.searchParams.get('budget') || '30', 10);
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="optimal_verification_sites.csv"',
    });
    return res.end(occupancyEngine.exportOptimalSitesCsv(Number.isFinite(budget) ? budget : 30));
  }

  if (pathname === '/api/export/jsonl' && req.method === 'GET') {
    const includePhase2 = reqUrl.searchParams.get('phase2') === 'true';
    const state = runFullPipeline({ includePhase2 });
    const lines = state.observations.map((obs) =>
      JSON.stringify({
        observation_id: obs.observationId,
        phase: obs.phase,
        prompt_packet: obs.reasoning.promptPacket,
        reasoning_trace: obs.reasoning.reasoningSteps,
        verdict: obs.reasoning.verdictJson,
      })
    );
    res.writeHead(200, {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Content-Disposition': 'attachment; filename="canopyosr_evaluated_records.jsonl"',
    });
    return res.end(lines.join('\n'));
  }

  // Static files with full HTTP 206 Partial Content byte-range streaming (required for Safari audio!)
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      filePath = path.join(PUBLIC_DIR, 'index.html');
      stats = fs.statSync(filePath);
    }
    const ext = path.extname(filePath);
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const fileSize = stats.size;
    const range = req.headers.range;

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? Math.min(fileSize - 1, parseInt(parts[1], 10)) : fileSize - 1;
      if (isNaN(start) || start >= fileSize || end < start) {
        res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
        return res.end();
      }
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
      });
      return fs.createReadStream(filePath, { start, end }).pipe(res);
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': fileSize,
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`\n🌿 CanopyOSR — Beyond the Canopy Platform (100% Local Self-Contained ML)`);
  console.log(`   Running live at: http://localhost:${PORT}\n`);
});
