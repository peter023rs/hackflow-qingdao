import { expect, test, type Page } from '@playwright/test'

const endpoint = '**/mission/venue'
async function join(page: Page) {
  await page.goto('/venue.html')
  await page.getByRole('button', { name: 'Living venue' }).click()
  await page.locator('#assist').click()
  await expect(page.locator('#conversation')).toBeVisible()
}

test('a local teammate hands off, takes a question, and remembers the discussion', async ({ page }) => {
  const turns: { event: string; speaker: string; history: { speaker: string; line: string }[] }[] = []
  await page.route(endpoint, async (route) => {
    const turn = route.request().postDataJSON()
    turns.push(turn)
    await route.fulfill({
      json: {
        local: true,
        gesture: 'wave',
        next_speaker: 'window',
        line:
          turn.event === 'question'
            ? '原文写的是 13%。'
            : turn.event === 'arrival'
              ? 'Welcome!'
              : 'Check the draft.',
      },
    })
  })
  await join(page)
  await expect(page.locator('#dialogue')).toContainText('Welcome!')
  await expect(page.locator('#connection')).toContainText('Spark')
  await expect(page.locator('#speaker-pin')).toBeVisible()
  await expect(page.locator('#dialogue')).toContainText('Check the draft.', { timeout: 15000 })
  expect(turns[1]).toMatchObject({
    speaker: 'window',
    history: [{ speaker: 'aisle', line: 'Welcome!' }],
  })
  await page.locator('#recipient').selectOption('far')
  const question = page.locator('#question')
  await question.pressSequentially('ResearchVault: ')
  await question.fill('原文写的是多少？')
  await question.press('Enter')
  await expect(page.locator('#dialogue')).toContainText('原文写的是 13%。')
  await expect(page.locator('#lin-source')).toBeVisible()
  await expect(page.locator('#lin-source')).toHaveAttribute('href', '/papers/Lin-2025.pdf#page=1')
  expect(turns.at(-1)).toMatchObject({ event: 'question', speaker: 'far', language: 'zh' })
  expect(turns.at(-1)?.history.at(-1)).toEqual({ speaker: 'player', line: '原文写的是多少？' })
  await page.locator('#assist').click()
  await expect(page.locator('#conversation')).toBeHidden()
  await page.keyboard.press('e')
  await expect(page.locator('#conversation')).toBeVisible()
  await page.locator('#leave').click()
  await page.locator('#live').click()
  await page.locator('#assist').click()
  await expect(page.locator('#dialogue')).toContainText('Welcome!')
  expect(turns.at(-1)?.history).toEqual([])
})

test('offline rehearsal and touch controls fit a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route(endpoint, (route) => route.fulfill({ json: { local: false } }))
  await join(page)
  await expect(page.locator('#connection')).toHaveText('Scripted fallback')
  await expect(page.locator('#dialogue')).toContainText('saved you a seat')
  await page.locator('#language').click()
  await page.locator('#question').fill('你好')
  await page.locator('#send').click()
  await expect(page.locator('#dialogue')).toContainText('暂时无法实时回答')
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390)
  await page.locator('#leave').click()
  await expect(page.locator('#live')).toBeVisible()
})

test('late replies cannot leak into the intro', async ({ page }) => {
  let finish!: () => void
  const release = new Promise<void>((resolve) => {
    finish = resolve
  })
  await page.route(endpoint, async (route) => {
    await release
    await route.fulfill({ json: { local: true, gesture: 'nod', line: 'Late', next_speaker: 'near' } })
  })
  const pending = page.waitForRequest(endpoint)
  await join(page)
  await pending
  await page.keyboard.press('Escape')
  finish()
  await page.locator('#play').click()
  await expect(page.locator('#living')).toBeHidden()
  await expect(page.locator('#dialogue')).not.toContainText('Late')
  await expect(page.locator('#timeline')).toBeVisible()
})

test('a passerby stops for a private chat, then the player can rejoin only LocalMind', async ({
  page,
}) => {
  const requests: { visitor?: string; history: { line: string }[] }[] = []
  await page.route(endpoint, (route) => {
    const turn = route.request().postDataJSON()
    requests.push(turn)
    return route.fulfill({
      json: turn.visitor
        ? { local: true, gesture: 'wave', line: turn.event === 'question' ? '你好！' : 'Hi there!' }
        : { local: true, gesture: 'nod', line: 'LocalMind welcome', next_speaker: 'near' },
    })
  })
  await page.goto('/venue.html')
  await page.locator('#live').click()
  await expect(page.locator('#talk')).toBeVisible()
  await expect(page.locator('#tables')).toHaveCount(0)
  await expect(page.locator('#conversation')).toBeHidden()
  expect(requests).toHaveLength(0)
  await page.keyboard.press('t')
  await expect(page.locator('#dialogue')).toContainText('Hi there!')
  await expect(page.locator('#recipient')).toBeHidden()
  await expect(page.locator('#lin-source')).toBeHidden()
  const first = requests[0].visitor
  expect(first).toBeTruthy()
  await page.locator('#question').fill('你好')
  await page.keyboard.press('Enter')
  await expect(page.locator('#dialogue')).toContainText('你好！')
  expect(requests[1]).toMatchObject({
    visitor: first,
    language: 'zh',
    history: [
      { speaker: 'visitor', line: 'Hi there!' },
      { speaker: 'player', line: '你好' },
    ],
  })
  await page.keyboard.press('Escape')
  await expect(page.locator('#conversation')).toBeHidden()
  await page.keyboard.press('e')
  await expect(page.locator('#dialogue')).toContainText('LocalMind welcome')
  expect(requests[2]).toMatchObject({ speaker: 'aisle', history: [] })
  await expect(page.locator('#recipient option')).toHaveText([
    'Host',
    'Writer',
    'Reviewer',
    'Researcher',
  ])
  await page.locator('#assist').click()
  await expect(page.locator('#talk')).toBeVisible()
  await page.keyboard.press('t')
  await expect(page.locator('#dialogue')).toContainText('Hi there!')
  expect(requests[3].visitor).toBe(first)
  expect(requests[3].history.at(-1)?.line).toBe('你好！')
  const visitor = await page.locator('#dialogue strong').innerText()
  await page.locator('#goodbye').click()
  await expect(page.locator('#conversation')).toBeHidden()
  // A second passerby can take over the prompt as soon as the first leaves.
  await expect
    .poll(
      async () => {
        const prompt = page.locator('#talk')
        return (
          (await prompt.isVisible()) &&
          (await prompt.innerText()).toLowerCase().includes(visitor.toLowerCase())
        )
      },
      { timeout: 10000 },
    )
    .toBe(false)
})

test.describe('walking on touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('a tap starts a conversation without a keyboard and ending it restores walking', async ({
    page,
  }) => {
    await page.route(endpoint, (route) => route.fulfill({ json: { local: false } }))
    await page.goto('/venue.html')
    await page.locator('#live').tap()
    await page.locator('#talk').tap()
    await expect(page.locator('#connection')).toHaveText('Scripted fallback')
    await expect(page.locator('#stick')).toBeHidden()
    await expect(page.locator('#recipient')).toBeHidden()
    await page.locator('#goodbye').tap()
    await expect(page.locator('#stick')).toBeVisible()
    await expect(page.locator('#assist')).toContainText('LocalMind')
  })
})
