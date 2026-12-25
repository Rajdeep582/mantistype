import type { SoundProfileId } from '../types.ts';

export type SwitchOscType = 'sine' | 'square' | 'triangle' | 'sawtooth';

export interface SwitchAcousticProfile {
  id: Exclude<SoundProfileId, 'off'>;
  label: string;
  description: string;
  /** Filtered noise burst transient (leaf/actuation) */
  noiseFreqHz: number;
  noiseQ: number;
  noiseGain: number;
  noiseDecaySec: number;
  /** Pitch-dropped bottom-out body oscillator */
  bodyStartHz: number;
  bodyEndHz: number;
  bodyType: SwitchOscType;
  bodyGain: number;
  bodyDecaySec: number;
  /** Optional damped spring / metallic click resonance */
  pingFreqHz: number;
  pingGain: number;
  pingDecaySec: number;
  /** Spacebar depth multiplier (lower pitch, fuller thud) */
  spacePitchMult: number;
  /** Modifier/Enter/Backspace tuning */
  modPitchMult: number;
  /** Subtle key-up release click gain */
  releaseGain: number;
  releaseFreqHz: number;
  /** Pitch/gain random micro-jitter fraction (0..0.15) */
  pitchJitter: number;
  gainJitter: number;
}

export const SWITCH_PROFILES: Readonly<
  Record<Exclude<SoundProfileId, 'off'>, SwitchAcousticProfile>
> = {
  thock: {
    id: 'thock',
    label: 'Thock',
    description: 'Linear lubed — deep round marble bottom-out',
    noiseFreqHz: 950,
    noiseQ: 1.4,
    noiseGain: 0.24,
    noiseDecaySec: 0.022,
    bodyStartHz: 215,
    bodyEndHz: 68,
    bodyType: 'triangle',
    bodyGain: 0.42,
    bodyDecaySec: 0.052,
    pingFreqHz: 390,
    pingGain: 0.035,
    pingDecaySec: 0.045,
    spacePitchMult: 0.68,
    modPitchMult: 0.84,
    releaseGain: 0.09,
    releaseFreqHz: 1450,
    pitchJitter: 0.045,
    gainJitter: 0.08,
  },
  tactile: {
    id: 'tactile',
    label: 'Tactile',
    description: 'Crisp bump with balanced housing resonance',
    noiseFreqHz: 1850,
    noiseQ: 2.1,
    noiseGain: 0.28,
    noiseDecaySec: 0.018,
    bodyStartHz: 280,
    bodyEndHz: 96,
    bodyType: 'triangle',
    bodyGain: 0.34,
    bodyDecaySec: 0.04,
    pingFreqHz: 620,
    pingGain: 0.055,
    pingDecaySec: 0.035,
    spacePitchMult: 0.72,
    modPitchMult: 0.88,
    releaseGain: 0.11,
    releaseFreqHz: 2100,
    pitchJitter: 0.05,
    gainJitter: 0.08,
  },
  clicky: {
    id: 'clicky',
    label: 'Clicky',
    description: 'Bright snap jacket with articulated rebound',
    noiseFreqHz: 3400,
    noiseQ: 2.8,
    noiseGain: 0.34,
    noiseDecaySec: 0.014,
    bodyStartHz: 360,
    bodyEndHz: 135,
    bodyType: 'sine',
    bodyGain: 0.22,
    bodyDecaySec: 0.03,
    pingFreqHz: 1650,
    pingGain: 0.14,
    pingDecaySec: 0.024,
    spacePitchMult: 0.78,
    modPitchMult: 0.9,
    releaseGain: 0.14,
    releaseFreqHz: 3200,
    pitchJitter: 0.055,
    gainJitter: 0.08,
  },
  'silent-cream': {
    id: 'silent-cream',
    label: 'Silent Cream',
    description: 'Dampened whisper-soft studio cushion',
    noiseFreqHz: 620,
    noiseQ: 0.9,
    noiseGain: 0.12,
    noiseDecaySec: 0.018,
    bodyStartHz: 160,
    bodyEndHz: 64,
    bodyType: 'sine',
    bodyGain: 0.22,
    bodyDecaySec: 0.038,
    pingFreqHz: 280,
    pingGain: 0.01,
    pingDecaySec: 0.025,
    spacePitchMult: 0.74,
    modPitchMult: 0.86,
    releaseGain: 0.04,
    releaseFreqHz: 900,
    pitchJitter: 0.035,
    gainJitter: 0.06,
  },
  typewriter: {
    id: 'typewriter',
    label: 'Typewriter',
    description: 'Mechanical hammer strike + crisp carriage bell on Enter',
    noiseFreqHz: 2600,
    noiseQ: 1.9,
    noiseGain: 0.42,
    noiseDecaySec: 0.028,
    bodyStartHz: 420,
    bodyEndHz: 120,
    bodyType: 'square',
    bodyGain: 0.16,
    bodyDecaySec: 0.044,
    pingFreqHz: 2150,
    pingGain: 0.1,
    pingDecaySec: 0.065,
    spacePitchMult: 0.62,
    modPitchMult: 0.78,
    releaseGain: 0.12,
    releaseFreqHz: 2450,
    pitchJitter: 0.06,
    gainJitter: 0.1,
  },
};

export const SOUND_PROFILE_LIST: ReadonlyArray<{ id: SoundProfileId; label: string }> = [
  { id: 'thock', label: 'Thock' },
  { id: 'tactile', label: 'Tactile' },
  { id: 'clicky', label: 'Clicky' },
  { id: 'silent-cream', label: 'Silent Cream' },
  { id: 'typewriter', label: 'Typewriter' },
  { id: 'off', label: 'Off' },
];
