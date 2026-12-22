"""
CanopyOSR — Official Adaption Labs (adaptionlabs.ai) Python SDK Pipeline
Workflow:
  1. Invent a zero-seed Ecological Plausibility, Open-Set Abstention & Triage dataset
  2. Export locally for versioned reproducibility
  3. Launch AutoScientist (Tiny <10B + Reasoning) for edge-deployable forest monitoring
"""
from __future__ import annotations

import os
import time
from pathlib import Path


def run_adaption_workflow(rows: int = 500) -> None:
    try:
        from adaption import AdaptionClient
    except ImportError as exc:
        raise SystemExit(
            "Install the Adaption Labs SDK first: pip install adaption\n"
            "Then export ADAPTION_API_KEY=<your_key> from https://adaptionlabs.ai/app"
        ) from exc

    api_key = os.environ.get("ADAPTION_API_KEY")
    if not api_key:
        raise SystemExit("Missing ADAPTION_API_KEY environment variable.")

    prompt_path = Path(__file__).parent / "prompts" / "invent_ecological_osr.txt"
    dataset_prompt = prompt_path.read_text(encoding="utf-8")

    client = AdaptionClient(api_key=api_key)

    # Step 1: Estimate credits
    estimate = client.datasets.estimate_invent(dataset_prompt=dataset_prompt, rows=rows)
    print(f"[Adaption Labs] Estimated credits for {rows} rows: {estimate.estimated_credits}")

    # Step 2: Invent structured open-set ecological reasoning dataset
    dataset = client.datasets.invent(
        dataset_prompt=dataset_prompt,
        name="CanopyOSR-Multimodal-Ecological-Reasoning-v1",
        domains=["environmental_science"],
        subdomains=["biodiversity_open_set_recognition"],
        rows=rows,
        training_type="instruction_dataset",
        idempotency_key="canopy-osr-ecological-v1",
    )
    print(f"[Adaption Labs] Dataset job created: {dataset.id} ({dataset.status})")

    while True:
        record = client.datasets.get(dataset.id)
        print(f"  -> status={record.status}")
        if record.status == "succeeded":
            break
        if record.status == "failed":
            raise RuntimeError(f"Dataset generation failed: {record.error_data}")
        time.sleep(5)

    out_file = Path(__file__).parent / "canopyosr_adaption_invented.jsonl"
    client.datasets.download(dataset_id=dataset.id, file_format="jsonl").write_to_file(str(out_file))
    print(f"[Adaption Labs] Exported {record.row_count} rows to {out_file}")

    # Step 3: Trigger AutoScientist co-optimization loop
    run = client.autoscientist.create(dataset_id=dataset.id)
    print(f"[Adaption Labs] AutoScientist run launched: {run.id} | status={run.status}")


if __name__ == "__main__":
    run_adaption_workflow()
