import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { useBack } from '../components/events/useBack';
import { apiDetail } from '../components/home/apiDetail';
import { useAuth } from '../contexts/AuthContext';
import { routes } from '../routes';
import { discordApi } from '../services/api';
import { Button, EmptyState, Loading, showToast, TopBar } from '../ui';

/** Linking the Discord account a bot link names (`/link/discord?t=…`) to the signed-in player. */
export function LinkDiscord() {
  const [params] = useSearchParams();
  const token = params.get('t');
  const navigate = useNavigate();
  const { refreshPlayer } = useAuth();
  const back = useBack(routes.events());
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(token ? null : "This link isn't valid");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    let stale = false;
    discordApi
      .linkPreview(token)
      .then((answer) => {
        if (!stale) setName(answer.discord_username);
      })
      .catch((err) => {
        console.error('Error reading the Discord link:', err);
        if (!stale) setError(apiDetail(err) ?? "Link didn't load");
      });
    return () => {
      stale = true;
    };
  }, [token]);

  const link = async () => {
    if (!token) return;
    setBusy(true);
    try {
      await discordApi.link(token);
      await refreshPlayer();
      showToast('Discord linked');
      navigate(routes.events(), { replace: true });
    } catch (err) {
      console.error('Error linking Discord:', err);
      showToast(apiDetail(err) ?? "Couldn't link Discord");
      setBusy(false);
    }
  };

  if (error) {
    return (
      <>
        <TopBar onBack={back} />
        <EmptyState className="mt-4" icon="link" title={error}>
          <Button size="s" to={routes.events()}>
            Events
          </Button>
        </EmptyState>
      </>
    );
  }

  if (!name) {
    return (
      <>
        <TopBar onBack={back} />
        <Loading />
      </>
    );
  }

  return (
    <>
      <TopBar title={`Link @${name}`} onBack={back} />
      <Button className="mt-6" block icon="link" onClick={link} disabled={busy}>
        Link
      </Button>
    </>
  );
}
