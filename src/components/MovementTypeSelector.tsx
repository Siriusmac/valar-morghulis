import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, UsersRound, type LucideIcon } from 'lucide-react'
import type { MovementType } from '../types'

export type ComposerType = MovementType | 'transfer' | 'roman'

const options: Array<{ value: ComposerType; title: string; description: string; icon: LucideIcon }> = [
  { value: 'expense', title: 'Spesa', description: 'Registra un acquisto unico o multiplo per te, la famiglia o un altro utente.', icon: ArrowUpRight },
  { value: 'income', title: 'Entrata', description: 'Registra un’entrata personale o della famiglia.', icon: ArrowDownLeft },
  { value: 'transfer', title: 'Giro fondi', description: 'Sposta fondi da un conto a un altro.', icon: ArrowLeftRight },
  { value: 'roman', title: 'Paga alla romana', description: 'Dividi in parti uguali una spesa occasionale tra più persone.', icon: UsersRound },
]

export function MovementTypeSelector({ value, onChange, includeTransfer = true, includeRoman = true }: {
  value?: ComposerType
  onChange: (value: ComposerType) => void
  includeTransfer?: boolean
  includeRoman?: boolean
}) {
  const visibleOptions = options.filter((option) => (includeTransfer || option.value !== 'transfer') && (includeRoman || option.value !== 'roman'))
  return <div className="movement-type" aria-label="Tipo di movimento">
    {visibleOptions.map((option) => <button
      key={option.value}
      type="button"
      aria-label={option.title}
      className={`movement-type__${option.value} ${value === option.value ? 'active' : ''}`.trim()}
      onClick={() => onChange(option.value)}
    >
      <span className="movement-type__icon" aria-hidden="true"><option.icon /></span>
      <span><strong>{option.title}</strong><small>{option.description}</small></span>
    </button>)}
  </div>
}
