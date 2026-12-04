import { writeFileSync } from 'node:fs';
import { STUDY } from '../src/config/study';
import { toCsv } from '../src/lib/export';
import { buildGroupSchedule, recordingPoolLabel, songsInOrder, tagConditionLabel } from '../src/lib/schedule';

const keys = buildGroupSchedule({ seed: STUDY.assignment.seed });
const rows = keys.map((s) => ({
  issue_order: s.slot,
  block: s.wave,
  recording_pool: recordingPoolLabel(s.recordingGroup),
  tag_condition: tagConditionLabel(s.condition),
  sequence_id: s.sequenceId,
  code: s.code,
  link_path: `?code=${s.code}`,
  first_impressions_order: songsInOrder(s, 'preOrder').join(' '),
  listening_order: songsInOrder(s, 'listenOrder').join(' '),
  balanced_stop: s.slot === 16 || s.slot === 32 || s.slot === 48 ? 'yes' : '',
}));

const columns = Object.keys(rows[0]);
const csv = `\uFEFF${toCsv(rows, columns)}`;
const target = new URL('../assignment-keys.csv', import.meta.url);
try {
  writeFileSync(target, csv, 'utf8');
  console.log(`Wrote ${rows.length} keys.`);
} catch (err) {
  const fallback = new URL('../assignment-keys.updated.csv', import.meta.url);
  writeFileSync(fallback, csv, 'utf8');
  console.log(`Wrote ${rows.length} keys to assignment-keys.updated.csv (${err instanceof Error ? err.message : err}).`);
}
