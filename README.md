# CanopyOSR — Beyond the Canopy

**Ooty Hacks 2026 · Mission 02: Multimodal AI for Biodiversity Discovery & Unknown Species Recognition**

CanopyOSR is an open-set multimodal biodiversity intelligence platform designed for complex montane & tropical forest ecosystems (Nilgiris / Western Ghats). It fuses wildlife acoustic recordings, camera-trap imagery, and ecological metadata while **strictly refusing to forcefully classify unfamiliar species into predefined categories**.

---

## Core Innovations

1. **4-Way Open-Set Recognition (OSR) State Machine** (`engine/osr_math.js`, `ml_pipeline/schemas.py`):
   - `KNOWN_SPECIES` (in-distribution prototype match + ecological plausibility verification)
   - `POTENTIALLY_UNFAMILIAR_BIOLOGICAL` (passes bio-vs-noise gate, exceeds Mahalanobis OOD boundary $\tau$, strictly `assigned_species = null`)
   - `ENVIRONMENTAL_NOISE_ARTEFACT` (broadband rain, wind gusts, estate generator hum, glare/branch false triggers)
   - `AMBIGUOUS_LOW_CONFIDENCE` (severe blur/occlusion or high Dempster-Shafer cross-modal conflict $K$)
2. **Resilient Missing-Modality & Conflict Fusion**:
   - Precision-weighted Dempster-Shafer belief fusion gracefully marginalizes absent audio or absent camera-trap sensors and detects inter-modality conflicts.
3. **Cross-Modal Spatio-Temporal Novelty Clustering**:
   - Unsupervised density clustering over bio-gated unknown embeddings links recurring unfamiliar acoustic signatures and IR camera-trap morphotypes sharing GPS/elevation/diel windows into **Candidate Undescribed Taxa**.
4. **Scientific Investigation Priority Score (SIPS)**:
   $$\text{SIPS} = 100 \times (0.35\,N_{\text{ood}} + 0.25\,R_{\text{recur}} + 0.20\,M_{\text{cross}} + 0.20\,A_{\text{eco}})$$
5. **Adaption Labs (`adaptionlabs.ai`) Edge-Ready Reasoning Pipeline**:
   - Uses **Invent a Dataset** + **Adaptive Data** + **Tiny AutoScientist (<10B)** to co-optimize a compact, offline-ready ecological reasoning model tailored for remote forest monitoring stations, plus one-click Adaption JSONL export and live **Phase 2 Mid-Hackathon Update** ingestion.

---

## Quick Start (Zero Dependencies, Runs Offline)

```bash
cd canopy-osr
node server.js
```

Open **http://localhost:3000** in your browser.

### Optional: Connect Live Adaption Labs SDK
```bash
cd ml_pipeline
pip install -r requirements.txt
export ADAPTION_API_KEY="your-key-from-adaptionlabs.ai"
python3 adaption_pipeline.py
```

---

## Project Structure

- `server.js` — Full-stack REST API (`/api/state`, `/api/evaluate`, `/api/export/adaption-jsonl`) & static dashboard host
- `engine/data_structures.js` — Nilgiris taxonomic reference priors, elevation/diel niches & latent prototypes
- `engine/osr_math.js` — Mahalanobis OOD distance, Free-Energy OOD, Dempster-Shafer fusion, Ecological plausibility, SIPS & novelty clustering
- `engine/dataset_seed.js` — Phase 1 baseline (18 observations across all 8 edge cases) + Phase 2 mid-hackathon update pack
- `engine/adaption_client.js` — Adaption Labs AutoScientist (<10B) ecological reasoning policy & JSON verdict builder
- `public/` — Interactive biodiversity intelligence dashboard (Mel-Spectrograms + Web Audio, Camera-Trap Inspector, UMAP/HDBSCAN Latent Manifold, Elevation×Diel Niche Map, Live Stress-Tester & Real File Upload)
- `ml_pipeline/` — Companion Python Pydantic v2 schemas, NumPy OSR math, and official Adaption Labs SDK pipeline
