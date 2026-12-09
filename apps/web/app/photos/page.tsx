import { redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { closestBodyWeight } from "@replog/shared";
import { Text } from "@/app/components/language-provider";
import { Message, Screen } from "@/app/components/ui";
import type { PhotoPose } from "@/lib/photos";
import { getSessionUser, serverApi } from "@/lib/api/server";
import PhotoGallery, { type GalleryPhoto } from "./photo-gallery";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface ApiPhoto {
  id: string;
  takenOn: string;
  pose: PhotoPose;
  note: string | null;
  path: string;
  sizeBytes: number;
  url: string | null;
}

interface ApiWeight {
  date: string;
  weightKg: number;
}

export default async function PhotosPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const title = <Text ro="Poze de progres" en="Progress photos" />;

  let rows: ApiPhoto[];
  let weights: { date: string; weight_kg: number }[] = [];
  try {
    const [photoRows, weightRows] = await Promise.all([
      serverApi<ApiPhoto[]>("/photos"),
      serverApi<ApiWeight[]>("/metrics/weight").catch(() => [] as ApiWeight[]),
    ]);
    rows = photoRows;
    weights = weightRows.map((w) => ({ date: w.date, weight_kg: w.weightKg }));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return (
      <Screen width="wide" back={false} title={title}>
        <Message tone="red">
          <Text ro="Nu s-au putut încărca pozele:" en="Could not load the photos:" /> {message}
        </Message>
      </Screen>
    );
  }

  const photos: GalleryPhoto[] = rows
    .filter((row): row is ApiPhoto & { url: string } => Boolean(row.url))
    .map((row) => ({
      id: row.id,
      taken_on: row.takenOn,
      pose: row.pose,
      note: row.note,
      path: row.path,
      size_bytes: row.sizeBytes,
      url: row.url,
      weight_kg: closestBodyWeight(row.takenOn, weights, 7),
    }));

  return (
    <Screen
      width="wide"
      back={false}
      eyebrow={
        <span className="inline-flex items-center gap-1.5">
          <Lock className="size-3.5" strokeWidth={1.75} />
          <span>
            <Text ro="CRIPTATE" en="ENCRYPTED" /> · {photos.length}{" "}
            <Text ro={photos.length === 1 ? "POZĂ" : "POZE"} en={photos.length === 1 ? "PHOTO" : "PHOTOS"} />
          </span>
        </span>
      }
      title={title}
    >
      <PhotoGallery photos={photos} />
    </Screen>
  );
}
