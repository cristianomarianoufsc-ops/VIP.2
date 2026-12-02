import { NextResponse } from 'next/server';
import prisma from '../../lib/prisma';
import { getImageShareUrl } from '../../lib/siteUrl';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const images = await prisma.image.findMany({
      orderBy: { createdAt: 'desc' },
    });
    const imagesWithCanonicalLinks = images.map((image) => ({
      ...image,
      shortUrl: getImageShareUrl(image.shortId),
    }));
    return NextResponse.json(imagesWithCanonicalLinks);
  } catch (error: any) {
    console.error('Erro ao buscar imagens:', error);
    return NextResponse.json(
      { error: 'Erro ao buscar imagens', detail: error.message },
      { status: 500 }
    );
  }
}
