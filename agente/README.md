# Agente

Un agente con su propio ordenador. Le pones nombre, te escribe él primero y ves su pantalla en directo.

## Publicarlo en Vercel

1. Crea un proyecto desde este repositorio con **Root Directory** `agente`.
2. En **Storage**, conecta **Upstash Redis**.
3. En **Environment Variables**, añade `ACCESS_CODE` y `CRON_SECRET`.
4. Pon saldo en **AI Gateway**, o añade `ANTHROPIC_API_KEY`.
5. Despliega y entra con tu código.

El resto de opciones están explicadas en `.env.example`.

## En tu máquina (Linux)

```sh
npm install
ACCESS_CODE=prueba ANTHROPIC_API_KEY=… npm run dev
```

Aquí el ordenador del agente es tu propia máquina: su terminal puede leer tus ficheros. Úsalo solo para desarrollo, mejor en un contenedor. Requiere Node 22.22 o posterior. `npm test` pasa las pruebas.

## Cómo está hecho

| Carpeta | Qué hay |
| --- | --- |
| `computer/` | Lo que se instala en su ordenador: escritorio, Chrome y vídeo en directo |
| `lib/agent/` | El bucle del agente, sus herramientas y cuándo pide permiso |
| `lib/computer/` | Dónde vive el ordenador: microVM de Vercel o máquina local |
| `app/`, `components/` | La app |

El permiso para cambiar algo en tus apps conectadas lo exige el servidor (`lib/agent/policy.ts`). Lo que hace con el navegador o la terminal depende de que el modelo siga la instrucción de preguntar antes.

## APK para Android

`android/compilar.sh` lo crea sin Android Studio. La app pregunta la dirección de tu agente al abrirla por primera vez y, cerrada, mira cada 15 minutos si te ha escrito para avisarte. Guarda la clave con la que lo firmas: sin ella no podrás actualizarlo encima.
