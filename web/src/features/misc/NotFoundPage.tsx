import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/Button/Button'
import { AuthPage } from '@/features/auth/AuthPage'
import styles from '@/features/auth/Login.module.css'
import { useAuth } from '@/lib/auth/AuthProvider'

export function NotFoundPage() {
  const navigate = useNavigate()
  const { user } = useAuth()

  return (
    <AuthPage>
      <div className={styles.form}>
        <div className={styles.heading}>
          <h1 className={styles.title}>Page not found</h1>
          <p className={styles.subtitle}>The address may be wrong, or the page may have moved</p>
        </div>
        <Button size="lg" fullWidth onClick={() => navigate(user ? '/home' : '/')}>
          {user ? 'Go to your overview' : 'Go to the home page'}
        </Button>
      </div>
    </AuthPage>
  )
}
