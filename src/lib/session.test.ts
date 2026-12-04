import { describe, expect, it } from 'vitest';
import { STUDY } from '../config/study';
import { RATINGS_COLUMNS, ratingsRows, sessionColumns, sessionRows, toCsv, toJson } from './export';
import { QUESTIONNAIRE_VERSION, allItems, applyMultiToggle, shuffleSpecs } from './questionnaire';
import { cryptoRng, seededRng } from './random';
import {
  confirmPlaybackCheck,
  createSession,
  currentListenId,
  currentPreId,
  emptyPlayback,
  markResumed,
  recordTestSoundPlayed,
  selectLiking,
  selectRecognition,
  selectWillingness,
  setBackgroundAnswer,
  setBackgroundSection,
  submitBackground,
  submitListening,
  submitWillingness,
  updatePlayback,
} from './session';
import { DuplicateSubmissionError, LocalStorageStore, MemoryStorage } from './storage';
import type { ConditionId, QuestionnaireAnswer, QuestionnaireItem, Session, StimulusConfig } from './types';

const STIMS: StimulusConfig[] = [1, 2, 3, 4].map((n) => ({
  id: `s${n}`,
  displayTitle: `Track 0${n}`,
  audioUrl: `audio/s${n}.mp3`,
  artworkUrl: '',
  descriptiveTags: [`t${n}a`, `t${n}b`, `t${n}c`],
  enabled: true,
}));

// Distinct, stimulus-specific answers so mapping errors are detectable.
const WILLING: Record<string, number> = { s1: 2, s2: 5, s3: 7, s4: 1 };
const LIKING: Record<string, number> = { s1: 6, s2: 1, s3: 3, s4: 4 };
const RECOG: Record<string, 'no' | 'unsure' | 'yes'> = { s1: 'no', s2: 'yes', s3: 'unsure', s4: 'no' };

let clock = Date.parse('2026-12-01T10:00:00Z');
const tick = (ms = 1000) => (clock += ms);

function make(opts: { seed?: number; condition?: ConditionId; mode?: 'live' | 'demo' } = {}) {
  return createSession({
    sessionId: `sess-${opts.seed ?? 0}`,
    mode: opts.mode ?? 'live',
    studyId: 'test',
    configVersion: '1',
    configHash: 'h',
    stimuli: STIMS,
    conditions: STUDY.conditions,
    extraTagPosition: 'last',
    rng: seededRng(opts.seed ?? 1),
    now: tick(),
    assignment: opts.condition ? { method: 'demo-forced', condition: opts.condition } : undefined,
    questionnaireVersion: STUDY.background.questionnaireVersion,
    shuffleInputs: shuffleSpecs(STUDY.background.sections),
  });
}

const SECTIONS = STUDY.background.sections;
const ITEMS = allItems(SECTIONS);

function sampleAnswer(item: QuestionnaireItem): QuestionnaireAnswer {
  if (item.type === 'single') return item.options[0].value;
  if (item.type === 'scale') return 4;
  if (item.type === 'multi') {
    const exclusive = new Set(item.exclusive ?? []);
    return [item.options.find((option) => !exclusive.has(option.value))!.value];
  }
  return 'x';
}

function isFilled(value: QuestionnaireAnswer | undefined) {
  return value != null && !(Array.isArray(value) && value.length === 0);
}

function heard(duration = 50) {
  return { ...emptyPlayback(), duration, intervals: [[0, duration]] as [number, number][], coveredSeconds: duration, coverageRatio: 1, endedCount: 1, playCount: 1, completed: true, completedAt: new Date(clock).toISOString() };
}

function passCheck(s: Session) {
  return confirmPlaybackCheck(recordTestSoundPlayed(s, 3, tick()), tick());
}

function doPre(s: Session) {
  while (s.phase === 'pre') {
    const id = currentPreId(s)!;
    s = selectWillingness(s, id, WILLING[id], tick(800));
    s = submitWillingness(s, id, tick(300));
  }
  return s;
}

