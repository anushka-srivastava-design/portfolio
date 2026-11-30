import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

// jsdom doesn't implement scrolling; React Router's <ScrollRestoration> calls it.
// Re-applied before each test because restoreMocks resets spies after each one.
beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
})

// Vitest globals are off, so register RTL's cleanup explicitly.
afterEach(() => {
  cleanup()
})
