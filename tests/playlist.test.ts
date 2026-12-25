import assert from 'node:assert/strict'
import test from 'node:test'
import {
  incrementTrackPlayCount,
  normalizePlayCount,
  sortTracksForPlayback,
  updateTrackDetails,
} from '../src/lib/playlist.ts'

const tracks = [
  { id: 'b', title: 'Bravo', playCount: 2, order: 0 },
  { id: 'a', title: 'Alpha', playCount: 5, order: 1 },
  { id: 'c', title: 'Charlie', playCount: 2, order: 2 },
]

test('play count migration accepts non-negative integers and defaults invalid values to zero', () => {
  assert.equal(normalizePlayCount(4), 4)
  assert.equal(normalizePlayCount(undefined), 0)
  assert.equal(normalizePlayCount(-1), 0)
  assert.equal(normalizePlayCount(1.5), 0)
})

test('incrementing a play count preserves the track and leaves other tracks unchanged', () => {
  const updated = incrementTrackPlayCount(tracks, 'a')

  assert.equal(updated.find((track) => track.id === 'a')?.playCount, 6)
  assert.equal(updated.find((track) => track.id === 'b')?.playCount, 2)
  assert.equal(tracks.find((track) => track.id === 'a')?.playCount, 5)
})

test('editing metadata or URL preserves the track ID and play count', () => {
  const updated = updateTrackDetails(
    { ...tracks[0], url: 'https://youtu.be/old', artist: 'Old artist' },
    { title: 'Updated title', url: 'https://youtu.be/new', artist: 'New artist' },
  )

  assert.equal(updated.id, 'b')
  assert.equal(updated.playCount, 2)
  assert.equal(updated.title, 'Updated title')
  assert.equal(updated.url, 'https://youtu.be/new')
  assert.equal(updated.artist, 'New artist')
})

test('Play All sorting supports both title and play-count directions with stable ties', () => {
  assert.deepEqual(
    sortTracksForPlayback(tracks, 'title-asc').map((track) => track.id),
    ['a', 'b', 'c'],
  )
  assert.deepEqual(
    sortTracksForPlayback(tracks, 'title-desc').map((track) => track.id),
    ['c', 'b', 'a'],
  )
  assert.deepEqual(
    sortTracksForPlayback(tracks, 'plays-desc').map((track) => track.id),
    ['a', 'b', 'c'],
  )
  assert.deepEqual(
    sortTracksForPlayback(tracks, 'plays-asc').map((track) => track.id),
    ['b', 'c', 'a'],
  )
})
