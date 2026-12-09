import { podHasPlus } from '@podpal/core';
import { usePod } from './PodContext';

/** Whether the current pod is on Pod Pal Plus: the gate for Plus features. */
export const usePlus = (): boolean => podHasPlus(usePod().currentPod);
