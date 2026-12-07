import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react'
import hero from '@/assets/hero-face.png'
import { Button, Logo } from '@/components/ui'
import { Field } from '@/pages/Auth'
import { api, extractApiError } from '@/services/api'

export default function ForgotPassword() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [token, setToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [stage, setStage] = useState<'request' | 'reset' | 'done'>('request')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const requestReset = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const { data } = await api.post<{ ok: boolean; message: string; dev_reset_token?: string }>('/auth/forgot-password', { email })
      setNotice(data.message)
      if (data.dev_reset_token) {
        setToken(data.dev_reset_token)
      }
      setStage('reset')
    } catch (err) {
      setError(extractApiError(err, 'Unable to initiate password reset.'))
    } finally {
      setBusy(false)
    }
  }

  const confirmReset = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await api.post('/auth/reset-password', { token, new_password: newPassword })
      setStage('done')
    } catch (err) {
      setError(extractApiError(err, 'Unable to reset password.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen bg-bone lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <img src={hero} alt="" className="absolute inset-0 size-full object-cover opacity-75" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/30 to-ink/40" />
        <div className="relative flex h-full flex-col justify-between p-10">
          <button type="button" onClick={() => navigate('/')} className="self-start">
            <Logo light />
          </button>
          <p className="max-w-md font-serif text-4xl leading-tight text-bone">Recover access to your skincare profile and scan reports.</p>
        </div>
      </div>

      <div className="flex flex-col px-6 py-8 md:px-14">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => navigate('/')} className="lg:hidden">
            <Logo />
          </button>
          <button type="button" onClick={() => navigate('/login')} className="ml-auto inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
            <ArrowLeft className="size-4" /> Back to sign in
          </button>
        </div>

        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-10">
          {stage === 'request' && (
            <>
              <h1 className="font-serif text-5xl">Reset password.</h1>
              <p className="mt-2 text-muted">Enter your account email to generate a time-limited reset token.</p>
              <form onSubmit={requestReset} className="mt-8 space-y-4">
                <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" required />
                {error && <p className="rounded-xl bg-clay-soft px-3 py-2 text-sm text-clay">{error}</p>}
                <Button type="submit" size="lg" className="w-full" disabled={busy} icon={<ArrowRight className="size-4" />}>
                  {busy ? 'Requesting…' : 'Send reset token'}
                </Button>
              </form>
            </>
          )}

          {stage === 'reset' && (
            <>
              <h1 className="font-serif text-5xl">Choose a password.</h1>
              <p className="mt-2 text-sm text-muted">{notice}</p>
              <form onSubmit={confirmReset} className="mt-8 space-y-4">
                <Field label="Reset token" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste reset token" required />
                <Field
                  label="New password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  minLength={8}
                  required
                />
                {error && <p className="rounded-xl bg-clay-soft px-3 py-2 text-sm text-clay">{error}</p>}
                <Button type="submit" size="lg" className="w-full" disabled={busy} icon={<ArrowRight className="size-4" />}>
                  {busy ? 'Updating…' : 'Update password'}
                </Button>
              </form>
            </>
          )}

          {stage === 'done' && (
            <div className="rounded-2xl border border-line bg-paper p-8 text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-full bg-sage-soft text-sage">
                <CheckCircle2 className="size-6" />
              </div>
              <h2 className="mt-4 font-serif text-3xl">Password updated</h2>
              <p className="mt-2 text-sm text-muted">You can now sign in with your new password.</p>
              <Button className="mt-6 w-full" onClick={() => navigate('/login')}>
                Return to sign in
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
