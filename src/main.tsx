import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import './theme.css'
import './features/Dashboard.css'
import './glass.css'
import './motion.css'
import { restoreAppearance } from './lib/appearance'

restoreAppearance()

createRoot(document.getElementById('root')!).render(
  <StrictMode><App /></StrictMode>,
)
