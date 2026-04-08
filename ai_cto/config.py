from pydantic import BaseModel
from typing import Optional
from dotenv import load_dotenv
import os
from pathlib import Path

CURRENT_DIR = Path(__file__).resolve().parent
REPO_ROOT = CURRENT_DIR.parent

# Load shared repo secrets first, then service-local overrides.
load_dotenv(REPO_ROOT / ".env")
load_dotenv(CURRENT_DIR / ".env")

NVIDIA_API_KEY = os.getenv("NVIDIA_API_KEY", "")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GITHUB_TOKEN = os.getenv("GITHUB_TOKEN", "")
SEARCH_API_KEY = os.getenv("SEARCH_API_KEY", "")
SEARCH_ENGINE_ID = os.getenv("SEARCH_ENGINE_ID", "")


def validate(github_required: bool = False):
    if not NVIDIA_API_KEY:
        raise ValueError("NVIDIA_API_KEY not set in the environment")
    if github_required and not GITHUB_TOKEN:
        raise ValueError("GITHUB_TOKEN not set in the environment")


class Config:
    NVIDIA_API_KEY = NVIDIA_API_KEY
    GEMINI_API_KEY = GEMINI_API_KEY
    GITHUB_TOKEN = GITHUB_TOKEN
    SEARCH_API_KEY = SEARCH_API_KEY
    SEARCH_ENGINE_ID = SEARCH_ENGINE_ID

    @classmethod
    def validate(cls, github_required: bool = False):
        if not cls.NVIDIA_API_KEY:
            raise ValueError("NVIDIA_API_KEY not set in the environment")
        if github_required and not cls.GITHUB_TOKEN:
            raise ValueError("GITHUB_TOKEN not set in the environment")
