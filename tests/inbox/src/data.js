// Fixed mail data (no network, no clock): the same on every target.
export const FOLDERS = [
  { id: 'inbox', label: 'Inbox', count: 12 },
  { id: 'flagged', label: 'Flagged', count: 3 },
  { id: 'sent', label: 'Sent', count: 0 },
  { id: 'archive', label: 'Archive', count: 0 },
];

export const MESSAGES = [
  {
    id: 1,
    from: 'Maya Lindqvist',
    subject: 'Quarterly review: notes and next steps',
    preview:
      'Thanks for the walkthrough yesterday. I put the open questions at the end so we can go through them on Thursday.',
    time: '9:41',
    unread: true,
    flagged: true,
    tag: 'Work',
  },
  {
    id: 2,
    from: 'Build bot',
    subject: 'Nightly build #2,418 passed',
    preview: '412 tests, 0 failures, 3 skipped. Bundle size 1.21 MB (-4 KB). Snapshot first frame 16.5 ms median.',
    time: '8:02',
    unread: true,
    flagged: false,
    tag: 'CI',
  },
  {
    id: 3,
    from: 'Jonas Ekberg',
    subject: 'Re: Ferry times for the weekend',
    preview: 'The 10:15 boat is fully booked, but there are still seats on the 11:40 if we leave a bit later.',
    time: '7:55',
    unread: false,
    flagged: false,
    tag: 'Personal',
  },
  {
    id: 4,
    from: 'Priya Raman',
    subject: 'Design crit: tab bar spacing',
    preview:
      'Two options attached. I lean towards the second one: the labels breathe more and the badge no longer clips.',
    time: 'Yesterday',
    unread: false,
    flagged: true,
    tag: 'Design',
  },
  {
    id: 5,
    from: 'Northwind Bank',
    subject: 'Your statement for December is ready',
    preview: 'Balance $3,482.17 · 27 transactions · Next payment due January 28.',
    time: 'Yesterday',
    unread: false,
    flagged: false,
    tag: 'Finance',
  },
  {
    id: 6,
    from: 'Ola Nordmann',
    subject: 'Lunch on Friday?',
    preview: "There is a new place near the station that does a very good soup of the day. Twelve o'clock?",
    time: 'Mon',
    unread: false,
    flagged: false,
    tag: 'Personal',
  },
  {
    id: 7,
    from: 'Release team',
    subject: 'Freeze starts Wednesday at 18:00 UTC',
    preview:
      'Please land everything that should ship in 0.1 before then; after the freeze only fixes for blockers go in.',
    time: 'Mon',
    unread: false,
    flagged: true,
    tag: 'Work',
  },
  {
    id: 8,
    from: 'Henrik Moe',
    subject: 'Photos from the trip',
    preview: '48 photos, mostly of the fjord and one very surprised sheep. The album link is below.',
    time: 'Sun',
    unread: false,
    flagged: false,
    tag: 'Personal',
  },
];

export const OPEN = {
  from: 'Maya Lindqvist',
  address: 'maya@northwind.example',
  to: 'Product team',
  date: 'Thursday, January 15, 9:41',
  subject: 'Quarterly review: notes and next steps',
  paragraphs: [
    'Hi all,',
    'Thanks for the walkthrough yesterday. Overall the quarter went better than planned: weekly active users grew 18%, the crash-free rate stayed above 99.6%, and the median cold start dropped from 1.9 s to 1.2 s on the oldest phones we support.',
    'A few things did not go as well. Sign-up still loses about a third of people at the address step, the settings screen is hard to scan on small phones, and we shipped the new search two weeks later than we said we would.',
  ],
  points: [
    'Move the address step after the first order, so people see the product first.',
    'Group the settings into four sections with short descriptions under each title.',
    'Write down what "done" means before a feature is estimated, not after.',
  ],
  closing:
    'I put the open questions at the end of the doc. Could everyone add their answers before Thursday at noon? Then we can spend the meeting on decisions instead of updates.',
  sign: 'Maya',
  attachments: [
    { name: 'Q4-review.pdf', size: '2.4 MB' },
    { name: 'retention-by-cohort.csv', size: '86 KB' },
  ],
};
