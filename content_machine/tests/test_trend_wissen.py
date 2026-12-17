import importlib.util
from pathlib import Path


def load(tmp_path):
    spec = importlib.util.spec_from_file_location("tw", Path(__file__).resolve().parents[1] / "tools" / "trend_wissen.py")
    tw = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(tw)
    tw.STORE, tw.DOC = tmp_path / "w.json", tmp_path / "w.md"
    return tw


def test_lifecycle(tmp_path):
    tw = load(tmp_path)
    assert tw.main(["add", "--art", "hook", "--erkenntnis", "X", "--beleg", "b", "--quelle", "eigene_daten", "--datum", "2020-01-01"]) == 0
    assert tw.main(["check"]) == 2                      # abgelaufen
    assert tw.main(["bestaetigen", "T001", "--beleg", "b2"]) == 0
    assert tw.main(["check"]) == 0
    tw.main(["bestaetigen", "T001", "--beleg", "b3"])
    assert tw.load()["eintraege"][0]["staerke"] == "stark"
    tw.main(["widerlegen", "T001", "--beleg", "flop"])
    d = tw.load()
    assert not d["eintraege"] and d["archiv"][0]["id"] == "T001"
    assert "Archiv" in tw.DOC.read_text()
