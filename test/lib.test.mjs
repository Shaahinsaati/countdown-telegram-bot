// Local unit tests for the pure lib modules (no 'sdk' imports there).
// Run: npm test   (node --test test/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  jalaliToGregorian, gregorianToJalali, nextBirthday, nextJalaliBirthday,
  parseDate, parseMonthDay, parseTime, splitTimePrefix, tehranNow,
  tehranEpochMs, formatDate,
} from '../tgcloud/lib/dates.js';
import { describe } from '../tgcloud/lib/i18n.js';
import { decodeDeepLink, normalizeCountdownFields, dueReminders }
  from '../tgcloud/lib/logic.js';

test('jalali anchors', () => {
  assert.equal(jalaliToGregorian(1403, 1, 1), '2024-03-20');
  assert.equal(jalaliToGregorian(1404, 1, 1), '2025-03-21');
  assert.equal(jalaliToGregorian(1400, 1, 1), '2021-03-21');
  assert.deepEqual(gregorianToJalali('2024-03-20'), [1403, 1, 1]);
  assert.deepEqual(gregorianToJalali('2026-12-26'), [1405, 10, 5]);
  for (let jy = 1395; jy < 1415; jy++) {
    for (const [jm, jd] of [[1, 1], [6, 31], [7, 1], [12, 29]]) {
      assert.deepEqual(
        gregorianToJalali(jalaliToGregorian(jy, jm, jd)), [jy, jm, jd]);
    }
  }
  assert.equal(nextJalaliBirthday(1, 1, '2026-12-26'), jalaliToGregorian(1406, 1, 1));
});

test('parsing', () => {
  assert.equal(parseDate('2027-01-15'), '2027-01-15');
  assert.equal(parseDate('1405-10-15'), '1405-10-15'); // converted by caller
  assert.throws(() => parseDate('15-01-2027'));
  assert.throws(() => parseDate('2027-02-30'));
  assert.deepEqual(parseMonthDay('03-14'), [3, 14]);
  assert.deepEqual(parseMonthDay('1999-03-14'), [3, 14]);
  assert.equal(parseTime('۱۱:۳۰'), '11:30');
  assert.equal(parseTime('24:00'), null);
  assert.deepEqual(splitTimePrefix('11:30 Math exam'), ['11:30', 'Math exam']);
  assert.deepEqual(splitTimePrefix('Math exam'), [null, 'Math exam']);
});

test('birthdays wrap', () => {
  assert.equal(nextBirthday(3, 14, '2026-12-26'), '2027-03-14');
  assert.equal(nextBirthday(12, 26, '2026-12-26'), '2026-12-26');
  assert.equal(nextBirthday(2, 29, '2027-01-01'), '2027-02-28');
});

test('tehran clock', () => {
  // 2026-12-29T08:30:00Z = 12:00 Tehran
  const now = tehranNow(Date.UTC(2026, 11, 29, 8, 30));
  assert.equal(now.date, '2026-12-29');
  assert.equal(now.hour, 12);
  assert.equal(tehranEpochMs('2026-12-29', '12:00'), Date.UTC(2026, 11, 29, 8, 30));
});

