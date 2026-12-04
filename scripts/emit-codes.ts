import { writeFileSync } from 'node:fs';
import { STUDY } from '../src/config/study';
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

writeFileSync(new URL('../api/_lib/codes.json', import.meta.url), `${JSON.stringify(rows, null, 2)}\n`, 'utf8');
console.log(`Wrote ${rows.length} codes.`);
