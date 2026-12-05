import ffmpeg from 'ffmpeg-static'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const esegui = promisify(execFile)

/**
 * Reel per Facebook dalle slide di un carosello: le immagini scorrono da sole, una dopo l'altra.
 *   /api/reel?i=<elenco degli indirizzi delle slide, JSON in base64url>
 * Video 1080×1920 (9:16), 3,5 secondi per slide con dissolvenza, audio muto (Facebook lo vuole).
 * Accetta solo immagini del pannello (/api/slide) o dello spazio file di Supabase: non scarica indirizzi qualsiasi.
 */
const PRINCIPALE = '#14100e'
const AMMESSI = ['https://private.nocanty.com/api/slide', 'https://bpnpqopqmlrjewwunonw.supabase.co/storage/']
const PER_SLIDE = 3.5
const DISSOLVENZA = 0.5

export default async function handler(req, res) {
  let dir
  try {
    const grezzo = Buffer.from(String(req.query.i || ''), 'base64url').toString('utf8')
    const elenco = JSON.parse(grezzo)
    if (!Array.isArray(elenco) || elenco.length < 2 || elenco.length > 10) return res.status(400).send('Servono da 2 a 10 immagini')
    if (!elenco.every(u => typeof u === 'string' && AMMESSI.some(a => u.startsWith(a)))) return res.status(400).send('Immagine non ammessa')

    dir = await mkdtemp(join(tmpdir(), 'reel-'))
    const file = []
    for (const [k, u] of elenco.entries()) {
      const r = await fetch(u)
      if (!r.ok) return res.status(502).send(`Slide ${k + 1} non scaricata (${r.status})`)
      const f = join(dir, `s${k}.png`)
      await writeFile(f, Buffer.from(await r.arrayBuffer()))
      file.push(f)
    }

    const n = file.length
    const args = ['-y']
    for (const f of file) args.push('-loop', '1', '-t', String(PER_SLIDE), '-i', f)
    args.push('-f', 'lavfi', '-t', String(n * PER_SLIDE - (n - 1) * DISSOLVENZA), '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100')
    const colore = PRINCIPALE.replace('#', '0x')
    let filtro = file.map((_, k) =>
      `[${k}:v]scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=${colore},setsar=1,fps=30,format=yuv420p[v${k}]`).join(';')
    let ultimo = 'v0'
    for (let k = 1; k < n; k++) {
      const out = k === n - 1 ? 'vout' : `x${k}`
      filtro += `;[${ultimo}][v${k}]xfade=transition=fade:duration=${DISSOLVENZA}:offset=${(k * (PER_SLIDE - DISSOLVENZA)).toFixed(2)}[${out}]`
      ultimo = out
    }
    const uscita = join(dir, 'reel.mp4')
    args.push('-filter_complex', filtro, '-map', '[vout]', '-map', `${n}:a`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
      '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', uscita)
    await esegui(ffmpeg, args, { timeout: 50000 })

    const video = await readFile(uscita)
    res.setHeader('Content-Type', 'video/mp4')
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400, immutable')
    res.setHeader('Content-Length', String(video.length))
    return res.status(200).send(video)
  } catch (e) {
    return res.status(500).send(`Reel non creato: ${String(e?.message || e).slice(0, 300)}`)
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}
