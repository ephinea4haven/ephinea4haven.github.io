import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ItemData } from '../../src/app/status/item-data.js';

const buildManifest = JSON.parse(readFileSync('_site/build-manifest.json', 'utf8'));

const pages = [
  {
    name: 'landing page',
    path: '/',
    title: /Haven.*PSOBB/,
    heading: 'Haven PSOBB',
  },
  {
    name: 'status simulator',
    path: '/character-stats/',
    title: /角色属性模拟器/,
    heading: '角色属性模拟器',
    readySelector: '#class option',
    minimumReadyCount: 2,
    noLegacyRuntime: true,
  },
  {
    name: 'character table',
    path: '/character-growth/',
    title: /全等级人物能力表/,
    heading: '全等级人物能力表',
    noLegacyRuntime: true,
  },
  {
    name: 'mag chart',
    path: '/mags/',
    title: /玛古进化图谱/,
    heading: '玛古进化图谱',
  },
  {
    name: 'multiplayer combo calculator',
    path: '/combo-calculator/',
    title: /连击伤害计算器/,
    heading: '连击伤害计算器（多人模式）',
    readySelector: '.enemy-picker',
    minimumReadyCount: 1,
    noLegacyRuntime: true,
  },
  {
    name: 'OPM combo calculator',
    path: '/combo-calculator/one-person/',
    title: /连击伤害计算器/,
    heading: '连击伤害计算器（单人模式）',
    readySelector: '.enemy-picker',
    minimumReadyCount: 1,
    noLegacyRuntime: true,
  },
  {
    name: 'event archive',
    path: '/events/christmas/?year=2025',
    title: /2025圣诞活动/,
    heading: 'CHRISTMAS 2025',
    readySelector: '#content',
    readyText: '2025',
  },
  {
    name: 'price guide',
    path: '/prices/',
    title: /物品价格参考/,
    heading: '物品价格参考',
    readySelector: '#price-content .price-section',
    minimumReadyCount: 1,
  },
  {
    name: 'NPC guide',
    path: '/npcs/',
    title: /NPC 人物志/,
    heading: 'NPC 人物志',
    readySelector: '.npc-card',
    minimumReadyCount: 25,
  },
  {
    name: 'banner guide',
    path: '/rare-drop-banners/',
    title: /Banner 顶部公告/,
    heading: 'Banner 顶部公告',
    readySelector: 'main table tbody tr',
    minimumReadyCount: 19,
  },
  {
    name: '404 page',
    path: '/this-page-does-not-exist',
    title: /页面未找到/,
    heading: '404 - 页面未找到',
    status: 404,
  },
];

test('data-driven tools avoid asynchronous loading placeholders', () => {
  const statusHtml = readFileSync('_site/character-stats/index.html', 'utf8');
  const chartableHtml = readFileSync('_site/character-growth/index.html', 'utf8');
  const comboHtml = readFileSync('_site/combo-calculator/index.html', 'utf8');
  const comboOpmHtml = readFileSync('_site/combo-calculator/one-person/index.html', 'utf8');

  expect(statusHtml).toContain('class="stat-table"');
  expect(statusHtml).not.toContain('正在加载人物数据');
  expect(chartableHtml).toContain('tab-humar');
  expect(chartableHtml).toContain('1–200 级能力值');
  expect(chartableHtml).not.toContain('正在加载人物数据');
  expect(comboHtml).toContain('id="combo-calc-table"');
  expect(comboHtml).not.toContain('Loading calculator data');
  expect(comboOpmHtml).toContain('id="combo-calc-table"');
  expect(comboOpmHtml).not.toContain('Loading calculator data');
});

test('site icons are declared and served from the site root', { tag: '@smoke' }, async ({ page, request }) => {
  await page.goto('/en/rbr/');
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon.ico');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/apple-touch-icon.png');
  for (const [path, contentType] of [['/favicon.ico', 'image/'], ['/apple-touch-icon.png', 'image/png']]) {
    const response = await request.get(path);
    expect(response.ok(), path).toBe(true);
    expect(response.headers()['content-type'], path).toContain(contentType);
  }
});

for (const pageCase of pages) {
  test(`${pageCase.name} loads the production artifact cleanly`, { tag: '@smoke' }, async ({ page }) => {
    const runtimeErrors = [];
    const failedResources = [];

    if (pageCase.path === '/') {
      await page.route('https://fonts.googleapis.com/**', (route) => route.fulfill({
        contentType: 'text/css',
        body: '/* Google Fonts is external; keep the production smoke test deterministic. */',
      }));
    }

    page.on('pageerror', (error) => runtimeErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') {
        if (pageCase.status === 404
            && message.text().includes('status of 404 (Not Found)')) {
          return;
        }
        runtimeErrors.push(message.text());
      }
    });
    page.on('response', (response) => {
      if (response.url().startsWith('http://127.0.0.1:4173')
          && response.status() >= 400
          && !(response.request().isNavigationRequest()
            && response.status() === (pageCase.status || 200))) {
        failedResources.push(`${response.status()} ${response.url()}`);
      }
    });
    page.on('requestfailed', (request) => {
      if (request.url().startsWith('http://127.0.0.1:4173')) {
        failedResources.push(
          `${request.failure()?.errorText || 'request failed'} ${request.url()}`,
        );
      }
    });

    const resourceResponse = pageCase.resourcePath
      ? page.waitForResponse((response) => {
        const url = new URL(response.url());
        return url.origin === 'http://127.0.0.1:4173'
          && url.pathname === pageCase.resourcePath;
      })
      : null;
    const navigationResponse = await page.goto(pageCase.path, { waitUntil: 'load' });
    expect(navigationResponse?.status()).toBe(pageCase.status || 200);
    await expect(page).toHaveTitle(pageCase.title);
    await expect(
      page.getByRole('heading', { name: pageCase.heading, exact: true }),
    ).toBeVisible();

    if (resourceResponse) {
      expect((await resourceResponse).ok()).toBe(true);
    }
    if (pageCase.minimumReadyCount) {
      await expect.poll(
        () => page.locator(pageCase.readySelector).count(),
      ).toBeGreaterThanOrEqual(pageCase.minimumReadyCount);
    }
    if (pageCase.readyText) {
      await expect(page.locator(pageCase.readySelector)).toContainText(pageCase.readyText);
    }
    if (pageCase.jqueryVersion) {
      await expect.poll(() => page.evaluate(() => window.jQuery?.fn.jquery.split(' ')[0]))
        .toBe(pageCase.jqueryVersion);
      await expect.poll(() => page.evaluate(() => typeof window.jQuery?.ajax))
        .toBe('undefined');
    }
    if (pageCase.noLegacyRuntime) {
      await expect.poll(() => page.evaluate(() => ({
        jquery: typeof window.jQuery,
        bootstrap: typeof window.bootstrap,
        vue: typeof window.Vue,
      }))).toEqual({ jquery: 'undefined', bootstrap: 'undefined', vue: 'undefined' });
    }

    expect(failedResources).toEqual([]);
    expect(runtimeErrors).toEqual([]);
  });
}

for (const { route } of buildManifest.angular.routes) {
  test(`${route} prerendered Angular route has no runtime errors`, async ({ page }) => {
    const runtimeErrors = [];
    page.on('pageerror', (error) => runtimeErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') runtimeErrors.push(message.text());
    });

    const response = await page.goto(route, { waitUntil: 'load' });
    expect(response?.status()).toBe(200);
    await expect(page.locator('haven-tools-app')).toBeAttached();
    await expect(page.locator('body')).not.toBeEmpty();
    expect(runtimeErrors).toEqual([]);
  });
}

test('challenge guides publish each language at its own URL with localized redraws', async ({ page }) => {
  await page.goto('/challenge/episode-1/');
  const firstMap = page.locator('.challenge-map img').first();
  await expect(firstMap).toHaveAttribute('src', /\/maps\/zh\/area_01\.svg$/);
  await expect(page.locator('.challenge-map img')).toHaveCount(42);
  await expect(page.locator('.challenge-legend li')).toHaveCount(12);
  await expect(page.locator('.challenge-legend')).toContainText('主路线');
  await expect(page.locator('.challenge-legend')).toContainText('传送点');

  await page.getByRole('button', { name: 'EN (English)', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/challenge\/episode-1\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(firstMap).toHaveAttribute('src', /\/maps\/en\/area_01\.svg$/);
  await expect(firstMap).toHaveAttribute('alt', 'EP1 Challenge Area 01 map');
  await expect(page.locator('.challenge-legend')).toContainText('Main route');
  await expect(page.locator('#c1')).not.toContainText(/[\u3400-\u9fff]/);
  await expect(page.locator('haven-language-bar').getByRole('status')).toHaveCount(0);

  // The remembered language opens the English version of the next guide.
  await page.goto('/challenge/episode-2/');
  await expect(page).toHaveURL(/\/en\/challenge\/episode-2\/$/);
  const ep2Maps = page.locator('.challenge-map img');
  await expect(ep2Maps.first()).toHaveAttribute('src', /\/maps\/en\/c1_area_01\.svg$/);
  await expect(ep2Maps.first()).toHaveAttribute('alt', 'EP2 C1 Challenge Area 01 map');
  await expect(page.locator('.challenge-legend')).toContainText('Main route');
  await expect(page.locator('main')).not.toContainText(/[\u3400-\u9fff]/);
});

for (const [stage, areas] of [[1, [1, 2]], [2, [4, 5, 6, 7, 8]], [3, [9, 10, 11, 12, 13]], [4, [14, 15, 16, 17, 18]], [5, [20, 21, 22, 23, 24]], [6, [25, 26, 27, 28, 29]], [7, [31, 32, 33, 34, 35]], [8, [36, 37, 38, 39, 40]], [9, [41, 42, 43, 44, 45]]]) {
test(`C${stage} maps load all aligned areas in each guidance language on mobile`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/challenge/episode-1/');
  for (const [button, language] of [['中文', 'zh'], ['EN (English)', 'en'], ['日本語', 'ja']]) {
    await page.getByRole('button', { name: button, exact: true }).click();
    for (const area of areas) {
      const map = page.locator(`figure[aria-label="C${stage} · Area ${area}"] img`);
      await expect(map).toHaveAttribute('src', `/assets/img/challenge/ep1/maps/${language}/area_${String(area).padStart(2, '0')}.svg`);
      await map.scrollIntoViewIfNeeded();
      await expect.poll(() => map.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
      const box = await map.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(391);
    }
  }
});
}

for (const [stage, areas] of [[1,[1,2,3,4,5,6]],[2,[8,9,10,11,12,13]],[3,[15,16,17,18,19]],[4,[21,22,23,24,25,26]],[5,[28,29]]]) {
  test(`EP2 C${stage} maps load aligned areas in all languages on mobile`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const language of ['zh','en','ja']) {
      await page.goto(`${language === 'zh' ? '' : `/${language}`}/challenge/episode-2/`);
      for (const area of areas) {
        const file=`c${stage}_area_${String(area).padStart(2,'0')}.svg`;
        const map=page.locator(`.challenge-map img[src$="/${language}/${file}"]`);
        await expect(map).toHaveAttribute('src', `/assets/img/challenge/ep2/maps/${language}/${file}`);
        await map.scrollIntoViewIfNeeded();
        await expect.poll(() => map.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
        const box=await map.boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x+box.width).toBeLessThanOrEqual(391);
      }
    }
  });
}

