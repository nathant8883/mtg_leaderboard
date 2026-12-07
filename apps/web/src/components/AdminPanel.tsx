import { shortDate, toLocalDateString } from '@podpal/core';
import { isAxiosError } from 'axios';
import { useEffect, useState } from 'react';

import { routes } from '../routes';
import type { CreateMatchRequest, Deck, DeckMatchCounts, Match, Player, Pod } from '../services/api';
import { deckApi, matchApi, playerApi, podApi } from '../services/api';
import { Button, Tabs, TopBar, showToast } from '../ui';
import { CreatePodModal } from './CreatePodModal';
import DeckForm from './DeckForm';
import DeckList from './DeckList';
import EditMatchForm from './EditMatchForm';
import MatchForm from './MatchForm';
import MatchList from './MatchList';
import { useConfirm } from './me/ConfirmSheet';
import PlayerForm from './PlayerForm';
import PlayerList from './PlayerList';
import PodsList from './PodsList';

const TABS = ['players', 'decks', 'matches', 'pods'] as const;
type Tab = (typeof TABS)[number];

const TAB_LABELS: Record<Tab, string> = { players: 'Players', decks: 'Decks', matches: 'Games', pods: 'Pods' };
const ADD_LABELS: Record<Tab, string> = { players: 'Add player', decks: 'Add deck', matches: 'Add game', pods: 'Add pod' };

