import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { isAdmin } from "@/lib/auth";
import { canSave, usesBlob, writeUpload } from "@/lib/store";

/*
 * Big files. On Vercel a request can only hold 4.5 MB, so the browser asks here for
 * permission and then sends the file straight to Blob. On your computer it comes here whole.
 */
const TYPES = ["image/*", "video/*", "audio/*", "application/pdf", "application/zip", "model/gltf-binary", "application/octet-stream"];
const MAX = 200_000_000;
const EXT = /^(gif|jpg|png|webp|mp4|webm|mov|m4v|mp3|m4a|wav|ogg|pdf|zip|glb)$/;

export async function POST(request: Request): Promise<Response> {
  if (!(await isAdmin())) return Response.json({ error: "You are signed out. Sign in again, then retry." }, { status: 401 });
  if (!canSave()) return Response.json({ error: "Storage is not set up." }, { status: 500 });
  try {
    if (usesBlob()) {
      const body = (await request.json()) as HandleUploadBody;
      const result = await handleUpload({
        body,
        request,
        onBeforeGenerateToken: async (pathname) => {
          if (!/^uploads\/[\w-]+\.\w+$/.test(pathname) || !EXT.test(pathname.split(".").pop()!)) throw new Error("This kind of file can't be uploaded.");
          return { allowedContentTypes: TYPES, maximumSizeInBytes: MAX };
        },
      });
      return Response.json(result);
    }
    const ext = new URL(request.url).searchParams.get("ext") ?? "";
    if (!EXT.test(ext)) return Response.json({ error: "This kind of file can't be uploaded." }, { status: 400 });
    return Response.json({ url: await writeUpload(Buffer.from(await request.arrayBuffer()), ext, "") });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Could not upload the file. Try again." }, { status: 400 });
  }
}
