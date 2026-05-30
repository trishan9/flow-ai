'use client'

import { useState, useRef, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { ArrowLeft, Loader2 } from 'lucide-react'

import { AuthSplitLayout } from '@/components/auth/AuthSplitLayout'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { verifyResetOtpAction, resetPasswordAction } from '@/lib/api/auth'

// ---------------------------------------------------------------------------
// OTP Input
// ---------------------------------------------------------------------------

function OtpInput({ onComplete }: { onComplete: (otp: string) => void }) {
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''))
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])

  const handleChange = (index: number, value: string) => {
    if (!/^\d?$/.test(value)) return
    const next = [...digits]
    next[index] = value
    setDigits(next)

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus()
    }

    if (next.every(d => d !== '')) {
      onComplete(next.join(''))
    }
  }

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  const handlePaste = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (pasted.length === 6) {
      const next = pasted.split('')
      setDigits(next)
      inputRefs.current[5]?.focus()
      onComplete(pasted)
    }
  }

  return (
    <div className="flex gap-2.5 justify-center" onPaste={handlePaste}>
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={el => { inputRefs.current[i] = el }}
          type="text"
          inputMode="numeric"
          maxLength={1}
          value={digit}
          onChange={e => handleChange(i, e.target.value)}
          onKeyDown={e => handleKeyDown(i, e)}
          className="w-11 h-12 text-center text-[18px] font-semibold font-mono rounded-[10px] border border-input bg-white focus:outline-none focus:ring-2 focus:ring-[#16a34a] focus:border-[#16a34a] transition-all"
        />
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// New Password Form
// ---------------------------------------------------------------------------

const passwordSchema = z
  .object({
    new_password: z.string().min(8, 'Password must be at least 8 characters'),
    confirm_password: z.string(),
  })
  .refine(d => d.new_password === d.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  })

type PasswordFormValues = z.infer<typeof passwordSchema>

function NewPasswordForm({ token }: { token: string }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
  })

  const onSubmit = async (data: PasswordFormValues) => {
    setLoading(true)
    try {
      await resetPasswordAction(token, data.new_password)
      toast.success('Password reset successfully! Please sign in.')
      router.push('/login')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Reset failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[22px] font-bold tracking-[-0.02em] text-gray-900">
          Set new password
        </h1>
        <p className="text-[13.5px] text-muted-foreground mt-1">
          Choose a strong password for your account.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="new_password">New password</Label>
          <Input
            id="new_password"
            type="password"
            placeholder="Min 8 characters"
            autoComplete="new-password"
            {...register('new_password')}
            aria-invalid={!!errors.new_password}
          />
          {errors.new_password && (
            <p className="text-[11.5px] text-red-500">{errors.new_password.message}</p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="confirm_password">Confirm password</Label>
          <Input
            id="confirm_password"
            type="password"
            placeholder="Repeat your password"
            autoComplete="new-password"
            {...register('confirm_password')}
            aria-invalid={!!errors.confirm_password}
          />
          {errors.confirm_password && (
            <p className="text-[11.5px] text-red-500">{errors.confirm_password.message}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full h-11 flex items-center justify-center gap-2 text-white font-semibold rounded-[10px] text-[14px] transition-opacity disabled:opacity-70"
          style={{ background: '#15803d' }}
        >
          {loading ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            'Reset password'
          )}
        </button>
      </form>

      <Link
        href="/login"
        className="flex items-center justify-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft size={14} />
        Back to sign in
      </Link>
    </div>
  )
}

// ---------------------------------------------------------------------------
// OTP Mode
// ---------------------------------------------------------------------------

function OtpMode({ email }: { email: string }) {
  const [loading, setLoading] = useState(false)
  const [resetToken, setResetToken] = useState<string | null>(null)

  const handleOtpComplete = async (otp: string) => {
    setLoading(true)
    try {
      const res = await verifyResetOtpAction(email, otp)
      setResetToken(res.reset_token)
      toast.success('OTP verified! Set your new password.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid OTP. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  if (resetToken) {
    return <NewPasswordForm token={resetToken} />
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[22px] font-bold tracking-[-0.02em] text-gray-900">
          Enter OTP code
        </h1>
        <p className="text-[13.5px] text-muted-foreground mt-1">
          We sent a 6-digit code to{' '}
          <span className="font-medium text-gray-700">{email}</span>.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        <OtpInput onComplete={handleOtpComplete} />

        {loading && (
          <div className="flex justify-center">
            <Loader2 size={20} className="animate-spin text-[#16a34a]" />
          </div>
        )}
      </div>

      <Link
        href="/login"
        className="flex items-center justify-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft size={14} />
        Back to sign in
      </Link>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

function ResetPasswordContent() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token')
  const mode = searchParams.get('mode')
  const email = searchParams.get('email') ?? ''

  return (
    <AuthSplitLayout>
      {token ? (
        <NewPasswordForm token={token} />
      ) : mode === 'otp' ? (
        <OtpMode email={email} />
      ) : (
        <div className="flex flex-col gap-4 text-center">
          <p className="text-muted-foreground text-[13.5px]">
            Invalid reset link. Please request a new one.
          </p>
          <Link
            href="/forgot-password"
            className="text-[#15803d] font-semibold text-[13px] hover:underline"
          >
            Forgot password?
          </Link>
        </div>
      )}
    </AuthSplitLayout>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordContent />
    </Suspense>
  )
}




