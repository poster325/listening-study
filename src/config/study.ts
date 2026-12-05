/**
 * STUDY CONFIGURATION — all participant-facing wording and response options.
 *
 * The post-study questionnaire (`background`) is `post_study_v2`.
 * Accepted audio is `accepted_stimuli_v2_2026-12-04` (see `src/config/stimuli.ts`).
 *
 * Changing wording or options changes the config hash recorded with each
 * session. Bump `version` whenever you change anything that affects data.
 */
import { QUESTIONNAIRE_VERSION } from '../lib/questionnaire';
import type { ConditionId, QuestionnaireItem, QuestionnaireSection, ScaleOption } from '../lib/types';

function scale7(low: string, high: string): ScaleOption[] {
  return [1, 2, 3, 4, 5, 6, 7].map((value) => ({
    value,
    label: value === 1 ? low : value === 7 ? high : '',
  }));
}

export const STUDY = {
  studyId: 'metal-label-willingness',
  version: '0.4.0-draft',

  /** Accepted clip set copied into public/audio. Recorded with each live session. */
  stimulusSetVersion: 'accepted_stimuli_v2_2026-12-04',

  /** Number of recordings each participant evaluates. */
  tracksPerParticipant: 4,

  /** Descriptive tags stored on each live stimulus. The condition tag is added separately. */
  descriptiveTagCount: 2,

  /** Short name shown in the participant header. Avoid hinting at the hypothesis. */
  participantTitle: 'Listening Study',

  conditions: {
    A: { label: 'descriptive+metal', extraTag: 'Metal' as string | null },
    B: { label: 'descriptive-only', extraTag: null as string | null },
  } satisfies Record<ConditionId, { label: string; extraTag: string | null }>,

  /**
   * How live participants are assigned.
   * - 'schedule': the study opens on a code screen. 48 codes, in three
   *   blocks of 16. Inside a block the hand-out order is shuffled across
   *   the four groups. A URL with ?code= still skips the screen.
   *   Changing `seed` reissues every code, so fix it before handing codes out.
   * - 'random': anyone with the plain URL can start; simple 50/50 tag assignment
   *   and no recording-set control.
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
    { phase: 'background', label: 'Questions' },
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
      'This study is run by the research team that gave you this code. Contact them if you have a question.',
      'Your responses are added to a spreadsheet held by the research team. A copy also stays in this browser so you can finish if the page reloads.',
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
    questionnaireVersion: QUESTIONNAIRE_VERSION,
    continueLabel: 'Continue',
    backLabel: 'Back',
    submitLabel: 'Submit responses',
    sections: [
      {
        heading: 'Tags and listening',
        intro: 'A few questions about the tags you saw and the music you heard.',
        items: [
          {
            id: 'tag_recognition',
            type: 'multi',
            prompt: 'Which tags do you remember seeing? Select all that apply.',
            required: true,
            shuffle: true,
            exclusive: ['dont_remember'],
            options: [
              { value: 'dark', label: 'Dark' },
              { value: 'energetic', label: 'Energetic' },
              { value: 'epic', label: 'Epic' },
              { value: 'melodic', label: 'Melodic' },
              { value: 'metal', label: 'Metal' },
              { value: 'relaxing', label: 'Relaxing' },
              { value: 'romantic', label: 'Romantic' },
              { value: 'dont_remember', label: "Don't remember" },
            ],
          },
          {
            id: 'tag_attention',
            type: 'single',
            layout: 'row',
            prompt: 'How much attention did you pay to the tags before listening?',
            required: true,
            options: [
              { value: 'none', label: 'None' },
              { value: 'a_little', label: 'A little' },
              { value: 'some', label: 'Some' },
              { value: 'a_lot', label: 'A lot' },
            ],
          },
          {
            id: 'tag_influence',
            type: 'single',
            layout: 'list',
            prompt: 'Overall, how did the tags affect your willingness to listen?',
            required: true,
            options: [
              { value: 'much_less', label: 'Much less willing' },
              { value: 'slightly_less', label: 'Slightly less willing' },
              { value: 'no_effect', label: 'No effect' },
              { value: 'slightly_more', label: 'Slightly more willing' },
              { value: 'much_more', label: 'Much more willing' },
              { value: 'not_sure', label: 'Not sure' },
            ],
          },
          {
            id: 'expectation_match',
            type: 'single',
            layout: 'list',
            prompt: 'Overall, how closely did the music match what you expected from the tags?',
            required: true,
            options: [
              { value: 'not_at_all', label: 'Not at all' },
              { value: 'slightly', label: 'Slightly' },
              { value: 'moderately', label: 'Moderately' },
              { value: 'very_closely', label: 'Very closely' },
              { value: 'no_expectation', label: 'No clear expectation' },
            ],
          },
          {
            id: 'comments',
            type: 'text',
            prompt: 'Anything you would like to explain about the tags or your listening decisions? (Optional)',
            required: false,
            maxLength: 500,
          },
        ] satisfies QuestionnaireItem[],
      },
      {
        heading: 'About your listening',
        intro: 'A few questions about you and your listening habits.',
        items: [
          {
            id: 'age_band',
            type: 'single',
            layout: 'row',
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
            type: 'single',
            layout: 'list',
            prompt: 'How often do you use music-streaming services?',
            required: true,
            options: [
              { value: 'daily', label: 'Daily' },
              { value: 'several_weekly', label: 'Several times a week' },
              { value: 'about_weekly', label: 'About weekly' },
              { value: 'less_often', label: 'Less often' },
              { value: 'never', label: 'Never' },
            ],
          },
          {
            id: 'preferred_genres',
            type: 'multi',
            prompt: 'Which music genres do you usually listen to? Select up to 3.',
            required: false,
            maxSelections: 3,
            options: [
              { value: 'pop', label: 'Pop' },
              { value: 'hiphop_rnb', label: 'Hip-hop & R&B' },
              { value: 'rock', label: 'Rock' },
              { value: 'metal', label: 'Metal' },
              { value: 'electronic', label: 'Electronic & dance' },
              { value: 'jazz_blues', label: 'Jazz & blues' },
              { value: 'classical', label: 'Classical & soundtrack' },
              { value: 'other', label: 'Other' },
            ],
          },
          {
            id: 'metal_familiarity',
            type: 'scale',
            prompt: 'How familiar are you with metal music?',
            required: true,
            options: scale7('Not at all familiar', 'Extremely familiar'),
          },
          {
            id: 'metal_liking',
            type: 'scale',
            prompt: 'How much do you like metal music?',
            required: true,
            options: scale7('Not at all', 'Very much'),
            unsure: { value: 'not_sure', label: 'Not sure' },
          },
          {
            id: 'metal_frequency',
            type: 'single',
            layout: 'list',
            prompt: 'How often do you listen to metal music?',
            required: true,
            options: [
              { value: 'daily', label: 'Daily' },
              { value: 'several_weekly', label: 'Several times a week' },
              { value: 'about_weekly', label: 'About weekly' },
              { value: 'less_often', label: 'Less often' },
              { value: 'never', label: 'Never' },
            ],
          },
        ] satisfies QuestionnaireItem[],
      },
    ] satisfies QuestionnaireSection[],
  },

  complete: {
    heading: 'Thank you',
    body: 'Your responses have been saved.',
    savingBody: 'Saving your responses… Please keep this page open until this message changes.',
    failedBody: 'Your responses are kept in this browser for now.',
    referenceLabel: 'Your session code',
    /** Editable debrief shown only after submission. */
    debrief: [
      'This study looks at whether a genre label shown next to unfamiliar music changes how willing people are to listen to it. Some participants saw the tag “Metal” alongside the other tags; others did not. Each person heard either four metal recordings or four other instrumental recordings.',
      'We did not mention this at the start because knowing it could have changed your answers.',
      'If you want your responses withdrawn, contact the person who invited you and quote your session code.',
    ],
    alreadyCompleted: 'This session has already been submitted. Thank you for taking part.',
  },

  unavailable: {
    heading: 'This study is not open yet',
    body: 'Please check back later or contact the research team.',
  },

  access: {
    codeHeading: 'Enter your code',
    codeBody: 'Type the code you were given, then continue.',
    codeLabel: 'Code',
    codeButton: 'Continue',
    codeInvalid: 'That code is not recognised. Check it and try again.',
    codeUsed: 'That code has already been used. Contact the research team if this is a mistake.',
    needsLinkHeading: 'Enter your code',
    needsLinkBody: 'Type the code you were given, then continue.',
    invalidLinkHeading: 'That code is not recognised',
    invalidLinkBody: 'Check it and try again, or contact the research team.',
    usedLinkHeading: 'That code has already been used',
    usedLinkBody: 'Each code can only be used once. Contact the research team if this is a mistake.',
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