for (const episode of [1, 2]) {
  test(`EP${episode} guide navigates stages and inspects the selected localized map`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/challenge/episode-${episode}/`);
    await page.getByRole('button', { name: 'EN (English)', exact: true }).click();
    const stageLink = page.locator('[data-stage-link="c3"]');
    await stageLink.click();
    await expect(page).toHaveURL(/#c3$/);
    await expect(stageLink).toHaveAttribute('aria-current', 'location');
    const stage = page.locator('#c3');
    const tactics = stage.locator('.challenge-tactics');
    await tactics.locator('summary').click();
    await expect(tactics).not.toHaveAttribute('open');
    const mapLink = stage.locator('.challenge-area-nav a').first();
    const destination = await mapLink.getAttribute('href');
    await mapLink.click();
    await expect(page).toHaveURL(new RegExp(`${destination.split('#')[1]}$`));
    const figure = stage.locator('.challenge-map').first();
    const opener = figure.locator('[data-map-open]');
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('img')).toHaveAttribute('src', await figure.locator('img').evaluate(image => image.src));
    await expect(dialog.locator('img')).toHaveAttribute('alt', await figure.locator('img').getAttribute('alt'));
    const accessibility = await new AxeBuilder({ page }).include('.challenge-viewer')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(accessibility.violations).toEqual([]);
    await dialog.locator('[data-map-zoom="in"]').click();
    expect(await dialog.locator('img').evaluate(image => image.getBoundingClientRect().width)).toBeGreaterThanOrEqual(1000);
    const canvas = dialog.locator('.challenge-viewer-canvas');
    expect(await canvas.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
    await dialog.locator('[data-map-zoom="fit"]').click();
    expect(await canvas.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(opener).toBeFocused();
    // The dialog hides and restores focus before its queued close event unlocks scrolling.
    await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('challenge and Seabed guides keep their complete map inventories usable on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  for (const [path, expectedMaps] of [
    ['/challenge/episode-1/', 42],
    ['/challenge/episode-2/', 26], // 25 area maps plus the Area 23 warp detail.
  ]) {
    await page.goto(path);
    await expect(page.locator('.challenge-map img')).toHaveCount(expectedMaps);
    await expect.poll(() => page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    )).toBe(true);
  }

  await page.goto('/areas/seabed/');
  await expect(page.locator('.map-card')).toHaveCount(8);
  await expect(page.locator('.map-card img')).toHaveCount(8);
  await expect(page.locator('.map-meta a')).toHaveCount(8);
  await expect(page.locator('.jump-links a')).toHaveCount(6);
  for (const image of await page.locator('.map-card img').all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(
      (element) => element.complete && element.naturalWidth > 0,
    )).toBe(true);
  }
  await expect.poll(() => page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  )).toBe(true);
});

test('Seabed route variants use an exclusive full-width accordion', async ({ page }) => {
  await page.goto('/areas/seabed/#routes');
  const routeNotes = page.locator('[data-seabed-routes]');
  const variants = routeNotes.locator('details');
  await expect(routeNotes).toHaveAttribute('data-seabed-routes', 'ready');
  await expect(variants).toHaveCount(8);
  await expect(page.locator('.route-notes details[open]')).toHaveCount(1);

  await variants.nth(1).locator('summary').click();
  await expect(variants.nth(0)).not.toHaveAttribute('open', '');
  await expect(variants.nth(1)).toHaveAttribute('open', '');
  await expect(variants.nth(1)).toContainText('第二只 Sinow 攻击前');
  await variants.nth(2).locator('summary').focus();
  await variants.nth(2).locator('summary').press('Enter');
  await expect(variants.nth(1)).not.toHaveAttribute('open', '');
  await expect(variants.nth(2)).toHaveAttribute('open', '');
  await expect.poll(() => variants.nth(1).evaluate((element) => (
    element.getBoundingClientRect().width / element.parentElement.getBoundingClientRect().width
  ))).toBeGreaterThan(0.98);

  await page.goto('/en/areas/seabed/#routes');
  await expect(page.locator('[data-seabed-routes]')).toHaveAttribute('data-seabed-routes', 'ready');
  await page.locator('[data-seabed-routes] details').nth(1).locator('summary').click();
  await expect(page.locator('[data-seabed-routes] details').nth(1)).toContainText('before the second one attacks');
  await expect(page.locator('#equipment')).toContainText('Frozen Shooter');
});

test('NPC guide connects equipment names to sourced character profiles', async ({ page }) => {
  await page.goto('/npcs/');
  await expect(page.locator('[data-npc-guide]')).toHaveAttribute('data-npc-guide', 'ready');
  await expect(page.locator('#npc-donoph')).toContainText('Donoph Baz');
  await expect(page.locator('#npc-donoph')).toContainText('DB 之剑');
  await expect(page.locator('#npc-flowen')).toContainText('弗洛文大剑');
  await expect(page.locator('#npc-shino .npc-name')).toHaveText('希诺（Shino）');
  await expect(page.locator('#npc-gizel .npc-name')).toHaveText('吉泽尔（Gizel）');
  await page.locator('#relationships a[href$="#npc-donoph"]').first().click();
  await expect(page).toHaveURL(/#npc-donoph$/);
  await expect(page.locator('#npc-donoph')).toBeInViewport();
});

for (const calculatorPath of ['/combo-calculator/', '/combo-calculator/one-person/']) {
  test(`${calculatorPath} exercises calculator controls and enemy groups`, async ({ page }) => {
    const runtimeErrors = [];
    page.on('pageerror', (error) => runtimeErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') {
        runtimeErrors.push(message.text());
      }
    });

    await page.goto(calculatorPath);
    await expect.poll(() => page.evaluate(() => ({
      jquery: typeof window.jQuery,
      bootstrap: typeof window.bootstrap,
      vue: typeof window.Vue,
    }))).toEqual({ jquery: 'undefined', bootstrap: 'undefined', vue: 'undefined' });
    await expect(page.locator('#native-btn')).toHaveCSS('color', 'rgb(165, 255, 170)');
    const tableRows = page.locator('#combo-calc-table tbody tr');

    for (const enemyButton of ['#native-btn', '#abeast-btn', '#machine-btn', '#dark-btn']) {
      await page.locator('#clear-btn').click();
      await expect(tableRows).toHaveCount(0);
      await page.locator(enemyButton).click();
      await expect.poll(() => tableRows.count()).toBeGreaterThan(0);
      await expect(tableRows.first()).toContainText(/\d/);
    }

    await page.locator('#clear-btn').click();
    await page.locator('#abeast-btn').click();
    await expect(tableRows.first().locator('th')).toHaveClass(/monster-title-ABeast/);
    await expect(tableRows.first().locator('th')).toHaveCSS('color', 'rgb(245, 255, 153)');

    await page.locator('#clear-btn').click();
    await page.locator('#native-btn').click();
    await expect.poll(() => tableRows.count()).toBeGreaterThan(5);

    const initialClassAtp = await page.locator('#classMinAtpInput').inputValue();
    await page.locator('#class-select').selectOption('RAmarl');
    await expect(page.locator('#classMinAtpInput')).not.toHaveValue(initialClassAtp);

    await page.locator('.weapon-picker').selectOption({ value: 'Dark Flow' });
    await expect(page.locator('#attack1')).toHaveValue('SPECIAL');
    await expect(page.locator('#attack2')).toHaveValue('NONE');
    await expect(page.locator('#hits2 option:checked')).toHaveText('0');
    await expect(page.locator('#hits2')).toBeDisabled();
    await expect(tableRows.first().locator('td').nth(1)).not.toContainText('NaN');
    await page.locator('.weapon-picker').selectOption({ value: 'Asteron Belt' });
    await expect(page.locator('#special-select')).toHaveValue('Hell*');
    await page.locator('.weapon-picker').selectOption({ value: 'Spread Needle' });
    await expect(page.locator('#special-select')).toHaveValue('Seize');
    await page.locator('.weapon-picker').selectOption({ value: 'Unarmed' });
    await expect(page.locator('#attack1')).toHaveValue('NORMAL');
    await expect(page.locator('#attack2')).toHaveValue('NORMAL');
    await expect(page.locator('#attack3')).toHaveValue('NORMAL');
    await page.locator('#attack2').selectOption('NONE');
    await expect(page.locator('#hits2 option:checked')).toHaveText('0');
    await expect(page.locator('#hits2')).toBeDisabled();
    await expect(tableRows.first().locator('td').nth(1)).not.toContainText('NaN');
    await page.locator('#attack2').selectOption('NORMAL');
    await expect(page.locator('#hits2 option:checked')).toHaveText('1');
    await expect(page.locator('#hits2')).toBeEnabled();

    const damageBeforeShifta = await tableRows.first().innerText();
    await page.locator('#shiftaInput').fill('30');
    await page.locator('#shiftaInput').press('Tab');
    await expect.poll(() => tableRows.first().innerText()).not.toBe(damageBeforeShifta);

    await page.locator('#damage-header').click();
    await expect(page.locator('#damage-header')).toContainText('▲');
    await page.locator('#damage-header').click();
    await expect(page.locator('#damage-header')).toContainText('▼');
    await page.locator('#damage-header').click();
    await expect(page.locator('#damage-header')).toHaveText('伤害');

    await page.locator('#clear-btn').click();
    await expect(tableRows).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
  });
}

for (const accessibilityPath of [
  '/combo-calculator/',
  '/combo-calculator/one-person/',
  '/character-stats/',
  '/character-growth/',
]) {
  test(`${accessibilityPath} has no WCAG A/AA accessibility violations`, async ({ page }) => {
    await page.goto(accessibilityPath);
    if (accessibilityPath.startsWith('/combo-calculator/')) {
      await page.locator('#native-btn').click();
      await expect.poll(() => page.locator('#combo-calc-table tbody tr').count())
        .toBeGreaterThan(0);
      const rowsBeforeRemoval = await page.locator('#combo-calc-table tbody tr').count();
      const removeEnemyButton = page.getByRole('button', { name: /^移除 / }).first();
      await expect(removeEnemyButton).toBeVisible();
      await removeEnemyButton.click();
      await expect(page.locator('#combo-calc-table tbody tr'))
        .toHaveCount(rowsBeforeRemoval - 1);
    } else if (accessibilityPath.endsWith('/character-stats/')) {
      await page.locator('#class').selectOption('ramarl');
      await page.locator('#lv').selectOption('100');
    } else {
      await page.getByRole('tab', { name: 'RAmarl 军嫂' }).click();
      await page.locator('#levelInput').fill('123');
      await page.locator('.jump-btn').click();
      await expect(page.getByRole('tab', { name: 'RAmarl 军嫂' })).toHaveAttribute('aria-selected', 'true');
    }
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const violations = results.violations.map(({ id, impact, nodes }) => ({
      id,
      impact,
      targets: nodes.map(({ target }) => target.join(' ')),
    }));

    expect(violations).toEqual([]);
  });
}

test('landing activity spotlight has no WCAG A/AA accessibility violations', async ({ page }) => {
  await page.goto('/');
  const results = await new AxeBuilder({ page })
    .include('.current-activity')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const violations = results.violations.map(({ id, impact, nodes }) => ({
    id,
    impact,
    targets: nodes.map(({ target }) => target.join(' ')),
  }));
  expect(violations).toEqual([]);
});

for (const { path, selectors } of [
  {
    path: '/challenge/episode-1/',
    selectors: ['.challenge-guide'],
  },
  {
    path: '/challenge/episode-2/',
    selectors: ['.challenge-guide'],
  },
  {
    path: '/areas/seabed/',
    selectors: ['.seabed-hero', '.source-note', '.map-card:first-of-type', '.equipment-table-wrap'],
  },
]) {
  test(`${path} feature UI has no WCAG A/AA accessibility violations`, async ({ page }) => {
    await page.goto(path);
    let scan = new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
    for (const selector of selectors) scan = scan.include(selector);
    const results = await scan.analyze();
    const violations = results.violations.map(({ id, impact, nodes }) => ({
      id,
      impact,
      targets: nodes.map(({ target }) => target.join(' ')),
    }));

    expect(violations).toEqual([]);
  });
}

test('Angular route hosts keep representative page content centered', async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 900 });
  for (const [path, selector] of [
    ['/', '.container'],
    ['/events/anniversary/?year=2025', '.anniversary-page-shell'],
    ['/rare-drop-banners/', '.content-container'],
    ['/character-stats/', '.content-container'],
  ]) {
    await page.goto(path);
    const box = await page.locator(selector).first().boundingBox();
    expect(box, `${path} should render ${selector}`).not.toBeNull();
    expect(Math.abs(box.x + box.width / 2 - 1512 / 2), `${path} should be horizontally centered`)
      .toBeLessThanOrEqual(1);
  }
});

test('shared page chrome aligns titles and back links with page content', async ({ page }) => {
  await page.setViewportSize({ width: 1512, height: 900 });
  for (const path of [
    '/enemy-weapons/hit/',
    '/rare-drop-banners/',
    '/character-stats/',
  ]) {
    await page.goto(path);
    const centers = await page.locator('body').evaluate(() => {
      const center = (selector) => {
        const rect = document.querySelector(selector).getBoundingClientRect();
        return rect.x + rect.width / 2;
      };
      return {
        title: center('#project_title'),
        backLink: center('.back-link'),
        content: center('.content-container'),
      };
    });

    expect(Math.abs(centers.title - centers.content), `${path} title should align with content`)
      .toBeLessThanOrEqual(1);
    expect(Math.abs(centers.backLink - centers.content), `${path} back link should align with content`)
      .toBeLessThanOrEqual(1);
  }
});

test('status simulator handles Angular inputs and resets', { tag: '@smoke' }, async ({ page }) => {
  const runtimeErrors = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') runtimeErrors.push(message.text());
  });

  await page.goto('/character-stats/');
  await expect.poll(() => page.locator('#class option').count()).toBeGreaterThan(2);
  await expect(page.locator('.resist-list dt')).toHaveText([
    'EFR火焰', 'EIC冰冻', 'ETH雷电', 'EDK暗黑', 'ELT光明',
  ]);
  await page.getByRole('button', { name: 'EN (English)', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Character Stat Simulator' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('.resist-list dt')).toHaveText([
    'EFRFire', 'EICIce', 'ETHThunder', 'EDKDark', 'ELTLight',
  ]);
  await page.getByRole('button', { name: '日本語', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'キャラクターステータスシミュレーター' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.locator('.resist-list dt')).toHaveText([
    'EFR炎', 'EIC氷', 'ETH雷', 'EDK闇', 'ELT光',
  ]);
  await page.getByRole('button', { name: '中文', exact: true }).click();
  await expect(page.getByRole('heading', { name: '角色属性模拟器' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await page.locator('#class').selectOption('ramarl');
  await page.locator('#lv').selectOption('100');

  await page.locator('#magPow').fill('5');
  await page.locator('#magPow').press('0');
  await expect(page.locator('.limit-badges')).toContainText('玛古等级 55 / 200');
  await page.locator('#magReset').click();
  await expect(page.locator('#magDef')).toHaveValue('5');
  await expect(page.locator('#magPow')).toHaveValue('0');
  await expect(page.locator('.limit-badges')).toContainText('玛古等级 5 / 200');

  await page.locator('#matPow').fill('2');
  await page.locator('#matPow').press('0');
  await expect(page.locator('#matPow')).toHaveValue('20');
  await page.locator('#matReset').click();
  await expect(page.locator('#matPow')).toHaveValue('0');

  const armorValue = await page.locator('#armor option').nth(1).getAttribute('value');
  expect(armorValue).toBeTruthy();
  await page.locator('#armor').selectOption(armorValue);
  await page.locator('#equipReset').click();
  await expect(page.locator('#armor')).toHaveValue('-');

  expect(runtimeErrors).toEqual([]);
});

test('status simulator preserves material-plan presets and calculation diagnostics', async ({ page }) => {
  const runtimeErrors = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') runtimeErrors.push(message.text());
  });

  await page.goto('/material-planning/');
  const preset = await page.locator('a[href^="/character-stats/?"]').first().getAttribute('href');
  expect(preset).toBeTruthy();
  await page.goto(preset);
  await expect(page.locator('#class')).toHaveValue('humar');
  await expect(page.locator('#lv option:checked')).toHaveText('200');
  await expect(page.locator('#magPow')).toHaveValue('147');
  await expect(page.locator('#magDex')).toHaveValue('48');
  await expect(page.locator('#matPow')).toHaveValue('222');
  await expect(page.locator('#armor')).toHaveValue('41');
  await expect(page.locator('#unit1')).toHaveValue('49');
  await expect(page.locator('.stat-table tbody tr')).toHaveCount(8);
  await expect(page.locator('.share-link a')).toHaveAttribute('href', /c=humar.*mpow=147/);

  await page.goto('/material-planning/');
  const fomarPreset = await page.locator('a[href*="c=fomar"][href*="mmind=32"]').getAttribute('href');
  expect(fomarPreset).toBeTruthy();
  await page.goto(fomarPreset);
  await expect(page.locator('#class')).toHaveValue('fomar');
  await expect(page.locator('#matHP')).toHaveValue('125');
  await expect(page.locator('#matTP')).toHaveValue('125');

  await page.goto('/character-stats/?c=ramarl&lv=150&mdef=5&mpow=100&mdex=45&mmind=50&hp=20&tp=10&pow=50&def=25&mind=30&eva=15&lck=10&armor=45&shield=2a&unit1=5b&unit2=5d&unit3=4c&unit4=51');
  const expectedCurrent = { hp: '1098', tp: '969', atp: '907', dfp: '378', mst: '800', ata: '213.9', evp: '700', lck: '60' };
  for (const [stat, value] of Object.entries(expectedCurrent)) {
    await expect(page.locator(`[data-stat="${stat}"] td`).nth(5)).toHaveText(value);
  }
  await expect(page.locator('.resist-list')).toContainText('29');
  await expect(page.locator('[data-equipment-code="45"]')).toContainText('★★★★★★★★★★★');
  await expect(page.locator('.rarity .rare1').filter({ hasText: '★★★★★★★★★' }).first()).toHaveCSS('color', 'rgb(102, 153, 255)');
  await expect(page.locator('.rarity .rare2').filter({ hasText: '★★' }).first()).toHaveCSS('color', 'rgb(255, 102, 102)');
  await expect(page.locator('.effects')).toContainText('施法速度 ×1.5');
  await page.locator('#armor').selectOption('1a');
  await expect(page.locator('[data-equipment-code="1a"]')).toContainText('不可装备');
  await page.locator('#matPow').fill('999');
  await expect(page.locator('.limit-badges .over-limit')).toContainText('能力药用量');

  await page.goto('/character-stats/?c=hucast&lv=123&tp=13&unit1=5e');
  await expect(page.locator('[data-stat="tp"] td').nth(5)).toHaveText('0');
  expect(runtimeErrors).toEqual([]);
});

test('content images marked for versioning carry their content hash', async ({page, request}) => {
  await page.goto('/rbr/');
  const sources = await page.locator('img[src*="section-colors.svg"]').evaluateAll(images => images.map(image => image.getAttribute('src')));
  expect(sources).toHaveLength(2);
  for (const source of sources) {
    expect(source).toMatch(/\.svg\?v=[0-9a-f]{12}$/);
    expect((await request.get(source)).ok()).toBe(true);
  }
  await page.goto('/');
  await expect(page.getByRole('link',{name:'外观道具',exact:true})).toHaveAttribute('href','/cosmetics/');
});

test('Angular content behaviors cover landing, search, filters, tabs, and RBR data', async ({ page }) => {
  const runtimeErrors = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') runtimeErrors.push(message.text());
  });

  await page.goto('/');
  await expect(page.locator('[data-current-activity="anniversary-2026"]')).toHaveCount(0);
  await expect(page.locator('[data-holiday="anniversary-2026"]')).toHaveAttribute('href', '/events/anniversary/?year=2026');
  await expect(page.locator('#swatchTime')).toHaveText(/^@\d{3}\.\d{2}$/);
  await expect(page.locator('#swatchTime')).toHaveAttribute('data-period', /divine|normal/);
  await expect(page.locator('#galatine-atp')).toContainText('ATP');
  await expect(page.locator('#buf-current')).not.toBeEmpty();
  await expect(page.locator('[data-current-activity]')).toHaveCount(4);
  await expect(page.locator('[data-current-activity]:visible')).toHaveCount(0);

  await page.goto('/item-codes/');
  await page.locator('#searchBox').fill('Heavenly/Battle');
  await expect(page.locator('#searchCount')).toContainText(/找到 [1-9]\d* 条/);
  await expect(page.locator('#searchResults .search-results-table tbody tr')).toHaveCount(1);

  await page.goto('/enemy-hunting/');
  const total = await page.locator('.monster-entry').count();
  expect(total).toBeGreaterThan(20);
  await page.locator('#monsterSearch').fill('Booma');
  await expect(page.locator('#monsterCount')).toContainText(new RegExp(`/ ${total} 项`));
  expect(await page.locator('.monster-entry:visible').count()).toBeLessThan(total);

  await page.goto('/classes/');
  await page.locator('#tab-ranger').click();
  await expect(page.locator('#ranger')).toBeVisible();
  await expect(page.locator('#hunter')).toBeHidden();
  await expect(page).toHaveURL(/#ranger$/);
  await page.locator('#tab-ranger').press('ArrowRight');
  await expect(page.locator('#force')).toBeVisible();
  await expect(page.locator('#tab-force')).toBeFocused();

  await page.goto('/rbr/');
  await expect(page.locator('#rbr-tracker-status')).toContainText('Tracker');
  await expect(page.locator('.rbr-episode-card')).toHaveCount(3);
  await expect(page.locator('.rbr-quest-cell')).toHaveCount(58);
  await expect(page.locator('.tier-current-marker')).toHaveCount(3);

  // Translated editions render the live tracker and the chart in their own language.
  for (const [path, status, area, chart] of [
    ['/en/rbr/', 'Tracker', 'Forest', '/assets/img/guide/rbr/en/'],
    ['/ja/rbr/', 'Tracker', '森林', '/assets/img/guide/rbr/ja/'],
  ]) {
    await page.goto(path);
    await expect(page.locator('#rbr-tracker-status')).toContainText(status);
    await expect(page.locator('.rbr-area-name').first()).toHaveText(area);
    await expect(page.locator('.rbr-quest-cell')).toHaveCount(58);
    await expect(page.locator('#rbr-tier-chart')).toHaveAttribute('src', new RegExp(`^${chart}`));
    await expect(page.locator('.tier-current-marker')).toHaveCount(3);
  }
  expect(runtimeErrors).toEqual([]);
});

test('character table supports icon tabs, level validation, keyboard navigation, and mobile scrolling', async ({ page }) => {
  const runtimeErrors = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') runtimeErrors.push(message.text());
  });

  await page.goto('/character-growth/');
  await expect(page.locator('#humar tbody tr')).toHaveCount(200);
  await expect(page.getByRole('tab')).toHaveCount(12);

  await page.getByRole('tab', { name: 'RAmarl 军嫂' }).click();
  await page.locator('#levelInput').fill('123');
  await page.locator('.jump-btn').click();
  await expect(page.locator('.table-container table')).toHaveCount(1);
  await expect(page.locator('#ramarl tbody tr')).toHaveCount(200);
  await expect(page.getByRole('tab', { name: 'RAmarl 军嫂' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#ramarl tbody tr').nth(122)).toHaveClass(/highlight/);
  await expect(page.locator('#ramarl tbody tr').nth(122).locator('th')).toHaveText('123');

  await page.getByRole('tab', { name: 'FOmar 爆法' }).click();
  await expect(page.locator('#fomar tbody tr').nth(122)).toHaveClass(/highlight/);
  await page.locator('#levelInput').fill('50');
  await page.locator('#levelInput').press('Enter');
  await expect(page.locator('#fomar')).toBeVisible();
  await expect(page.locator('#fomar tbody tr').nth(49)).toHaveClass(/highlight/);

  for (const invalid of ['0', '201', '1.5', '']) {
    await page.locator('#levelInput').fill(invalid);
    await page.locator('#levelInput').press('Enter');
    await expect(page.locator('#level-feedback')).toHaveText('请输入 1–200 之间的整数等级');
    await expect(page.locator('#fomar tbody tr').nth(49)).toHaveClass(/highlight/);
  }
  await page.getByRole('button', { name: 'Lv. 200', exact: true }).click();
  await expect(page.locator('#fomar tbody tr').last()).toHaveClass(/highlight/);
  await expect(page.locator('#levelInput')).toHaveValue('200');
  await page.getByRole('tab', { name: 'FOmar 爆法' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#tab-fomarl')).toBeFocused();
  await expect(page.locator('#fomarl tbody tr').last()).toHaveClass(/highlight/);
  await page.keyboard.press('Home');
  await expect(page.locator('#tab-humar')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#tab-fonewearl')).toBeFocused();
  for (const tab of await page.getByRole('tab').all()) {
    await tab.click();
    await expect(page.locator('.table-container tbody tr')).toHaveCount(200);
  }
  expect(await page.locator('.class-tab img').evaluateAll(images => images.every(img => img.complete && img.naturalWidth > 0))).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const container = page.locator('.table-container');
  expect(await container.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(runtimeErrors).toEqual([]);
});

test('content-page relative links resolve within their source directory', async ({ page }) => {
  await page.goto('/material-planning/');
  await page.locator('.class-nav a[href="/material-planning/#racast"]').click();
  await expect(page).toHaveURL(/\/material-planning\/#racast$/);
  await expect(page.locator('#racast')).toBeInViewport();

  await page.goto('/equipment-recommendations/');
  for (const id of ['fonewearl', 'humar', 'fonewm']) {
    await page.locator(`.class-nav a[href="/equipment-recommendations/#${id}"]`).click();
    await expect(page).toHaveURL(new RegExp(`/equipment-recommendations/#${id}$`));
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }

  await page.goto('/events/');
  await page.locator('.event-actions a[href="/events/christmas/?year=2026"]').click();
  await expect(page).toHaveURL(/\/events\/christmas\/\?year=2026$/);
  await expect(page.locator('#content')).toContainText('/eventbankpref');
  await page.getByRole('link', { name: '查看往年刷图参考' }).click();
  await expect(page).toHaveURL(/\/events\/christmas\/\?year=2026#xmas-farming-2026$/);
  const farming = page.locator('#xmas-farming-2026');
  await expect(farming.getByRole('row', { name: /CF2 · Christmas Fiasco/ })).toContainText('0.83');
  await expect(farming.getByRole('row', { name: /SS1 · Solstice Snafu/ })).toContainText('0.23');

  await page.goto('/events/');
  await page.locator('a[href="/events/christmas/?year=2025"]').first().click();
  await expect(page).toHaveURL(/\/events\/christmas\/\?year=2025$/);

  await page.goto('/getting-started/');
  await expect(page.getByRole('link', { name: 'HeaderEditor-4.1.1.xpi' }))
    .toHaveAttribute('href', '/assets/plugin/HeaderEditor-4.1.1.xpi');
});

