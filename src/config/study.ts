/**
 * STUDY CONFIGURATION — all participant-facing wording and response options.
 *
 * Measures below are DRAFTS for review. Any text containing "[EDIT" is a
 * placeholder; live sessions stay blocked until every placeholder is replaced.
 *
 * Changing wording or options changes the config hash recorded with each
 * session. Bump `version` whenever you change anything that affects data.
 */
import type { BackgroundItem, ConditionId, ScaleOption } from '../lib/types';

export const STUDY = {
  studyId: 'metal-label-willingness',
  version: '0.1.0-draft',

  /** Number of recordings each participant evaluates. */
  tracksPerParticipant: 4,

  /** Short name shown in the participant header. Avoid hinting at the hypothesis. */
  participantTitle: 'Listening Study',

  conditions: {
    A: { label: 'descriptive+metal', extraTag: 'Metal' as string | null },
    B: { label: 'descriptive-only', extraTag: null as string | null },
  } satisfies Record<ConditionId, { label: string; extraTag: string | null }>,

  /**
   * How live participants are assigned.
   * - 'schedule': each participant needs a personal link (?code=…) from the
   *   assignment plan on the researcher screen. 2 × `pairs` participants, exactly
   *   balanced across conditions and track orders. Changing `seed` or `pairs`
   *   reissues every code, so fix them before sending links.
   * - 'random': anyone with the plain URL can start; simple 50/50 assignment.
   */
  assignment: {
    mode: 'schedule' as 'schedule' | 'random',
    pairs: 24,
    seed: 20261202,
  },

  /** Where the extra tag is placed relative to the three descriptive tags. */
  extraTagPosition: 'last' as 'first' | 'last',

  /** Excerpt length expected for real stimuli (researcher checks only). */
  expectedExcerptSeconds: { min: 40, max: 60 },

  /**
   * Share of the excerpt that must actually be played before ratings unlock.
   * Slightly below 1 to tolerate media-clock granularity at start/end.
   */
  completionCoverage: 0.98,

  /** Optional neutral test sound file. Empty uses the built-in generated tone sequence. */
  testSoundUrl: '',

  steps: [
    { phase: 'intro', label: 'Welcome' },
    { phase: 'check', label: 'Sound check' },
    { phase: 'pre', label: 'First impressions' },
    { phase: 'listen', label: 'Listening' },
    { phase: 'background', label: 'About you' },
    { phase: 'complete', label: 'Done' },
  ] as const,

  intro: {
    heading: 'Rate some unfamiliar music',
    body: [
      'In this study you will see four short pieces of instrumental music, say how willing you would be to play each one, then listen to them and tell us what you thought.',
      'It takes about 10 minutes. Please use headphones and set your volume to a comfortable level.',
    ],
    consentHeading: 'Before you begin',
    /** Editable consent text. Do not add approval, compensation or retention claims that are not true. */
    consentText: [
      'Taking part is voluntary. You can stop at any time by closing this page.',
      'No names or email addresses are collected. Your responses are stored under a random session code.',
      '[EDIT: describe who is running the study and how to contact them.]',
      '[EDIT: describe how responses will be stored, used and for how long, as approved for this study.]',
    ],
    ageConfirmation: 'I am 18 years of age or older.',
    consentCheckbox: 'I have read the information above and agree to take part.',
    startButton: 'Start',
  },

  playbackCheck: {
    heading: 'Sound check',
    body: 'Put on your headphones and play the test sound. Adjust the volume until it is clear and comfortable. This is not part of the music you will rate.',
    playLabel: 'Play test sound',
    stopLabel: 'Stop',
    headphonesConfirmation: 'I am wearing headphones.',
    hearingConfirmation: 'I can hear the test sound clearly at a comfortable volume.',
    iosVolumeHint: 'Use your device’s volume buttons to adjust the level.',
  },

  pre: {
    heading: 'First impressions',
    intro: 'You will not hear the music yet. Based only on what you see, answer the question for each track.',
    question: 'If this track appeared while you were browsing for new music, how willing would you be to play it?',
    scale: [
      { value: 1, label: 'Not at all willing' },
      { value: 2, label: '' },
      { value: 3, label: '' },
      { value: 4, label: 'Moderately willing' },
      { value: 5, label: '' },
      { value: 6, label: '' },
      { value: 7, label: 'Extremely willing' },
    ] satisfies ScaleOption[],
  },

  listen: {
    heading: 'Listening',
    intro: 'Press play and listen to the whole excerpt. The questions appear when it finishes.',
    mustFinish: 'Listen to the whole excerpt to continue.',
    likingQuestion: 'How much did you like the excerpt you just heard?',
    likingScale: [
      { value: 1, label: 'Not at all' },
      { value: 2, label: '' },
      { value: 3, label: '' },
      { value: 4, label: 'Moderately' },
      { value: 5, label: '' },
      { value: 6, label: '' },
      { value: 7, label: 'Very much' },
    ] satisfies ScaleOption[],
    recognitionQuestion: 'Before today, had you heard this exact recording?',
    recognitionOptions: [
      { value: 'no', label: 'No' },
      { value: 'unsure', label: 'Unsure' },
      { value: 'yes', label: 'Yes' },
    ],
    loadError: 'This track could not be loaded. Check your connection and try again.',
    playError: 'Playback was blocked or interrupted. Press play to try again.',
  },

  background: {
    heading: 'About you',
    intro: 'A few questions about you and your listening habits.',
    items: [
      {
        id: 'age_band',
        type: 'choice',
        prompt: 'What is your age?',
        required: true,
        options: [
          { value: '18-20', label: '18–20' },
          { value: '21-25', label: '21–25' },
          { value: '26-30', label: '26–30' },
          { value: '31+', label: '31+' },
          { value: 'prefer_not', label: 'Prefer not to say' },
        ],
      },
      {
        id: 'streaming_frequency',
        type: 'choice',
        prompt: 'How often do you use music-streaming services?',
        required: true,
        options: [
          { value: 'daily', label: 'Every day' },
          { value: 'weekly_several', label: 'A few times a week' },
          { value: 'weekly_once', label: 'About once a week' },
          { value: 'less', label: 'Less than once a week' },
          { value: 'never', label: 'Never' },
        ],
      },
      {
        id: 'metal_familiarity',
        type: 'scale',
        prompt: 'How familiar are you with metal music?',
        required: true,
        options: [
          { value: 1, label: 'Not at all familiar' },
          { value: 2, label: '' },
          { value: 3, label: '' },
          { value: 4, label: '' },
          { value: 5, label: '' },
          { value: 6, label: '' },
          { value: 7, label: 'Extremely familiar' },
        ],
      },
      {
        id: 'metal_liking',
        type: 'scale',
        prompt: 'How much do you like metal music?',
        required: true,
        options: [
          { value: 1, label: 'Not at all' },
          { value: 2, label: '' },
          { value: 3, label: '' },
          { value: 4, label: '' },
          { value: 5, label: '' },
          { value: 6, label: '' },
          { value: 7, label: 'Very much' },
        ],
      },
      {
        id: 'metal_frequency',
        type: 'choice',
        prompt: 'How often do you listen to metal music?',
        required: true,
        options: [
          { value: 'daily', label: 'Every day' },
          { value: 'weekly_several', label: 'A few times a week' },
          { value: 'weekly_once', label: 'About once a week' },
          { value: 'less', label: 'Less than once a week' },
          { value: 'never', label: 'Never' },
        ],
      },
      {
        id: 'preferred_genres',
        type: 'text',
        prompt: 'Which genres do you usually listen to? (optional)',
        placeholder: 'For example: jazz, pop, ambient',
        required: false,
        maxLength: 300,
      },
      {
        id: 'comments',
        type: 'text',
        prompt: 'Any comments about this study? (optional)',
        required: false,
        maxLength: 1000,
      },
    ] satisfies BackgroundItem[] as BackgroundItem[],
    submitLabel: 'Submit responses',
  },

  complete: {
    heading: 'Thank you',
    body: 'Your responses have been saved.',
    referenceLabel: 'Your session code',
    /** Editable debrief shown only after submission. */
    debrief: [
      'This study looks at whether a genre label shown next to unfamiliar music changes how willing people are to listen to it. Some participants saw the tag “Metal” alongside the other tags; others did not. The music was the same for everyone.',
      'We did not mention this at the start because knowing it could have changed your answers.',
      '[EDIT: add contact details and what participants can do if they want their responses withdrawn.]',
    ],
    alreadyCompleted: 'This session has already been submitted. Thank you for taking part.',
  },

  unavailable: {
    heading: 'This study is not open yet',
    body: 'Please check back later or contact the research team.',
  },

  access: {
    needsLinkHeading: 'Please use your personal link',
    needsLinkBody: 'Open this study using the link you were given by the research team.',
    invalidLinkHeading: 'This link is not recognised',
    invalidLinkBody: 'Please check that you copied the whole link, or contact the research team.',
    usedLinkHeading: 'This link has already been used',
    usedLinkBody: 'Each link can only be used once. If you think this is a mistake, please contact the research team.',
  },

  common: {
    continue: 'Continue',
    next: 'Next track',
    finishListening: 'Continue',
    of: 'of',
    required: 'Please answer to continue.',
  },
} as const;

export type StudyConfig = typeof STUDY;
