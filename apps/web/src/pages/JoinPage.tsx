import { useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { apiDetail, apiStatus } from '../components/home/apiDetail';
import { useEnterPod } from '../components/home/useEnterPod';
import { LoadingScreen } from '../components/LoadingScreen';
import { routes } from '../routes';
import { podApi } from '../services/api';
import { showToast } from '../ui';

/** A pod's join link, or its QR code: joins, makes it the current pod and opens its page. */
export function JoinPage() {
  const { code = '' } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const enterPod = useEnterPod();
  const started = useRef<string | null>(null);

  useEffect(() => {
    if (started.current === code) return;
    started.current = code;
    podApi
      .joinWithCode(code)
      .then(async (joined) => {
        await enterPod(joined.pod_id);
        navigate(routes.pod(joined.pod_id), { replace: true });
        showToast(`Joined ${joined.pod_name}`);
      })
      .catch((error) => {
        console.error('Error joining by link:', error);
        navigate(routes.home(), { replace: true });
        // 422: too short or too long to be any pod's
        showToast([404, 422].includes(apiStatus(error) ?? 0) ? 'No pod has this code' : (apiDetail(error) ?? "Couldn't join"));
      });
  }, [code, enterPod, navigate]);

  return <LoadingScreen />;
}
