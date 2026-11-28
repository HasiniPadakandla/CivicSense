// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Score, SeverityPill, StatusPill } from './ui'

afterEach(cleanup)

it('shows the modeled score and its context', () => {
  render(<Score value={63.5} label="Simulated score" />)
  expect(screen.getByText('63.5')).toBeVisible()
  expect(screen.getByText('Simulated score')).toBeVisible()
})

it('distinguishes critical evidence from unresolved status labels', () => {
  render(
    <>
      <SeverityPill severity="Critical" />
      <StatusPill status="Under Review" />
    </>,
  )
  expect(screen.getByText('Critical')).toHaveClass('severity-critical')
  expect(screen.getByText('Under Review')).toBeVisible()
})
