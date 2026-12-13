import { useCallback, useEffect, useState } from 'react'
import { listPublishedBlogPosts } from '../services/adminService'
import {
  listBlogCategories,
  listMyCommunityPosts,
  listSavedBlogPostIds,
} from '../services/blogService'
import { isSupabaseConfigured } from '../lib/supabase'

export default function useBlogFeed(userId) {
  const [posts, setPosts] = useState([])
  const [myPosts, setMyPosts] = useState([])
  const [savedIds, setSavedIds] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')
    try {
      const [postRows, categoryRows, ownedPosts, savedPostIds] = await Promise.all([
        listPublishedBlogPosts({ all: true, userId }),
        listBlogCategories(),
        userId ? listMyCommunityPosts(userId) : Promise.resolve([]),
        userId ? listSavedBlogPostIds(userId) : Promise.resolve([]),
      ])
      setPosts(postRows)
      setCategories(categoryRows)
      setMyPosts(ownedPosts)
      setSavedIds(savedPostIds)
    } catch (cause) {
      setError(cause.message || 'Unable to load the blog feed.')
      throw cause
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    let active = true
    if (!isSupabaseConfigured) {
      setLoading(false)
      return undefined
    }

    setLoading(true)
    setError('')
    Promise.all([
      listPublishedBlogPosts({ all: true, userId }),
      listBlogCategories(),
      userId ? listMyCommunityPosts(userId) : Promise.resolve([]),
      userId ? listSavedBlogPostIds(userId) : Promise.resolve([]),
    ])
      .then(([postRows, categoryRows, ownedPosts, savedPostIds]) => {
        if (!active) return
        setPosts(postRows)
        setCategories(categoryRows)
        setMyPosts(ownedPosts)
        setSavedIds(savedPostIds)
      })
      .catch((cause) => {
        if (active) setError(cause.message || 'Unable to load the blog feed.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [userId])

  return {
    posts,
    setPosts,
    myPosts,
    setMyPosts,
    savedIds,
    setSavedIds,
    categories,
    loading,
    error,
    setError,
    refresh,
    reload: refresh,
  }
}
