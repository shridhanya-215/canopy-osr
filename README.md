# CanopyOSR — Beyond the Canopy

**Ooty Hacks 2026 · Mission 02: Multimodal AI for Biodiversity Discovery, Unknown Species Recognition & Sampling-Bias Corrected Ecological Intelligence**

CanopyOSR is a 100% offline-capable, zero-dependency multimodal biodiversity observatory built for complex montane forest ecosystems (Nilgiris / Western Ghats). It unifies **4-way Open-Set Recognition (OSR)** across bioacoustics, camera-trap imagery, and ecological priors with **Sampling-Bias Corrected Dynamic Occupancy Modeling** and **Constrained Field-Verification Optimization**.

---

## Core AI / ML Architecture & Innovations

### 1. Strict 4-Way Open-Set Recognition & Resilient Multimodal Fusion (`engine/osr_math.js`, `ml_pipeline/schemas.py`)
- **Zero Forced-Classification Invariant (`0.0%` violations):** Strictly routes observations into `KNOWN_SPECIES`, `POTENTIALLY_UNFAMILIAR_BIOLOGICAL`, `ENVIRONMENTAL_NOISE_ARTEFACT`, or `AMBIGUOUS_LOW_CONFIDENCE` — guaranteeing `assigned_species = null` for every unfamiliar, ambiguous, or artefact capture.
- **Class-Conditional Mahalanobis + Free-Energy OOD Detection:** Jointly models acoustic and visual embedding manifolds against taxonomic prototype centroids and diagonal covariances.
- **Precision-Weighted Dempster–Shafer Belief Fusion:** Dynamically reweights sensor streams when audio or camera channels fail (`AUDIO_ONLY_DEGRADED` / `VISUAL_ONLY_DEGRADED`) and quantifies inter-modal conflict mass ($K$) when acoustic and camera sensors disagree.
- **Ecological Plausibility Gate & Scientific Investigation Priority Score (SIPS):** Evaluates elevation-niche and diel-activity priors to surface range-shift anomalies and ranks unusual discoveries by OOD novelty, cluster recurrence, cross-modal corroboration, and ecological anomaly.

### 2. Unsupervised Novelty Discovery & Continual Prototype Enrollment (`engine/osr_math.js`, `server.js`)
- Density clustering over bio-gated unknown embeddings groups recurring unfamiliar vocalisations and IR morphotypes into **Candidate Undescribed Taxa**.
- **Live Continual Enrollment (`/api/enroll-cluster`):** Scientists can promote validated novelty clusters into new in-distribution taxonomic prototypes (`mu`, `sigma^2`) in real time and watch the decision manifold update immediately.

### 3. Sampling-Bias Corrected Dynamic Occupancy HMM (`engine/occupancy_engine.js`)
- **Automated Multi-Source Data Cleaning:** Ingests all 6 official multi-wave monitoring CSVs (`data/ghost_population/`, 58,637 detector records, 5,864 surveys, 492 habitat rows, 120 sites, 10 species) — removing `1,153` duplicates, isolating `443` zero-active-minute sensor outages, repairing `476` percentage/boolean formatting issues and `500` out-of-range measurements, and normalizing `456` casing/whitespace variants.
- **CAL-Only Calibrated Development & Blind Generalization:** Trains calibrated replicate log-likelihood ratios and a Forward–Backward Dynamic Occupancy HMM strictly on the 60 `CAL` sites (`2,400` labels) via 5-fold out-of-sample cross-validation:
  - **AUROC:** `0.9513` | **Accuracy:** `87.8%` (vs. `74.3%` naive) | **Brier Score:** `0.0871` (vs. `0.2571` naive, **`-66.1%` error reduction**) | **Calibration ECE:** `0.0187`
  - All 60 `BLIND` sites (`2,400` site × species × wave posteriors) are evaluated strictly independently of hidden ground truth.
