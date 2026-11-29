// Built-in JS engine in a worker (简单 level, and fallback if Pikafish can't run).
'use strict';
importScripts('engine.js');
self.onmessage = function (e) {
  var m = e.data || {};
  try {
    var X = self.Xiangqi;
    var pos = new X.Position(m.fen);
    (m.moves || []).forEach(function (s) { var mv = X.parseIccs(s); if (pos.isLegal(mv)) pos.make(mv); });
    var t0 = Date.now();
    var res = X.chooseMove(pos, m.level);
    self.postMessage({ id: m.id, move: res && res.move ? X.iccs(res.move) : null, ms: Date.now() - t0 });
  } catch (err) {
    self.postMessage({ id: m.id, move: null, error: String(err) });
  }
};
