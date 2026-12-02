import { unstable_cache } from 'next/cache';
import prisma from './prisma';

export const getCachedImageByShortId = unstable_cache(
  async (shortId: string) =>
    prisma.image.findUnique({
      where: { shortId },
    }),
  ['vip-image-by-short-id'],
  { revalidate: 3600 },
);
