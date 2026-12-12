import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';

import { PodCode } from '../components/pod/PodCode';
import { PodInviteSheet } from '../components/pod/PodInviteSheet';
import { PodManagementModal } from '../components/PodManagementModal';
import { useAuth } from '../contexts/AuthContext';
import { usePod } from '../contexts/PodContext';
import { routes } from '../routes';
import { leaderboardApi, podApi, type PodMember } from '../services/api';
import { Avatar, avatarSrc, Icon, IconButton, IconFigures, showToast, TopBar, type IconFigure } from '../ui';

/**
 * The current pod's page: its picture and name, how many players and games, and its members
 * as a grid of faces, and the invite code with Share. Admins also get the Invite tile. The
 * button at the top opens pod management.
 */
export function PodPage() {
  const navigate = useNavigate();
  const { currentPlayer } = useAuth();
  const { currentPod, loading, switchPod } = usePod();
  const [members, setMembers] = useState<PodMember[] | null>(null);
  // undefined while it loads, null when it could not be loaded
  const [games, setGames] = useState<number | null | undefined>(undefined);
  const [managing, setManaging] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [pickChannel, setPickChannel] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const discordResult = searchParams.get('discord');
  const discordPod = searchParams.get('pod');

  // Back from adding the Discord bot: on the pod that was connected, pick the channel, then the address is the pod's again
  useEffect(() => {
    if (!discordResult) return;
    if (discordPod && currentPod && discordPod !== currentPod.id) {
      void switchPod(discordPod);
      return; // runs again once that pod is current
    }
    if (discordPod && !currentPod) return;
    if (discordResult === 'connected') {
      setManaging(true);
      setPickChannel(true);
    } else if (discordResult === 'failed') {
      showToast("Couldn't connect Discord");
    }
    setSearchParams(
      (params) => {
        params.delete('discord');
        params.delete('pod');
        return params;
      },
      { replace: true },
    );
  }, [discordResult, discordPod, currentPod, switchPod, setSearchParams]);

  const podId = currentPod?.id ?? null;
  const isAdmin = Boolean(currentPod?.is_admin);
  const meId = currentPlayer?.id ?? null;

  const loadMembers = useCallback(async () => {
    if (!podId) return;
    try {
      setMembers(await podApi.getMembers(podId));
    } catch (error) {
      console.error('Error loading members:', error);
    }
  }, [podId]);

  useEffect(() => {
    setMembers(null);
    setGames(undefined);
    if (!podId) return;
    let stale = false;
    loadMembers();
    // Every game the pod has played, not only this season's
    leaderboardApi
      .getStats('all')
      .then((stats) => {
        if (!stale) setGames(stats.total_games);
      })
      .catch((error) => {
        console.error('Error loading pod games:', error);
        if (!stale) setGames(null);
      });
    return () => {
      stale = true;
    };
  }, [podId, loadMembers]);

  if (!currentPod) return loading ? null : <Navigate to={routes.home()} replace />;

  const figures: IconFigure[] = [{ key: 'players', value: members?.length ?? currentPod.member_count ?? 0, word: 'players' }];
  if (games != null) figures.push({ key: 'games', value: games, word: games === 1 ? 'game' : 'games' });
  if (figures[0].value === 1) figures[0].word = 'player';

  return (
    <>
      <TopBar
        backTo={routes.home()}
        actions={<IconButton icon={isAdmin ? 'edit' : 'more'} label={isAdmin ? 'Manage pod' : 'More'} onClick={() => setManaging(true)} />}
      />

      <div className="home-pod__head">
        <Avatar name={currentPod.name} src={currentPod.custom_image} size={96} decorative className="text-[40px]" />
        <h1 className="home-pod__title">{currentPod.name}</h1>
        {/* Both counts arrive together, so neither moves the other */}
        <IconFigures className="mt-2.5 min-h-5 justify-center" items={games === undefined ? [] : figures} />
      </div>

      <div className="home-pod__members">
        {(members ?? []).map((member) => (
          <Link key={member.player_id} to={routes.player(member.player_id)} className="home-pod__member">
            <Avatar
              name={member.player_name}
              src={avatarSrc(member.custom_avatar, member.picture)}
              size={64}
              me={member.player_id === meId}
              decorative
              className="text-[26px]"
            />
            <span className="home-pod__member-name">{member.player_name}</span>
            {member.is_admin ? <Icon name="crown" size={14} className="home-pod__crown" title="Admin" /> : null}
          </Link>
        ))}
        {isAdmin && members ? (
          <button type="button" className="home-pod__member home-pod__member--invite" onClick={() => setInviting(true)}>
            <Avatar name="Invite" size={64} decorative className="bg-transparent [--pp-ring-width:1.5px]">
              <Icon name="plus" size={24} />
            </Avatar>
            <span className="home-pod__member-name">Invite</span>
          </button>
        ) : null}
      </div>

      {podId ? <PodCode podId={podId} podName={currentPod.name} /> : null}

      <PodManagementModal
        open={managing}
        pod={currentPod}
        members={members ?? []}
        meId={meId}
        onClose={() => setManaging(false)}
        onUpdate={loadMembers}
        onInvite={() => setInviting(true)}
        onGone={() => navigate(routes.home())}
        pickDiscordChannel={pickChannel}
        onDiscordPicked={() => setPickChannel(false)}
      />
      {podId ? <PodInviteSheet open={inviting} podId={podId} onClose={() => setInviting(false)} /> : null}
    </>
  );
}
