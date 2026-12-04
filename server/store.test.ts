import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Session } from '../src/lib/types';
import { deleteSessions, keyMatches, listSessions, saveSession } from './store';

function session(id: string, status: Session['status'] = 'in_progress'): Session {
  return {
    schema: 1,
    assignment: { method: 'schedule', slot: 1, pair: 1, code: 'TZCM7P', seed: 1, group: 1, recordingGroup: 'metal' },
    sessionId: id,
    mode: 'live',
    studyId: 'study',
    configVersion: '0.4.0-draft',
    configHash: 'abc',
    stimulusSetVersion: null,
    condition: 'A',
    conditionLabel: 'With tag',
    status,
    phase: status === 'completed' ? 'complete' : 'pre',
    createdAt: '2026-12-05T00:00:00.000Z',
    updatedAt: '2026-12-05T00:00:00.000Z',
    consent: { consentedAt: '2026-12-05T00:00:00.000Z', ageConfirmed: true },
    userAgent: 'test',
    resumes: [],
    stimuli: [
      {
        stimulusId: 'S01',
        displayTitle: 'Track 01',
        audioUrl: 'audio/S01.mp3',
        artworkUrl: '',
        descriptiveTags: ['Energetic', 'Epic'],
        displayedTags: ['Energetic', 'Epic', 'Metal'],
      },
    ],
    preOrder: ['S01'],
    listenOrder: ['S01'],
    preIndex: 0,
    listenIndex: 0,
    playbackCheck: null,
    volume: 0.8,
    willingness: {},
    listening: {},
    background: { shownAt: null, submittedAt: null, section: 0, questionnaireVersion: 'post_study_v2', optionOrders: {}, answers: {} },
    completedAt: status === 'completed' ? '2026-12-05T00:10:00.000Z' : null,
  };
}

describe('study record', () => {
  let root = '';
  afterEach(async () => {
    if (root) await rm(root, { recursive: true, force: true });
  });

  it('writes one CSV row per recording and keeps a finished session', async () => {
    root = await mkdtemp(path.join(tmpdir(), 'rme-store-'));
    expect(await saveSession(root, session('person-0001'))).toBe('saved');
    const finished = session('person-0001', 'completed');
    expect(await saveSession(root, finished)).toBe('saved');
    expect(await saveSession(root, session('person-0001'))).toBe('duplicate');
    const csv = await readFile(path.join(root, 'recordings.csv'), 'utf8');
    expect(csv).toContain('TZCM7P');
    expect(csv).toContain('S01');
    expect(csv).toContain('Energetic | Epic | Metal');
    const people = await readFile(path.join(root, 'sessions.csv'), 'utf8');
    expect(people).toContain('person-0001');
    expect(await listSessions(root)).toHaveLength(1);
    expect(await deleteSessions(root, 'live')).toBe(1);
    expect(await listSessions(root)).toHaveLength(0);
  });

  it('accepts only the researcher key', () => {
    expect(keyMatches('ABCD2345', 'ABCD2345')).toBe(true);
    expect(keyMatches('ABCD2345', 'ABCD2346')).toBe(false);
    expect(keyMatches('ABCD2345', 'ABC')).toBe(false);
  });
});
