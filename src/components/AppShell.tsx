import Link from 'next/link'

export const PAGE_BG = 'min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900'

// Shared page frame for the signed-in app: background, logo and a right-hand
// nav slot (back link, account menu, etc.).
export default function AppShell({
  right,
  children,
}: {
  right?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className={PAGE_BG}>
      <nav className="border-b border-white/10 px-4 sm:px-8 py-4 flex justify-between items-center gap-4">
        <Link href="/dashboard" className="text-white font-bold text-xl tracking-tight">
          JobSync <span className="text-purple-400">AI</span>
        </Link>
        {right}
      </nav>
      {children}
    </div>
  )
}

export function BackLink({ href = '/dashboard', label = '← Back' }: { href?: string; label?: string }) {
  return (
    <Link href={href} className="text-white/50 hover:text-white text-sm transition-colors">
      {label}
    </Link>
  )
}

export function CenteredMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${PAGE_BG} flex items-center justify-center`}>
      <div className="text-white/50 text-lg">{children}</div>
    </div>
  )
}
