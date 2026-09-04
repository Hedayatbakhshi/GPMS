import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LanguageProvider } from '../context/LanguageContext'
import ShortcutsCheatSheet from '../components/ShortcutsCheatSheet'

describe('ShortcutsCheatSheet', () => {
  it('lists the Ctrl+Arrow sidebar navigation shortcut', () => {
    localStorage.setItem('gpms_lang', 'en')
    render(
      <LanguageProvider>
        <ShortcutsCheatSheet open onClose={() => {}} />
      </LanguageProvider>,
    )

    expect(screen.getByText('Previous / next sidebar page')).toBeInTheDocument()
    expect(screen.getByText('Ctrl')).toBeInTheDocument()
    expect(screen.getByText('↑/↓')).toBeInTheDocument()
  })
})