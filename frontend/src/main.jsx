import {StrictMode} from 'react'
import {createRoot} from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import {LanguageProvider} from './context/LanguageContext'
import {ThemeProvider} from './context/ThemeContext'
import {AuthProvider} from './context/AuthContext'
import {ToastProvider} from './context/ToastContext'
import {Toaster} from './components/ui/sonner'

createRoot(document.getElementById('root')).render(
    <StrictMode>
        <LanguageProvider>
            <ThemeProvider>
                <ToastProvider>
                    <AuthProvider>
                        <App/>
                    </AuthProvider>
                    <Toaster />
                </ToastProvider>
            </ThemeProvider>
        </LanguageProvider>
    </StrictMode>,
)