test('Combo Calculator remains usable at a mobile viewport', async ({ page }) => {
  const runtimeErrors = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') runtimeErrors.push(message.text());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/combo-calculator/');

  await expect(page.getByRole('heading', { name: '连击伤害计算器（多人模式）' })).toBeVisible();
  await expect(page.locator('#class-select')).toBeVisible();
  await expect(page.locator('#classMinAtpInput')).toHaveValue('1634');
  await expect(page.locator('#classMaxAtpInput')).toHaveValue('1639');
  await expect.poll(() => page.locator('#classMinAtpInput').evaluate(
    (input) => input.getBoundingClientRect().width,
  )).toBeGreaterThanOrEqual(100);
  await page.locator('#machine-btn').click();
  await expect.poll(() => page.locator('#combo-calc-table tbody tr').count()).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  )).toBe(true);
  expect(runtimeErrors).toEqual([]);
});

test('anniversary feature cards keep bilingual item names visible', async ({ page }) => {
  await page.setViewportSize({ width: 457, height: 800 });
  await page.goto('/events/anniversary/?year=2025');

  const card = page.locator('.anniv-2025 .feature-card').filter({ hasText: 'Sonic Doll' });
  await expect(card).toContainText(
    '白金牌 奖池移除圣剑「拉维斯·迦农」 (Lavis Cannon)，新增索尼克玩偶 (Sonic Doll)。',
  );
  await expect.poll(() => card.locator('p').evaluate((paragraph) => {
    const paragraphRect = paragraph.getBoundingClientRect();
    const parts = paragraph.querySelectorAll('.item-zh, .item-en');
    return getComputedStyle(paragraph).textAlign === 'left'
      && [...parts].every((part) => (
        part.getBoundingClientRect().right <= paragraphRect.right + 0.5
      ));
  })).toBe(true);
});

