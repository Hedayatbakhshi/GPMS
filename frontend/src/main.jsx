import {StrictMode} from 'react'
import {createRoot} from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import {LanguageProvider} from './context/LanguageContext'
import {ThemeProvider} from './context/ThemeContext'
import {AuthProvider} from './context/AuthContext'
import {ToastProvider} from './context/ToastContext'

createRoot(document.getElementById('root')).render(
    <StrictMode>
        <LanguageProvider>
            <ThemeProvider>
                <ToastProvider>
                    <AuthProvider>
                        <App/>
                    </AuthProvider>
                </ToastProvider>
            </ThemeProvider>
        </LanguageProvider>
    </StrictMode>,
)