function doListen(s: Session) {
  while (s.phase === 'listen') {
    const id = currentListenId(s)!;
    s = updatePlayback(s, id, heard(), tick(50000));
    s = selectLiking(s, id, LIKING[id], tick(1500));
    s = selectRecognition(s, id, RECOG[id], tick(700));
    s = submitListening(s, id, tick(400));
  }
  return s;
}

function doBackground(s: Session) {
  for (const item of ITEMS) {
    if (!item.required || isFilled(s.background.answers[item.id])) continue;
    s = setBackgroundAnswer(s, item.id, sampleAnswer(item), ITEMS, tick(200));
  }
  s = setBackgroundSection(s, SECTIONS.length - 1, SECTIONS, tick());
  return submitBackground(s, SECTIONS, tick());
}

describe('condition assignment and tags', () => {
  it('adds "Metal" only in condition A; everything else is identical', () => {
    const a = make({ condition: 'A', mode: 'demo' });
    const b = make({ condition: 'B', mode: 'demo' });
    for (const st of STIMS) {
      const sa = a.stimuli.find((x) => x.stimulusId === st.id)!;
      const sb = b.stimuli.find((x) => x.stimulusId === st.id)!;
      expect(sa.displayedTags).toEqual([...st.descriptiveTags, 'Metal']);
      expect(sb.displayedTags).toEqual(st.descriptiveTags);
      expect({ ...sa, displayedTags: null }).toEqual({ ...sb, displayedTags: null });
    }
  });

  it('refuses to force a condition in live mode', () => {
    expect(() => make({ condition: 'A', mode: 'live' })).toThrow();
  });

  it('randomizes condition ~50/50 and the two orders independently', () => {
    let a = 0;
    let sameOrder = 0;
    const firstPre: Record<string, number> = {};
    const N = 6000;
    for (let i = 0; i < N; i++) {
      const s = createSession({
        sessionId: String(i), mode: 'live', studyId: 't', configVersion: '1', configHash: 'h', stimuli: STIMS,
        conditions: STUDY.conditions, extraTagPosition: 'last', rng: cryptoRng, now: 0,
      });
      if (s.condition === 'A') a++;
      if (s.preOrder.join() === s.listenOrder.join()) sameOrder++;
      firstPre[s.preOrder[0]] = (firstPre[s.preOrder[0]] ?? 0) + 1;
      expect([...s.preOrder].sort()).toEqual(['s1', 's2', 's3', 's4']);
      expect([...s.listenOrder].sort()).toEqual(['s1', 's2', 's3', 's4']);
    }
    expect(a / N).toBeGreaterThan(0.46);
    expect(a / N).toBeLessThan(0.54);
    // Independent shuffles of 4 items coincide with probability 1/24 ≈ 0.042.
    expect(sameOrder / N).toBeGreaterThan(0.025);
    expect(sameOrder / N).toBeLessThan(0.06);
    for (const id of ['s1', 's2', 's3', 's4']) expect(firstPre[id] / N).toBeGreaterThan(0.2);
  });
});

describe('persistence and refresh recovery', () => {
  it('reloads the same assignment, orders and progress from storage', async () => {
    const storage = new MemoryStorage();
    const store1 = new LocalStorageStore(storage);
    let s = make({ seed: 42 });
    await store1.save(s);
    await store1.setActive('live', s.sessionId);
    s = passCheck(s);
    const firstId = currentPreId(s)!;
    s = selectWillingness(s, firstId, 3, tick());
    await store1.save(s);

    // Simulated refresh: a fresh store instance over the same storage.
    const store2 = new LocalStorageStore(storage);
    const loaded = (await store2.loadActive('live'))!;
    expect(loaded.condition).toBe(s.condition);
    expect(loaded.preOrder).toEqual(s.preOrder);
    expect(loaded.listenOrder).toEqual(s.listenOrder);
    expect(loaded.phase).toBe('pre');
    expect(currentPreId(loaded)).toBe(firstId);
    expect(loaded.willingness[firstId].value).toBe(3);

    const resumed = markResumed(loaded, tick());
    expect(resumed.condition).toBe(loaded.condition);
    expect(resumed.resumes).toHaveLength(1);
  });

  it('prevents duplicate submission and edits after submission', async () => {
    const store = new LocalStorageStore(new MemoryStorage());
    let s = doBackground(doListen(doPre(passCheck(make({ seed: 7 })))));
    expect(s.status).toBe('completed');
    expect(await store.submit(s)).toBe('submitted');
    expect(await store.submit({ ...s, background: { ...s.background, answers: {} } })).toBe('duplicate');
    expect((await store.list())[0].background.answers).toEqual(s.background.answers);
    await expect(store.save({ ...s, status: 'in_progress' })).rejects.toBeInstanceOf(DuplicateSubmissionError);
    expect(() => submitBackground(s, SECTIONS, tick())).toThrow();
  });
});

