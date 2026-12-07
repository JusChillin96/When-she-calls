import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SHOTS,
  REFERENCE_SHEETS,
  filterShotsByAct,
  getTotalRuntimeSec,
  formatSecondsClock,
  getShotAtTime,
  buildStandaloneShotListHtml,
} from './shotList';

test('shot list sums to exactly 120 seconds (2:00) with contiguous timecodes', () => {
  assert.equal(SHOTS.length, 14);
  assert.equal(getTotalRuntimeSec(SHOTS), 120);
  assert.equal(formatSecondsClock(120), '2:00');

  let cursor = 0;
  for (const shot of SHOTS) {
    assert.equal(shot.startSec, cursor);
    assert.equal(shot.endSec - shot.startSec, shot.durationSec);
    cursor = shot.endSec;
  }
  assert.equal(cursor, 120);
});

test('approved opening storyboards (0a, 0b, 1a, 1b, 1c, 02, 03, 04, 05, 06) live in accepted_shots', () => {
  const approvedShots = SHOTS.filter((s) => Boolean(s.storyboardImage));
  assert.deepEqual(
    approvedShots.map((s) => s.code),
    ['0a', '0b', '1a', '1b', '1c', '02', '03', '04', '05', '06'],
  );
  for (const shot of approvedShots) {
    const src = shot.storyboardImage;
    assert.ok(src && src.startsWith('/src/assets/accepted_shots/'));
    const diskPath = path.resolve(process.cwd(), src.slice(1));
    assert.equal(fs.existsSync(diskPath), true, `Missing file: ${diskPath}`);
  }
});

test('filterShotsByAct returns exact subsets for each act', () => {
  assert.equal(filterShotsByAct(SHOTS, 'all').length, 14);
  assert.equal(filterShotsByAct(SHOTS, 'street').length, 6);
  assert.equal(filterShotsByAct(SHOTS, 'first-call').length, 3);
  assert.equal(filterShotsByAct(SHOTS, 'descent').length, 5);
});

test('getShotAtTime resolves boundaries cleanly across the 120s timeline', () => {
  assert.equal(getShotAtTime(SHOTS, 0)?.code, '0a');
  assert.equal(getShotAtTime(SHOTS, 10)?.code, '0b');
  assert.equal(getShotAtTime(SHOTS, 27)?.code, '1b');
  assert.equal(getShotAtTime(SHOTS, 54)?.code, '03');
  assert.equal(getShotAtTime(SHOTS, 84)?.code, '06');
  assert.equal(getShotAtTime(SHOTS, 118)?.code, '10');
});

test('reference sheets and standalone HTML export include all required assets and shots', () => {
  assert.equal(REFERENCE_SHEETS.length, 4);
  const html = buildStandaloneShotListHtml(SHOTS);
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /Subway Call/);
  assert.match(html, /Evan\.\.\./);
  assert.match(html, /Slow Descent &amp; End Scene/);
  assert.match(html, /ArrowLeft/);
  assert.match(html, /ArrowRight/);
  assert.match(html, /\/src\/assets\/accepted_shots\/shot_04_blocked_34_1796650422560\.jpg/);

  const wipShots = SHOTS.filter((s) => Boolean(s.wipStoryboardImage));
  for (const shot of wipShots) {
    const wipSrc = shot.wipStoryboardImage;
    assert.ok(wipSrc && wipSrc.startsWith('/src/assets/images/'));
    const diskPath = path.resolve(process.cwd(), wipSrc.slice(1));
    assert.equal(fs.existsSync(diskPath), true, `Missing WIP file: ${diskPath}`);
    assert.ok(html.includes(wipSrc), `Standalone HTML missing WIP shot ${shot.code}`);
    assert.match(html, new RegExp(`Storyboard ${shot.code} \\(In Progress\\)`));
  }
});
