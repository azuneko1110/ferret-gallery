import { test, expect } from '@playwright/test';

test('search finds a work beyond the first screen and clears', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/gallery$/);
  const search = page.getByRole('searchbox');
  await search.fill('WINTER');
  await expect(page.locator('article[data-artwork-id]')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Snowfall', exact: true })).toBeVisible();
  await search.clear();
  await expect(page.getByRole('link', { name: 'Study 1', exact: true })).toBeVisible();
});
test('mobile lightbox advances and browser back returns to gallery', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/gallery');
  await page.getByRole('link', { name: 'Study 1', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Study 1');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Study 2');
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/\/gallery$/);
});
test('a keyboard vote survives reloading an anonymous artwork page', async ({ page }) => {
  await page.goto('/artwork/00000000-0000-4000-8000-000000000001');
  const stars = page.getByRole('radio');
  await stars.first().press('ArrowRight');
  await expect(stars.nth(1)).toBeChecked();
  await page.reload();
  await expect(stars.nth(1)).toBeChecked();
});
test('restricted pages redirect guests and a rejected sign-in shows an error', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/gallery$/);
  await page.goto('/login');
  await page.locator('#username').fill('fixture');
  await page.locator('#password').fill('invalid');
  await page.locator('form button[type=submit]').click();
  await expect(page.getByRole('alert')).toContainText('Invalid username or password');
});

test('scrolling appends the last five cards without duplicating earlier works', async ({
  page,
}) => {
  await page.goto('/gallery');
  const cards = page.locator('article[data-artwork-id]');
  await expect(cards).toHaveCount(40);
  await cards.last().scrollIntoViewIfNeeded();
  await expect(cards).toHaveCount(45);
  await expect(page.getByRole('link', { name: 'Snowfall', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Study 1', exact: true })).toHaveCount(1);
});

test('a failed page keeps the first cards and can be retried', async ({ page }) => {
  await page.route('**/api/gallery?offset=40', (route) => route.fulfill({ status: 503 }), {
    times: 1,
  });
  await page.goto('/gallery');
  const cards = page.locator('article[data-artwork-id]');
  await cards.last().scrollIntoViewIfNeeded();
  const retry = page.getByRole('button', { name: /重试|再试|Try again/ });
  await expect(retry).toBeVisible();
  await expect(cards).toHaveCount(40);
  await retry.click();
  await expect(cards).toHaveCount(45);
});

test('gallery and sharing use the site cache without exposing Storage URLs', async ({
  page,
  request,
}) => {
  const direct: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/storage/v1/')) direct.push(r.url());
  });
  const response = await page.goto('/gallery');
  expect(await response!.text()).not.toContain('/storage/v1/');
  const card = page.locator('article[data-artwork-id] img').first();
  await expect(card).toHaveAttribute('src', /^\/media\/.+\/thumb\.webp$/);
  await expect
    .poll(() => card.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  const path = await card.getAttribute('src');
  const warm = await request.get(path! + '?cachebuster=1');
  expect(warm.headers()['x-image-cache']).toBe('HIT');
  expect(warm.headers()['set-cookie']).toBeUndefined();
  expect(warm.headers()['content-type']).toBe('image/webp');
  const detail = await page.goto('/artwork/00000000-0000-4000-8000-000000000001');
  expect(await detail!.text()).not.toContain('/storage/v1/');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    /^http:\/\/127.0.0.1:4180\/media\/.+\/preview\.webp$/
  );
  await expect(page.locator('img.artwork-hero')).toHaveAttribute('src', /preview\.webp$/);
  expect(direct).toEqual([]);
});
