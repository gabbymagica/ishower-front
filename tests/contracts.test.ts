import test from 'node:test';
import assert from 'node:assert/strict';
import { entities, navigation, pageFromHash } from '../src/domain/catalog.ts';
import {
  extractVoucherCodeFromPayload,
  loadRecords,
  parseOrder,
  parseStation,
} from '../src/services/admin-service.ts';
import {
  LOCAL_API_BASE_URL,
  PRODUCTION_API_BASE_URL,
  resolveApiBaseUrl,
} from '../src/services/api-config.ts';
import { getBackendStatus, trackedFetch } from '../src/services/backend-status.ts';

test('parseStation e parseOrder convertem os dados de postos, horários e serviços', () => {
  const station = parseStation({
    id: '11111111-1111-4111-8111-111111111111',
    trade_name: 'Posto Graal - BR 381',
    address: 'Rodovia Fernão Dias, Km 45',
    price_cents: 1500,
    active: true,
    time_slots: ['06:00', '07:00', '23:00'],
    services: [
      { id: 's1', name: 'Toalha', description: 'Toalha limpa', price_cents: 500, active: true },
    ],
  });
  assert.equal(station.name, 'Posto Graal - BR 381');
  assert.equal(station.price, 15);
  assert.equal(station.isAvailable, true);
  assert.equal(station.services.length, 1);
  assert.equal(station.services[0]?.price, 5);
  assert.deepEqual(station.availableTimeSlots, ['06:00', '07:00', '23:00']);

  const order = parseOrder({
    id: '44444444-4444-4444-8444-444444444444',
    text_code: '749281',
    status: 'PENDING',
    total_amount_cents: 2000,
    scheduled_time: 'Hoje às 14:30',
    items: [{ id: 'i1', service_name: 'Toalha', price_cents: 500 }],
    station: {
      id: '11111111-1111-4111-8111-111111111111',
      trade_name: 'Posto Graal - BR 381',
      address: 'Rodovia Fernão Dias, Km 45',
      price_cents: 1500,
      active: true,
    },
  });
  assert.equal(order.textCode, '749281');
  assert.equal(order.qrCodeData, 'ISHOWER:V1:44444444-4444-4444-8444-444444444444:749281');
  assert.equal(extractVoucherCodeFromPayload(order.qrCodeData), '749281');
  assert.equal(order.status, 'ativo');
  assert.equal(order.totalPrice, 20);
  assert.deepEqual(order.extras, ['Toalha']);
});

test('serviço retorna unavailable graciosamente quando sem conexão', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = () => {
    return Promise.reject(new Error('Connection refused'));
  };
  try {
    for (const definition of Object.values(entities)) {
      const result = await loadRecords(definition.id);
      assert.equal(result.status, 'unavailable');
    }
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('loadRecords envia query params server-side para stations e vouchers', async () => {
  const capturedUrls: string[] = [];
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    capturedUrls.push(String(input));
    return new Response(JSON.stringify([]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    await loadRecords('stations', {
      q: 'Betim',
      active: true,
      lat: -19.95,
      lng: -44.04,
      radiusKm: 50,
      limit: 20,
    });
    await loadRecords('orders', { q: '749281', status: 'ativo', limit: 50 });

    assert.equal(capturedUrls.length, 2);
    assert.match(capturedUrls[0], /\/stations\?/);
    assert.match(capturedUrls[0], /q=Betim/);
    assert.match(capturedUrls[0], /active=true/);
    assert.match(capturedUrls[0], /radius_km=50/);
    assert.match(capturedUrls[0], /limit=20/);

    assert.match(capturedUrls[1], /\/vouchers\?/);
    assert.match(capturedUrls[1], /status=PENDING/);
    assert.match(capturedUrls[1], /q=749281/);
    assert.match(capturedUrls[1], /limit=50/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('navegação contempla as páginas operacionais e administrativas do painel', () => {
  assert.deepEqual(
    navigation.map((item) => item.id),
    ['overview', 'stations', 'orders', 'schedules', 'users'],
  );
  for (const entry of navigation) assert.equal(pageFromHash(`#/${entry.id}`), entry.id);
  assert.equal(pageFromHash('#/not-found'), 'overview');
  assert.equal(pageFromHash(''), 'overview');
});

test('resolveApiBaseUrl seleciona localhost localmente e Render em domínio publicado', () => {
  assert.equal(resolveApiBaseUrl(), LOCAL_API_BASE_URL);

  const globalWithWindow = globalThis as { window?: { location: { hostname: string } } };
  const previousWindow = globalWithWindow.window;
  try {
    globalWithWindow.window = { location: { hostname: '127.0.0.1' } };
    assert.equal(resolveApiBaseUrl(), LOCAL_API_BASE_URL);

    globalWithWindow.window = { location: { hostname: 'ishower-front.vercel.app' } };
    assert.equal(resolveApiBaseUrl(), PRODUCTION_API_BASE_URL);
  } finally {
    if (previousWindow === undefined) {
      delete globalWithWindow.window;
    } else {
      globalWithWindow.window = previousWindow;
    }
  }
});

test('trackedFetch sinaliza waking ao demorar e retorna online ao responder', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
    return new Response(JSON.stringify({ status: 'ok' }), { status: 200 });
  };
  try {
    const res = await trackedFetch('https://example.test/health', {}, { slowAfterMs: 10, timeoutMs: 2000 });
    assert.equal(res.status, 200);
    assert.equal(getBackendStatus().status, 'online');
  } finally {
    globalThis.fetch = previousFetch;
  }
});
