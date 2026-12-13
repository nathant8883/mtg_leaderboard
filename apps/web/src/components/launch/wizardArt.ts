/**
 * The wizard, in the two layers the launch intro moves: him, and the two sparkles off his hat
 * (cut from wizard.webp along the sparkles' own outline). Inlined so the intro has him from its
 * first frame. One place, so a sharper drawing of him can come in here alone.
 */
import base from '../../assets/wizard-base.webp?inline';
import sparkles from '../../assets/wizard-sparkles.webp?inline';

export const WIZARD_ART = { base, sparkles } as const;
