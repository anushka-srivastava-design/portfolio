import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Image } from './Image'

describe('Image', () => {
  it('defaults to lazy loading and async decoding', () => {
    render(<Image src="/x.png" alt="A test image" width={640} height={480} />)
    const img = screen.getByRole('img', { name: 'A test image' })
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(img).toHaveAttribute('decoding', 'async')
    expect(img).toHaveAttribute('width', '640')
    expect(img).toHaveAttribute('height', '480')
  })

  it('allows overriding loading for above-the-fold images', () => {
    render(<Image src="/x.png" alt="Hero" width={1} height={1} loading="eager" />)
    expect(screen.getByRole('img', { name: 'Hero' })).toHaveAttribute('loading', 'eager')
  })
})
