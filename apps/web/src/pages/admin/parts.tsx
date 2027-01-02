/** Pieces the admin screens share: the bar at the top, a list's heading, a photo with its pencil. */
import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';

import { Avatar, type AvatarSize, Icon, Knot, Row, Sheet, showToast } from '../../ui';
import { shrinkImage } from '../../utils/shrinkImage';

export interface AdminNavbarProps {
  /** Back or close, at the start. */
  leading?: ReactNode;
  /** In the middle. */
  title?: ReactNode;
  /** At the end: add, Save. */
  action?: ReactNode;
}

/** The bar at the top of an admin screen: back or close, the title in the middle, one action. */
export function AdminNavbar({ leading, title, action }: AdminNavbarProps) {
  return (
    <header className="admin-navbar">
      <span className="admin-navbar__side">{leading}</span>
      {title != null ? <h1 className="admin-navbar__title">{title}</h1> : <span className="admin-navbar__title" />}
      <span className="admin-navbar__side admin-navbar__side--end">{action}</span>
    </header>
  );
}

/** A list's heading with its count at the end: "This week" … 3. */
export function AdminListHead({ label, count }: { label: ReactNode; count: number }) {
  return (
    <h2 className="admin-head">
      <span>{label}</span>
      <span className="admin-head__count">{count}</span>
    </h2>
  );
}

const AVATAR_SIDES = { s: 28, m: 40, l: 72 } as const;

/** A pod's picture, or the knot when it has none. */
export function PodAvatar({ name, src, size = 'm' }: { name: string; src?: string | null; size?: AvatarSize }) {
  const side = typeof size === 'number' ? size : AVATAR_SIDES[size];
  return (
    <Avatar name={name} src={src || null} size={size} decorative>
      <Knot size={Math.round(side * 0.62)} />
    </Avatar>
  );
}

const TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
/** The largest picture sent as it is when the browser can't shrink it, as before. */
const MAX_BYTES = 2 * 1024 * 1024;

export interface PhotoFieldProps {
  /** For the initial when there is no photo. */
  name: string;
  /** What is shown now. */
  src: string | null;
  /** Whether there is a photo of its own to take away. */
  removable: boolean;
  /** A new photo, as a data URL. */
  onPick: (data: string) => void;
  onRemove: () => void;
  disabled?: boolean;
  size?: AvatarSize;
  /** What the pencil changes: "photo", "picture". */
  noun?: string;
  /** In place of the initial when there is no photo. */
  placeholder?: ReactNode;
}

/** A photo with a pencil on it: choose another, or take it away. */
export function PhotoField({ name, src, removable, onPick, onRemove, disabled, size = 'l', noun = 'photo', placeholder }: PhotoFieldProps) {
  const file = useRef<HTMLInputElement>(null);
  const [asking, setAsking] = useState(false);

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
        onPick(data);
        return;
      }
      if (chosen.size > MAX_BYTES) {
        showToast('Pictures can be up to 2MB');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => onPick(String(reader.result ?? ''));
      reader.onerror = () => showToast("Couldn't read the picture");
      reader.readAsDataURL(chosen);
    });
  };

  const press = () => {
    if (removable) setAsking(true);
    else file.current?.click();
  };

  return (
    <span className="admin-photo">
      <Avatar name={name} src={src} size={size} decorative>
        {placeholder}
      </Avatar>
      <button type="button" className="admin-photo__pencil" aria-label={`Change ${noun}`} onClick={press} disabled={disabled}>
        <Icon name="edit" size={15} />
      </button>
      <input ref={file} type="file" accept={TYPES.join(',')} onChange={pick} hidden />
      <Sheet open={asking} onClose={() => setAsking(false)} label={`Change ${noun}`}>
        <Row
          flush
          plain
          title={`Choose ${noun}`}
          onClick={() => {
            setAsking(false);
            file.current?.click();
          }}
        />
        <Row
          flush
          plain
          className="admin-danger-text"
          title={`Remove ${noun}`}
          onClick={() => {
            setAsking(false);
            onRemove();
          }}
        />
      </Sheet>
    </span>
  );
}
