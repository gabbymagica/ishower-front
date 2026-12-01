import { test, expect } from '@playwright/test';

const API_BASE = 'http://localhost:3000/api/v1';

const FORBIDDEN_TECHNICAL_TERMS = [
  'PostgreSQL',
  'API Go',
  'Go API',
  'OrderModel',
  'lib/features',
  'Consultar campos',
  'localhost:3000',
  'sqlc',
  'IFuckingShower',
];

async function loginPortal(page: import('@playwright/test').Page, email = 'admin@ishower.com') {
  await page.goto('/');
  await page.getByLabel('E-mail ou Usuário').fill(email);
  await page.getByLabel('Senha').fill('123456');
  await page.getByRole('button', { name: 'Entrar no Portal' }).click();
  await expect(page.getByRole('heading', { name: 'Visão geral', exact: true })).toBeVisible();
}

async function getApiToken(
  request: import('@playwright/test').APIRequestContext,
  email: string,
  password = '123456',
): Promise<string> {
  const res = await request.post(`${API_BASE}/auth/login`, {
    data: { email, password },
  });
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as { token: string };
  expect(body.token).toBeTruthy();
  return body.token;
}

test('tema padrão escuro unificado com alternância para modo claro e RBAC completo (Operador, Gerente e Admin)', async ({
  page,
}) => {
  // 1. Verifica que o portal inicia no Modo Escuro por padrão, não possui botões demo nem cadastro público e alterna entre Escuro/Claro
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByText('Acesso Rápido (Demonstração)')).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Criar Conta' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ativar modo claro' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Ativar modo escuro' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  // 2. Login como Operador do Posto Graal (PARTNER_OPERATOR): acessa apenas Visão geral e Pedidos
  await loginPortal(page, 'operador.graal@ishower.com');
  await expect(page.locator('#sidebar')).toContainText('Operador de Posto');
  await expect(page.locator('#sidebar a[href="#/orders"]')).toHaveCount(1);
  await expect(page.locator('#sidebar a[href="#/stations"]')).toHaveCount(0);
  await expect(page.locator('#sidebar a[href="#/schedules"]')).toHaveCount(0);
  await expect(page.locator('#sidebar a[href="#/users"]')).toHaveCount(0);

  // Tentar acessar #/stations redireciona de volta para Visão geral
  await page.goto('/#/stations');
  await expect(page.getByRole('heading', { name: 'Visão geral', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Sair' }).first().click();

  // 3. Login como Gerente do Posto Graal (PARTNER_MANAGER): vê apenas Posto Graal e acessa gestão da equipe do posto
  await loginPortal(page, 'gerente.graal@ishower.com');
  await expect(page.locator('#sidebar')).toContainText('Posto Graal - BR 381');
  await expect(page.locator('#sidebar a[href="#/users"]')).toHaveCount(1);

  await page.goto('/#/stations');
  await expect(page.getByRole('button', { name: 'Novo posto' })).toHaveCount(0);
  const managerRows = page.locator('.records-table tbody tr');
  await expect(managerRows).toHaveCount(1);
  await expect(managerRows.first()).toContainText('Posto Graal - BR 381');

  // 4. Logout e login como Administrador Geral (SUPER_ADMIN)
  await page.getByRole('button', { name: 'Sair' }).first().click();
  await expect(page.getByRole('button', { name: 'Entrar no Portal' })).toBeVisible();

  await loginPortal(page, 'admin@ishower.com');
  await expect(page.locator('#sidebar')).toContainText('Administrador Geral');
  await expect(page.locator('#sidebar a[href="#/users"]')).toHaveCount(1);

  await page.goto('/#/stations');
  await expect(page.getByRole('button', { name: 'Novo posto' })).toBeVisible();
  const adminRowCount = await page.locator('.records-table tbody tr').count();
  expect(adminRowCount).toBeGreaterThanOrEqual(3);
});

test('rigor visual e semântico: zero referências técnicas, tipografia >= 11px e tabelas com espaçamento real', async ({
  page,
  request,
}) => {
  const consoleErrors: string[] = [];
  page.on('pageerror', (err) => consoleErrors.push(err.message));

  // Garante pelo menos 1 pedido para validar tabela de pedidos
  const driverToken = await getApiToken(request, 'motorista@ishower.com');
  await request.post(`${API_BASE}/vouchers`, {
    headers: { Authorization: `Bearer ${driverToken}` },
    data: {
      station_id: '11111111-1111-4111-8111-111111111111',
      scheduled_time: 'Hoje às 16:00',
      extras: ['Toalha'],
      payment_method: 'pix',
    },
  });

  await loginPortal(page, 'admin@ishower.com');

  for (const route of ['overview', 'stations', 'orders', 'schedules', 'users']) {
    await page.goto(`/#/${route}`);
    await expect(page.locator('h1')).toBeVisible();

    const bodyText = await page.locator('body').innerText();
    for (const term of FORBIDDEN_TECHNICAL_TERMS) {
      expect(bodyText, `A rota #/${route} não deve conter o termo técnico "${term}"`).not.toContain(
        term,
      );
    }

    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(noHorizontalOverflow).toBeTruthy();

    const microFontCount = await page.evaluate(() => {
      let count = 0;
      for (const el of document.querySelectorAll('*')) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const text = Array.from(el.childNodes)
          .filter((n) => n.nodeType === Node.TEXT_NODE)
          .map((n) => n.textContent?.trim() ?? '')
          .join('');
        if (!text) continue;
        const size = Number.parseFloat(window.getComputedStyle(el).fontSize);
        if (size < 10.5) count++;
      }
      return count;
    });
    expect(microFontCount, `Micro-tipografia (< 10.5px) encontrada em #/${route}`).toBe(0);
  }

  const viewportWidth = page.viewportSize()?.width ?? 1440;
  for (const tableRoute of ['stations', 'orders']) {
    await page.goto(`/#/${tableRoute}`);
    const firstRow = page.locator('.records-table tbody tr').first();
    const firstCell = page.locator('.records-table tbody td:not(.empty-state-cell)').first();
    await expect(firstCell).toBeVisible();

    if (viewportWidth > 768) {
      const metrics = await firstCell.evaluate((el) => {
        const style = window.getComputedStyle(el);
        const cellRect = el.getBoundingClientRect();
        const firstChild = el.firstElementChild as HTMLElement | null;
        const childRect = firstChild ? firstChild.getBoundingClientRect() : cellRect;
        return {
          paddingTop: Number.parseFloat(style.paddingTop),
          paddingBottom: Number.parseFloat(style.paddingBottom),
          paddingLeft: Number.parseFloat(style.paddingLeft),
          paddingRight: Number.parseFloat(style.paddingRight),
          leftGap: childRect.left - cellRect.left,
          topGap: childRect.top - cellRect.top,
        };
      });

      expect(metrics.paddingTop).toBeGreaterThanOrEqual(16);
      expect(metrics.paddingBottom).toBeGreaterThanOrEqual(16);
      expect(metrics.paddingLeft).toBeGreaterThanOrEqual(20);
      expect(metrics.paddingRight).toBeGreaterThanOrEqual(20);
      expect(metrics.leftGap).toBeGreaterThanOrEqual(18);
      expect(metrics.topGap).toBeGreaterThanOrEqual(14);
    } else {
      // No mobile/compact, cada linha vira um card vertical com respiro interno e zero corte lateral
      const cardMetrics = await firstRow.evaluate((el) => {
        const style = window.getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return {
          paddingTop: Number.parseFloat(style.paddingTop),
          paddingLeft: Number.parseFloat(style.paddingLeft),
          rightEdge: rect.right,
          viewport: window.innerWidth,
        };
      });
      expect(cardMetrics.paddingTop).toBeGreaterThanOrEqual(10);
      expect(cardMetrics.paddingLeft).toBeGreaterThanOrEqual(12);
      expect(cardMetrics.rightEdge).toBeLessThanOrEqual(cardMetrics.viewport + 1);
    }
  }

  expect(consoleErrors).toEqual([]);
});

test('cadastro e exclusão de novo posto com endereço dinâmico, mapa interativo e serviços', async ({
  page,
}) => {
  await loginPortal(page, 'admin@ishower.com');
  await page.goto('/#/stations');
  await expect(page.getByRole('heading', { name: 'Postos', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Novo posto' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  const uniqueCnpj = `77.${Date.now().toString().slice(-6, -3)}.${Date.now().toString().slice(-3)}/0001-90`;
  const stationName = `Posto Rota Sul ${Date.now().toString().slice(-4)}`;

  await dialog.getByLabel('Nome do Posto (Nome Fantasia)').fill(stationName);
  await dialog.getByLabel('Razão Social').fill(`${stationName} S.A.`);
  await dialog.getByLabel('CNPJ').fill(uniqueCnpj);
  await dialog.getByLabel('Preço Base do Banho (R$)').fill('18.50');

  const addressInput = dialog.getByLabel('Endereço completo do posto');
  await addressInput.fill('Via Expressa de Contagem');
  await dialog.getByRole('button', { name: 'Localizar no mapa' }).click();
  await expect(dialog.getByText(/Endereço localizado:|Localização confirmada:/)).toBeVisible();

  const mapRegion = dialog.getByRole('region', { name: 'Mapa visual de localização do posto' });
  await expect(mapRegion).toContainText(stationName);
  await dialog.getByRole('button', { name: 'Aumentar zoom do mapa' }).click();
  await mapRegion.click({ position: { x: 180, y: 120 } });
  await expect(dialog.getByText(/Pino ajustado manualmente no mapa/)).toBeVisible();

  await dialog.getByRole('tab', { name: /Serviços e Adicionais/ }).click();
  await dialog.getByLabel('Nome do Serviço / Adicional').fill('Kit Barbear');
  await dialog.getByLabel('Descrição para o cliente').fill('Aparelho descartável e espuma');
  await dialog.getByLabel('Valor Adicional (R$)').fill('6.50');
  await dialog.getByRole('button', { name: 'Adicionar serviço' }).click();
  await expect(dialog.locator('.services-subtable')).toContainText('Kit Barbear');

  await dialog.getByRole('button', { name: 'Concluir cadastro do posto' }).click();
  await expect(dialog).not.toBeVisible();

  const newRow = page.locator('.records-table tbody tr', { hasText: stationName });
  await expect(newRow).toBeVisible();
  await expect(newRow).toContainText('Via Expressa de Contagem');
  await expect(newRow).toContainText('18,50');
  await expect(newRow).toContainText('Kit Barbear');

  // Testa exclusão do posto recém-criado (sem histórico de reservas)
  await newRow.getByRole('button', { name: `Excluir ${stationName}` }).click();
  const confirmDialog = page.getByRole('dialog');
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole('button', { name: 'Excluir posto' }).click();
  await expect(confirmDialog).not.toBeVisible();
  await expect(newRow).toHaveCount(0);
});

test('edição completa de posto existente persiste no banco de dados (dados, serviços CRUD e horários)', async ({
  page,
  request,
}) => {
  await loginPortal(page, 'admin@ishower.com');
  await page.goto('/#/stations');
  const graalRow = page.locator('.records-table tbody tr', { hasText: 'Posto Graal - BR 381' });
  await expect(graalRow).toBeVisible();

  await graalRow.getByRole('button', { name: 'Editar' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  const priceInput = dialog.getByLabel('Preço Base do Banho (R$)');
  await priceInput.fill('16.00');

  await dialog.getByRole('tab', { name: /Serviços e Adicionais/ }).click();
  await dialog.getByLabel('Nome do Serviço / Adicional').fill('Shampoo Premium');
  await dialog.getByLabel('Descrição para o cliente').fill('Sachê 30ml');
  await dialog.getByLabel('Valor Adicional (R$)').fill('4.00');
  await dialog.getByRole('button', { name: 'Adicionar serviço' }).click();

  await expect(dialog.getByText('Serviço "Shampoo Premium" adicionado ao posto.')).toBeVisible();
  const srvRow = dialog.locator('.services-subtable tbody tr', { hasText: 'Shampoo Premium' });
  await expect(srvRow).toBeVisible();

  await srvRow.getByRole('button', { name: 'Editar' }).click();
  await dialog.getByLabel('Editar valor do serviço').fill('5.50');
  await dialog.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(dialog.getByText('Serviço "Shampoo Premium" atualizado com sucesso.')).toBeVisible();
  await expect(srvRow).toContainText('5,50');

  const catalogRes = await request.get(
    `${API_BASE}/stations/11111111-1111-4111-8111-111111111111/services`,
  );
  expect(catalogRes.ok()).toBeTruthy();
  const catalogJson = (await catalogRes.json()) as {
    services: Array<{ name: string; price_cents: number }>;
  };
  expect(
    catalogJson.services.some((s) => s.name === 'Shampoo Premium' && s.price_cents === 550),
  ).toBeTruthy();

  await srvRow.getByRole('button', { name: 'Remover' }).click();
  await expect(dialog.getByText('Serviço "Shampoo Premium" removido do posto.')).toBeVisible();

  await dialog.getByRole('tab', { name: /Horários de Uso/ }).click();
  await dialog.getByLabel('Tempo Máximo de Banho (minutos)').fill('30');
  await dialog.getByLabel('Novo horário disponível').fill('23:30');
  await dialog.getByRole('button', { name: 'Adicionar horário' }).click();
  await expect(dialog.locator('.slot-editable-pill', { hasText: '23:30' })).toBeVisible();

  await dialog.getByRole('button', { name: 'Salvar alterações do posto' }).click();
  await expect(dialog).not.toBeVisible();

  await page.reload();
  const reloadedRow = page.locator('.records-table tbody tr', { hasText: 'Posto Graal - BR 381' });
  await expect(reloadedRow).toContainText('16,00');
  await expect(reloadedRow).toContainText('Banho: 30 min');

  // Restaura valores originais
  await reloadedRow.getByRole('button', { name: 'Editar' }).click();
  const restoreDialog = page.getByRole('dialog');
  await restoreDialog.getByLabel('Preço Base do Banho (R$)').fill('15.00');
  await restoreDialog.getByRole('tab', { name: /Horários de Uso/ }).click();
  await restoreDialog.getByLabel('Tempo Máximo de Banho (minutos)').fill('25');
  const pill2330 = restoreDialog.getByRole('button', { name: 'Remover horário 23:30' });
  if (await pill2330.isVisible()) {
    await pill2330.click();
  }
  await restoreDialog.getByRole('button', { name: 'Salvar alterações do posto' }).click();
  await expect(restoreDialog).not.toBeVisible();
});

test('página de Horários valida formato HH:MM e persiste horários válidos', async ({ page }) => {
  await loginPortal(page, 'admin@ishower.com');
  await page.goto('/#/schedules');
  await expect(
    page.getByRole('heading', { name: 'Horários e Serviços por Posto', exact: true }),
  ).toBeVisible();

  const graalCard = page.locator('.station-schedule-card', { hasText: 'Posto Graal - BR 381' });
  const addInput = page.getByLabel('Adicionar horário para Posto Graal - BR 381');

  // Horário inválido deve exibir alerta e não adicionar
  await addInput.fill('99:99');
  await addInput.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Horário inválido');

  // Horário válido persiste
  await addInput.fill('23:45');
  await addInput.press('Enter');
  await expect(graalCard.locator('.slot-editable-pill', { hasText: '23:45' })).toBeVisible();

  await page.reload();
  await expect(graalCard.locator('.slot-editable-pill', { hasText: '23:45' })).toBeVisible();

  await graalCard
    .getByRole('button', { name: 'Remover horário 23:45 de Posto Graal - BR 381' })
    .click();
  await expect(graalCard.locator('.slot-editable-pill', { hasText: '23:45' })).toHaveCount(0);
});

test('fluxo E2E completo de pedidos: criação autenticada, validação, cancelamento com estorno e leitura óptica de QR Code', async ({
  page,
  request,
}) => {
  const driverToken = await getApiToken(request, 'motorista@ishower.com');

  // Garante saldo via recarga PIX simulada (também valida o endpoint POST /wallet/deposit)
  const depositRes = await request.post(`${API_BASE}/wallet/deposit`, {
    headers: {
      Authorization: `Bearer ${driverToken}`,
      'Idempotency-Key': `e2e-pix-${Date.now()}-${Math.random()}`,
    },
    data: { amount_cents: 5000, gateway_reference: 'E2E_PIX_RECARGA' },
  });
  expect(depositRes.ok()).toBeTruthy();

  // 1. Cria pedido #1 para validar via código + QR Code óptico
  const createRes = await request.post(`${API_BASE}/vouchers`, {
    headers: { Authorization: `Bearer ${driverToken}` },
    data: {
      station_id: '11111111-1111-4111-8111-111111111111',
      scheduled_time: 'Hoje às 20:30',
      extras: ['Toalha', 'Sabonete'],
      payment_method: 'wallet',
    },
  });
  expect(createRes.ok()).toBeTruthy();
  const createdOrder = (await createRes.json()) as {
    id: string;
    text_code: string;
    total_price: number;
    qr_code_data: string;
    extras: string[];
  };
  expect(createdOrder.text_code).toMatch(/^\d{6}$/);
  expect(createdOrder.total_price).toBe(22);
  expect(createdOrder.qr_code_data).toBe(
    `ISHOWER:V1:${createdOrder.id}:${createdOrder.text_code}`,
  );

  // 2. Cria pedido #2 para testar cancelamento com estorno via UI
  const cancelRes = await request.post(`${API_BASE}/vouchers`, {
    headers: { Authorization: `Bearer ${driverToken}` },
    data: {
      station_id: '11111111-1111-4111-8111-111111111111',
      scheduled_time: 'Hoje às 21:00',
      extras: [],
      payment_method: 'wallet',
    },
  });
  expect(cancelRes.ok()).toBeTruthy();
  const cancelOrder = (await cancelRes.json()) as { id: string; text_code: string };

  // 3. Loga como Operador do Posto Graal para provar que Operador pode validar e cancelar pedidos do seu posto!
  await loginPortal(page, 'operador.graal@ishower.com');
  await page.goto('/#/orders');

  // Visualiza QR Code do pedido #1 e decodifica via imagem
  const searchBox = page.getByRole('textbox', { name: 'Pesquisar pedidos' });
  await searchBox.fill(createdOrder.text_code);

  const row = page.getByRole('table').locator('tbody tr').first();
  await expect(row).toContainText(createdOrder.text_code);
  await expect(row).toContainText('ATIVO');

  await row.getByRole('button', { name: 'Ver QR Code' }).click();
  const qrDialog = page.getByRole('dialog');
  await expect(qrDialog).toBeVisible();
  const qrImg = qrDialog.locator(`img[alt="QR Code do pedido ${createdOrder.text_code}"]`);
  await expect(qrImg).toBeVisible();
  const qrDataUrl = await qrImg.getAttribute('src');
  expect(qrDataUrl).toMatch(/^data:image\/png;base64,/);
  await qrDialog.getByRole('button', { name: 'Fechar', exact: true }).click();

  // Envia a imagem PNG no leitor óptico
  await page.getByRole('button', { name: 'Ler QR Code' }).click();
  const scannerDialog = page.getByRole('dialog');
  await scannerDialog.getByRole('tab', { name: 'Enviar Imagem QR' }).click();
  const base64Data = (qrDataUrl ?? '').replace(/^data:image\/png;base64,/, '');
  await scannerDialog.locator('#qr-image-upload-input').setInputFiles({
    name: `qrcode-${createdOrder.text_code}.png`,
    mimeType: 'image/png',
    buffer: Buffer.from(base64Data, 'base64'),
  });
  await expect(scannerDialog.getByText('QR Code Decodificado com Sucesso')).toBeVisible();
  await scannerDialog.getByRole('button', { name: 'Confirmar e Validar QR' }).click();
  await expect(scannerDialog).not.toBeVisible();

  const statusAlert = page.getByRole('status').filter({ hasText: 'Pedido Confirmado' });
  await expect(statusAlert).toBeVisible();
  await expect(row).toContainText('USADO');

  // Reuso bloqueado
  const codeInput = page.getByRole('textbox', { name: 'Código do pedido para validação' });
  await codeInput.fill(createdOrder.text_code);
  await page.getByRole('button', { name: 'Confirmar e Validar Pedido' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Este pedido já foi validado e utilizado anteriormente.',
  );

  // 4. Cancela pedido #2 com confirmação
  await searchBox.fill(cancelOrder.text_code);
  const row2 = page.getByRole('table').locator('tbody tr').first();
  await expect(row2).toContainText(cancelOrder.text_code);
  await row2.getByRole('button', { name: 'Cancelar' }).click();
  const confirmCancel = page.getByRole('dialog');
  await expect(confirmCancel).toBeVisible();
  await confirmCancel.getByRole('button', { name: 'Confirmar cancelamento' }).click();
  await expect(confirmCancel).not.toBeVisible();
  await expect(row2).toContainText('CANCELADO');
});

test('hardening de segurança na API: bloqueia chamadas anônimas, motorista em mutações e reserva em posto indisponível', async ({
  request,
}) => {
  // 1. Anônimo não lista vouchers nem edita posto
  const anonVouchers = await request.get(`${API_BASE}/vouchers`);
  expect(anonVouchers.status()).toBe(401);

  const anonPatch = await request.patch(
    `${API_BASE}/stations/11111111-1111-4111-8111-111111111111`,
    { data: { active: false } },
  );
  expect(anonPatch.status()).toBe(401);

  // 2. Motorista não edita posto, não valida voucher e não pode reservar posto indisponível (Petrobras)
  const driverToken = await getApiToken(request, 'motorista@ishower.com');
  const driverPatch = await request.patch(
    `${API_BASE}/stations/11111111-1111-4111-8111-111111111111`,
    {
      headers: { Authorization: `Bearer ${driverToken}` },
      data: { active: false },
    },
  );
  expect(driverPatch.status()).toBe(403);

  const driverScan = await request.post(`${API_BASE}/scan/voucher`, {
    headers: { Authorization: `Bearer ${driverToken}` },
    data: { code: '749281' },
  });
  expect(driverScan.status()).toBe(403);

  const inactiveBooking = await request.post(`${API_BASE}/vouchers`, {
    headers: { Authorization: `Bearer ${driverToken}` },
    data: {
      station_id: '33333333-3333-4333-8333-333333333333',
      scheduled_time: 'Hoje às 15:00',
    },
  });
  expect(inactiveBooking.status()).toBe(409);

  // 3. Operador não pode editar posto
  const opToken = await getApiToken(request, 'operador.graal@ishower.com');
  const opPatch = await request.patch(
    `${API_BASE}/stations/11111111-1111-4111-8111-111111111111`,
    {
      headers: { Authorization: `Bearer ${opToken}` },
      data: { price_cents: 100 },
    },
  );
  expect(opPatch.status()).toBe(403);

  // 4. Gerente Graal não pode editar Posto Ipiranga nem criar usuários admin ou de outro posto; não há registro público de parceiros
  const publicPartnerSignupRes = await request.post(`${API_BASE}/auth/partner/register`, {
    data: { name: 'Intruso', email: 'intruso@teste.com', password: '123456', role: 'SUPER_ADMIN' },
  });
  expect([404, 405]).toContain(publicPartnerSignupRes.status());

  const opUsersRes = await request.get(`${API_BASE}/users`, {
    headers: { Authorization: `Bearer ${opToken}` },
  });
  expect(opUsersRes.status()).toBe(403);

  const mgrToken = await getApiToken(request, 'gerente.graal@ishower.com');
  const crossPatch = await request.patch(
    `${API_BASE}/stations/22222222-2222-4222-8222-222222222222`,
    {
      headers: { Authorization: `Bearer ${mgrToken}` },
      data: { active: false },
    },
  );
  expect(crossPatch.status()).toBe(403);

  const mgrCreateAdmin = await request.post(`${API_BASE}/users`, {
    headers: { Authorization: `Bearer ${mgrToken}` },
    data: {
      name: 'Tentativa Admin',
      email: `adm.tentativa.${Date.now()}@teste.com`,
      password: '123456',
      role: 'SUPER_ADMIN',
    },
  });
  expect(mgrCreateAdmin.status()).toBe(403);

  const mgrCreateOtherStation = await request.post(`${API_BASE}/users`, {
    headers: { Authorization: `Bearer ${mgrToken}` },
    data: {
      name: 'Tentativa Outro Posto',
      email: `op.outro.${Date.now()}@teste.com`,
      password: '123456',
      role: 'PARTNER_OPERATOR',
      station_id: '22222222-2222-4222-8222-222222222222',
    },
  });
  expect(mgrCreateOtherStation.status()).toBe(403);

  // 5. PIX mockup não desconta da carteira e cancelamento de PIX não gera saldo indevido
  const meBefore = await request.get(`${API_BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${driverToken}` },
  });
  expect(meBefore.ok()).toBeTruthy();
  const balanceBefore = ((await meBefore.json()) as { balance_cents: number }).balance_cents;

  const pixOrderRes = await request.post(`${API_BASE}/vouchers`, {
    headers: { Authorization: `Bearer ${driverToken}` },
    data: {
      station_id: '11111111-1111-4111-8111-111111111111',
      scheduled_time: 'Hoje às 22:00',
      extras: [],
      payment_method: 'pix',
    },
  });
  expect(pixOrderRes.ok()).toBeTruthy();
  const pixVoucher = (await pixOrderRes.json()) as { id: string };

  const cancelPixRes = await request.post(`${API_BASE}/vouchers/${pixVoucher.id}/cancel`, {
    headers: { Authorization: `Bearer ${driverToken}` },
  });
  expect(cancelPixRes.ok()).toBeTruthy();

  const meAfter = await request.get(`${API_BASE}/auth/me`, {
    headers: { Authorization: `Bearer ${driverToken}` },
  });
  expect(meAfter.ok()).toBeTruthy();
  const balanceAfter = ((await meAfter.json()) as { balance_cents: number }).balance_cents;
  expect(balanceAfter).toBe(balanceBefore);
});

test('aviso de back-end inativo e criação de contas restrita a Gerente do posto e Administrador Geral', async ({
  page,
}) => {
  // 1. Simula cold start em /health e valida exibição e remoção automática do aviso sem aba de registro público
  let delayDone = false;
  await page.route('**/api/v1/health', async (route) => {
    if (!delayDone) {
      delayDone = true;
      await new Promise((resolve) => setTimeout(resolve, 2800));
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ status: 'ok' }),
    });
  });

  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'Criar Conta' })).toHaveCount(0);
  await expect(page.getByText(/Back-end inativo — iniciando servidor/)).toBeVisible({
    timeout: 8000,
  });
  await expect(page.getByText(/Back-end inativo — iniciando servidor/)).toHaveCount(0, {
    timeout: 8000,
  });
  await page.unroute('**/api/v1/health');

  // 2. Gerente do Posto Graal cria operador apenas para o seu posto e o operador entra no portal com escopo restrito
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const newOpEmail = `op.graal.${suffix}@empresa.com`;

  await loginPortal(page, 'gerente.graal@ishower.com');
  await page.goto('/#/users');
  await expect(page.getByRole('heading', { name: 'Equipe do Posto', exact: true })).toBeVisible();
  await expect(page.locator('#new-user-role option[value="SUPER_ADMIN"]')).toHaveCount(0);
  await expect(page.locator('#new-user-station-locked')).toHaveValue('Posto Graal - BR 381');

  await page.getByLabel('Nome completo').fill(`Operador ${suffix}`);
  await page.getByLabel('E-mail de acesso').fill(newOpEmail);
  await page.getByLabel('Cargo / Nível de Permissão').selectOption('PARTNER_OPERATOR');
  await page.getByLabel('Senha inicial').fill('123456');
  await page.getByRole('button', { name: 'Cadastrar Usuário' }).click();
  await expect(page.getByRole('status')).toContainText('cadastrado com sucesso');

  await page.getByRole('button', { name: 'Sair' }).first().click();

  await loginPortal(page, newOpEmail);
  await expect(page.locator('#sidebar')).toContainText('Posto Graal - BR 381');
  await expect(page.locator('#sidebar a[href="#/users"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Sair' }).first().click();

  // 3. Administrador Geral cria conta para qualquer posto (ex: Posto Ipiranga)
  const newMgrEmail = `mgr.ipiranga.${suffix}@empresa.com`;
  await loginPortal(page, 'admin@ishower.com');
  await page.goto('/#/users');
  await expect(page.locator('#new-user-role option[value="SUPER_ADMIN"]')).toHaveCount(1);

  await page.getByLabel('Nome completo').fill(`Gerente Ipiranga ${suffix}`);
  await page.getByLabel('E-mail de acesso').fill(newMgrEmail);
  await page.getByLabel('Cargo / Nível de Permissão').selectOption('PARTNER_MANAGER');
  await page.getByLabel('Posto Vinculado').selectOption('22222222-2222-4222-8222-222222222222');
  await page.getByLabel('Senha inicial').fill('123456');
  await page.getByRole('button', { name: 'Cadastrar Usuário' }).click();
  await expect(page.getByRole('status')).toContainText('cadastrado com sucesso');

  await page.getByRole('button', { name: 'Sair' }).first().click();
  await loginPortal(page, newMgrEmail);
  await expect(page.locator('#sidebar')).toContainText('Posto Ipiranga Rota 26');
});

