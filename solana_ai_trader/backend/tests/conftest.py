import json
from pathlib import Path

import pytest

FIX = Path(__file__).parent / "fixtures"


def load_fixture(name: str):
    return json.loads((FIX / name).read_text(encoding="utf-8"))


@pytest.fixture
def fx():
    return load_fixture
