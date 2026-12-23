import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAestheticComponent } from "@/aesthetics";
import { CanvasStage } from "@/components/CanvasStage";
import { ChannelOffline } from "@/components/ChannelOffline";
import { SceneAudio } from "@/components/SceneAudio";
import { ALL_SLUGS, getAesthetic } from "@/lib/registry";
import { thumbFor } from "@/lib/thumbs";

export function generateStaticParams() {
  return ALL_SLUGS.map((aesthetic) => ({ aesthetic }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[aesthetic]">): Promise<Metadata> {
  const { aesthetic: slug } = await params;
  const a = getAesthetic(slug);
  if (!a) return { title: "ScrapBook" };
  // A shared link shows the channel itself, using the same capture as the map.
  const thumb = thumbFor(a.slug);
  return {
    title: `${a.name} · ScrapBook`,
    description: a.tagline,
    openGraph: {
      title: a.name,
      description: a.tagline,
      siteName: "ScrapBook",
      type: "website",
      images: thumb ? [{ url: thumb, width: 640, height: 360 }] : "/og.jpg",
    },
  };
}

export default async function AestheticPage({ params }: PageProps<"/[aesthetic]">) {
  const { aesthetic: slug } = await params;
  const a = getAesthetic(slug);
  if (!a) notFound();

  const Page = getAestheticComponent(a.slug);

  return (
    <CanvasStage
      width={a.canvas.width}
      height={a.canvas.height}
      mode={a.canvas.mode}
      letterbox={a.letterbox ?? "#000"}
    >
      <SceneAudio slug={a.slug} />
      {Page ? <Page /> : <ChannelOffline aesthetic={a} />}
    </CanvasStage>
  );
}
