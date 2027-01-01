import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './themes/index.css'
import './ui/app.css'
import { App } from './ui/App.tsx'
import { Crash } from './ui/Crash.tsx'

createRoot(document.getElementById('root')!).render(<StrictMode><Crash><App /></Crash></StrictMode>)
