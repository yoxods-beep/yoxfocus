import { Login } from '@/components/Login'
import { Shell } from '@/components/Shell'
import { authed } from '@/lib/auth'
import { getProfile } from '@/lib/data'
import { env, setup } from '@/lib/env'
import { Missing } from '@/components/Missing'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const s = setup()
  if (!s.acceso || !s.memoria) return <Missing acceso={s.acceso} memoria={s.memoria} />
  if (!(await authed())) return <Login name={env.accessCode ? ((await getProfile())?.name ?? '') : ''} />
  return <Shell />
}
