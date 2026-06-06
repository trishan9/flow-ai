'use client'

import { LogOut } from 'lucide-react'
import { useModal } from '@/components/layout/modal-context'
import { SignOutModal } from '@/components/modals/SignOutModal'

export function SignOutButton() {
  const { open } = useModal()

  return (
    <button
      onClick={() => open(<SignOutModal />)}
      className="flex items-center gap-1.5 text-[12.5px] text-gray-500 hover:text-gray-800 transition-colors px-2.5 py-1.5 rounded-lg hover:bg-gray-100"
    >
      <LogOut size={13} strokeWidth={2} />
      Sign out
    </button>
  )
}
