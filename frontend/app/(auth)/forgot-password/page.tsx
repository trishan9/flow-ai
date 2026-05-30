'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { ArrowLeft, CheckCircle, Loader2 } from 'lucide-react'

import { AuthSplitLayout } from '@/components/auth/AuthSplitLayout'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { forgotPasswordAction } from '@/lib/api/auth'

const schema = z.object({
  email: z.string().email('Enter a valid email'),
})
type FormValues = z.infer<typeof schema>

export default function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [submittedEmail, setSubmittedEmail] = useState('')

  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: FormValues) => {
    setLoading(true)
    try {
      await forgotPasswordAction(data.email)
      setSubmittedEmail(data.email)
      setSubmitted(true)
      toast.success('Reset instructions sent!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  if (submitted) {
    return (
      <AuthSplitLayout>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col items-center gap-4 text-center py-6">
            <div style={{ width: 56, height: 56, borderRadius: 999, background: '#ecfdf3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CheckCircle size={28} color="#15803d" strokeWidth={2} />
            </div>
            <div>
              <h1 style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.15, color: 'var(--fg,#0b1410)', margin: '0 0 8px' }}>
                Check your email
              </h1>
              <p style={{ fontSize: 14, color: 'var(--flowai-muted,#6a7570)', lineHeight: 1.5 }}>
                We sent a reset link to{' '}
                <span style={{ fontWeight: 600, color: 'var(--fg-2,#2f3a34)' }}>{submittedEmail}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <Link
              href={`/reset-password?email=${encodeURIComponent(submittedEmail)}&mode=otp`}
              style={{
                width: '100%', height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center',
                gap: 8, background: '#15803d', color: 'white', fontWeight: 600, fontSize: 14,
                borderRadius: 10, textDecoration: 'none', boxShadow: '0 1px 2px rgba(21,128,61,0.2)',
              }}
            >
              Enter OTP instead
            </Link>
            <Link href="/login" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 13, color: 'var(--flowai-muted,#6a7570)', padding: '8px 0', textDecoration: 'none' }}>
              <ArrowLeft size={14} /> Back to sign in
            </Link>
          </div>
        </div>
      </AuthSplitLayout>
    )
  }

  return (
    <AuthSplitLayout>
      <div className="flex flex-col gap-7">

        <div>
          <h1 style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.15, color: 'var(--fg,#0b1410)', margin: 0 }}>
            Reset your password
          </h1>
          <p style={{ fontSize: 14, color: 'var(--flowai-muted,#6a7570)', marginTop: 8, lineHeight: 1.5 }}>
            Enter your email and we&apos;ll send you a reset link.
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email" style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--fg-2,#2f3a34)' }}>Email</Label>
            <Input id="email" type="email" placeholder="you@company.com" autoComplete="email" style={{ borderRadius: 10, height: 42 }} {...register('email')} />
            {errors.email && <p className="text-[11.5px] text-red-500">{errors.email.message}</p>}
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              width: '100%', height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center',
              gap: 8, background: '#15803d', color: 'white', fontWeight: 600, fontSize: 14,
              borderRadius: 10, border: 'none', cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.7 : 1, boxShadow: '0 1px 2px rgba(21,128,61,0.2)',
            }}
          >
            {loading ? <Loader2 size={18} className="animate-spin" /> : 'Send reset link'}
          </button>
        </form>

        <Link href="/login" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 13, color: 'var(--flowai-muted,#6a7570)', textDecoration: 'none' }}>
          <ArrowLeft size={14} /> Back to sign in
        </Link>
      </div>
    </AuthSplitLayout>
  )
}


