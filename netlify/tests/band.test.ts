import { describe, expect, it } from 'vitest'
import { bandOf, parseSize } from '../../src/lib/leads'

describe('big or small', () => {
  it.each([
    ['5000', 'big'],
    ['3600', 'big'],
    ['4000 sqft', 'big'],
    ['1,000-5,000 sqft', 'big'],
    ['2,000 - 10,000 sqft', 'big'],
    ['More than 10,000 sqft', 'big'],
    ['> 50,000 sqft', 'big'],
    ['10,000 - 50,000 sqft', 'big'],
    ['Roughly 140000sf', 'big'],
    ['1 to 5k', 'big'],
    ['more than 3,000', 'big'],
    ['3000', 'small'],
    ['1000-3000', 'small'],
    ['320 to 3000', 'small'],
    ['2950', 'small'],
    ['Less than 1,000 sqft', 'small'],
    ['< 2,500 sqft', 'small'],
    ['1200 sqft', 'small'],
    ['', 'small'],
    ['Not sure', 'small'],
    ['Room addition and ADU', 'small'],
  ])('%s is %s', (text, band) => {
    expect(bandOf(text)).toBe(band)
  })

  it('reads a range by its top end', () => {
    expect(parseSize('1,000-5,000 sqft')).toBe(5000)
  })
})