test('filtros server-side por localização SQL (Haversine/raio/limit), idempotência offline e filtros web', async ({
  page,
  request,
}) => {
  // Obtém as coordenadas reais de um posto cadastrado para testar o filtro Haversine sem suposições de seed
  const catalogRes = await request.get(`${API_BASE}/stations`);
  expect(catalogRes.ok()).toBeTruthy();
  const catalog = (await catalogRes.json()) as Array<{
    id: string;
    name: string;
    lat: number;
    lng: number;
  }>;
  const graal = catalog.find((s) => s.name.includes('Graal')) ?? catalog[0];
  expect(graal).toBeTruthy();

  // 1. Geo SQL server-side: busca ordenada por proximidade com raio natural e limit=1
  const nearGraalRes = await request.get(
    `${API_BASE}/stations?lat=${graal.lat}&lng=${graal.lng}&radius_km=1&limit=1`,
  );
  expect(nearGraalRes.ok()).toBeTruthy();
  const nearGraal = (await nearGraalRes.json()) as Array<{
    id: string;
    name: string;
    distance: number;
  }>;
  expect(nearGraal.length).toBe(1);
  expect(nearGraal[0]?.id).toBe(graal.id);
  expect(nearGraal[0]?.distance).toBeLessThanOrEqual(1);

  // Sem raio máximo, ordenação server-side permanece do menor para o maior distance
  const sortedRes = await request.get(
    `${API_BASE}/stations?lat=${graal.lat}&lng=${graal.lng}&limit=20`,
  );
  expect(sortedRes.ok()).toBeTruthy();
  const sorted = (await sortedRes.json()) as Array<{ distance: number }>;
  expect(sorted.length).toBeGreaterThanOrEqual(2);
  for (let i = 1; i < sorted.length; i++) {
    expect(sorted[i].distance).toBeGreaterThanOrEqual(sorted[i - 1].distance);
  }

  // 2. Idempotência de criação offline via client_voucher_id + text_code preservado
  const driverToken = await getApiToken(request, 'motorista@ishower.com');
  const clientVoucherId = crypto.randomUUID();
  const offlineCode = String(100000 + Math.floor(Math.random() * 899999));

  const firstCreate = await request.post(`${API_BASE}/vouchers`, {
    headers: { Authorization: `Bearer ${driverToken}` },
    data: {
      client_voucher_id: clientVoucherId,
      text_code: offlineCode,
      station_id: '11111111-1111-4111-8111-111111111111',
      scheduled_time: 'Entrada Imediata',
      extras: [],
      payment_method: 'pix',
    },
  });
  expect(firstCreate.status()).toBe(201);
  const createdJson = (await firstCreate.json()) as { id: string; text_code: string };
  expect(createdJson.id).toBe(clientVoucherId);
  expect(createdJson.text_code).toBe(offlineCode);

  const duplicateCreate = await request.post(`${API_BASE}/vouchers`, {
    headers: { Authorization: `Bearer ${driverToken}` },
    data: {
      client_voucher_id: clientVoucherId,
      text_code: offlineCode,
      station_id: '11111111-1111-4111-8111-111111111111',
      scheduled_time: 'Entrada Imediata',
      extras: [],
      payment_method: 'pix',
    },
  });
  expect(duplicateCreate.ok()).toBeTruthy();
  const dupJson = (await duplicateCreate.json()) as { id: string; text_code: string };
  expect(dupJson.id).toBe(clientVoucherId);
  expect(dupJson.text_code).toBe(offlineCode);

  await request.post(`${API_BASE}/vouchers/${clientVoucherId}/cancel`, {
    headers: { Authorization: `Bearer ${driverToken}` },
  });

  // 3. Portal web dispara queries server-side em Postos (?q=), Pedidos (?status=) e Usuários (?role=)
  await loginPortal(page, 'admin@ishower.com');

  await page.goto('/#/stations');
  const stationSearchResPromise = page.waitForResponse(
    (res) =>
      res.url().includes('/api/v1/stations') &&
      res.url().includes('q=Ipiranga') &&
      res.status() === 200,
  );
  await page.getByLabel('Pesquisar postos').fill('Ipiranga');
  await stationSearchResPromise;
  await expect(page.locator('.records-table tbody')).toContainText('Posto Ipiranga Rota 26');

  await page.goto('/#/orders');
  const ordersStatusPromise = page.waitForResponse(
    (res) =>
      res.url().includes('/api/v1/vouchers') &&
      res.url().includes('status=PENDING') &&
      res.status() === 200,
  );
  await page.getByRole('button', { name: /^Ativos/ }).click();
  await ordersStatusPromise;

  await page.goto('/#/users');
  const usersRolePromise = page.waitForResponse(
    (res) =>
      res.url().includes('/api/v1/users') &&
      res.url().includes('role=PARTNER_OPERATOR') &&
      res.status() === 200,
  );
  await page.getByRole('button', { name: 'Operadores' }).click();
  await usersRolePromise;
});
