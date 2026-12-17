// NACH 22 UHR · HORROR – „Der Nachtbote“ (Stilprobe, 9:16). Zwei Standbilder: Türspion (t<2) und Türspalt (t≥2).
(function () {
  const node = typeof require !== 'undefined';
  const U = node ? require('./engine/util') : globalThis.U;
  const MU = node ? require('./engine/music') : globalThis.MUSIC;
  const FPS = 30, FORMAT = '9:16';
  const [W, H] = U.formatSize(FORMAT);
  const SAFE = U.safeArea(W, H);
  const clock = MU.makeClock({ bpm: 70, offset: 0 });
  const ev = { spion: 0, spalt: 2 };
  const SCORE = { FPS, FORMAT, W, H, SAFE, DURATION: 4, clock, T: clock.T, BEAT: clock.BEAT, S: { spion: [0, 2], spalt: [2, 4] }, ev, lines: [], L: {}, markers: {}, STYLE: 'flat' };
  if (node) module.exports = SCORE; else globalThis.SCORE = SCORE;
})();
