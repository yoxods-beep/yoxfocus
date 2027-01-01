import { Mascot } from './Mascot'

export function Missing({ acceso, memoria }: { acceso: boolean; memoria: boolean }) {
  return (
    <main className="gate">
      <Mascot mood="asleep" className="big" />
      <h1>Falta un paso</h1>
      <p>Esto se hace una sola vez, en los ajustes del proyecto en Vercel. Después, vuelve a desplegar.</p>
      <ul className="todo">
        {!acceso && <li><strong>Un código de acceso</strong>Crea la variable <code>ACCESS_CODE</code> con una contraseña larga. Sin ella cualquiera podría usar tu agente.</li>}
        {!memoria && <li><strong>Un lugar para su memoria</strong>En Storage, añade Upstash Redis (tiene plan gratuito) y conéctalo a este proyecto.</li>}
      </ul>
    </main>
  )
}