describe('phase restrictions', () => {
  it('requires the playback check before ratings', () => {
    const s = make();
    expect(() => selectWillingness(s, s.preOrder[0], 4, tick())).toThrow();
    expect(() => confirmPlaybackCheck(s, tick())).toThrow();
  });

  it('only accepts the current pre-listening item and requires a response', () => {
    const s = passCheck(make({ seed: 3 }));
    const [first, second] = s.preOrder;
    expect(() => selectWillingness(s, second, 4, tick())).toThrow();
    expect(() => submitWillingness(s, first, tick())).toThrow();
    expect(() => selectWillingness(s, first, 8, tick())).toThrow();
    const answered = selectWillingness(s, first, 4, tick());
    const next = submitWillingness(answered, first, tick());
    // A repeated (double-click) submit for the old card must not advance again.
    expect(() => submitWillingness(next, first, tick())).toThrow();
    expect(currentPreId(next)).toBe(second);
  });

  it('cannot start listening until all willingness ratings exist, and cannot go back afterwards', () => {
    let s = passCheck(make({ seed: 5 }));
    for (let i = 0; i < 3; i++) {
      const id = currentPreId(s)!;
      s = submitWillingness(selectWillingness(s, id, 4, tick()), id, tick());
      expect(s.phase).toBe('pre');
      expect(() => updatePlayback(s, s.listenOrder[0], heard(), tick())).toThrow();
    }
    s = doPre(s);
    expect(s.phase).toBe('listen');
    expect(Object.values(s.willingness).every((w) => w.value != null && w.submittedAt)).toBe(true);
    for (const id of s.preOrder) expect(() => selectWillingness(s, id, 1, tick())).toThrow();
  });

  it('locks liking/recognition until the excerpt is heard in full', () => {
    const s = doPre(passCheck(make({ seed: 9 })));
    const id = currentListenId(s)!;
    expect(() => selectLiking(s, id, 5, tick())).toThrow();
    expect(() => selectRecognition(s, id, 'no', tick())).toThrow();
    const partial = updatePlayback(s, id, { ...emptyPlayback(), duration: 50, intervals: [[0, 30]], coveredSeconds: 30, coverageRatio: 0.6, endedCount: 1 }, tick());
    expect(() => selectLiking(partial, id, 5, tick())).toThrow();
    expect(() => submitListening(partial, id, tick())).toThrow();

    let done = updatePlayback(partial, id, heard(), tick());
    expect(done.listening[id].ratingsShownAt).not.toBeNull();
    // Completion cannot be undone by a later record.
    done = updatePlayback(done, id, { ...heard(), completed: false }, tick());
    expect(done.listening[id].playback.completed).toBe(true);
    done = selectLiking(done, id, 5, tick());
    expect(() => submitListening(done, id, tick())).toThrow();
    done = selectRecognition(done, id, 'unsure', tick());
    const next = submitListening(done, id, tick());
    expect(currentListenId(next)).toBe(s.listenOrder[1]);
  });
});

