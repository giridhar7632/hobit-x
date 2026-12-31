/** Step titles and button labels shared by create, edit and onboarding. */

export const WIZARD_STEPS: Record<number, { title: string; subtitle: string }> = {
  1: { title: 'Name your habit', subtitle: 'Pick a name, icon and color.' },
  2: { title: 'When does it happen?', subtitle: 'Choose the days and times that fit your routine.' },
  3: { title: 'What counts as done?', subtitle: 'Choose how you want to track it.' },
  4: { title: 'Want a reminder?', subtitle: 'A nudge at the right time helps you stay consistent.' },
  5: { title: 'Review your habit', subtitle: 'Check the details, then start.' },
};

/** Step 4 doubles as the review when reminders are off. */
export const REVIEW_WITHOUT_REMINDER = {
  title: 'Review your habit',
  subtitle: 'Check the details, or turn on a reminder.',
};

export const WIZARD_LABELS = {
  next: 'Next',
  review: 'Review',
  back: 'Back',
  cancel: 'Cancel',
  backToReview: 'Back to review',
  create: 'Create habit',
  save: 'Save changes',
  continue: 'Continue',
} as const;
