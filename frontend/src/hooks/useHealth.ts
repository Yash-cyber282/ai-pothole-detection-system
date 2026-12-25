import { useCallback, useEffect, useState } from 'react';
import { getHealth } from '../services/api';
import type { HealthResponse } from '../types';

export function useHealth(pollMs = 30000) {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [offline, setOffline] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const data = await getHealth();
      setHealth(data);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, pollMs);
    return () => window.clearInterval(timer);
  }, [refresh, pollMs]);

  return { health, offline, refresh };
}
