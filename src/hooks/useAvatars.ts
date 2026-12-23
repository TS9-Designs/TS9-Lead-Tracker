import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { couldNot } from '../lib/errors'

const SIZE = 256

/** Crops to a square and shrinks, so a phone photo becomes a small file before it leaves the device. */
async function squareJpeg(file: File): Promise<Blob> {
  const image = await createImageBitmap(file)
  const side = Math.min(image.width, image.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // transparent pictures would otherwise turn black
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIZE, SIZE)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('empty'))), 'image/jpeg', 0.85))
}

/** Profile pictures by email. `upload` and `remove` act on the signed-in person's own, and return an error to show. */
export function useAvatars(me: string | null, emails: string[]) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [version, setVersion] = useState(0)
  const key = emails.map((e) => e.toLowerCase()).sort().join(',')

  useEffect(() => {
    if (!key) return
    let active = true
    void supabase.storage
      .from('avatars')
      .createSignedUrls(key.split(','), 60 * 60 * 24)
      .then(({ data }) => {
        if (!active || !data) return
        // People without a picture come back with an error instead of a link.
        const found: Record<string, string> = {}
        for (const d of data) if (d.path && d.signedUrl && !d.error) found[d.path] = d.signedUrl
        setUrls(found)
      })
    return () => {
      active = false
    }
  }, [key, version])

  const upload = useCallback(
    async (file: File): Promise<string | null> => {
      if (!me) return 'Sign in first.'
      let picture: Blob
      try {
        picture = await squareJpeg(file)
      } catch {
        return 'That file could not be read. Try a JPG or PNG.'
      }
      const { error } = await supabase.storage.from('avatars').upload(me.toLowerCase(), picture, { upsert: true, contentType: 'image/jpeg' })
      if (error) return couldNot('save the picture', error.message)
      setVersion((v) => v + 1)
      return null
    },
    [me],
  )

  const remove = useCallback(async (): Promise<string | null> => {
    if (!me) return 'Sign in first.'
    const { error } = await supabase.storage.from('avatars').remove([me.toLowerCase()])
    if (error) return couldNot('remove the picture', error.message)
    setVersion((v) => v + 1)
    return null
  }, [me])

  return { urls, upload, remove }
}