/** Admin, for superusers: every player, deck, game and pod, to add, edit and delete. */
function AdminPanel() {
  const { confirm, sheet: confirmSheet } = useConfirm();
  const [activeTab, setActiveTab] = useState<Tab>('players');
  const [players, setPlayers] = useState<Player[]>([]);
  const [decks, setDecks] = useState<Deck[]>([]);
  const [deckMatchCounts, setDeckMatchCounts] = useState<DeckMatchCounts>({});
  const [matches, setMatches] = useState<Match[]>([]);
  const [pods, setPods] = useState<Pod[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showPlayerForm, setShowPlayerForm] = useState(false);
  const [showDeckForm, setShowDeckForm] = useState(false);
  const [showMatchForm, setShowMatchForm] = useState(false);
  const [showPodForm, setShowPodForm] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [editingDeck, setEditingDeck] = useState<Deck | null>(null);
  const [editingMatch, setEditingMatch] = useState<Match | null>(null);
  const [editingPod, setEditingPod] = useState<Pod | null>(null);
  const [error, setError] = useState('');

  const loadPlayers = async () => {
    try {
      setIsLoading(true);
      setError('');
      setPlayers(await playerApi.getAll());
    } catch (err) {
      setError('Could not load players');
      console.error('Error loading players:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadDecks = async () => {
    try {
      setIsLoading(true);
      setError('');
      const [data, counts] = await Promise.all([deckApi.getAll(), deckApi.getMatchCounts()]);
      setDecks(data);
      setDeckMatchCounts(counts);
    } catch (err) {
      setError('Could not load decks');
      console.error('Error loading decks:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadMatches = async () => {
    try {
      setIsLoading(true);
      setError('');
      setMatches(await matchApi.getAll(100));
    } catch (err) {
      setError('Could not load games');
      console.error('Error loading matches:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadPods = async () => {
    try {
      setIsLoading(true);
      setError('');
      setPods(await podApi.getAll());
    } catch (err) {
      setError('Could not load pods');
      console.error('Error loading pods:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPlayers();
    loadDecks();
    loadMatches();
    loadPods();
  }, []);

  const add = () => {
    if (activeTab === 'players') setShowPlayerForm(true);
    else if (activeTab === 'decks') setShowDeckForm(true);
    else if (activeTab === 'matches') setShowMatchForm(true);
    else setShowPodForm(true);
  };

  const savePlayer = async (playerData: Omit<Player, 'id' | 'created_at'>) => {
    try {
      if (editingPlayer?.id) await playerApi.update(editingPlayer.id, playerData);
      else await playerApi.create(playerData);
      closePlayerForm();
      await loadPlayers();
    } catch (err) {
      console.error('Error saving player:', err);
      throw new Error('Could not save the player');
    }
  };

  const deletePlayer = async (player: Player) => {
    if (!(await confirm({ title: `Delete ${player.name}?`, action: 'Delete' }))) return;
    try {
      await playerApi.delete(player.id!);
      await loadPlayers();
    } catch (err) {
      console.error('Error deleting player:', err);
      showToast('Could not delete the player');
    }
  };

  const closePlayerForm = () => {
    setShowPlayerForm(false);
    setEditingPlayer(null);
  };

  const deleteDeck = async (deck: Deck) => {
    if (!(await confirm({ title: `Delete ${deck.name}?`, action: 'Delete' }))) return;
    try {
      await deckApi.delete(deck.id!);
      await loadDecks();
    } catch (err) {
      console.error('Error deleting deck:', err);
      const detail = isAxiosError(err) ? err.response?.data?.detail : null;
      setError(typeof detail === 'string' ? detail : 'Could not delete the deck');
    }
  };

  const closeDeckForm = () => {
    setShowDeckForm(false);
    setEditingDeck(null);
  };

  const createMatch = async (matchData: CreateMatchRequest) => {
    try {
      await matchApi.create(matchData);
      closeMatchForm();
      await loadMatches();
    } catch (err) {
      console.error('Error creating match:', err);
      throw new Error('Could not record the game');
    }
  };

  const updateMatch = async (matchData: Partial<CreateMatchRequest>) => {
    if (!editingMatch?.id) return;
    try {
      await matchApi.update(editingMatch.id, matchData);
      closeMatchForm();
      await loadMatches();
    } catch (err) {
      console.error('Error updating match:', err);
      throw new Error('Could not save the game');
    }
  };

  const deleteMatch = async (match: Match) => {
    const date = shortDate(match.match_date, toLocalDateString());
    if (!(await confirm({ title: `Delete the game of ${date}?`, action: 'Delete' }))) return;
    try {
      await matchApi.delete(match.id!);
      await loadMatches();
    } catch (err) {
      console.error('Error deleting match:', err);
      showToast('Could not delete the game');
    }
  };

  const closeMatchForm = () => {
    setShowMatchForm(false);
    setEditingMatch(null);
  };

  const savePod = async (name: string, description?: string) => {
    try {
      if (editingPod?.id) await podApi.update(editingPod.id, name, description);
      else await podApi.create(name, description);
      closePodForm();
      await loadPods();
    } catch (err) {
      console.error('Error saving pod:', err);
      throw err;
    }
  };

  const deletePod = async (pod: Pod) => {
    if (!(await confirm({ title: `Delete ${pod.name}?`, action: 'Delete' }))) return;
    try {
      await podApi.delete(pod.id!);
      await loadPods();
    } catch (err) {
      console.error('Error deleting pod:', err);
      showToast('Could not delete the pod');
    }
  };

  const closePodForm = () => {
    setShowPodForm(false);
    setEditingPod(null);
  };

  return (
    <>
      <TopBar
        title="Admin"
        backTo={routes.settings()}
        actions={
          <Button size="s" icon="plus" onClick={add}>
            {ADD_LABELS[activeTab]}
          </Button>
        }
      />

      <Tabs
        className="mt-2"
        label="Admin"
        idBase="admin"
        tabs={TABS.map((value) => ({ value, label: TAB_LABELS[value] }))}
        value={activeTab}
        onChange={setActiveTab}
      />

      {error && (
        <p className="mt-4 type-body-s text-signal-loss" role="alert">
          {error}
        </p>
      )}

      <div className="mt-4" role="tabpanel" id={`admin-panel-${activeTab}`} aria-labelledby={`admin-tab-${activeTab}`}>
        {activeTab === 'players' && (
          <PlayerList
            players={players}
            onEdit={(player) => {
              setEditingPlayer(player);
              setShowPlayerForm(true);
            }}
            onDelete={deletePlayer}
            onAdd={add}
            isLoading={isLoading}
          />
        )}
        {activeTab === 'decks' && (
          <DeckList
            decks={decks}
            players={players}
            matchCounts={deckMatchCounts}
            onEdit={(deck) => {
              setEditingDeck(deck);
              setShowDeckForm(true);
            }}
            onDelete={deleteDeck}
            onAdd={add}
          />
        )}
        {activeTab === 'matches' && (
          <MatchList
            matches={matches}
            onEdit={(match) => {
              setEditingMatch(match);
              setShowMatchForm(true);
            }}
            onDelete={deleteMatch}
            onAdd={add}
            isLoading={isLoading}
          />
        )}
        {activeTab === 'pods' && (
          <PodsList
            pods={pods}
            onEdit={(pod) => {
              setEditingPod(pod);
              setShowPodForm(true);
            }}
            onDelete={deletePod}
            onAdd={add}
            isLoading={isLoading}
          />
        )}
      </div>

      {showPlayerForm && (
        <PlayerForm onSubmit={savePlayer} onCancel={closePlayerForm} initialData={editingPlayer || undefined} isEdit={!!editingPlayer} />
      )}

      <DeckForm
        open={showDeckForm}
        onClose={closeDeckForm}
        deck={editingDeck}
        gamesPlayed={editingDeck?.id ? (deckMatchCounts[editingDeck.id] ?? 0) : undefined}
        players={players}
        showPlayerSelector
        onChanged={loadDecks}
      />

      {showMatchForm && !editingMatch && <MatchForm onSubmit={createMatch} onCancel={closeMatchForm} players={players} decks={decks} />}

      {showMatchForm && editingMatch && (
        <EditMatchForm onSubmit={updateMatch} onCancel={closeMatchForm} players={players} decks={decks} initialData={editingMatch} />
      )}

      {showPodForm && <CreatePodModal onClose={closePodForm} onSubmit={savePod} initialData={editingPod || undefined} />}

      {confirmSheet}
    </>
  );
}

export default AdminPanel;
