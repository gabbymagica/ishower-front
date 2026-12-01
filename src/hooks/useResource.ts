import { useCallback, useEffect, useRef, useState } from 'react';
import { loadRecords } from '../services/admin-service.ts';
import type { EntityRecords, LoadRecordsFilter, ResourceState } from '../services/admin-service.ts';
import { subscribeBackendStatus } from '../services/backend-status.ts';
import type { EntityId } from '../types/domain.ts';

export function useResource<K extends EntityId>(entity: K, filter?: LoadRecordsFilter) {
  const [state, setState] = useState<ResourceState<EntityRecords[K]>>({ status: 'loading' });
  const [tick, setTick] = useState(0);
  const statusRef = useRef(state.status);
  statusRef.current = state.status;

  const filterKey = JSON.stringify({
    q: filter?.q?.trim() || undefined,
    status: filter?.status || undefined,
    active: filter?.active,
    lat: filter?.lat,
    lng: filter?.lng,
    radiusKm: filter?.radiusKm,
    limit: filter?.limit,
    offset: filter?.offset,
  });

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
    const parsedFilter = JSON.parse(filterKey) as LoadRecordsFilter;
    const hasFilter = Object.keys(parsedFilter).length > 0;
    loadRecords(entity, hasFilter ? parsedFilter : undefined).then(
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
  }, [entity, filterKey, tick]);

  return { state, reload };
}
