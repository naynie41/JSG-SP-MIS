import { Button } from '@/components/Button/Button'
import { Modal } from '@/components/Modal/Modal'
import { formatDateTime } from '@/lib/utils/datetime'
import styles from './users.module.css'

export interface IssuedPassword {
  name: string
  password: string
  /** When it stops signing in (ISO). */
  expires?: string | null
}

/** What a new or reset user signs in with once (FR-UAM-06). */
export function DefaultPasswordDialog({ issued, onClose }: { issued: IssuedPassword | null; onClose: () => void }) {
  return (
    <Modal open={issued !== null} onClose={onClose} title="Default password" footer={<Button onClick={onClose}>Done</Button>}>
      <p>
        <strong>{issued?.name}</strong> signs in with this password, then must choose their own before doing anything
        else.
        {issued?.expires && <> It works until {formatDateTime(issued.expires)}.</>}
      </p>
      <code className={styles.secret}>{issued?.password}</code>
      <Button
        variant="secondary"
        onClick={() => {
          if (issued) void navigator.clipboard?.writeText(issued.password)
        }}
      >
        Copy
      </Button>
    </Modal>
  )
}
