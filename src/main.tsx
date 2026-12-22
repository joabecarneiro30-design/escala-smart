import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-semi-condensed/latin-500.css'
import '@fontsource/barlow-semi-condensed/latin-600.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ProvedorLoja } from './estado/loja'
import './estilos.css'

createRoot(document.getElementById('raiz')!).render(<StrictMode><ProvedorLoja><App /></ProvedorLoja></StrictMode>)