describe('response-to-track mapping and export', () => {
  it('keeps each answer attached to its stimulus across both orders', () => {
    const sessions = [1, 2, 3, 4, 5, 6].map((seed) => doBackground(doListen(doPre(passCheck(make({ seed }))))));
    // Orders differ across sessions and within a session.
    expect(new Set(sessions.map((s) => s.preOrder.join())).size).toBeGreaterThan(1);
    expect(sessions.some((s) => s.preOrder.join() !== s.listenOrder.join())).toBe(true);

    const rows = ratingsRows(sessions);
    expect(rows).toHaveLength(sessions.length * 4);
    for (const r of rows) {
      const id = r.stimulus_id as string;
      const s = sessions.find((x) => x.sessionId === r.session_id)!;
      expect(r.willingness).toBe(WILLING[id]);
      expect(r.liking).toBe(LIKING[id]);
      expect(r.recognition).toBe(RECOG[id]);
      expect(r.pre_position).toBe(s.preOrder.indexOf(id) + 1);
      expect(r.listen_position).toBe(s.listenOrder.indexOf(id) + 1);
      expect(r.condition).toBe(s.condition);
      expect(r.displayed_tags).toBe(s.stimuli.find((x) => x.stimulusId === id)!.displayedTags.join(' | '));
      expect(r.playback_completed).toBe(true);
      expect(r.coverage_ratio).toBe(1);
      expect(r.willingness_first_response_ms).toBe(800);
      expect(r.willingness_submit_ms).toBe(1100);
      expect(r.session_status).toBe('completed');
    }
  });

  it('includes incomplete sessions with empty cells for unanswered items', () => {
    let s = passCheck(make({ seed: 11 }));
    const id = currentPreId(s)!;
    s = submitWillingness(selectWillingness(s, id, 6, tick()), id, tick());
    const rows = ratingsRows([s]);
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.session_status === 'in_progress' && r.phase_reached === 'pre')).toBe(true);
    expect(rows.find((r) => r.stimulus_id === id)!.willingness).toBe(6);
    expect(rows.filter((r) => r.willingness == null)).toHaveLength(3);
    // A selected-but-unsubmitted rating is not exported as a final answer.
    const id2 = currentPreId(s)!;
    const s2 = selectWillingness(s, id2, 2, tick());
    expect(ratingsRows([s2]).find((r) => r.stimulus_id === id2)!.willingness).toBeNull();
  });

  it('writes valid CSV with one data line per row and escapes free text', () => {
    let s = doListen(doPre(passCheck(make({ seed: 13 }))));
    s = setBackgroundAnswer(s, 'comments', '=HYPERLINK("x"), with "quotes"\nand newline', ITEMS, tick());
    s = doBackground(s);
    const csv = toCsv(ratingsRows([s]), RATINGS_COLUMNS);
    const lines = csv.trim().split('\r\n');
    expect(lines).toHaveLength(5);
    expect(lines[0].split(',')).toEqual([...RATINGS_COLUMNS]);

    const sessCsv = toCsv(sessionRows([s], ITEMS), ['session_id', 'bg_comments']);
    expect(sessCsv).toContain(`"'=HYPERLINK(""x""), with ""quotes""\nand newline"`);
  });
});

