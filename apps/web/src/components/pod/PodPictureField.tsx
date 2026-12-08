import { useRef, type ChangeEvent } from 'react';

import { Avatar, Button, showToast } from '../../ui';
import { shrinkImage } from '../../utils/shrinkImage';

const TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
/** The largest picture a pod takes, as before. */
const MAX_BYTES = 2 * 1024 * 1024;

export interface PodPictureFieldProps {
  /** The pod's name, for the initial shown when it has no picture. */
  name: string;
  /** The picture as a data URL; empty for none. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/** A pod's picture in a form: what it is now, and buttons to choose another or take it away. */
export function PodPictureField({ name, value, onChange, disabled }: PodPictureFieldProps) {
  const file = useRef<HTMLInputElement>(null);

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    if (!TYPES.includes(chosen.type)) {
      showToast('Choose a JPG, PNG, GIF or WebP picture');
      return;
    }
    void shrinkImage(chosen).then((data) => {
      if (data) {
        onChange(data);
        return;
      }
      // A file the browser can't draw is sent as it is, as before
      if (chosen.size > MAX_BYTES) {
        showToast('Pictures can be up to 2MB');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => onChange(String(reader.result ?? ''));
      reader.onerror = () => showToast("Couldn't read the picture");
      reader.readAsDataURL(chosen);
    });
  };

  return (
    <div className="home-form__picture">
      <Avatar name={name || 'Pod'} src={value || null} size={64} decorative className="text-[26px]" />
      <div className="home-form__picture-buttons">
        <Button variant="secondary" size="s" disabled={disabled} onClick={() => file.current?.click()}>
          {value ? 'Change picture' : 'Add picture'}
        </Button>
        {value ? (
          <Button variant="ghost" size="s" disabled={disabled} onClick={() => onChange('')}>
            Remove
          </Button>
        ) : null}
      </div>
      <input ref={file} type="file" accept={TYPES.join(',')} onChange={pick} hidden />
    </div>
  );
}