test('describe fa/en', () => {
  const row = { id: 3, kind: 'event', title: 'امتحان', eventDate: '2026-12-30', eventTime: '11:30' };
  assert.match(describe(row, '2026-12-29', 'fa', 'jalali'), /⏳ امتحان — شمارهٔ ۳\n.*📅 .*، ساعت ۱۱:۳۰\n.*⏳ فردا/);
  const b = { id: 1, kind: 'birthday', title: 'Sara', month: 3, day: 14 };
  assert.match(describe(b, '2026-12-29', 'en', 'gregorian'), /Sara's birthday/);
  assert.equal(formatDate('2026-12-26', 'en', 'jalali').includes('1405'), true);
});

function b64url(text) {
  return Buffer.from(text, 'utf8').toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

test('deep-link decode', () => {
  // Add event with time: A e 20270115 1130 E ff0000 f j 0000 <title>
  const add = decodeDeepLink(b64url('Ae202701151130Eff0000fj0000امتحان ریاضی'));
  assert.deepEqual(add, {
    action: 'add', kind: 'event', title: 'امتحان ریاضی', date: '2027-01-15',
    category: 'Exam', color: '#ff0000', time: '11:30', lang: 'fa', calendar: 'jalali',
  });
  // Add jalali birthday, no time: A b 20270321 ---- B 00ff00 f j 0101 سارا
  const bday = decodeDeepLink(b64url('Ab20270321----B00ff00fj0101سارا'));
  assert.equal(bday.kind, 'birthday');
  assert.equal(bday.time, null);
  assert.equal(bday.jalali_month, 1);
  assert.equal(bday.jalali_day, 1);
  // Old format without HHMM block
  const old = decodeDeepLink(b64url('Ae20270115Eff0000eg0000Math'));
  assert.equal(old.title, 'Math');
  assert.equal(old.time, null);
  // Delete
  assert.deepEqual(decodeDeepLink(b64url('D42fj')),
    { action: 'delete', id: 42, lang: 'fa', calendar: 'jalali' });
  assert.equal(decodeDeepLink('!!!not-base64!!!'), null);
  assert.equal(decodeDeepLink(b64url('Xhello')), null);
});

test('normalize op fields', () => {
  const ok = normalizeCountdownFields({
    kind: 'event', title: ' Math ', date: '2027-01-15',
    category: 'Exam', color: '#fff', time: '09:05',
  });
  assert.equal(ok.values.title, 'Math');
  assert.equal(ok.values.eventDate, '2027-01-15');
  assert.equal(ok.values.eventTime, '09:05');
  const jb = normalizeCountdownFields({
    kind: 'birthday', title: 'سارا', jalali_month: 1, jalali_day: 1,
  });
  assert.equal(jb.values.calendar, 'jalali');
  assert.equal(normalizeCountdownFields({ title: '  ' }).error,
    '⚠️ Give your countdown a name first.');
  assert.match(normalizeCountdownFields({ title: 'x', date: 'junk' }).error, /^⚠️ /);
});

test('reminder due logic', () => {
  const at = (iso, hhmm) => tehranNow(tehranEpochMs(iso, hhmm));
  const ev = { id: 1, kind: 'event', title: 'Exam', eventDate: '2027-01-15' };
  // 7 days before, after 09:00 Tehran -> day milestone 7
  assert.deepEqual(dueReminders(ev, at('2027-01-08', '09:00')),
    [{ milestone: 7, occurrence: '2027-01-15', kind: 'day' }]);
  // before 09:00 -> nothing
  assert.deepEqual(dueReminders(ev, at('2027-01-08', '08:59')), []);
  // not a milestone day
  assert.deepEqual(dueReminders(ev, at('2027-01-09', '10:00')), []);
  // 30/14/3/1/0
  for (const [on, days] of [['2026-12-16', 30], ['2027-01-01', 14],
    ['2027-01-12', 3], ['2027-01-14', 1], ['2027-01-15', 0]]) {
    assert.equal(dueReminders(ev, at(on, '09:30'))[0].milestone, days);
  }
  // timed: 1h before window and at-time window (day-0 also due after 09:00)
  const timed = { ...ev, eventDate: '2027-01-15', eventTime: '11:30' };
  assert.deepEqual(
    dueReminders(timed, at('2027-01-15', '10:45')).map((d) => d.milestone),
    [-60, 0]);
  assert.deepEqual(
    dueReminders(timed, at('2027-01-15', '11:30')).map((d) => d.milestone),
    [-100, 0]);
  assert.deepEqual(
    dueReminders(timed, at('2027-01-15', '13:31')).map((d) => d.milestone),
    [0]); // at-time window closed after +2h
  // birthday occurrence rolls to next year
  const b = { id: 2, kind: 'birthday', title: 'Sara', month: 1, day: 15 };
  assert.deepEqual(dueReminders(b, at('2027-01-14', '10:00')),
    [{ milestone: 1, occurrence: '2027-01-15', kind: 'day' }]);
});
