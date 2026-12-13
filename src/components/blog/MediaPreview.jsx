import { useEffect, useState } from 'react'

export default function MediaPreview({ file, video = false }) {
  const [url, setUrl] = useState('')

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file)
    let active = true
    Promise.resolve().then(() => {
      if (active) setUrl(objectUrl)
    })
    return () => {
      active = false
      URL.revokeObjectURL(objectUrl)
    }
  }, [file])

  if (!url) return null
  return video
    ? <video src={url} controls preload="metadata">Your browser does not support embedded video.</video>
    : <img src={url} alt="Selected post image preview" />
}