test('anniversary archive returns to the event overview', async ({ page }) => {
  await page.goto('/events/anniversary/?year=2026');
  await page.getByRole('link', { name: '返回活动页' }).click();

  await expect(page).toHaveURL(/\/events\/$/);
  await expect(page.getByRole('heading', { name: '周年活动', exact: true })).toBeVisible();
});

test('anniversary visual system has no WCAG A/AA accessibility violations', async ({ page }) => {
  await page.goto('/events/anniversary/?year=2026');
  await expect(page.locator('#anniv-2026-shop')).toBeVisible();
  const results = await new AxeBuilder({ page })
    .include('.event-masthead')
    .include('#content')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(results.violations.map(({ id, impact, nodes }) => ({
    id,
    impact,
    targets: nodes.map(({ target }) => target.join(' ')),
  }))).toEqual([]);
});

test('anniversary archive uses a full-page timeline workspace', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/events/anniversary/?year=2026');
  const workspace = page.locator('.anniversary-workspace');
  const rail = page.locator('.anniversary-year-rail');
  await expect(workspace).toBeVisible();
  await expect(rail).toBeVisible();
  await expect(rail.locator('#yearNav event-year-nav > *')).toHaveCount(11);
  await expect.poll(() => workspace.evaluate((element) => getComputedStyle(element).display)).toBe('block');
  await expect.poll(() => page.locator('.anniversary-year-rail-layer').evaluate(
    (element) => getComputedStyle(element).position,
  )).toBe('sticky');
  await expect.poll(() => rail.evaluate((element) => getComputedStyle(element).position)).toBe('absolute');
  const railToggle = page.locator('[data-year-rail-toggle]');
  await expect(railToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(railToggle).toHaveAttribute('aria-label', '展开年份导航');
  await expect(railToggle.locator('.year-rail-toggle-label')).toHaveText('年份');
  await expect(railToggle.locator('.year-rail-toggle-icon')).toHaveText('‹');
  const toggleParts = await railToggle.locator('span').evaluateAll((parts) => parts.map((part) => {
    const rect = part.getBoundingClientRect();
    return { left: rect.left, right: rect.right, centerY: rect.top + rect.height / 2 };
  }));
  expect(Math.abs(toggleParts[0].centerY - toggleParts[1].centerY)).toBeLessThan(1);
  expect(toggleParts[0].right).toBeLessThanOrEqual(toggleParts[1].left);
  await expect(page.locator('.anniversary-page-shell')).toHaveClass(/is-year-rail-collapsed/);
  await expect(rail.locator('#yearNav')).toBeHidden();
  const contentBefore = await page.locator('#content').boundingBox();
  await railToggle.click();
  await expect(railToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(railToggle).toHaveAttribute('aria-label', '收起年份导航');
  await expect(rail.locator('#yearNav')).toBeVisible();
  expect(await page.locator('#content').boundingBox()).toEqual(contentBefore);
  await page.locator('[data-year-rail-dismiss]').click({ position: { x: 500, y: 500 } });
  await expect(railToggle).toHaveAttribute('aria-expanded', 'false');

  await railToggle.click();
  await page.keyboard.press('Escape');
  await expect(railToggle).toHaveAttribute('aria-expanded', 'false');

  await expect.poll(() => page.locator('.anniv-2026 .section-nav').evaluate(
    (element) => getComputedStyle(element).position,
  )).toBe('sticky');
  expect((await page.locator('.event-masthead').boundingBox())?.height).toBeLessThan(120);
  await expect(page.locator('.event-masthead')).toContainText('周年活动档案');
  const anniversaryUpdated = page.locator('#anniv-2026-milestones page-update-stamp');
  await expect(anniversaryUpdated).toBeVisible();
  await expect(anniversaryUpdated).toContainText('最后更新');
  await expect(anniversaryUpdated.locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}\+08:00$/);
  await expect(anniversaryUpdated.locator('time')).toContainText(/\d{1,2} 月 \d{1,2} 日 \d{2}:\d{2}（UTC\+8）$/);
  await expect.poll(() => page.locator('.anniv-2026 .feature-card').first().evaluate((element) => {
    const style = getComputedStyle(element, '::before');
    return [style.content, style.counterIncrement];
  })).toEqual(['counter(anniversary-change, decimal-leading-zero)', 'anniversary-change 1']);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(anniversaryUpdated).toBeVisible();
  expect(await anniversaryUpdated.evaluate((element) => ({
    scale: Number(getComputedStyle(element).getPropertyValue('--update-stamp-scale')),
    tilt: getComputedStyle(element).getPropertyValue('--update-stamp-tilt').trim(),
  }))).toEqual({ scale: 0.78, tilt: '-6deg' });
  const [mobileMilestoneTitleBox, mobileMilestoneUpdateBox] = await Promise.all([
    page.locator('#anniv-2026-milestones .milestone-heading-title h3').boundingBox(),
    anniversaryUpdated.boundingBox(),
  ]);
  expect(Math.abs(
    mobileMilestoneTitleBox.y + mobileMilestoneTitleBox.height / 2
      - (mobileMilestoneUpdateBox.y + mobileMilestoneUpdateBox.height / 2),
  )).toBeLessThan(10);
  expect(await anniversaryUpdated.locator('time').evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getClientRects().length;
  })).toBe(1);
  await expect(page.locator('#anniv-2026-milestones .section-heading > p')).toHaveCSS('text-align', 'left');
  await expect.poll(() => workspace.evaluate((element) => getComputedStyle(element).display)).toBe('block');
  await expect.poll(() => railToggle.evaluate((element) => getComputedStyle(element).position)).toBe('fixed');
  await railToggle.click();
  await expect.poll(() => rail.locator('#yearNav').evaluate(
    (element) => getComputedStyle(element).display,
  )).toBe('grid');
  await expect.poll(() => page.locator('.anniv-2026 .hero-stats').evaluate(
    (element) => getComputedStyle(element).gridTemplateColumns.split(' ').length,
  )).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('anniversary archive defaults to the announced 2026 event and keeps 2025 available', async ({ page }) => {
  await page.goto('/events/anniversary/');

  await expect(page.locator('#project_year')).toHaveText('2026');
  await expect(page.locator('#yearNav .year-current')).toHaveText('2026');
  await expect(page.locator('#yearNav a')).toHaveCount(10);
  await expect(page.locator('#anniv-2026-quests')).toContainText('任务阵容暂未更换');
  await expect(page.locator('#anniv-2026-quests')).toContainText('Maximum Attack E: Forest');
  await expect(page.locator('#anniv-2026-quests')).toContainText('Maximum Attack E: Tower');
  await expect(page.locator('#anniv-2026-quests')).toContainText('August Atrocity #1、August Atrocity #2');
  const questGuide = page.locator('#anniv-2026-quest-guide');
  await expect(questGuide).toContainText('11 项 MAE 周回选择');
  await expect(questGuide.locator('[data-quest-guide-year="2026"] tbody tr')).toHaveCount(11);
  await expect(questGuide.locator('.section-id-icon')).toHaveCount(27);
  await expect(questGuide.locator('.section-id-icon[alt="Skyly"]')).toHaveCount(5);
  await expect(questGuide).toContainText('综合首选 · Desert');
  await expect(questGuide).toContainText('定点首选 · 中央管理区 (CCA)');
  await expect(questGuide).toContainText('配队原则');
  await expect(page.locator('a[href="https://note.com/fine_yarrow878/n/n84a2c42c24f5"]')).toHaveText('みどり · MAE 社区攻略参考');
  await expect(page.locator('#anniv-2026-changes')).toContainText('/badgenotify');
  await expect(page.locator('#anniv-2026-milestones')).toContainText('11 项 MAE 最低值');
  await expect(page.locator('#anniv-2026-milestones')).toContainText(/服务器点数为 [\d,]+/);
  await expect(page.locator('#anniv-2026-milestones')).toContainText('Meseta 掉落量 +25%（已解锁）');
  await expect(page.locator('#anniv-2026-milestones')).toContainText('光子微晶 PD (Photon Drop) 掉落率 +10%（已解锁）');
  const milestoneText = await page.locator('#anniv-2026-milestones .section-heading p').innerText();
  const serverPoints = Number.parseInt(milestoneText.match(/服务器点数为 ([\d,]+)/)[1].replaceAll(',', ''), 10);
  const questPointRows = await page.locator('#anniv-2026-milestones .shop-table').nth(1).locator('tbody tr').evaluateAll(
    (rows) => rows.map((row) => ({
      name: row.cells[0].textContent.trim(),
      points: Number.parseInt(row.cells[1].textContent.replaceAll(',', ''), 10),
    })),
  );
  expect(questPointRows.map(({ name }) => name)).toEqual([
    'Forest', 'Cave', 'Mine', 'Ruins', 'Temple', 'Spaceship',
    'CCA', 'Seabed', 'Tower', 'Crater', 'Desert',
  ]);
  expect(questPointRows.every(({ points }) => Number.isInteger(points))).toBe(true);
  expect(serverPoints).toBe(Math.min(...questPointRows.map(({ points }) => points)));
  await expect(page.locator('#anniv-2026-milestones')).toContainText('August Atrocity #1、#2 始终为 +25%');
  await expect(page.locator('a[href="https://ephinea.pioneer2.net/11th-anniv-event/"]')).toHaveText('2026 官方实时里程碑');
  await expect(page.locator('#anniv-2026-shop')).toContainText('Heart of Flight Fan');
  await expect(page.locator('#anniv-2026-shop')).toContainText('Blue Powder Coating');
  await expect(page.locator('#anniv-2026-shop')).toContainText('光子水晶 PC (Photon Crystal)');
  await expect(page.locator('#anniv-2026-shop .special-card').filter({ hasText: '拉古奥盗贼' }).locator('strong'))
    .toHaveText('拉古奥盗贼 · 铜牌 随机奖池');
  const thiefPool = page.locator('#anniv-2026-shop .special-card').filter({ hasText: '拉古奥盗贼' });
  await expect(thiefPool.locator('.prize-list').first().locator('li').nth(0))
    .toHaveText('小HP回复液 (Monomate)');
  await expect(thiefPool.locator('.prize-list').first().locator('li').nth(1))
    .toHaveText('小TP回复液 (Monofluid)');
  await expect.poll(() => thiefPool.locator('.item-en').evaluateAll(
    (names) => names.length > 10 && names.every((name) => name.textContent?.startsWith(' ')),
  )).toBe(true);
  await expect.poll(() => thiefPool.locator('p').evaluateAll(
    (paragraphs) => paragraphs.every((paragraph) => getComputedStyle(paragraph).textAlign === 'left'),
  )).toBe(true);
  await expect(thiefPool.locator('.prize-list li')).toHaveCount(24);
  await expect.poll(() => page.locator('#anniv-2026-shop .prize-list li').evaluateAll(
    (items) => items.every((item) => !/[、，,]\s*$/.test(item.textContent?.trim() ?? '')),
  )).toBe(true);
  await expect(page.locator('#anniv-2026-shop .special-card').filter({ hasText: '拉古奥猎人' }).locator('.prize-list li'))
    .toHaveCount(14);
  await expect(page.locator('#anniv-2026-shop .special-card').filter({ hasText: '向导' }).locator('.prize-list li'))
    .toHaveCount(6);

  await page.locator('[data-year-rail-toggle]').click();
  await page.locator('#yearNav a', { hasText: '2025' }).click();
  await expect(page.locator('#project_year')).toHaveText('2025');
  await expect(page.locator('.anniv-2025 .feature-card').filter({ hasText: 'Sonic Doll' })).toBeVisible();
  await expect(page.locator('#anniv-prizes .special-card').filter({ hasText: '拉古奥盗贼' }).locator('.prize-list li'))
    .toHaveCount(11);
});

