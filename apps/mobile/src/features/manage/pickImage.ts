/** Pick a square photo from the library and encode it as a JPEG data URI within a size budget */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import {
  avatarBudget,
  AVATAR_MAX_DIMENSION,
  encodeAttempts,
  encodeWithinBudget,
  fitWithin,
  podImageBudget,
  POD_IMAGE_MAX_DIMENSION,
  type DataUriBudget,
} from '@/features/manage/imageEncoding';

export class ImageTooLargeError extends Error {
  constructor() {
    super("That image couldn't be made small enough. Try another.");
  }
}

async function pickSquare(maxDimension: number, fits: DataUriBudget): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];

  const dataUri = await encodeWithinBudget(encodeAttempts(maxDimension), fits, async ({ maxDimension: max, compress }) => {
    const size = fitWithin(asset.width, asset.height, max);
    const context = ImageManipulator.manipulate(asset.uri);
    try {
      const image = await context.resize(size).renderAsync();
      try {
        const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
        return saved.base64 ?? '';
      } finally {
        image.release();
      }
    } finally {
      context.release();
    }
  });
  if (!dataUri) throw new ImageTooLargeError();
  return dataUri;
}

/** Custom avatar: up to 512px, under the API's 2 MB limit */
export const pickAvatar = () => pickSquare(AVATAR_MAX_DIMENSION, avatarBudget);

/** Pod image: small enough to travel in the update request's query string */
export const pickPodImage = () => pickSquare(POD_IMAGE_MAX_DIMENSION, podImageBudget);
