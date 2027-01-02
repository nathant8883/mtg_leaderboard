import { podApi, type Pod } from '../../services/api';
import { showToast } from '../../ui';
import { apiDetail } from '../home/apiDetail';

export type PodChanges = Partial<Pick<Pod, 'name' | 'description' | 'custom_image' | 'plus'>>;

/** Saves a pod's changes: true, or false with the reason on a toast. */
export async function savePod(podId: string, changes: PodChanges): Promise<boolean> {
  try {
    await podApi.update(podId, changes.name, changes.description, changes.custom_image, changes.plus);
    return true;
  } catch (error) {
    console.error('Error saving pod:', error);
    showToast(apiDetail(error) ?? "Couldn't save the pod");
    return false;
  }
}