describe('post-study questionnaire', () => {
  const multi = (id: string) => {
    const item = ITEMS.find((candidate) => candidate.id === id);
    if (!item || item.type !== 'multi') throw new Error(`missing multi item ${id}`);
    return item;
  };

  it('asks the same questions in both conditions and keeps trial tags unchanged', () => {
    const text = JSON.stringify(STUDY.background.sections);
    expect(text).not.toMatch(/distractor|condition A|descriptive tags only/i);
    const a = make({ seed: 4, condition: 'A', mode: 'demo' });
    const b = make({ seed: 4, condition: 'B', mode: 'demo' });
    expect(a.background.questionnaireVersion).toBe(QUESTIONNAIRE_VERSION);
    expect(a.background.optionOrders).toEqual(b.background.optionOrders);
    expect(a.stimuli.map((stimulus) => stimulus.displayedTags)).not.toEqual(b.stimuli.map((stimulus) => stimulus.displayedTags));
    expect(a.background.answers).toEqual({});
    const tags = multi('tag_recognition');
    expect(tags.options.map((option) => option.label)).toEqual(['Dark', 'Energetic', 'Epic', 'Melodic', 'Metal', 'Relaxing', 'Romantic', "Don't remember"]);
    expect(tags.exclusive).toEqual(['dont_remember']);
  });

  it('shuffles tag options once per session and keeps "Don\'t remember" last', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const order = make({ seed }).background.optionOrders.tag_recognition;
      expect(order.at(-1)).toBe('dont_remember');
      expect(new Set(order)).toEqual(new Set(['dark', 'energetic', 'epic', 'melodic', 'metal', 'relaxing', 'romantic', 'dont_remember']));
      expect(make({ seed }).background.optionOrders.tag_recognition).toEqual(order);
      seen.add(order.join('|'));
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it('enforces required answers, the genre limit, and mutually exclusive choices', () => {
    let s = doListen(doPre(passCheck(make({ seed: 21 }))));
    expect(s.phase).toBe('background');
    expect(s.background.section).toBe(0);
    expect(() => setBackgroundSection(s, 1, SECTIONS, tick())).toThrow(/tag_recognition/);
    expect(() => submitBackground(s, SECTIONS, tick())).toThrow(/not finished/);

    const tags = multi('tag_recognition');
    expect(applyMultiToggle(['dark', 'metal'], 'dont_remember', tags)).toEqual(['dont_remember']);
    expect(applyMultiToggle(['dont_remember'], 'epic', tags)).toEqual(['epic']);
    expect(() => setBackgroundAnswer(s, 'tag_recognition', ['dark', 'dont_remember'], ITEMS, tick())).toThrow();
    s = setBackgroundAnswer(s, 'tag_recognition', ['dont_remember'], ITEMS, tick());
    expect(s.background.answers.tag_recognition).toEqual(['dont_remember']);
    s = setBackgroundAnswer(s, 'tag_recognition', applyMultiToggle(['dont_remember'], 'relaxing', tags), ITEMS, tick());
    expect(s.background.answers.tag_recognition).toEqual(['relaxing']);

    for (const item of SECTIONS[0].items) {
      if (!item.required || isFilled(s.background.answers[item.id])) continue;
      s = setBackgroundAnswer(s, item.id, sampleAnswer(item), ITEMS, tick());
    }
    const sectionOne = {
      tag_recognition: s.background.answers.tag_recognition,
      tag_attention: s.background.answers.tag_attention,
      tag_influence: s.background.answers.tag_influence,
      expectation_match: s.background.answers.expectation_match,
    };
    s = setBackgroundSection(s, 1, SECTIONS, tick());
    s = setBackgroundAnswer(s, 'age_band', '26-30', ITEMS, tick());
    s = setBackgroundSection(s, 0, SECTIONS, tick());
    expect(s.background.section).toBe(0);
    expect(s.background.answers.tag_recognition).toEqual(sectionOne.tag_recognition);
    expect(s.background.answers.age_band).toBe('26-30');
    s = setBackgroundSection(s, 1, SECTIONS, tick());
    expect(s.background.answers.age_band).toBe('26-30');
    expect(s.background.answers.tag_influence).toBe(sectionOne.tag_influence);

    const genres = multi('preferred_genres');
    s = setBackgroundAnswer(s, 'preferred_genres', ['other', 'rock', 'metal'], ITEMS, tick());
    expect(s.background.answers.preferred_genres).toEqual(['rock', 'metal', 'other']);
    expect(() => setBackgroundAnswer(s, 'preferred_genres', ['pop', 'rock', 'metal', 'other'], ITEMS, tick())).toThrow();
    expect(() => applyMultiToggle(['pop', 'rock', 'metal'], 'jazz_blues', genres)).toThrow(/at most 3/);
    expect(s.background.answers.preferred_genres).toEqual(['rock', 'metal', 'other']);
    expect(s.background.answers).not.toHaveProperty('preferred_genres_other');

    s = setBackgroundAnswer(s, 'metal_familiarity', 6, ITEMS, tick());
    s = setBackgroundAnswer(s, 'metal_liking', 7, ITEMS, tick());
    expect(s.background.answers.metal_liking).toBe(7);
    s = setBackgroundAnswer(s, 'metal_liking', 'not_sure', ITEMS, tick());
    expect(s.background.answers.metal_liking).toBe('not_sure');
    expect(s.background.answers.metal_liking).not.toBeNull();
    s = setBackgroundAnswer(s, 'metal_liking', 1, ITEMS, tick());
    expect(s.background.answers.metal_liking).toBe(1);
    expect(() => setBackgroundAnswer(s, 'comments', 'x'.repeat(501), ITEMS, tick())).toThrow();

    const untouched = doListen(doPre(passCheck(make({ seed: 22 }))));
    expect(untouched.background.answers.metal_liking).toBeUndefined();
    expect(() => submitBackground(setBackgroundSection(s, 1, SECTIONS, tick()), SECTIONS, tick())).toThrow(/metal_frequency/);
  });

  it('saves typed answers separately from willingness and exports their data types', () => {
    let s = doListen(doPre(passCheck(make({ seed: 23, condition: 'A', mode: 'demo' }))));
    const willingness = Object.fromEntries(Object.entries(s.willingness).map(([id, response]) => [id, response.value]));
    s = setBackgroundAnswer(s, 'tag_influence', 'much_more', ITEMS, tick());
    s = setBackgroundAnswer(s, 'tag_recognition', ['metal', 'romantic', 'dark'], ITEMS, tick());
    s = doBackground(s);

    expect(s.status).toBe('completed');
    expect(s.background.questionnaireVersion).toBe('post_study_v2');
    expect(s.background.answers.tag_influence).toBe('much_more');
    expect(s.background.answers.tag_recognition).toEqual(
      s.background.optionOrders.tag_recognition.filter((value) => ['dark', 'metal', 'romantic'].includes(value)),
    );
    expect(Array.isArray(s.background.answers.tag_recognition)).toBe(true);
    expect(s.background.answers.metal_familiarity).toBe(4);
    expect(Number.isInteger(s.background.answers.metal_familiarity)).toBe(true);
    for (const id of s.preOrder) expect(s.willingness[id].value).toBe(willingness[id]);
    expect(s.stimuli.every((stimulus) => stimulus.displayedTags.at(-1) === 'Metal')).toBe(true);

    const row = sessionRows([s], ITEMS)[0];
    expect(row.questionnaire_version).toBe('post_study_v2');
    expect(row.bg_metal_familiarity).toBe(4);
    expect(typeof row.bg_metal_familiarity).toBe('number');
    expect(row.bg_tag_influence).toBe('much_more');
    expect(row.bg_tag_recognition).toBe((s.background.answers.tag_recognition as string[]).join(' | '));
    expect(row.bg_preferred_genres).toBeNull();
    expect(sessionColumns(ITEMS)).toContain('questionnaire_version');
    expect(ratingsRows([s]).every((rating) => rating.willingness === willingness[rating.stimulus_id as string])).toBe(true);

    const parsed = JSON.parse(toJson([s], { studyId: 't' })) as { sessions: Session[] };
    const saved = parsed.sessions[0];
    expect(saved.background.questionnaireVersion).toBe('post_study_v2');
    expect(saved.background.answers.tag_recognition).toEqual(s.background.answers.tag_recognition);
    expect(saved.background.answers.metal_familiarity).toBe(4);
    expect(saved.stimuli.map((stimulus) => stimulus.displayedTags)).toEqual(s.stimuli.map((stimulus) => stimulus.displayedTags));
  });

  it('stores "Not sure" on the liking scale as its own value', () => {
    let s = doListen(doPre(passCheck(make({ seed: 24 }))));
    for (const item of ITEMS) {
      if (!item.required) continue;
      s = setBackgroundAnswer(s, item.id, item.id === 'metal_liking' ? 'not_sure' : sampleAnswer(item), ITEMS, tick());
    }
    s = setBackgroundSection(s, 1, SECTIONS, tick());
    s = submitBackground(s, SECTIONS, tick());
    expect(s.background.answers.metal_liking).toBe('not_sure');
    expect(sessionRows([s], ITEMS)[0].bg_metal_liking).toBe('not_sure');
    const parsed = JSON.parse(toJson([s], {})) as { sessions: Session[] };
    expect(parsed.sessions[0].background.answers.metal_liking).toBe('not_sure');
  });
});