test('PSOStats quest data belongs to its archived anniversary year', async ({ page }) => {
  const archives = [
    { year: 2021, total: '9,798', highlight: '3:25.204', taRows: 10, leader: 'No Hit', taTime: '44:48' },
    { year: 2022, total: '18,149', highlight: '3,968', taRows: 20, leader: 'No Hit', taTime: '41:36' },
    { year: 2023, total: '15,605', highlight: '2:43.107', taRows: 20, leader: 'mewkey', taTime: '38:03' },
    { year: 2025, total: '13,319', highlight: '2:33.019', taRows: 20, leader: 'slw', taTime: '34:35' },
  ];

  for (const { year, total, highlight, taRows, leader, taTime } of archives) {
    await page.goto(`/events/anniversary/?year=${year}`);
    const questStats = page.locator(`[data-quest-stats-year="${year}"]`);
    await expect(questStats.locator('tbody tr')).toHaveCount(11);
    await expect(page.locator('#content')).toContainText(total);
    await expect(questStats).toContainText(highlight);
    const taRanking = page.locator(`[data-ta-ranking-year="${year}"]`);
    await expect(taRanking.locator('tbody tr')).toHaveCount(taRows);
    await expect(taRanking.locator('tbody tr').first()).toContainText(leader);
    await expect(taRanking.locator('tbody tr').first()).toContainText(taTime);
    await expect(page.locator(`a[href="https://psostats.com/anniv${year}"]`)).toBeVisible();
  }

  await page.goto('/events/anniversary/?year=2023');
  await expect(page.locator('[data-ta-ranking-year="2023"] tbody tr').filter({ hasText: '43:17' })).toHaveCount(2);
  await page.goto('/events/anniversary/?year=2025');
  await expect(page.locator('[data-ta-ranking-year="2025"] tbody tr').filter({ hasText: '40:55' })).toHaveCount(2);

  for (const year of [2024, 2026]) {
    await page.goto(`/events/anniversary/?year=${year}`);
    await expect(page.locator('[data-quest-stats-year]')).toHaveCount(0);
    await expect(page.locator('[data-ta-ranking-year]')).toHaveCount(0);
    await expect(page.locator(`a[href="https://psostats.com/anniv${year}"]`)).toHaveCount(0);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/events/anniversary/?year=2025');
  const statsWrap = page.locator('[data-quest-stats-year="2025"]').locator('xpath=..');
  const rankingWrap = page.locator('[data-ta-ranking-year="2025"]').locator('xpath=..');
  expect(await statsWrap.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  expect(await rankingWrap.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('2026 anniversary navigation contains only primary guide sections', async ({ page }) => {
  await page.goto('/events/anniversary/?year=2026');
  const nav = page.locator('.anniv-2026 .section-nav');
  await expect(nav.locator('a')).toHaveCount(6);
  expect(await nav.locator('a').allTextContents()).toEqual([
    '年度变化',
    '活动任务',
    '周回攻略',
    '徽章规则',
    'Buff 与里程碑',
    '完整商店',
  ]);
  await expect(nav.locator('a[href$="#anniv-2026-future"]')).toHaveCount(0);
  await expect(nav.locator('a[href$="#anniv-2026-sources"]')).toHaveCount(0);

  for (const link of await nav.locator('a').all()) {
    const href = await link.getAttribute('href');
    const hash = new URL(href, 'http://localhost').hash;
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/events/anniversary/\\?year=2026${hash}$`));
    await expect(page.locator(hash)).toBeVisible();
  }
});

for (const language of ['', '/en', '/ja']) {
  for (const [event, year] of [['anniversary', 2025], ['christmas', 2024], ['easter', 2024], ['halloween', 2024], ['valentines', 2024]]) {
    test(`${language || '/zh'} ${event} archive never exposes the default year while loading`, async ({ page }) => {
      let release;
      const pending = new Promise((resolve) => { release = resolve; });
      let requested;
      const requestStarted = new Promise((resolve) => { requested = resolve; });
      await page.route(`**${language}/event/${event}/${year}.html`, async (route) => {
        requested();
        await pending;
        await route.continue();
      });
      try {
        await page.goto(`${language}/events/${event}/?year=${year}`);
        await requestStarted;
        await expect(page.locator('#project_year, #eventYear')).toHaveText(String(year));
        // Hold the response open so waiting cannot conceal stale default-year content.
        expect(await page.locator('#content, #yearContent').innerText()).toBe('');
        expect(await page.locator('#content a, #content h2, #content h3, #yearContent a, #yearContent h2, #yearContent h3').count()).toBe(0);
      } finally {
        release();
      }
      await expect(page.locator('#content h2, #yearContent h2').first()).toBeVisible();
      if (event === 'anniversary') {
        await expect(page.locator('#anniv-changes')).toBeVisible();
        await expect(page.locator('#anniv-2026-changes')).toHaveCount(0);
      } else {
        await expect(page.locator('#content h2, #yearContent h2').first()).toContainText('2024');
      }
    });
  }
}

test('event default editions stay hidden before JavaScript starts', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    for (const language of ['', '/en', '/ja']) {
      for (const event of ['anniversary', 'christmas', 'easter', 'halloween', 'valentines']) {
        await page.goto(`http://127.0.0.1:4173${language}/events/${event}/?year=2024`);
        const edition = page.locator('[data-event-default]');
        await expect(edition).toHaveCount(1);
        await expect(edition).toBeHidden();
        expect(await edition.locator('h2, h3').count()).toBeGreaterThan(0);
        expect(await page.locator('#content, #yearContent').innerText()).toBe('');
      }
    }
  } finally {
    await context.close();
  }
});

test('event defaults and invalid years activate the embedded edition without fetching an archive', async ({ page }) => {
  const requests = [];
  await page.route(/\/event\/[a-z]+\/\d{4}\.html$/, async (route) => {
    requests.push(route.request().url());
    await route.abort();
  });
  for (const event of ['anniversary', 'christmas', 'easter', 'halloween', 'valentines']) {
    for (const query of ['', '?year=invalid', '?year=1900']) {
      await page.goto(`/en/events/${event}/${query}`);
      const masthead = page.locator('[data-event]');
      const year = await masthead.getAttribute('data-default-year');
      await expect(page.locator('#content h2, #yearContent h2').first()).toBeVisible();
      await expect(page.locator('#project_year, #eventYear')).toHaveText(year);
      await expect(page.locator('#yearNav [aria-current="page"]')).toHaveText(year);
    }
  }
  expect(requests).toEqual([]);
});

for (const [event, year] of [['anniversary', 2025], ['christmas', 2024], ['easter', 2024]]) {
  test(`${event} failed archive load leaves only the selected year's error`, async ({ page }) => {
    await page.route(`**/en/event/${event}/${year}.html`, (route) => route.fulfill({ status: 503, body: '' }));
    await page.goto(`/en/events/${event}/?year=${year}`);
    const content = page.locator('#content, #yearContent');
    await expect(content).toHaveText(`Could not load the ${year} ${event} event archive.`);
    await expect(content.locator('a, h2, h3, template')).toHaveCount(0);
  });
}

test('2025 anniversary section navigation stays on the selected archive year', async ({ page }) => {
  await page.goto('/events/anniversary/?year=2025');
  const nav = page.locator('.anniv-2025 .section-nav');
  await expect(nav.locator('a')).toHaveCount(6);

  for (const link of await nav.locator('a').all()) {
    const href = await link.getAttribute('href');
    const hash = new URL(href, 'http://localhost').hash;
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/events/anniversary/\\?year=2025${hash}$`));
    await expect(page.locator(hash)).toBeVisible();
  }
});

test('anniversary years expose complete localized milestone contracts', async ({ page }) => {
  const expected = [
    { year: 2026, total: /服务器点数为 [\d,]+/, rows: 16, first: ['1,000', '稀有物品掉落率 +10%'], last: ['20,000', '命中 武器出现率 +1%'] },
    { year: 2025, total: '25,417', rows: 11, first: ['2,500', '经验值 +50%'], last: ['20,000', '命中 属性出现概率 +1%'] },
    { year: 2024, total: '11,316', rows: 22, first: ['150', '稀有物品掉落率 +10%'], last: ['12,000 / 14,000 / 16,000 / 18,000 / 20,000', '官方最终存档仍显示“???”'] },
    { year: 2023, total: '18,149,237', rows: 26, first: ['25 万', '周年徽章掉落率 +25%'], last: ['1,500 万', '命中 属性出现概率 +1%'] },
    { year: 2022, total: '13,578,324', rows: 24, first: ['25 万', '任意掉落率 +5%'], last: ['1,500 万', '官方最终存档仍显示“???”'] },
    { year: 2021, total: '11,050,327', rows: 19, first: ['5 万', 'Festivity on the Beach'], last: ['600 万后', '每 10 万击杀使徽章率 +1%'] },
    { year: 2020, total: '8,777,030', rows: 19, first: ['5 万', 'Festivity on the Beach'], last: ['600 万后', '每 10 万击杀使徽章率 +1%'] },
    { year: 2019, total: '4,352,016', rows: 18, first: ['5 万', 'Beach Laughter'], last: ['750 万', '官方页面保留为“???”'] },
    { year: 2018, total: '2,482,339', rows: 17, first: ['5 万', 'Festivity on the Beach'], last: ['500 万', '官方页面保留为“???”'] },
    { year: 2017, total: '6,092,971', rows: 18, first: ['5 万', 'Festivity on the Beach'], last: ['500 万后', '每 20,000 击杀使徽章率 +1%'] },
    { year: 2016, total: '最终突破 450 万', rows: 20, first: ['5 万', 'Resting at the Beach'], last: ['600 万', 'Photon Sphere'] },
  ];
  for (const { year, total, rows, first, last } of expected) {
    await page.goto(`/events/anniversary/?year=${year}`);
    await expect(page.locator(`#anniv-${year}-milestones`)).toBeVisible();
    await expect(page.locator('#content')).toContainText(total);
    const milestoneRows = page.locator(`.milestone-table[data-milestone-year="${year}"] tbody tr`);
    await expect(milestoneRows).toHaveCount(rows);
    await expect(milestoneRows.first().locator('td').nth(0)).toHaveText(first[0]);
    await expect(milestoneRows.first().locator('td').nth(1)).toContainText(first[1]);
    await expect(milestoneRows.last().locator('td').nth(0)).toHaveText(last[0]);
    await expect(milestoneRows.last().locator('td').nth(1)).toContainText(last[1]);
  }
});

test('historical anniversary years share the modern archive presentation', async ({ page }) => {
  for (const year of [2016, 2020, 2024]) {
    await page.goto(`/events/anniversary/?year=${year}`);
    const content = page.locator('#content');
    await expect(content).toHaveClass(/anniv-legacy/);
    await expect(content.locator('.year-hero')).toBeVisible();
    await expect(content.locator('.archive-section').first()).toBeVisible();
    await expect(content).toHaveAttribute('data-anniversary-year', String(year));
    await expect.poll(() => content.locator('.archive-section').first().evaluate((section) => {
      const style = getComputedStyle(section);
      const accent = getComputedStyle(section, '::before');
      return style.display !== 'none'
        && Number.parseFloat(style.borderTopLeftRadius) <= 6
        && Number.parseFloat(style.borderTopRightRadius) >= 20
        && Number.parseFloat(accent.width) === 4;
    })).toBe(true);
    await expect.poll(() => content.locator('.year-hero').evaluate(
      (hero) => getComputedStyle(hero, '::after').content.replaceAll('"', ''),
    )).toBe(String(year));
    const sectionBackgrounds = await content.locator('.archive-section').evaluateAll(
      (sections) => sections.slice(0, 3).map((section) => getComputedStyle(section).backgroundImage),
    );
    expect(new Set(sectionBackgrounds).size).toBeGreaterThan(1);
  }
});

for (const fontSize of [16, 15.5, 16.5]) {
  test(`event overview milestone link scrolls to its anchor at ${fontSize}px root font size`, async ({ page }) => {
    await page.addInitScript((size) => {
      document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${size}px`; }, {once:true});
    }, fontSize);
    await page.goto('/events/');
    await page.locator('a[href="/events/anniversary/?year=2017#anniv-2017-milestones"]').click();

    await expect(page).toHaveURL(/\/events\/anniversary\/\?year=2017#anniv-2017-milestones$/);
    const anchor = page.locator('#anniv-2017-milestones');
    await expect(anchor).toBeVisible();
    // Scroll offsets are rounded to CSS pixels while layout coordinates retain fractions.
    await expect.poll(() => anchor.evaluate(element => element.getBoundingClientRect().top)).toBeGreaterThanOrEqual(-1);
    await expect.poll(() => anchor.evaluate(element => element.getBoundingClientRect().bottom - window.innerHeight)).toBeLessThanOrEqual(1);
  });
}

test('banner item lists pair the page language with the in-game English name', async ({ page }) => {
  await page.goto('/rare-drop-banners/');

  const names = page.locator('.item-list .item-bilingual');
  await expect.poll(() => names.count()).toBeGreaterThan(80);
  await expect(page.locator('.weapon-table').filter({ hasText: 'Lavis Cannon' })).toContainText(
    '圣剑「拉维斯·迦农」(Lavis Cannon)',
  );
  await expect(page.locator('#other-items + .table-scroll')).toContainText(
    '红色手镯(Red Ring)',
  );
  await expect(page.locator('#other-items + .table-scroll')).toContainText(
    '天使竖琴之心(Heart of Angel Harp)',
  );
  await expect(page.getByText('天使竖琴涂之心', { exact: true })).toHaveCount(0);
  await expect.poll(() => names.first().evaluate((name) => (
    [...name.children].map((part) => part.className)
  ))).toEqual(['item-local', 'item-en']);

  await page.goto('/ja/rare-drop-banners/');
  await expect(page.locator('.weapon-table').filter({ hasText: 'Lavis Cannon' })).toContainText('ラヴィス＝カノン(Lavis Cannon)');
  await page.goto('/en/rare-drop-banners/');
  await expect(page.locator('.item-list .item-bilingual')).toHaveCount(0);
  await expect(page.locator('.weapon-table').first()).toContainText('Lavis Cannon');
});

test('banner weapon Hit groups match the Ephinea Wiki table spans', async ({ page }) => {
  await page.goto('/rare-drop-banners/');

  const groups = await page.locator('.weapon-table').evaluateAll((tables) => tables.map((table) => (
    Object.fromEntries([...table.tBodies[0].rows].map((row) => [
      row.cells[0].textContent.trim(),
      row.cells[1].textContent.replace(/\s+/g, ' ').trim(),
    ]))
  )));

  expect(groups[0]['50']).toContain('Demolition Comet');
  expect(groups[0]['50']).toContain("Tyrell's Parasol");
  expect(groups[0]['90']).toBe('任意稀有武器');
  expect(groups[1]['0']).toContain('NUG2000-Bazooka');
  expect(groups[1]['50']).toContain('Yasminkov 7000V');
  expect(groups[1]['90']).toBe('任意稀有武器');
  expect(groups[2]['0']).toContain('Psycho Wand');
  expect(groups[2]['50']).toContain('Guardianna');
  expect(groups[2]['90']).toBe('任意稀有武器');
});

test('Angular content behaviors preserve lookup and Section ID interactions', async ({ page }) => {
  await page.goto('/item-names/');
  const lookupRows = page.locator('#lookup tr');
  await expect.poll(() => lookupRows.count()).toBeGreaterThan(500);
  await page.locator('#search-input').fill('V502');
  await expect(page.locator('#result-count')).toContainText(/找到 \d+ \/ \d+ 项/);
  await expect(page.locator('#lookup tr:visible')).toHaveCount(1);
  await expect(page.locator('#lookup tr:visible').first()).toContainText('V502');
  await page.locator('#search-input').fill('5TH ANNIV. BLADE');
  // The Chinese edition lists Chinese, Japanese, then English.
  await expect(page.locator('#lookup tr:visible').first().locator('td').nth(0)).toHaveText('PSO5周年纪念·感恩刀');
  await page.locator('#search-input').fill('ＰＳＯ５周年');
  await expect(page.locator('#lookup tr:visible')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /半角|全角/ })).toHaveCount(0);

  await page.goto('/section-id/');
  await page.setViewportSize({ width: 1512, height: 900 });
  const nameBox = await page.locator('#name').boundingBox();
  const blueBurstBox = await page.locator('#BB').boundingBox();
  expect(nameBox).not.toBeNull();
  expect(blueBurstBox).not.toBeNull();
  expect(nameBox.width).toBeGreaterThan(200);
  expect(blueBurstBox.width).toBeGreaterThanOrEqual(479);
  await page.locator('#name').fill('Haven');
  await expect(page.locator('#tf1')).toHaveText('Bluefull');
  await expect(page.locator('#img1')).not.toHaveAttribute('src', /Impossible/);
  await page.getByRole('button', { name: 'DC/PC/GC/XB' }).click();
  await expect(page.locator('#Legacy')).toBeVisible();
  await expect(page.locator('#BB')).toBeHidden();
});

test('Angular multilingual data tables switch language without legacy globals', async ({ page }) => {
  await page.goto('/quests/black-paper-deal/');
  await expect.poll(() => page.locator('.bdp-row').count()).toBeGreaterThan(0);
  const db3069 = page.locator('.bdp-row-2 td').nth(1);
  await expect(db3069).toContainText('DB 之剑「3069·Chris」');
  const nugBazooka = page.locator('[data-item-zh="NUG2000 火箭筒"]').first();
  await expect(nugBazooka).toHaveText('NUG2000 火箭筒');
  await page.getByRole('button', { name: 'EN (English)', exact: true }).click();
  await expect(nugBazooka).toHaveText('NUG2000-Bazooka');
  await expect(db3069).toContainText("DB's Saber (3069 Chris)");
  await expect(page.getByRole('group', { name: '中文道具译名字符宽度' })).toHaveCount(0);
  await expect(page.locator('#pageTitle')).toHaveText("Black Paper's Deal Drop Charts");
  await expect(page.locator('.bdp-head')).toContainText('Ultimate');
  await expect.poll(() => page.evaluate(() => ({
    jquery: typeof window.jQuery,
    bootstrap: typeof window.bootstrap,
    vue: typeof window.Vue,
  }))).toEqual({ jquery: 'undefined', bootstrap: 'undefined', vue: 'undefined' });

  await page.goto('/quests/corens-prizes/');
  await expect(page.locator('#pageTitle')).toHaveText("Coren's Prize List");
  await expect(page.locator('.day-head').first()).toContainText('Monday');
  await page.getByRole('button', { name: '日本語', exact: true }).click();
  await expect(page.locator('.day-head').first()).toContainText('月曜日');
});

test('canonical item pages preserve authoritative Unitxt mixed-width names', async ({ page }) => {
  await page.goto('/mechanics/special-reduction/');
  const justice = page.locator('[data-item-zh="H&S25 正义制裁"]');
  await expect(justice).toHaveText('H&S25 正义制裁');
  await expect(page.locator('[data-item-zh="突刺匕首"]')).toHaveText('突刺匕首');
  await expect(page.locator('[data-item-zh="强袭霰弹枪"]')).toHaveText('强袭霰弹枪');
  await expect(page.getByText('暗杀者的投刃', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /半角|全角/ })).toHaveCount(0);

  await page.goto('/enemy-weapons/hit/');
  await expect(page.locator('[data-item-zh="森隐雷藏拳套 0型"]')).toHaveText('森隐雷藏拳套 0型');

  await page.goto('/techniques/equipment-boosts/');
  await expect(page.getByRole('heading', { name: '装备魔法增幅', exact: true }).first()).toBeVisible();
  await expect(page.locator('[data-item-zh="冰杖「达贡」"]')).toHaveText('冰杖「达贡」');
  const caduceusRow = page.locator('tr', { has: page.locator('[data-item-en="Caduceus"]') });
  const tyrellRow = page.locator('tr', { has: page.locator('[data-item-en="Tyrell\'s Parasol"]') });
  await expect(caduceusRow.locator('td').nth(1)).toHaveText('Grants');
  await expect(caduceusRow.locator('td').nth(2)).toHaveText('伤害 +20%');
  await expect(tyrellRow.locator('td').first()).toContainText('总督恩赐阳伞');
  await expect(tyrellRow.locator('td').nth(1)).toHaveText('Shifta / Deband / Resta');
  await expect(tyrellRow.locator('td').nth(2)).toHaveText('范围 +100%');
  await expect(page.locator('[data-item-en="Ignition Cloak"]')).toBeVisible();
  await expect(page.locator('[data-item-en="FOIE MERGE"]')).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(58);
  await expect(page.getByText('IZMAELA', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Two Kamui', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Evil Curst', { exact: true })).toHaveCount(0);
  await expect(page.locator('[data-item-zh="冰杖「达贡」"]')).toHaveText('冰杖「达贡」');
});

test('Angular price guide filters categories and bilingual item names', async ({ page }) => {
  await page.goto('/prices/');
  const sections = page.locator('#price-content .price-section');
  await expect.poll(() => sections.count()).toBeGreaterThan(20);
  await expect(page.locator('.price-notice')).toContainText('PD（Photon Drop / 光子微晶）');
  await expect(page.locator('#price-content')).toContainText('所需光子微晶（PD）');
  await expect(page.locator('#price-content')).toContainText('特殊攻击等级');
  await expect(page.locator('#price-content')).toContainText('可添加的特殊攻击');
  await expect(page.locator('#price-content')).toContainText('魔法光盘');
  await expect(page.getByRole('button', { name: '魔法光盘', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '魔法光盘 - 职业套装价格', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '魔法光盘 - 单张价格', exact: true })).toHaveCount(2);
  await page.locator('#price-search').fill('Lavis Cannon');
  await expect(page.locator('#match-count')).toContainText(/找到 [1-9]\d* \/ \d+ 项/);
  await expect(page.locator('#price-content')).toContainText('圣剑「拉维斯·迦农」');
  await page.locator('#price-search').fill('Frozen Shooter');
  await expect(page.locator('#price-content')).toContainText('极冻枪');
  await page.locator('#price-search').fill('5th Anniv. Blade');
  await expect(page.locator('#price-content')).toContainText('PSO5周年纪念·感恩刀');
  await page.locator('#price-search').fill('ＰＳＯ５周年');
  await expect(page.locator('#price-content')).toContainText('PSO5周年纪念·感恩刀');
  await expect(page.getByRole('button', { name: /半角|全角/ })).toHaveCount(0);
  await page.locator('#price-search').fill('not-a-real-pso-item');
  await expect(page.locator('.empty-result')).toBeVisible();
  await page.locator('#price-search').fill('');
  await page.getByRole('button', { name: '玛古', exact: true }).click();
  await expect(page.locator('#price-content .price-section')).toHaveCount(2);
});

test('Angular price guide aligns all three editions without losing columns or prices', async ({ page }) => {
  const source = {};
  vm.runInNewContext(readFileSync('assets/js/price_guide_data.js', 'utf8'), source);
  for (const language of ['zh', 'en', 'ja']) {
    await page.goto(`${language === 'zh' ? '' : `/${language}`}/prices/`);
    const tables = await page.locator('.price-table').evaluateAll(tables => tables.map(table => ({
      headers: [...table.querySelectorAll('th')].map(cell => cell.textContent),
      rows: [...table.querySelectorAll('tbody tr:not(.price-note-row)')].map(row => [...row.querySelectorAll('td')].map(cell => cell.textContent)),
    })));
    expect(tables).toHaveLength(source.PRICE_DATA.length);
    for (const [index, section] of source.PRICE_DATA.entries()) {
      const cells = section.data.flatMap((row, rowIndex) => section.headers.flatMap((header, columnIndex) => {
        const value = row[header];
        return value == null || !/[a-z]/i.test(value) || value === 'N/A'
          ? [{ rowIndex, columnIndex, value: value ?? '-' }]
          : [];
      }));
      expect({
        headerCount: tables[index].headers.length,
        rowLengths: tables[index].rows.map(row => row.length),
        values: cells.map(({ rowIndex, columnIndex }) => tables[index].rows[rowIndex]?.[columnIndex]?.trim()),
      }).toEqual({
        headerCount: section.headers.length,
        rowLengths: section.data.map(() => section.headers.length),
        values: cells.map(({ value }) => value),
      });
    }
    const frames = tables[source.PRICE_DATA.findIndex(s => s.section === 'Frames')];
    expect(frames.rows.map(row => row[0].trim())).toEqual(language === 'zh'
      ? ['普通铠甲（Frame）', '普通铠甲（Armor）']
      : language === 'ja' ? ['コモンフレーム', 'コモンアーマー'] : ['Common frames', 'Common armors']);
    const es = tables[source.PRICE_DATA.findIndex(s => s.headers.includes('Episode 1 Weapons'))];
    expect([es.rows[0][1].trim(), es.rows[0][3].trim()]).toEqual(['35', '25']);
    const paints = tables[source.PRICE_DATA.findIndex(s => s.headers.includes('Old Paints'))];
    expect([paints.rows[0][1].trim(), paints.rows[0][3].trim()]).toEqual(['2-3', '5']);
  }
});

test('Angular price guide localizes complete identities, categories and compound cells', async ({ page }) => {
  await page.goto('/prices/');
  const content = page.locator('#price-content');
  await expect(content).not.toContainText('Level 15');
  await expect(content).toContainText('等级 15');
  await expect(content).toContainText('200 级满属性配点');
  await expect(content).toContainText('每 1000 次击杀 1 PD');
  await expect(content).toContainText('火球术、冻气术、闪电术');
  const combination = page.locator('.price-section').filter({ has: page.getByRole('heading', { name: '普通武器 - 组合', exact: true }) });
  await expect(combination.locator('tbody tr').first().locator('td').first()).toHaveText('大剑');
  await page.locator('#price-search').fill('冻气术');
  await expect(content).toContainText('火球术、冻气术、闪电术');
  await page.locator('#price-search').fill('');
  await page.getByRole('button', { name: '日本語', exact: true }).click();
  await expect(content).not.toContainText('Love ハート');
  await expect(content).not.toContainText('マグic');
  await expect(content).toContainText('参照：レア鎧（ラブハート）・合成素材（Magic Rock "Heart Key"）');
  await page.getByRole('button', { name: 'EN (English)', exact: true }).click();
  await expect(content).toContainText('See Rare frames (Love Heart) & Combination items (Magic Rock "Heart Key")');
  await page.getByRole('button', { name: '中文', exact: true }).click();
  await page.reload();
  await expect(content).toContainText('200 级满属性配点');
});

test('Angular price guide translates cross-references and preserves their targets', async ({ page }) => {
  await page.goto('/prices/');
  const cells = page.locator('#price-content td');
  for (const reference of [
    '参见：光剑（王者之剑）',
    '参见：普通武器 - 组合（大剑）',
    '参见：双匕首（森隐雷藏拳套 0型）及合成素材（森隐雷藏光子）',
    '参见：腥臭盾（见下方）及合成素材（迪·洛尔·雷之壳）',
    '参见：上方备注',
    '参见：The Forge 及所需素材',
    '0（参见“RL”备注）',
  ]) await expect(cells.filter({ hasText: reference }).first()).toBeVisible();
  await expect(cells.filter({ hasText: /\bsee\b/i })).toHaveCount(0);
  await expect(cells.filter({ hasText: /参见：.*(?:Combination|Sabers|Daggers|Rods|Swords|Slicers|Handguns|Shots|Canes|Wands|Cards|Rare frames|below|note above)/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'EN (English)', exact: true }).click();
  await expect(cells.filter({ hasText: 'See Sabers (Excalibur)' }).first()).toBeVisible();
  await page.getByRole('button', { name: '日本語', exact: true }).click();
  await expect(cells.filter({ hasText: '参照：セイバー' }).first()).toBeVisible();
  await page.getByRole('button', { name: '中文', exact: true }).click();
  await expect(cells.filter({ hasText: '参见：光剑（王者之剑）' }).first()).toBeVisible();
});

test('Angular price guide localizes the attribute note across language switches', async ({ page }) => {
  await page.goto('/prices/');
  const note = page.locator('.price-note-row');
  await expect(note).toHaveCount(1);
  await expect(note).toContainText('高属性指属性值达到 50 或以上');
  await expect(note).toContainText('王者之剑（Excalibur）');
  await expect(note).toContainText('7–15 PD 的价格区间适用于属性值低于 50');
  await expect(note).not.toContainText('Reminder High Attributes');
  await page.locator('#price-search').fill('Excalibur');
  await expect(note).toHaveCount(1);
  await page.getByRole('button', { name: 'EN (English)', exact: true }).click();
  await expect(note).toContainText('Reminder High Attributes are 50+');
  await page.getByRole('button', { name: '日本語', exact: true }).click();
  await expect(note).toContainText('高属性とは50以上です');
  await page.getByRole('button', { name: '中文', exact: true }).click();
  await expect(note).toContainText('高属性指属性值达到 50 或以上');
  await page.reload();
  await expect(note).toContainText('高属性指属性值达到 50 或以上');
});

test('Angular price guide hydrates the prerendered DOM in place', async ({ page }) => {
  await page.addInitScript(() => {
    const probe = { main: null, removed: false };
    Object.defineProperty(window, '__hydrationProbe', { value: probe });
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!probe.main && node.nodeType === Node.ELEMENT_NODE) {
            probe.main = node.matches?.('main.price-guide')
              ? node
              : node.querySelector?.('main.price-guide');
          }
        }
        for (const node of record.removedNodes) {
          if (probe.main && (node === probe.main || node.contains?.(probe.main))) {
            probe.removed = true;
          }
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });

  await page.goto('/prices/');
  await expect(page.locator('#price-search')).toBeVisible();
  await expect.poll(() => page.evaluate(() => ({
    captured: Boolean(window.__hydrationProbe.main),
    removed: window.__hydrationProbe.removed,
  }))).toEqual({ captured: true, removed: false });
});

for (const path of ['/combo-calculator/', '/combo-calculator/one-person/']) {
  test(`${path} hydrates its mode-specific prerendered calculator in place`, async ({ page }) => {
    await page.addInitScript(() => {
      const probe = { main: null, removed: false };
      Object.defineProperty(window, '__comboHydrationProbe', { value: probe });
      new MutationObserver((records) => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (!probe.main && node.nodeType === Node.ELEMENT_NODE) {
              probe.main = node.matches?.('main.combo-shell')
                ? node
                : node.querySelector?.('main.combo-shell');
            }
          }
          for (const node of record.removedNodes) {
            if (probe.main && (node === probe.main || node.contains?.(probe.main))) {
              probe.removed = true;
            }
          }
        }
      }).observe(document, { childList: true, subtree: true });
    });

    await page.goto(path);
    await expect(page.locator('#combo-calc-table')).toBeVisible();
    await expect.poll(() => page.evaluate(() => ({
      captured: Boolean(window.__comboHydrationProbe.main),
      removed: window.__comboHydrationProbe.removed,
    }))).toEqual({ captured: true, removed: false });
  });
}

test('Angular protocol, Vol Opt, and Mag controls remain interactive', async ({ page }) => {
  await page.goto('/reference/protocol/');
  await page.getByRole('button', { name: 'EN (English)', exact: true }).click();
  await expect(page.locator('#project_title')).toHaveText('Protocol Reference');
  await page.locator('#tab-list [data-tab="subcommands"]').click();
  await expect(page.locator('#proto-content section.active')).toHaveAttribute('data-tab', 'subcommands');
  await expect.poll(() => page.locator('#section-list a').count()).toBeGreaterThan(0);
  // Back to Chinese, so the remembered language does not redirect the next page.
  await page.getByRole('button', { name: '中文', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');

  await page.goto('/bosses/vol-opt/');
  await expect(page.locator('[data-item-name="Excalibur"]')).toContainText('Excalibur 王者之剑');
  const firstRow = page.locator('#cast-body tr').first();
  await expect(firstRow).toBeVisible();
  await expect(firstRow).toContainText('王者之剑');
  await expect(page.locator('[data-item-name="Excalibur"]')).toContainText('Excalibur 王者之剑');
  const initial = await firstRow.innerText();
  await page.locator('#mode-tabs [data-mode="one_person"]').click();
  await page.locator('#class-tabs [data-class="ramarl"]').click();
  await expect.poll(() => firstRow.innerText()).not.toBe(initial);
  await page.locator('#mode-tabs [data-mode="normal"]').click();
  await expect.poll(() => page.locator('#shifta-tabs button').count()).toBeGreaterThan(1);
  await page.locator('#shifta-tabs button').last().click();
  await expect(page.locator('#shifta-tabs button').last()).toHaveClass(/active/);

  // English shows the English name alone; Japanese adds the authority name.
  await page.goto('/en/bosses/vol-opt/');
  await expect(page.locator('[data-item-name="Galatine"]')).toHaveText('Galatine');
  await expect(page.locator('#cast-body tr').first()).toBeVisible();
  await page.goto('/ja/bosses/vol-opt/');
  await expect(page.locator('[data-item-name="Galatine"]')).toHaveText('Galatine ガラティーン');
  await expect(page.locator('#cast-body')).toContainText('ガラティーン');

  await page.goto('/mags/');
  await expect.poll(() => page.locator('#panel-hu .mag-card').count()).toBeGreaterThan(5);
  // The section nav shows one section at a time; deep links pick the section.
  const sectionNav = page.getByRole('navigation', { name: '页面导航' });
  await expect(sectionNav.getByRole('link', { name: '进化图谱' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#recipe')).toBeHidden();
  await sectionNav.getByRole('link', { name: '玛古配色' }).click();
  await expect(page.locator('#panel-hu')).toBeHidden();
  await expect(sectionNav.getByRole('link', { name: '玛古配色' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('region', { name: '角色服装与初始玛古颜色对应表' })).toBeVisible();
  await expect(page.locator('.mag-costume-table tbody tr')).toHaveCount(18);
  await expect(page.locator('.mag-costume-table tr[data-mag-color="Green"] td').nth(12)).toHaveText('1-4');
  await sectionNav.getByRole('link', { name: '进化图谱' }).click();
  await page.getByRole('tab', { name: /枪手/ }).click();
  await expect(page.locator('#panel-ra')).toBeVisible();
  await expect(page.locator('#panel-hu')).toBeHidden();
  await page.goto('/mags/#recipe5');
  await expect(page.locator('#panel-recipe5')).toBeVisible();
  await expect(page.locator('#chart')).toBeHidden();
  await page.getByRole('tab', { name: /表2/ }).click();
  await expect(page.locator('#panel-recipe2')).toBeVisible();
  await expect.poll(() => page.locator('#panel-recipe2 tbody tr').count()).toBeGreaterThan(5);
});

test('Angular event archive prerenders the default year and loads requested years', async ({ page }) => {
  await page.goto('/events/easter/');
  await expect(page.locator('#eventYear')).toHaveText('2026');
  await expect(page.locator('#yearContent')).not.toContainText('载入中');
  await expect(page.locator('#yearContent')).toContainText('2026');

  await page.goto('/events/easter/?year=2025');
  await expect(page.locator('#eventYear')).toHaveText('2025');
  await expect(page.locator('#yearContent')).toContainText('2025');
  await page.locator('[data-preview-image]').first().click();
  await expect(page.locator('#imagePreview')).toBeVisible();
  await page.locator('.image-preview-close').click();
  await expect(page.locator('#imagePreview')).toBeHidden();
});

test('Combo Calculator license is included in the production artifact', async ({ request }) => {
  const response = await request.get('/third_party/psostats-combo/LICENSE');
  expect(response.ok()).toBe(true);
  await expect(response.text()).resolves.toContain('Copyright (c) 2021 phelix-');
});

test('retired external-system URLs remain real 404s without client redirects', async ({ page }) => {
  // The drop-chart URL is the tooling-only snapshot, which is never published.
  for (const url of ['/tools/mag-sim.html?mode=planner#target', '/data/dropcharts/ngc/index.html?lang=zh&diff=Ultimate']) {
    const response = await page.goto(url);
    expect(response.status()).toBe(404);
    await expect(page.locator('h1')).toContainText('404');
    await expect(page).toHaveURL(new URL(url.replace('/index.html', '/'), 'http://127.0.0.1:4173').href);
  }
});

test('authored item names stay aligned across guides and tools', async ({ page }) => {
  const authority = JSON.parse(readFileSync(process.env.DROPCHARTS_I18N_AUTHORITY || '../dropcharts/i18n_names.json', 'utf8')).items;
  for (const route of ['/', '/reference/item-pt/', '/reference/item-pmt/', '/glossary/',
    '/classes/', '/material-planning/', '/mechanics/',
    '/mechanics/special-activation/', '/equipment-recommendations/', '/quests/gallons-roulette/']) {
    await page.goto(route);
    const names = await page.locator('[data-item-en]').evaluateAll((nodes) => nodes.map((node) => ({
      en: node.getAttribute('data-item-en'), zh: node.querySelector('[data-item-zh]')?.textContent,
    })));
    expect(names.length, route).toBeGreaterThan(0);
    if (route === '/equipment-recommendations/') {
      for (const [en, count] of [["DARK FLOW", 4], ["Master Raven", 2], ["L&K38 Combat", 2],
        ["S-BEAT'S BLADE", 5], ["Tyrell's Parasol", 6]]) {
        expect(names.filter((item) => item.en === en), en).toHaveLength(count);
      }
      await expect(page.locator('.content-container')).not.toContainText('暗黑弗罗文');
      await expect(page.locator('.content-container')).not.toContainText('乌鸦');
    }
    for (const { en, zh } of names) expect(zh, `${route}: ${en}`).toBe(authority[en].zh);
  }
});


test('status equipment names follow the authority through variants and language switches', async ({ page }) => {
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync('assets/js/i18n/items_i18n.js', 'utf8'), sandbox);
  const authority = Object.values(sandbox.window.ITEMS_I18N);
  const catalog = new ItemData();
  const canonical = (name) => {
    const exact = authority.find((item) => item.en === name);
    const candidates = exact ? [exact] : authority.filter((item) => item.en.toLowerCase() === name.toLowerCase());
    expect(candidates, name).toHaveLength(1);
    return candidates[0].zh;
  };
  const names = {
    'EN (English)': { armor: 'Perfect Frame', unit: 'Knight/Power++', effect: 'Smartlink' },
    日本語: { armor: 'パーフェクトフレーム', unit: 'ナイト/パワー++', effect: 'スマートリンク' },
    中文: { armor: '完美铠甲', unit: '骑士级/攻击++', effect: '智能联结' },
  };
  const prefixes = { 'EN (English)': '/en', 日本語: '/ja', 中文: '' };
  await page.goto('/character-stats/?armor=10&shield=10&unit1=10&unit2=00-5&unit3=51&unit4=43');
  await expect(page.locator('#armor')).toHaveValue('10');
  for (const [kind, selector] of [['armors', '#armor'], ['shields', '#shield'], ['units', '#unit1']]) {
    const actual = await page.locator(`${selector} option`).evaluateAll((options) => Object.fromEntries(
      options.filter((option) => option.value !== '-').map((option) => [option.value, option.textContent]),
    ));
    const expected = Object.fromEntries(Object.entries(catalog[kind]).map(([code, [name]]) => {
      const variant = kind === 'units' && /^([0-9a-f]{2})-([1-5])$/.exec(code);
      const base = variant ? catalog.units[`${variant[1]}-3`][0] : name;
      const suffix = variant ? ['', '--', '-', '', '+', '++'][Number(variant[2])] : '';
      return [code, canonical(base) + suffix];
    }));
    expect(actual, kind).toEqual(expected);
  }
  await expect(page.locator('.equipment-report li span:first-child')).toHaveText([
    '完美铠甲', '守护盾', '矿工级/HP', '骑士级/攻击++', '智能联结', '治愈/麻痹',
  ]);
  await expect(page.locator('.effects')).toContainText('智能联结');
  await expect(page.locator('.effects')).toContainText('治愈/麻痹');
  const share = await page.locator('.share-link a').getAttribute('href');
  expect(share).toMatch(/^\/character-stats\/\?/);
  const stats = await page.locator('.stat-table tbody').innerText();
  for (const language of ['EN (English)', '日本語', '中文']) {
    await page.getByRole('button', { name: language, exact: true }).click();
    await expect(page.locator('#armor option:checked')).toHaveText(names[language].armor);
    await expect(page.locator('#unit2 option:checked')).toHaveText(names[language].unit);
    await expect(page.locator('.equipment-report li').first()).toContainText(names[language].armor);
    await expect(page.locator('.effects')).toContainText(names[language].effect);
    await expect(page.locator('.share-link a')).toHaveAttribute('href', prefixes[language] + share);
    expect(await page.locator('.stat-table tbody').innerText()).toBe(stats);
  }
  await page.goto(share);
  await expect(page.locator('#unit2')).toHaveValue('00-5');
  await expect(page.locator('#unit2 option:checked')).toHaveText('骑士级/攻击++');
});


test('status labels, effects, description and share links follow the page language', async ({ browser }) => {
  const expected = {
    en: { lang: 'en', description: 'PSOBB character stat simulator', stat: 'Stat', power: 'Power', armor: 'Armor', slot: 'Slot 1', unit: 'Heavenly/Battle', speed: 'Attack speed +40%' },
    ja: { lang: 'ja', description: 'PSOBB キャラクターステータスシミュレーター', stat: 'ステータス', power: 'パワー', armor: '鎧', slot: 'スロット 1', unit: 'ヘヴンリー/バトル', speed: '攻撃速度 +40%' },
  };
  // Material inputs are labelled by the authority names; a missing Japanese name stays English.
  const materials = { matHP: 'HP Material', matTP: 'TP Material', matPow: 'Power Material', matDef: 'Def Material', matMind: 'Mind Material', matEva: 'Evade Material', matLck: 'Luck Material' };
  const authority = JSON.parse(readFileSync(process.env.DROPCHARTS_I18N_AUTHORITY || '../dropcharts/i18n_names.json', 'utf8')).items;
  for (const [language, text] of Object.entries(expected)) {
    // A fresh context has no remembered language, as a reader opening a shared link.
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`/${language}/character-stats/?unit1=53`);
    await expect(page.locator('html')).toHaveAttribute('lang', text.lang);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', text.description);
    await expect(page.locator('.stat-table thead th').first()).toHaveText(text.stat);
    await expect(page.locator('.materials-column tbody th').nth(2)).toHaveText(text.power);
    for (const [id, name] of Object.entries(materials)) {
      await expect(page.locator(`#${id}`)).toHaveAttribute('aria-label', language === 'ja' ? authority[name].ja ?? name : name);
    }
    await expect(page.locator('.equipment-column tbody th').first()).toHaveText(text.armor);
    await expect(page.locator('.equipment-column tbody th').nth(2)).toHaveText(text.slot);
    await expect(page.locator('#unit1 option:checked')).toHaveText(text.unit);
    await expect(page.locator('.effects li').first()).toHaveText(text.speed);
    const share = await page.locator('.share-link a').getAttribute('href');
    expect(share).toMatch(new RegExp(`^/${language}/character-stats/\\?.*unit1=53`));
    await context.close();

    const reader = await browser.newContext();
    const shared = await reader.newPage();
    await shared.goto(share);
    await expect(shared).toHaveURL(new RegExp(`/${language}/character-stats/\\?`));
    await expect(shared.locator('html')).toHaveAttribute('lang', text.lang);
    await expect(shared.locator('#unit1')).toHaveValue('53');
    await reader.close();
  }
  const page = await browser.newPage();
  await page.goto('/character-stats/');
  for (const [id, name] of Object.entries(materials)) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('aria-label', authority[name].zh);
  }
  await page.close();
});

test('complete item lookup includes current inactive aliases and removes retired entries', async ({ page }) => {
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync('assets/js/i18n/items_i18n.js', 'utf8'), sandbox);
  const expected = Object.fromEntries(Object.values(sandbox.window.ITEMS_I18N).map(({ en, zh }) => [en, zh]));
  await page.goto('/item-names/');
  const actual = await page.locator('#lookup tr').evaluateAll((rows) => Object.fromEntries(
    rows.map((row) => [row.cells[2].textContent, row.cells[0].textContent]),
  ));
  expect(actual).toEqual(expected);
  expect(actual["DB'S SABER 3062"]).toBe('DB 之剑「3062」');
  expect(actual['Book of KATANA1']).toBe('四天书「壹」');
  expect(actual['MARK3']).toBe('MARK3');
  expect(actual['Claw']).toBe('光子爪');
  expect(actual['キュア/ポイズン']).toBe('治愈/中毒');
  expect(actual['アギト(1977))']).toBeUndefined();
});

test('anniversary currency and interactive item replies keep their event context', async ({ page }) => {
  await page.goto('/events/anniversary/?year=2022');
  await expect(page.locator('.year-callout').filter({ hasText: 'Scavenger' })).toContainText('银牌');
  await expect(page.locator('.year-callout').filter({ hasText: 'Scavenger' })).not.toContainText('WEAPONS');
  await expect(page.locator('.year-callout').filter({ hasText: 'Scavenger' })).not.toContainText('银制勋章');
  await page.goto('/events/anniversary/?year=2025');
  const option = page.locator('[data-quest-response="Power Material：1 Silver Badge"]');
  const panel = option.locator('xpath=ancestor::*[contains(@class,"quest-menu-panel")][1]');
  await option.click();
  await expect(panel.locator('.quest-menu-response')).toContainText('攻击力药');
  await expect(panel.locator('.quest-menu-response')).toContainText('银牌');
  await expect(panel.locator('.quest-menu-response')).not.toContainText('WEAPONS');
  await option.click();
  await expect(panel.locator('.quest-menu-response .item-bilingual')).toHaveCount(1);
});


test('seasonal archives preserve exact case-sensitive weapon identities', async ({ page }) => {
  await page.goto('/events/anniversary/?year=2025');
  const hammer = page.locator('.item-bilingual').filter({
    has: page.locator('.item-en', { hasText: /^\s*\(Hammer\)$/ }),
  }).first();
  await expect(hammer.locator('.item-zh')).toHaveText('铁锤');
  await page.goto('/events/christmas/?year=2017');
  const launcher = page.locator('.item-bilingual').filter({
    has: page.locator('.item-en', { hasText: /^\s*\(Launcher\)$/ }),
  }).first();
  await expect(launcher.locator('.item-zh')).toHaveText('强袭霰弹枪');
});

for (const javaScriptEnabled of [true, false]) {
  test(`@smoke Chinese Ultimate bookmark redirects with JavaScript ${javaScriptEnabled}`, async ({ browser, request }) => {
    const target = "https://dropcharts.psohaven.com/blue-burst/?lang=zh&diff=Ultimate";
    const response = await request.get("/droptable/cn/CUltimate.html");
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain("lang=zh&amp;diff=Ultimate");
    const context = await browser.newContext({ javaScriptEnabled });
    try {
      await context.route(target, route => route.fulfill({ contentType: "text/html", body: "<h1>Drop charts</h1>" }));
      const page = await context.newPage();
      await page.goto("http://127.0.0.1:4173/droptable/cn/CUltimate.html");
      await expect(page).toHaveURL(target);
      await expect(page.locator("h1")).toHaveText("Drop charts");
    } finally {
      await context.close();
    }
  });
}
