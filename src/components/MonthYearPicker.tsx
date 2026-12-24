import { ChevronDown } from 'lucide-react'

const formatter = new Intl.DateTimeFormat('it-IT', { month: 'long' })
const months = Array.from({ length: 12 }, (_, index) => ({
  number: String(index + 1).padStart(2, '0'),
  name: formatter.format(new Date(2024, index, 1)),
}))

interface Props {
  value: string
  options: string[]
  onChange: (month: string) => void
  context?: string
}

export function MonthYearPicker({ value, options, onChange, context = '' }: Props) {
  const [year, month] = value.split('-')
  const years = [...new Set(options.map(option => option.slice(0, 4)))]
  return <div className="period-picker">
    <label className="home-choice">
      <select aria-label={`Mese${context}`} value={value} onChange={event => onChange(event.target.value)}>
        {months.map(({ number, name }) => <option key={number} value={`${year}-${number}`}>{name}</option>)}
      </select><ChevronDown aria-hidden="true" />
    </label>
    <label className="home-choice">
      <select aria-label={`Anno${context}`} value={year} onChange={event => onChange(`${event.target.value}-${month}`)}>
        {years.map(option => <option key={option}>{option}</option>)}
      </select><ChevronDown aria-hidden="true" />
    </label>
  </div>
}
