import { authExportMeOptions } from '@podpal/api-client/query';
import type { QueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export const EXPORT_FILE_NAME = 'podpal-data.json';

/** Fetch the account export, write it to a cache file and open the share sheet */
export async function shareAccountExport(queryClient: QueryClient): Promise<void> {
  // Always fresh, never kept in the persisted cache
  const data = await queryClient.fetchQuery({ ...authExportMeOptions(), staleTime: 0, gcTime: 0 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing isn't available on this device.");

  const file = new File(Paths.cache, EXPORT_FILE_NAME);
  if (file.exists) file.delete();
  file.create();
  await file.write(JSON.stringify(data, null, 2));

  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'Pod Pal Data',
  });
}
