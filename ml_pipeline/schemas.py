"""
CanopyOSR — Strict Pydantic v2 Data Structures for Multimodal Biodiversity OSR
Ooty Hacks 2026 — Mission 02: Beyond the Canopy
"""
from __future__ import annotations

from enum import Enum
from typing import Dict, List, Optional, Tuple
from pydantic import BaseModel, Field, model_validator


class DecisionState(str, Enum):
    """Exact 4-way Open-Set Recognition taxonomy required by Mission 02 (Section 4E)."""
    KNOWN_SPECIES = "KNOWN_SPECIES"
    POTENTIALLY_UNFAMILIAR_BIOLOGICAL = "POTENTIALLY_UNFAMILIAR_BIOLOGICAL"
    ENVIRONMENTAL_NOISE_ARTEFACT = "ENVIRONMENTAL_NOISE_ARTEFACT"
    AMBIGUOUS_LOW_CONFIDENCE = "AMBIGUOUS_LOW_CONFIDENCE"


class AcousticEvidence(BaseModel):
    clip_id: str
    snr_db: float = Field(..., description="Signal-to-noise ratio in dB after PCEN denoising")
    bio_signal_prob: float = Field(..., ge=0.0, le=1.0, description="Bio-vs-abiotic gate probability")
    overlapping_sources_count: int = Field(0, ge=0, description="Polyphonic vocalisation source count")
    peak_freq_khz: Tuple[float, float] = Field(..., description="Dominant frequency band [low, high] kHz")
    embedding: List[float] = Field(..., description="L2-normalized self-supervised acoustic embedding")
    top_k_known: Dict[str, float] = Field(default_factory=dict)
    mahalanobis_dist: Optional[float] = None
    energy_ood_score: Optional[float] = None


class VisualEvidence(BaseModel):
    image_id: str
    blur_laplacian_score: float = Field(..., ge=0.0, le=1.0, description="Normalized image sharpness")
    occlusion_ratio: float = Field(..., ge=0.0, le=1.0, description="Fraction of subject occluded")
    animal_detections_count: int = Field(0, ge=0, description="Multi-animal count via MegaDetector")
    embedding: List[float] = Field(..., description="L2-normalized BioCLIP/DINOv2 embedding")
    top_k_known: Dict[str, float] = Field(default_factory=dict)
    mahalanobis_dist: Optional[float] = None


class EcologicalContext(BaseModel):
    site_id: str
    latitude: float
    longitude: float
    elevation_m: float
    habitat_type: str
    timestamp_utc: str
    diel_phase: str = Field(..., pattern="^(dawn|day|dusk|night)$")
    weather: Optional[str] = None
    temp_c: Optional[float] = None


class ObservationRecord(BaseModel):
    """Unified missing-modality-safe observation schema."""
    observation_id: str
    acoustic: Optional[AcousticEvidence] = None
    visual: Optional[VisualEvidence] = None
    context: EcologicalContext
    modality_conflict_k: float = Field(0.0, ge=0.0, le=1.0, description="Dempster-Shafer conflict K")
    ecological_plausibility: float = Field(0.5, ge=0.0, le=1.0)
    decision_state: DecisionState
    assigned_species: Optional[str] = None
    novelty_cluster_id: Optional[str] = None
    calibrated_confidence: float = Field(..., ge=0.0, le=1.0)
    scientific_priority_score: float = Field(..., ge=0.0, le=100.0)
    explanation_trace: str

    @model_validator(mode="after")
    def enforce_no_forced_classification(self) -> "ObservationRecord":
        """Hard invariant: NEVER forcefully classify unknown/noise/ambiguous records into a species."""
        if self.decision_state != DecisionState.KNOWN_SPECIES and self.assigned_species is not None:
            raise ValueError(
                f"Invariant violated: assigned_species must be None when decision_state={self.decision_state}"
            )
        return self


class NoveltyCluster(BaseModel):
    """Unsupervised HDBSCAN biological cluster with optional cross-modal corroboration."""
    cluster_id: str
    member_observation_ids: List[str]
    distinct_sites: List[str]
    avg_elevation_m: float
    diel_phases: List[str]
    cross_modal_corroborated: bool
    avg_mahalanobis_ood: float
    avg_priority_score: float
    recommended_field_action: str
