// Exercise the exported controller with media events, independent of wall-clock time.
'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const config = require('./field-score.json');
const source = fs.readFileSync(require.resolve('./field-score.js'), 'utf8');
const { landing, crossing, menu } = config;
function player(search = '', playlist = menu, deny = false) {
  const events = {},
    log = [];
  let audio;
  class Audio {
    constructor() {
      audio = this;
    }
    set src(url) {
      this.url = url;
      this.currentTime = 0;
      this.ended = false;
    }
    getAttribute() {
      return this.url;
    }
    play() {
      if (deny) {
        deny = false;
        return Promise.reject({ name: 'NotAllowedError' });
      }
      this.paused = this.ended = false;
      log.push(this.url.split('/').at(-1).split('.')[0]);
    }
    pause() {
      this.paused = true;
    }
    end() {
      this.paused = this.ended = true;
      this.onended();
    }
  }
  const host = {
    addEventListener(name, callback) {
      events[name] = callback;
    }
  };
  const make = vm.runInNewContext(source + '\ncreateFieldScore', { Audio, window: host, document: host });
  const score = make({ ...config, menu: playlist }, new URLSearchParams(search), 'test');
  score.menu();
  return { score, audio, log, events, host };
}
async function test() {
  const { score, audio, log, host, events } = player('', [menu[0]]);
  score.menu();
  audio.end();
  assert.deepEqual(log, [menu[0], menu[0]]);
  score.stop();
  assert(audio.paused && !audio.onended);
  score.deploy();
  audio.currentTime = 21;
  score.pause();
  assert(audio.paused);
  score.deploy();
  assert.equal(audio.currentTime, 21);
  assert.equal(log.at(-1), landing);
  audio.end();
  score.deploy();
  assert(audio.paused, 'no repeat after 01');
  score.progress('moving');
  audio.end();
  score.progress('moving');
  score.progress('across');
  assert.deepEqual(log.slice(-2), [crossing, crossing]);
  const pass = log.length;
  audio.end();
  score.progress('across');
  audio.end();
  score.progress('across');
  score.deploy();
  assert.equal(log.length, pass + 1);
  assert(audio.paused && !audio.onended, 'exactly one full replay after the active pass');
  score.stop();
  score.deploy();
  assert.equal(log.at(-1), landing);
  score.progress('moving');
  assert.equal(log.at(-1), crossing, 'early release takes over from the opening');
  score.sound(false);
  assert(audio.paused);
  host.hidden = true;
  score.sound(true);
  assert(audio.paused);
  host.hidden = false;
  events.visibilitychange();
  assert(!audio.paused);
  score.stop();
  score.menu();
  assert.equal(log.at(-1), menu[0]);
  score.stop();
  score.pause();
  score.trigger({ action: 'loop', track: '09' });
  assert(audio.paused, 'do not start under the roster');
  score.resume();
  audio.end();
  assert.deepEqual(log.slice(-2), [menu[0], menu[0]]);
  score.trigger({ action: 'extra' });
  const beforeExtra = log.length;
  audio.end();
  assert.equal(log.at(-1), menu[0], 'replay the selected track');
  audio.end();
  assert(audio.paused && log.length === beforeExtra + 1);
  score.trigger({ action: 'loop', track: '02' });
  score.trigger({ action: 'finish' });
  assert(!audio.paused);
  audio.end();
  assert(audio.paused && !audio.onended);
  score.trigger({ action: 'once', track: '01' });
  assert.equal(log.at(-1), landing);
  audio.end();
  assert(audio.paused);
  score.trigger({ action: 'loop', track: '01' });
  score.trigger({ action: 'once', track: '02' });
  assert.equal(log.at(-1), crossing);
  score.trigger({ action: 'stop' });
  score.trigger({ action: 'loop', track: '../unknown' });
  assert(audio.paused && !audio.onended);
  const multi = player('', ['one', 'two', 'three']);
  for (let i = 0; i < 3; i++) multi.audio.end();
  assert.deepEqual(multi.log, ['one', 'two', 'three', 'one']);
  assert.deepEqual(player('?sound=0').log, []);
  assert.equal(player('?music=0').audio, undefined);
  const locked = player('', menu, true);
  await Promise.resolve();
  locked.events.pointerup();
  locked.events.click();
  assert.deepEqual(locked.log, [menu[0]]);
  const stale = player('', menu, true);
  stale.score.stop();
  await Promise.resolve();
  stale.events.keydown();
  assert.deepEqual(stale.log, []);
  console.log('Menu sequence, autoplay, pause, mute, retry, 01 and 02 natural finish passed.');
}
test().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
