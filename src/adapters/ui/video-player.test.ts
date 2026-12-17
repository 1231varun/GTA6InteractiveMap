import { expect, it } from 'vitest';
import { ALL_VIDEOS } from '../../data/details';
import { videoUrl } from '../pages/page-parts';
import { playerAddress } from './video-player';

it('plays every video we link to, from the right moment', () => {
  for (const video of ALL_VIDEOS) expect(playerAddress(videoUrl(video)), video.title).toContain(video.id);
  expect(playerAddress('https://www.youtube.com/watch?v=abcdefghijk&t=95s')).toMatch(
    /^https:\/\/www\.youtube-nocookie\.com\/embed\/abcdefghijk\?.*&start=95$/,
  );
});

it('plays nothing but YouTube', () => {
  for (const address of [
    'https://example.com/watch?v=abcdefghijk',
    'https://www.youtube.com/watch?v=abcdefghijk"><script>',
    'javascript:alert(1)',
    '',
  ])
    expect(playerAddress(address)).toBeNull();
});
