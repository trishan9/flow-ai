'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Eye, EyeOff, Loader2 } from 'lucide-react'

import { AuthSplitLayout } from '@/components/auth/AuthSplitLayout'
import { OAuthButtons } from '@/components/auth/OAuthButtons'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { signupAction } from '@/lib/api/auth'

const schema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})
type FormValues = z.infer<typeof schema>

export default function SignupPage() {
  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)

  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: FormValues) => {
    setLoading(true)
    try {
      await signupAction(data.email, data.password, data.name)
      toast.success('Account created! Welcome to FlowAI.')
      router.push('/welcome')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sign up failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthSplitLayout>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

        {/* Heading */}
        <div>
          <h1 style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.15, color: 'var(--fg, #0b1410)', margin: 0 }}>
            Create your account
          </h1>
          <p style={{ fontSize: 14, color: 'var(--flowai-muted, #6a7570)', marginTop: 8, lineHeight: 1.5 }}>
            Get started with FlowAI
          </p>
        </div>

        {/* OAuth */}
        <OAuthButtons />

        {/* OR */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, color: 'var(--flowai-muted-2, #99a39d)', fontSize: 12, fontWeight: 500 }}>
          <div style={{ flex: 1, height: 1, background: 'var(--flowai-border, #e1e8e4)' }} />
          OR
          <div style={{ flex: 1, height: 1, background: 'var(--flowai-border, #e1e8e4)' }} />
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Name */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Label htmlFor="name" style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--fg-2, #2f3a34)' }}>Full name</Label>
            <Input id="name" type="text" placeholder="Enter your name" autoComplete="name" style={{ borderRadius: 10, height: 42 }} {...register('name')} />
            {errors.name && <p style={{ fontSize: '11.5px', color: '#dc2626' }}>{errors.name.message}</p>}
          </div>

          {/* Email */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Label htmlFor="email" style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--fg-2, #2f3a34)' }}>Email</Label>
            <Input id="email" type="email" placeholder="you@company.com" autoComplete="email" style={{ borderRadius: 10, height: 42 }} {...register('email')} />
            {errors.email && <p style={{ fontSize: '11.5px', color: '#dc2626' }}>{errors.email.message}</p>}
          </div>

          {/* Password */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Label htmlFor="password" style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--fg-2, #2f3a34)' }}>Password</Label>
            <div style={{ position: 'relative' }}>
              <Input id="password" type={showPassword ? 'text' : 'password'} placeholder="Min 8 characters" autoComplete="new-password" style={{ borderRadius: 10, height: 42, paddingRight: 40 }} {...register('password')} />
              <button type="button" onClick={() => setShowPassword(v => !v)} tabIndex={-1}
                style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', color: '#6a7570', background: 'none', border: 'none', cursor: 'pointer' }}>
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {errors.password
              ? <p style={{ fontSize: '11.5px', color: '#dc2626' }}>{errors.password.message}</p>
              : <p style={{ fontSize: '11.5px', color: 'var(--flowai-muted, #6a7570)' }}>Min 8 characters, at least one number.</p>
            }
          </div>

          {/* Submit */}
          <button type="submit" disabled={loading}
            style={{
              width: '100%', height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center',
              gap: 8, background: '#15803d', color: 'white', fontWeight: 600, fontSize: 14,
              borderRadius: 10, border: 'none', cursor: loading ? 'not-allowed' : 'pointer',
              opacity: loading ? 0.7 : 1, boxShadow: '0 1px 2px rgba(21,128,61,0.15)',
              marginTop: 6,
            }}
          >
            {loading ? <Loader2 size={18} className="animate-spin" /> : 'Create account'}
          </button>
        </form>

        {/* Toggle */}
        <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--flowai-muted, #6a7570)' }}>
          Already have an account?{' '}
          <Link href="/login" style={{ color: 'var(--flowai-primary, #15803d)', fontWeight: 600 }}>Sign in</Link>
        </p>

        {/* Terms */}
        <p style={{ fontSize: 11.5, color: 'var(--flowai-muted-2, #99a39d)', lineHeight: 1.5, textAlign: 'center' }}>
          By continuing, you agree to FlowAI&apos;s{' '}
          <Link href="/legal/terms" style={{ color: 'var(--flowai-muted, #6a7570)', textDecoration: 'underline' }}>Terms</Link>{' '}and{' '}
          <Link href="/legal/privacy" style={{ color: 'var(--flowai-muted, #6a7570)', textDecoration: 'underline' }}>Privacy</Link>
        </p>

      </div>
    </AuthSplitLayout>
  )
}


