"""
Script: Setup Local RVC (Retrieval-based Voice Conversion) for Bollywood Celebrities
Team Members Responsible:
- Intern 8: Dipmala Vijay Patil (Text-to-Speech / TTS Lead)
- Intern 7: Rekamanda Venkata Satya Karthikeya (Voice Pipeline Lead)

This script creates the model directories and provides direct instructions to
install open-source RVC weights for Shah Rukh Khan and Salman Khan.
"""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
RVC_DIR = BASE_DIR / "data" / "rvc_models"

def setup():
    srk_dir = RVC_DIR / "srk"
    salman_dir = RVC_DIR / "salman"

    srk_dir.mkdir(parents=True, exist_ok=True)
    salman_dir.mkdir(parents=True, exist_ok=True)

    print("==================================================================")
    print("  LOCAL RVC VOICE CLONING SETUP - BOLLYWOOD CELEBRITIES")
    print("==================================================================")
    print(f"\n1. Target Folders created successfully:")
    print(f"   - SRK:    {srk_dir}")
    print(f"   - Salman: {salman_dir}")

    print("\n2. How to add real voices:")
    print("   Download pre-trained community RVC v2 weights (.pth & .index):")
    print("   - For SRK: Place 'srk.pth' (and optional 'srk.index') inside:")
    print(f"     {srk_dir}")
    print("   - For Salman: Place 'salman.pth' (and optional 'salman.index') inside:")
    print(f"     {salman_dir}")

    print("\n3. Python RVC Library installation (optional for conversion pass):")
    print("   pip install rvc-python")
    print("\n   When model weights are detected, the FastAPI TTS service will")
    print("   automatically convert Edge-TTS speech into real SRK / Salman voices!")
    print("==================================================================")

if __name__ == "__main__":
    setup()

