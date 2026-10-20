import { describe, expect, it } from 'vitest';

import { apiErrorMessage } from '@/features/manage/apiError';
import { needsArtReapply, sortOwnedDecks } from '@/features/manage/decks/deckLogic';
import {
  addKillMessage,
  deckFormError,
  isEmail,
  podNameError,
  profileNameError,
} from '@/features/manage/validation';

describe('profileNameError (web ProfileEditModal rules)', () => {
  it('needs at least 3 characters after trimming', () => {
    expect(profileNameError('')).toBe('Name must be at least 3 characters');
    expect(profileNameError('  ab  ')).toBe('Name must be at least 3 characters');
    expect(profileNameError('abc')).toBeNull();
  });

  it('allows at most 50 characters', () => {
    expect(profileNameError('a'.repeat(50))).toBeNull();
    expect(profileNameError('a'.repeat(51))).toBe('Name must be less than 50 characters');
  });
});

describe('addKillMessage', () => {
  it('trims and appends', () => {
    expect(addKillMessage(['one'], '  two ')).toEqual(['one', 'two']);
  });

  it('rejects blank, too long, or a sixth message', () => {
    expect(addKillMessage([], '   ')).toBeNull();
    expect(addKillMessage([], 'x'.repeat(51))).toBeNull();
    expect(addKillMessage([], 'x'.repeat(50))).toHaveLength(1);
    expect(addKillMessage(['1', '2', '3', '4', '5'], 'six')).toBeNull();
  });
});

describe('form rules', () => {
  it('decks need a name and a commander', () => {
    expect(deckFormError(' ', 'Atraxa')).toBe('Deck name is required');
    expect(deckFormError('Deck', ' ')).toBe('Commander is required');
    expect(deckFormError('Deck', 'Atraxa')).toBeNull();
  });

  it('pods need a name', () => {
    expect(podNameError('  ')).toBe('Pod name is required');
    expect(podNameError('Friday')).toBeNull();
  });

  it('checks email shape', () => {
    expect(isEmail(' a@b.co ')).toBe(true);
    expect(isEmail('a@b')).toBe(false);
    expect(isEmail('not an email')).toBe(false);
  });
});

describe('apiErrorMessage', () => {
  it('reads an HTTPException detail', () => {
    expect(apiErrorMessage({ detail: 'Cannot remove the last admin' }, 'x')).toBe('Cannot remove the last admin');
  });

  it('joins validation messages without the pydantic prefix', () => {
    const error = { detail: [{ msg: 'Value error, Maximum 5 kill messages allowed' }, { msg: 'Field required' }] };
    expect(apiErrorMessage(error, 'x')).toBe('Maximum 5 kill messages allowed\nField required');
  });

  it('explains network failures and falls back otherwise', () => {
    expect(apiErrorMessage(new TypeError('Network request failed'), 'x')).toBe('Check your connection and try again.');
    expect(apiErrorMessage({}, 'fallback')).toBe('fallback');
    expect(apiErrorMessage('Internal Server Error', 'fallback')).toBe('fallback');
  });
});

describe('needsArtReapply', () => {
  const previous = { commander: 'Atraxa' };
  it('re-sends picked art when the commander changed and the API replaced it', () => {
    expect(needsArtReapply({ commander: 'Edgar', commander_image_url: 'pick' }, previous, { commander_image_url: 'default' })).toBe(true);
  });

  it('does nothing when the art stuck, no art was picked, or the commander is unchanged', () => {
    expect(needsArtReapply({ commander: 'Edgar', commander_image_url: 'pick' }, previous, { commander_image_url: 'pick' })).toBe(false);
    expect(needsArtReapply({ commander: 'Edgar', commander_image_url: null }, previous, { commander_image_url: 'default' })).toBe(false);
    expect(needsArtReapply({ commander: 'Atraxa', commander_image_url: 'pick' }, previous, { commander_image_url: 'x' })).toBe(false);
  });
});

describe('sortOwnedDecks', () => {
  it('drops pending quick decks and lists active decks first, by name', () => {
    const decks = [
      { deck_id: '1', deck_name: 'Zur', disabled: false },
      { deck_id: '2', deck_name: 'Atraxa', disabled: true },
      { deck_id: '3', deck_name: 'Edgar', disabled: false },
      { deck_id: '4', deck_name: 'Pending', disabled: false },
    ];
    expect(sortOwnedDecks(decks, new Set(['4'])).map((d) => d.deck_id)).toEqual(['3', '1', '2']);
  });
});