- **Separating Genuine Losses from Observation Artifacts (BLIND Sites, W0 → W3):**
  - **SOUTH (Misleading Increase — Firmware `F2` Bias):** Naive `+11.5%` spike vs. True `-4.2%` (100% `F2` rollout; `F2` FPR `8.8%` vs. `F1` `3.9%`).
  - **NORTH (Exaggerated Drop — Coverage Collapse):** Naive `-16.5%` vs. True `-11.0%` (`16.9%` sensor outages & halved active minutes).
  - **CENTRAL (Genuine Severe Ecological Loss):** True `-8.4%` vs. Naive `-6.0%` (`-19.7%` canopy collapse, partially masked by `33%` `F2` false positives).

### 4. Exact Multi-Region Constrained Field-Verification Optimizer (`engine/occupancy_engine.js`)
- Exact Dynamic Programming knapsack solver maximizing scientific information value (posterior uncertainty × conservation priority × decline risk) under a **30-unit resource budget** with **$\ge 2$ sites per region**:
  - Selects **21 optimal `BLIND` sites** at **`30 / 30` units** across **`NORTH: 8`**, **`CENTRAL: 5`**, **`SOUTH: 8`** (total value `385.8`).

---

## Interactive Observatory UI (`public/`)
- **Observatory:** Live 120-station regional map with animated `W0 → W3` playback, `Raw Sensors` ↔ `AI Bias-Corrected` toggle, glowing 30-unit expedition route, and click-any-station `10 species × 4 waves` posterior inspector.
- **Live Scanner:** Real-time browser microphone 60fps FFT waterfall spectrogram, drag-and-drop audio/image testing, interactive bioacoustic mel-spectrograms with synchronized audio playback, Grad-CAM & bounding-box camera-trap inspector, and adjustable Mahalanobis threshold ($\tau$).
- **Species Discovery:** Interactive latent embedding manifold, novelty cluster cards, and live one-click continual prototype enrollment.
- **Analytics & Data:** Data cleaning audit, CAL 5-fold CV & reliability calibration curve, naive vs. bias-corrected regional/species trends, interactive 30-unit optimizer, and one-click CSV/JSONL exports.

---

## Quick Start (Zero Dependencies · 100% Offline)

```bash
node server.js
```

Open **http://localhost:3000** in your browser. Core occupancy & OSR engines build offline in under `300 ms`.

### Key API & Export Endpoints
- `GET /api/state?oodThreshold=5.6` — Full multimodal OSR state, clusters, and benchmarks
- `POST /api/evaluate` — Live multimodal / audio-only / visual-only inference
- `POST /api/enroll-cluster` — Continual prototype enrollment for discovered novelty clusters
- `GET /api/occupancy?budget=30&minPerRegion=2` — Bias-corrected occupancy trends, CV metrics & DP site plan
- `GET /api/occupancy/site?siteId=SITE-114` — Per-site `10 × 4` posterior matrix (ground truth hidden on `BLIND` sites)
- `GET /api/export/optimal-sites-csv?budget=30` — Download 21 optimal `BLIND` verification sites (`30/30` units)
- `GET /api/export/blind-occupancy-csv` — Download all `2,400` `BLIND` site × species × wave probabilities & uncertainties

---

## Repository Structure

```text
canopy-osr/
├── server.js                    # Zero-dependency offline HTTP server & REST API (HTTP 206 media streaming)
├── data/ghost_population/       # Official 6 multi-source CSV datasets (58,637 detector records, 120 sites)
├── engine/
│   ├── occupancy_engine.js      # Offline cleaning, CAL 5-fold CV, Forward-Backward HMM & 30-unit DP optimizer
│   ├── osr_math.js              # Mahalanobis/Energy OOD, Dempster-Shafer fusion, SIPS & novelty clustering
│   ├── data_structures.js       # Western Ghats taxonomic priors, elevation/diel niches & latent prototypes
│   ├── preprocessor.js          # Multimodal batch deduplication & schema normalization
│   ├── eval_metrics.js          # Confusion matrix, macro-F1, AUROC, silhouette & ablation benchmarks
│   ├── dataset_seed.js          # 12 unique Western Ghats multimodal captures across all 4 OSR states
│   └── adaption_client.js       # Local offline explainable ecological verdict generator
├── public/                      # Custom Living Observatory frontend (HTML5 Canvas, Web Audio, zero frameworks)
└── ml_pipeline/                 # Companion Python Pydantic v2 schemas & NumPy OSR reference implementation
```
