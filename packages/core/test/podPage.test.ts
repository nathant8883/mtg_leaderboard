import { describe, expect, it } from 'vitest';
import { canChangeMember, hasAllPods, joinLink, podAccess, podAfter, podDecks, podPlayerRows } from '../src';

const members = [
  { player_id: 'theo', player_name: 'Theo' },
  { player_id: 'jess', player_name: 'Jess', is_admin: true },
  { player_id: 'nathan', player_name: 'Nathan', is_creator: true, is_admin: true },
];
const member = (id: string) => members.find((one) => one.player_id === id);

describe('podAccess', () => {
  const plain = { is_admin: false, is_creator: false };

  it('a member has the code and Leave', () => {
    expect(podAccess(plain, { id: 'theo' }, true)).toEqual({ manage: false, leave: true, delete: false, site: false });
  });
  it('a pod admin manages and leaves', () => {
    expect(podAccess({ is_admin: true }, { id: 'jess' }, true)).toEqual({ manage: true, leave: true, delete: false, site: false });
  });
  it('the creator deletes and does not leave', () => {
    expect(podAccess({ is_admin: true, is_creator: true }, { id: 'nathan' }, true)).toEqual({ manage: true, leave: false, delete: true, site: false });
  });
  it('a site admin has every setting of any pod, and leaves one they are in but did not make', () => {
    const boss = { id: 'boss', is_superuser: true };
    expect(podAccess(plain, boss, false)).toEqual({ manage: true, leave: false, delete: true, site: true });
    expect(podAccess(plain, boss, true).leave).toBe(true);
    expect(podAccess({ is_creator: true }, boss, true).leave).toBe(false);
  });
});

describe('hasAllPods', () => {
  it('is for site admins and admins of two pods', () => {
    expect(hasAllPods({ is_superuser: true }, [])).toBe(true);
    expect(hasAllPods({}, [{ is_admin: true }, { is_admin: false }])).toBe(false);
    expect(hasAllPods({}, [{ is_admin: true }, { is_creator: true }])).toBe(true);
    expect(hasAllPods(null, [])).toBe(false);
  });
});

describe('canChangeMember', () => {
  const jess = { id: 'jess' };
  const admin = podAccess({ is_admin: true }, jess, true);
  it('leaves out yourself, the creator and guests', () => {
    expect(canChangeMember(member('theo'), jess, admin)).toBe(true);
    expect(canChangeMember(member('jess'), jess, admin)).toBe(false);
    expect(canChangeMember(member('nathan'), jess, admin)).toBe(false);
    expect(canChangeMember(undefined, jess, admin)).toBe(false);
  });
  it('is not a member\'s', () => {
    expect(canChangeMember(member('jess'), { id: 'theo' }, podAccess({}, { id: 'theo' }, true))).toBe(false);
  });
});

describe('podPlayerRows', () => {
  it('has the creator, the admins, the rest, then the guests of this pod', () => {
    const players = [
      { id: 'sam', name: 'Sam', is_guest: true, pod_ids: ['p1'] },
      { id: 'abe', name: 'Abe', is_guest: true, pod_ids: ['p1', 'p2'] },
      { id: 'zed', name: 'Zed', is_guest: true, pod_ids: ['p2'] },
      { id: 'theo', name: 'Theo', is_guest: false, pod_ids: ['p1'] },
    ];
    const decks = [{ player_id: 'theo' }, { player_id: 'theo' }, { player_id: 'jess' }];
    const rows = podPlayerRows('p1', members, players, decks, { theo: 1, sam: 3 });
    expect(rows.members.map((row) => [row.name, row.role, row.sub])).toEqual([
      ['Nathan', 'Creator', '0 decks · 0 games'],
      ['Jess', 'Admin', '1 deck · 0 games'],
      ['Theo', null, '2 decks · 1 game'],
    ]);
    expect(rows.guests.map((row) => [row.name, row.sub])).toEqual([
      ['Abe', '0 games'],
      ['Sam', '3 games'],
    ]);
  });
});

it('podDecks keeps the members\' decks', () => {
  expect(podDecks([{ player_id: 'theo' }, { player_id: 'zed' }], members)).toEqual([{ player_id: 'theo' }]);
});

it('podAfter is the next pod, or none', () => {
  expect(podAfter([{ id: 'a' }, { id: 'b' }], 'a')).toEqual({ id: 'b' });
  expect(podAfter([{ id: 'a' }], 'a')).toBeNull();
});

it('joinLink takes the site\'s address with or without its slash', () => {
  expect(joinLink('https://podpal.app', 'KTR-492')).toBe('https://podpal.app/join/KTR-492');
  expect(joinLink('http://localhost:5173/', 'KTR-492')).toBe('http://localhost:5173/join/KTR-492');
});
