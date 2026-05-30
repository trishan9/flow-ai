'use client'

import { useRouter } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { BrandMark } from '@/components/layout/BrandMark'

export default function WelcomePage() {
  const router = useRouter()

  return (
    <div
      className="min-h-svh flex flex-col items-center justify-center relative overflow-hidden px-6"
      style={{
        background: 'linear-gradient(135deg, #052e1c 0%, #0f3a26 40%, #0a3e3a 100%)',
      }}
    >
      {/* Geometric floating elements */}
      <div className="absolute inset-0 pointer-events-none">
        {/* Large rotating box - top right */}
        <div
          className="absolute w-64 h-64 rounded-3xl border border-white/10"
          style={{
            top: '-80px',
            right: '-60px',
            transform: 'rotate(25deg)',
            background: 'linear-gradient(135deg, rgba(255,255,255,0.04), rgba(255,255,255,0.01))',
          }}
        />
        {/* Medium box - bottom left */}
        <div
          className="absolute w-48 h-48 rounded-2xl border border-white/8"
          style={{
            bottom: '-50px',
            left: '-40px',
            transform: 'rotate(-18deg)',
            background: 'rgba(255,255,255,0.03)',
          }}
        />
        {/* Small circle - top left */}
        <div
          className="absolute w-32 h-32 rounded-full border border-white/10"
          style={{ top: '15%', left: '8%' }}
        />
        {/* Tiny circle - bottom right */}
        <div
          className="absolute w-20 h-20 rounded-full border border-white/10"
          style={{ bottom: '20%', right: '12%' }}
        />
        {/* Glowing orb - center top */}
        <div
          className="absolute w-96 h-96 rounded-full"
          style={{
            top: '-180px',
            left: '50%',
            transform: 'translateX(-50%)',
            background:
              'radial-gradient(circle, rgba(22, 163, 74, 0.25) 0%, transparent 70%)',
          }}
        />
        {/* Glowing orb - bottom center */}
        <div
          className="absolute w-80 h-80 rounded-full"
          style={{
            bottom: '-140px',
            left: '50%',
            transform: 'translateX(-50%)',
            background:
              'radial-gradient(circle, rgba(20, 184, 166, 0.2) 0%, transparent 70%)',
          }}
        />
      </div>

      {/* Content */}
      <div className="relative z-10 flex flex-col items-center gap-8 text-center max-w-md">
        {/* Logo */}
        <div className="flex items-center gap-2.5">
          <BrandMark size={40} tone="light" />
          <span className="text-white font-bold text-[17px] tracking-[-0.01em]">FlowAI</span>
        </div>

        {/* Heading */}
        <div>
          <h1 className="text-[36px] font-bold tracking-[-0.03em] text-white leading-tight">
            Welcome to FlowAI ✨
          </h1>
          <p className="text-[15px] text-white/70 mt-3">
            Your workspace is ready.
          </p>
        </div>

        {/* CTA button */}
        <button
          onClick={() => router.push('/')}
          className="flex items-center gap-2 px-8 h-12 text-white font-semibold rounded-[12px] text-[15px] shadow-lg transition-opacity hover:opacity-90"
          style={{ background: 'linear-gradient(135deg, #16a34a, #14b8a6)' }}
        >
          Get started
          <ArrowRight size={18} strokeWidth={2.5} />
        </button>

        {/* Verify reminder */}
        <p className="text-[12px] text-white/40">
          Check your email to verify your account.
        </p>
      </div>
    </div>
  )
}
