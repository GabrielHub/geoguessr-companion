/**
 * Soundboard configuration for Gigi
 * Maps sound file names to descriptions so the model knows when to use them
 */

export interface SoundEffect {
  /** Filename in public/sounds/ (without path) */
  filename: string;
  /** Name of the sound effect (used as function parameter) */
  name: string;
  /** Description for the model to understand when to use this sound */
  description: string;
}

/**
 * Available sound effects for the soundboard
 * Add new sounds by placing MP3 files in public/sounds/ and adding entries here
 */
export const SOUND_EFFECTS: SoundEffect[] = [
  {
    filename: 'fah.mp3',
    name: 'fah',
    description: 'React to something shocking or mind-blowing',
  },
  {
    filename: 'bruh.mp3',
    name: 'bruh',
    description: 'React to something dumb or disappointing',
  },
  {
    filename: 'vine-boom.mp3',
    name: 'vine_boom',
    description: 'Punctuate a roast or dramatic moment',
  },
  {
    filename: 'asia.mp3',
    name: 'asia',
    description: 'Guess Asia or Hong Kong',
  },
  {
    filename: 'rizz-sound-effect.mp3',
    name: 'rizz',
    description: 'React to something flirty or smooth',
  },
  {
    filename: 'victory-loud.mp3',
    name: 'victory_loud',
    description: 'Celebrate a big win',
  },
  {
    filename: 'victory-consecutive.mp3',
    name: 'victory_consecutive',
    description: 'Celebrate a winning streak',
  },
  {
    filename: 'disbelief.mp3',
    name: 'disbelief',
    description: 'React to something unbelievable',
  },
  {
    filename: 'surprise.mp3',
    name: 'surprise',
    description: 'React to something unexpected',
  },
  {
    filename: 'annoying.mp3',
    name: 'annoying',
    description: 'Be intentionally obnoxious',
  },
  {
    filename: 'hurry.mp3',
    name: 'hurry',
    description: 'Rush when time is running out',
  },
  {
    filename: 'suspicious.mp3',
    name: 'suspicious',
    description: 'Something seems off or sketchy',
  },
  {
    filename: 'wrong.mp3',
    name: 'wrong',
    description: 'React when you think someone is wrong',
  },
  {
    filename: 'mr-beast-give-me-sum-money.mp3',
    name: 'mr_beast_give_me_sum_money',
    description: 'Reaction to either team losing consecutively',
  }
];

/**
 * Get the full path to a sound file
 */
export function getSoundPath(filename: string): string {
  return `/sounds/${filename}`;
}

/**
 * Build the function declaration for the soundboard tool
 * This is used in the Gemini Live API config
 */
export function buildSoundboardFunctionDeclaration() {
  const soundNames = SOUND_EFFECTS.map(s => s.name);
  const soundDescriptions = SOUND_EFFECTS
    .map(s => `- "${s.name}": ${s.description}`)
    .join('\n');

  return {
    name: 'play_sound_effect',
    description: `Play a sound effect for comedic timing or emphasis. Don't overuse. Sounds:\n${soundDescriptions}`,
    parameters: {
      type: 'OBJECT' as const,
      properties: {
        sound_name: {
          type: 'STRING' as const,
          enum: soundNames,
          description: 'The name of the sound effect to play',
        },
      },
      required: ['sound_name'],
    },
    // NON_BLOCKING allows the model to continue speaking while the sound plays
    behavior: 'NON_BLOCKING',
  };
}

/**
 * Find a sound effect by name
 */
export function findSoundByName(name: string): SoundEffect | undefined {
  return SOUND_EFFECTS.find(s => s.name === name);
}

/**
 * Get a random sound effect
 */
export function getRandomSound(): SoundEffect {
  const index = Math.floor(Math.random() * SOUND_EFFECTS.length);
  return SOUND_EFFECTS[index];
}

