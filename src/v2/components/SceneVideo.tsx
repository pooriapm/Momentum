import { useState } from 'react'
import './stage.css'

/**
 * One exercise in the plaster studio, for pages outside the app: no library, no account.
 * When the exercise changes, the old one stays until the new one has a picture, so the studio is never empty.
 */
export function SceneVideo({ id }: { id: string }) {
  const [shown, setShown] = useState(id)
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  return [...new Set([shown, id])].map((video) => (
    <video
      aria-hidden="true"
      autoPlay={!still}
      className={`stage__video${video === shown ? '' : ' is-waiting'}`}
      data-glisse-backdrop=""
      disablePictureInPicture
      key={video}
      loop
      muted
      onLoadedData={() => setShown(video)}
      onLoadedMetadata={still ? (event) => { event.currentTarget.currentTime = event.currentTarget.duration / 2 } : undefined}
      playsInline
      preload="auto"
      src={`/exercise-video/v1/${video}.mp4`}
    />
  ))
}
