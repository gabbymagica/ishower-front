import { useCallback, useEffect, useRef, useState } from 'react';
import { loadRecords } from '../services/admin-service.ts';
import type { EntityRecords, ResourceState } from '../services/admin-service.ts';
import { subscribeBackendStatus } from '../services/backend-status.ts';
import type { EntityId } from '../types/domain.ts';

export function useResource<K extends EntityId>(entity: K) {
  const [state, setState] = useState<ResourceState<EntityRecords[K]>>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  const statusRef = useRef(state.status);
  statusRef.current = state.status;

  const reload = useCallback(() => {
    setTick((t) => t + 1);
  }, []);

  useEffect(() => {
    return subscribeBackendStatus((backend) => {
      if (backend.status === 'online' && statusRef.current === 'unavailable') {
        reload();
      }
    });
  }, [reload]);

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    loadRecords(entity).then(
      (result) => {
        if (active) setState(result);
      },
      () => {
        if (active)
          setState({
            status: 'error',
            message: 'Não foi possível carregar os dados. Tente abrir esta página novamente.',
          });
      },
    );
    return () => {
      active = false;
    };
  }, [entity, tick]);

  return { state, reload };
}
