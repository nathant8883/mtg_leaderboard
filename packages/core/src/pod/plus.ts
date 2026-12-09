/**
 * Pod Pal Plus: a pod's tier, switched on by a superuser. Plus features are built behind
 * `podHasPlus`, on web and native alike.
 */

/** A pod as far as its tier goes: the API's pods (list, detail, admin) all carry `plus`. */
export interface PodTier {
  plus?: boolean | null;
}

/** Whether a pod is on Pod Pal Plus. No pod, or one read before the field existed, is not. */
export function podHasPlus(pod: PodTier | null | undefined): boolean {
  return pod?.plus === true;
}
