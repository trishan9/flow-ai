'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { CheckCircle, XCircle, Loader2, ArrowRight } from 'lucide-react'

import { AuthSplitLayout } from '@/components/auth/AuthSplitLayout'
import { verifyEmailAction } from '@/lib/api/auth'

type State = 'loading' | 'success' | 'error'

function VerifyEmailContent() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token')

  const [state, setState] = useState<State>('loading')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!token) {
      setState('error')
      setMessage('Missing verification token.')
      return
    }

    verifyEmailAction(token)
      .then(res => {
        setState('success')
        setMessage(res.message ?? 'Your email has been verified.')
      })
      .catch(err => {
        setState('error')
        setMessage(
          err instanceof Error
            ? err.message
            : 'Verification failed. The link may have expired.'
        )
      })
  }, [token])

  return (
    <AuthSplitLayout>
      <div className="flex flex-col items-center gap-5 text-center py-8">
        {state === 'loading' && (
          <>
            <Loader2 size={40} className="animate-spin text-[#16a34a]" />
            <div>
              <h1 className="text-[22px] font-bold tracking-[-0.02em] text-gray-900">
                Verifying your email
              </h1>
              <p className="text-[13.5px] text-muted-foreground mt-1">Please wait a moment...</p>
            </div>
          </>
        )}

        {state === 'success' && (
          <>
            <div className="w-16 h-16 rounded-full bg-green-50 flex items-center justify-center">
              <CheckCircle size={32} className="text-green-600" strokeWidth={2} />
            </div>
            <div>
              <h1 className="text-[22px] font-bold tracking-[-0.02em] text-gray-900">
                Email verified!
              </h1>
              <p className="text-[13.5px] text-muted-foreground mt-1 max-w-[280px]">{message}</p>
            </div>
            <Link
              href="/"
              className="w-full h-11 flex items-center justify-center gap-2 text-white font-semibold rounded-[10px] text-[14px] max-w-[260px]"
              style={{ background: '#15803d' }}
            >
              Go to app
              <ArrowRight size={16} strokeWidth={2.5} />
            </Link>
          </>
        )}

        {state === 'error' && (
          <>
            <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center">
              <XCircle size={32} className="text-red-500" strokeWidth={2} />
            </div>
            <div>
              <h1 className="text-[22px] font-bold tracking-[-0.02em] text-gray-900">
                Verification failed
              </h1>
              <p className="text-[13.5px] text-muted-foreground mt-1 max-w-[280px]">{message}</p>
            </div>
            <Link
              href="/login"
              className="text-[13px] text-[#15803d] font-semibold hover:underline"
            >
              Back to sign in
            </Link>
          </>
        )}
      </div>
    </AuthSplitLayout>
  )
}

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmailContent />
    </Suspense>
  )
}

