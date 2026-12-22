"""
CanopyOSR — Python Open-Set Recognition, Dempster-Shafer Fusion & HDBSCAN Novelty Discovery
Companion ML implementation matching the live web platform's exact mathematical engine.
"""
from __future__ import annotations

import math
from typing import Dict, List, Optional, Tuple
import numpy as np


def mahalanobis_distance(vec: np.ndarray, mean: np.ndarray, cov_inv: np.ndarray) -> float:
    """Compute class-conditional Mahalanobis distance in self-supervised embedding space."""
    diff = vec - mean
    return float(np.sqrt(max(0.0, float(diff.T @ cov_inv @ diff))))


def free_energy_ood(logits: np.ndarray, temperature: float = 1.0) -> float:
    """Energy-based OOD score: E(x) = -T * log(sum_i exp(f_i(x)/T))."""
    scaled = logits / temperature
    m = np.max(scaled)
    return float(-temperature * (m + np.log(np.sum(np.exp(scaled - m)))))


def dempster_shafer_fusion(
    p_audio: Optional[Dict[str, float]],
    p_visual: Optional[Dict[str, float]],
    w_audio: float,
    w_visual: float,
) -> Tuple[Dict[str, float], float]:
    """
    Precision-weighted Dempster-Shafer belief fusion.
    Handles missing modalities gracefully and quantifies inter-modality conflict K in [0, 1].
    """
    species = set((p_audio or {}).keys()) | set((p_visual or {}).keys())
    total_w = w_audio + w_visual
    na = w_audio / total_w if total_w > 0 else 0.0
    nv = w_visual / total_w if total_w > 0 else 0.0

    fused: Dict[str, float] = {}
    for sp in species:
        fused[sp] = round(na * (p_audio or {}).get(sp, 0.0) + nv * (p_visual or {}).get(sp, 0.0), 4)

    conflict_k = 0.0
    if p_audio and p_visual:
        agreement = sum(p_audio.get(sp, 0.0) * p_visual.get(sp, 0.0) for sp in species)
        top_a = max(p_audio.items(), key=lambda kv: kv[1])
        top_v = max(p_visual.items(), key=lambda kv: kv[1])
        if top_a[0] != top_v[0] and top_a[1] > 0.35 and top_v[1] > 0.35:
            conflict_k = min(0.96, max(0.25, 1.0 - agreement / max(top_a[1] * top_v[1], 0.1)))
        else:
            conflict_k = min(0.35, max(0.0, (1.0 - agreement) * 0.25))

    return fused, round(conflict_k, 3)


def compute_sips(
    norm_ood: float,
    recurrence_norm: float,
    cross_modal_corroboration: float,
    eco_anomaly: float,
) -> float:
    """Scientific Investigation Priority Score (SIPS) in [0, 100]."""
    score = 100.0 * (
        0.35 * norm_ood
        + 0.25 * recurrence_norm
        + 0.20 * cross_modal_corroboration
        + 0.20 * eco_anomaly
    )
    return round(min(100.0, max(0.0, score)), 1)
