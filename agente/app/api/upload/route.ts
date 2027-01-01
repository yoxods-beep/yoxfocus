import { writeFile } from '@/lib/computer'
import { fail, guard, json } from '@/lib/http'

export const maxDuration = 300

export const POST = guard(async (req) => {
  const file = (await req.formData()).get('file')
  if (!(file instanceof File)) return fail('Falta el fichero')
  if (file.size > 4 * 1024 * 1024) return fail('Cada fichero puede pesar 4 MB como mucho')
  const name = file.name.normalize('NFC').replace(/[^\p{L}\p{N}._ -]/gu, '_').replace(/^\.+/, '').slice(-100) || 'fichero'
  await writeFile(`Descargas/${name}`, Buffer.from(await file.arrayBuffer()))
  return json({ name })
})
