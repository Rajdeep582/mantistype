import type { QuoteLength } from '../types.ts';

export interface QuoteEntry {
  text: string;
  author: string;
  length: QuoteLength;
}

export const QUOTES: readonly QuoteEntry[] = [
  // Short
  {
    text: 'Simplicity is about subtracting the obvious and adding the meaningful.',
    author: 'John Maeda',
    length: 'short',
  },
  {
    text: 'Details are not the details. They make the design.',
    author: 'Charles Eames',
    length: 'short',
  },
  {
    text: 'Slow is smooth, and smooth is fast.',
    author: 'Traditional',
    length: 'short',
  },
  {
    text: 'Precision beats raw speed every time you measure the final result.',
    author: 'Keyflow Studio',
    length: 'short',
  },
  {
    text: 'We shape our tools, and thereafter our tools shape us.',
    author: 'Marshall McLuhan',
    length: 'short',
  },
  {
    text: 'Form follows function, yet calm invites mastery.',
    author: 'Keyflow Studio',
    length: 'short',
  },

  // Medium
  {
    text: 'Good design is as little design as possible. Less, but better, because it concentrates on the essential aspects, and the products are not burdened with non-essentials.',
    author: 'Dieter Rams',
    length: 'medium',
  },
  {
    text: 'Every quiet craft rewards repetition done with attention. When your fingers learn the geometry of the board, thought flows directly onto the page without friction or hesitation.',
    author: 'Keyflow Notes',
    length: 'medium',
  },
  {
    text: 'The secret of getting ahead is getting started. The secret of getting started is breaking your complex overwhelming tasks into small manageable tasks, and then starting on the first one.',
    author: 'Mark Twain',
    length: 'medium',
  },
  {
    text: 'A craftsman does not hurry the blade through hard oak. Speed arrives naturally as a byproduct of relaxed hands, steady breathing, and consistent alignment with the grain.',
    author: 'Keyflow Notes',
    length: 'medium',
  },
  {
    text: 'Clarity of mind requires clarity of environment. Remove every ornament that competes for your gaze, leaving only the work itself and the quiet feedback of your own motion.',
    author: 'Keyflow Notes',
    length: 'medium',
  },

  // Long
  {
    text: 'When you practice any physical skill at the edge of comfort, accuracy builds durable neural pathways faster than frantic velocity ever could. Notice the subtle hesitation before difficult letter pairs, relax your shoulders, let your wrists float gently above the desk, and allow opposite hands to share the rhythm smoothly. Over weeks of calm sessions, what once required conscious search becomes effortless reflex.',
    author: 'Keyflow Practice Guide',
    length: 'long',
  },
  {
    text: 'Software feels native when it respects human perception down to the single millisecond. Every frame rendered without stutter, every keystroke answered with restrained visual and acoustic feedback, and every distraction stripped away compounds into a sensation of calm directness. You stop noticing the interface altogether, and the keyboard turns into a quiet instrument for turning ideas into language.',
    author: 'Keyflow Architecture Essay',
    length: 'long',
  },
  {
    text: 'Great engineering rarely announces itself with spectacle. It hides inside disciplined constraints: keeping the hot path free of allocations, precomputing what never changes, honoring the user hardware refresh rate, and staying resilient when network connections vanish. When every small decision aligns around speed and restraint, even ordinary daily tools begin to feel timeless and remarkably pleasant to use.',
    author: 'Keyflow Engineering Notes',
    length: 'long',
  },
];
