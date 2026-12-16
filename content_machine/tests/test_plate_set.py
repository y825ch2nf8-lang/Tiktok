from PIL import Image

from fcm.story import illus
from fcm.story.cartoon import SH, SW


def test_plate_loads_and_fills_canvas(tmp_path, monkeypatch):
    (tmp_path / "heist").mkdir()
    Image.new("RGB", (806, 1433), (40, 30, 20)).save(tmp_path / "heist" / "probe.jpg")
    monkeypatch.setattr(illus, "PLATES", tmp_path)
    bg, fg, meta = illus.SETS["plate"](name="probe")
    assert bg.size == (SW, SH) and fg.size == (SW, SH)
    assert meta["floor"] == 1900
    r, g, b, a = bg.getpixel((SW // 2, SH // 2))
    assert a == 255 and abs(r - 40) < 6


def test_plate_missing_raises(tmp_path, monkeypatch):
    monkeypatch.setattr(illus, "PLATES", tmp_path)
    try:
        illus.plate("gibtsnicht")
    except FileNotFoundError as e:
        assert "gibtsnicht" in str(e)
    else:
        raise AssertionError("fehlende Kulisse muss auffallen")
